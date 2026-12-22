"""Where the offers come from: live sources with a disk cache, or the bundled catalogue."""

import json
import logging
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

import httpx

from pathfinder.datasets import load_internships
from pathfinder.offers.base import OfferSource, make_offer
from pathfinder.offers.sources import (
    AdzunaSource,
    ArbeitnowSource,
    CallBudget,
    CompanyBoardsSource,
    FranceTravailSource,
    load_companies,
)
from pathfinder.text import fold

logger = logging.getLogger(__name__)
USER_AGENT = "PathFinder/0.4 (student internship matcher)"


@dataclass
class OfferSnapshot:
    offers: list[dict]
    live: bool
    updated_at: str  # ISO timestamp of the fetch; empty for the bundled catalogue
    sources: dict[str, int] = field(default_factory=dict)
    errors: dict[str, str] = field(default_factory=dict)


def configured_sources(settings) -> list[OfferSource]:
    """Sources selected by ``PATHFINDER_OFFER_SOURCES``.

    ``auto`` enables every source whose credentials are set; ``static`` disables live fetching;
    otherwise a comma-separated list among ``france_travail``, ``adzuna``, ``companies``,
    ``arbeitnow``. The keyless sources are opt-in: nothing is fetched that was not asked for.
    """
    wanted = {name.strip().lower() for name in settings.offer_sources.split(",") if name.strip()}
    if "static" in wanted:
        return []
    auto = "auto" in wanted
    sources: list[OfferSource] = []
    if settings.france_travail_client_id and settings.france_travail_client_secret:
        if auto or "france_travail" in wanted:
            sources.append(
                FranceTravailSource(
                    settings.france_travail_client_id, settings.france_travail_client_secret
                )
            )
    elif "france_travail" in wanted:
        logger.warning("france_travail requested but its credentials are not set")
    if settings.adzuna_app_id and settings.adzuna_app_key:
        if auto or "adzuna" in wanted:
            sources.append(
                AdzunaSource(
                    settings.adzuna_app_id,
                    settings.adzuna_app_key,
                    max_days_old=settings.max_offer_age_days or 45,
                    budget=CallBudget(
                        settings.cache_dir / "adzuna_calls.json", settings.adzuna_daily_calls
                    ),
                )
            )
    elif "adzuna" in wanted:
        logger.warning("adzuna requested but its credentials are not set")
    if "companies" in wanted:
        companies = load_companies(settings.companies_path)
        if companies:
            sources.append(CompanyBoardsSource(companies))
        else:
            logger.warning("companies requested but %s lists none", settings.companies_path.name)
    if "arbeitnow" in wanted:  # keyless but off-target for France: opt-in only
        sources.append(ArbeitnowSource())
    return sources


def _deduplicate(offers: list[dict]) -> list[dict]:
    seen: set[tuple[str, str]] = set()
    unique = []
    for offer in offers:
        key = (fold(offer["title"]), fold(offer["company"]))
        if offer["title"] and key not in seen:
            seen.add(key)
            unique.append(offer)
    return unique


class OfferStore:
    def __init__(
        self,
        sources: list[OfferSource],
        static_path: Path,
        cache_path: Path,
        ttl_seconds: float,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.sources = sources
        self.static_path = static_path
        self.cache_path = cache_path
        self.ttl_seconds = ttl_seconds
        self._transport = transport

    def _configured(self) -> list[str]:
        return sorted(source.name for source in self.sources)

    # ------------------------------------------------------------------ snapshots
    def static_snapshot(self, errors: dict[str, str] | None = None) -> OfferSnapshot:
        offers = []
        for index, job in enumerate(load_internships(self.static_path)):
            offer = make_offer(
                source=job.get("source") or "Catalogue",
                external_id=str(index),
                title=job.get("title", ""),
                company=job.get("company", ""),
                location=job.get("location", ""),
                description=job.get("description", ""),
                duration=job.get("duration", ""),
                experience_level=job.get("experience_level", ""),
                required_skills=job.get("required_skills", []),
                # The bundled catalogue is a set of internships in France.
                country="FR",
                contract="internship",
            )
            offers.append(offer)
        offers = _deduplicate(offers)
        return OfferSnapshot(offers, False, "", {"Bundled catalogue": len(offers)}, errors or {})

    def _read_cache(self) -> tuple[OfferSnapshot, float] | None:
        try:
            payload = json.loads(self.cache_path.read_text(encoding="utf-8"))
            snapshot = OfferSnapshot(
                payload["offers"], True, payload["updated_at"], payload["sources"]
            )
            age = time.time() - payload["fetched_at"]
            # Offers fetched from other sources than those configured now are out of date,
            # whatever their age: switching source must not keep serving the old one.
            if payload.get("configured") != self._configured():
                age = float("inf")
            return snapshot, age
        except (OSError, ValueError, KeyError):
            return None

    def _write_cache(self, snapshot: OfferSnapshot) -> None:
        payload = {
            "fetched_at": time.time(),
            "updated_at": snapshot.updated_at,
            "sources": snapshot.sources,
            "configured": self._configured(),
            "offers": snapshot.offers,
        }
        self.cache_path.parent.mkdir(parents=True, exist_ok=True)
        self.cache_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    # ------------------------------------------------------------------ loading
    def load(self, force: bool = False) -> OfferSnapshot:
        """Current offers: fresh cache, else a live fetch, else the last cache, else the catalogue."""
        if not self.sources:
            return self.static_snapshot()
        cached = self._read_cache()
        if cached and not force and cached[1] < self.ttl_seconds:
            return cached[0]

        offers: list[dict] = []
        counts: dict[str, int] = {}
        errors: dict[str, str] = {}
        with httpx.Client(
            timeout=20, headers={"User-Agent": USER_AGENT}, transport=self._transport
        ) as client:
            for source in self.sources:
                try:
                    fetched = source.fetch(client)
                except (httpx.HTTPError, ValueError, KeyError) as exc:
                    # The message may quote the request URL, which can hold an API key.
                    errors[source.name] = type(exc).__name__
                    logger.warning("offer source %s failed (%s)", source.name, type(exc).__name__)
                    continue
                counts[source.name] = len(fetched)
                offers.extend(fetched)

        offers = _deduplicate(offers)
        if not offers:
            if cached:
                logger.warning("no live offer fetched: serving the previous cache")
                cached[0].errors = errors
                return cached[0]
            logger.warning("no live offer fetched: falling back to the bundled catalogue")
            return self.static_snapshot(errors)

        snapshot = OfferSnapshot(
            offers, True, datetime.now(UTC).isoformat(timespec="seconds"), counts, errors
        )
        self._write_cache(snapshot)
        return snapshot
