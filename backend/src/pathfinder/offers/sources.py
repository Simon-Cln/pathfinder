"""Connectors to public job APIs.

Only fixed search keywords are sent to these services: never anything taken from a CV.
"""

import json
import logging
import time
from dataclasses import dataclass, field
from datetime import date
from html import unescape as html_unescape
from pathlib import Path

import httpx

from pathfinder.offers.base import is_student_contract, iso_date, make_offer
from pathfinder.offers.facts import country_of

logger = logging.getLogger(__name__)

# Keyword searches covering the three technical domains of the app.
DEFAULT_QUERIES = (
    "stage data scientist",
    "stage data analyst",
    "stage data engineer",
    "stage machine learning",
    "stage cybersécurité",
    "stage sécurité informatique",
    "stage développeur",
    "stage développeur web",
    "stage devops",
    "stage ingénieur logiciel",
    "alternance data",
    "alternance développeur",
    "alternance cybersécurité",
    "alternance devops",
    "alternance intelligence artificielle",
)


@dataclass
class FranceTravailSource:
    """France Travail "Offres d'emploi v2" (free key: https://francetravail.io/data/api)."""

    client_id: str
    client_secret: str
    queries: tuple[str, ...] = DEFAULT_QUERIES
    per_query: int = 50
    name: str = "France Travail"

    TOKEN_URL = "https://entreprise.francetravail.fr/connexion/oauth2/access_token"
    SEARCH_URL = "https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search"

    def _token(self, client: httpx.Client) -> str:
        response = client.post(
            self.TOKEN_URL,
            params={"realm": "/partenaire"},
            data={
                "grant_type": "client_credentials",
                "client_id": self.client_id,
                "client_secret": self.client_secret,
                "scope": "api_offresdemploiv2 o2dsoffre",
            },
        )
        response.raise_for_status()
        return response.json()["access_token"]

    def fetch(self, client: httpx.Client) -> list[dict]:
        headers = {"Authorization": f"Bearer {self._token(client)}", "Accept": "application/json"}
        offers = []
        for query in self.queries:
            response = client.get(
                self.SEARCH_URL,
                headers=headers,
                params={"motsCles": query, "range": f"0-{self.per_query - 1}"},
            )
            if response.status_code == 204:  # no result for this query
                continue
            response.raise_for_status()  # 200 and 206 (partial list) both carry results
            for item in response.json().get("resultats", []):
                title = item.get("intitule", "")
                hint = f"{item.get('natureContrat', '')} {item.get('typeContratLibelle', '')}"
                if not is_student_contract(title, hint):
                    continue
                offers.append(
                    make_offer(
                        source=self.name,
                        external_id=str(item.get("id", "")),
                        title=title,
                        company=(item.get("entreprise") or {}).get("nom", ""),
                        location=(item.get("lieuTravail") or {}).get("libelle", ""),
                        description=item.get("description", ""),
                        url=(item.get("origineOffre") or {}).get("urlOrigine", ""),
                        posted_at=iso_date(item.get("dateCreation")),
                        duration=item.get("typeContratLibelle", ""),
                        experience_level=item.get("experienceLibelle", ""),
                        country="FR",
                        contract_hint=hint,
                    )
                )
        return offers


# Fewer, broader searches than DEFAULT_QUERIES: each one is a call counted against a free quota.
ADZUNA_QUERIES = (
    "stage data",
    "stage machine learning",
    "stage cybersécurité",
    "stage développeur",
    "stage devops",
    "alternance data",
    "alternance cybersécurité",
    "alternance développeur",
    # First jobs and international volunteering, for people who are past internships.
    "VIE data",
    "VIE ingénieur informatique",
    "data scientist junior",
    "développeur junior",
)


class QuotaExhausted(ValueError):
    """The calls allowed for today have been spent; the cached offers are served instead."""


@dataclass
class CallBudget:
    """Counts the calls made to a service each day, on disk, and refuses to go over a limit.

    The count survives restarts: restarting the server ten times must not spend ten quotas.
    """

    path: Path
    per_day: int

    def _spent(self) -> int:
        try:
            state = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return 0
        return int(state.get("count", 0)) if state.get("day") == date.today().isoformat() else 0

    def remaining(self) -> int:
        return max(0, self.per_day - self._spent())

    def spend(self) -> None:
        """Books one call before it is made; raises when none is left."""
        spent = self._spent()
        if spent >= self.per_day:
            raise QuotaExhausted("daily call budget spent")
        self.path.parent.mkdir(parents=True, exist_ok=True)
        state = {"day": date.today().isoformat(), "count": spent + 1}
        self.path.write_text(json.dumps(state), encoding="utf-8")


@dataclass
class AdzunaSource:
    """Adzuna job search (free key: https://developer.adzuna.com).

    The free plan allows a few calls a minute and a few hundred a day. A refresh makes one
    call per query, spaced out, and stops for the day once ``budget`` is spent.
    """

    app_id: str
    app_key: str
    country: str = "fr"
    queries: tuple[str, ...] = ADZUNA_QUERIES
    per_query: int = 50
    max_days_old: int = 45
    budget: CallBudget | None = None
    # Seconds between two calls: 12 calls then take about 30 s and stay far under 25 a minute.
    pause: float = 2.5
    name: str = "Adzuna"

    def fetch(self, client: httpx.Client) -> list[dict]:
        # A refresh that cannot finish would spend calls for a partial catalogue: do not start it.
        if self.budget is not None and self.budget.remaining() < len(self.queries):
            raise QuotaExhausted("not enough calls left today for a full refresh")
        offers = []
        for index, query in enumerate(self.queries):
            if index and self.pause:
                time.sleep(self.pause)
            if self.budget is not None:
                self.budget.spend()
            response = client.get(
                f"https://api.adzuna.com/v1/api/jobs/{self.country}/search/1",
                params={
                    "app_id": self.app_id,
                    "app_key": self.app_key,
                    "what": query,
                    "results_per_page": self.per_query,
                    "max_days_old": self.max_days_old,
                    "content-type": "application/json",
                },
            )
            response.raise_for_status()
            for item in response.json().get("results", []):
                title = item.get("title", "")
                # Every kind of contract is kept: which ones are shown is each person's choice.
                hint = f"{item.get('contract_type', '')} {item.get('contract_time', '')}"
                if not title:
                    continue
                offers.append(
                    make_offer(
                        source=self.name,
                        external_id=str(item.get("id", "")),
                        title=title,
                        company=(item.get("company") or {}).get("display_name", ""),
                        location=(item.get("location") or {}).get("display_name", ""),
                        description=item.get("description", ""),
                        url=item.get("redirect_url", ""),
                        posted_at=iso_date(item.get("created")),
                        country=self.country.upper(),
                        contract_hint=hint,
                    )
                )
        return offers


@dataclass
class ArbeitnowSource:
    """Arbeitnow job board (no key; mostly Germany, English and German postings)."""

    pages: int = 3
    name: str = "Arbeitnow"
    url: str = field(default="https://www.arbeitnow.com/api/job-board-api", repr=False)

    def fetch(self, client: httpx.Client) -> list[dict]:
        offers = []
        for page in range(1, self.pages + 1):
            response = client.get(self.url, params={"page": page})
            response.raise_for_status()
            items = response.json().get("data", [])
            if not items:
                break
            for item in items:
                title = item.get("title", "")
                hint = " ".join(item.get("job_types") or [])
                if not is_student_contract(title, hint):
                    continue
                location = item.get("location", "")
                if item.get("remote"):
                    location = f"{location} (remote)" if location else "Remote"
                offers.append(
                    make_offer(
                        source=self.name,
                        external_id=str(item.get("slug", "")),
                        title=title,
                        company=item.get("company_name", ""),
                        location=location,
                        description=item.get("description", ""),
                        url=item.get("url", ""),
                        posted_at=iso_date(item.get("created_at")),
                        # The board is German: a town it does not name is assumed to be there.
                        country=country_of(location) or "DE",
                        contract_hint=hint,
                    )
                )
        return offers


def load_companies(path: Path) -> list[dict]:
    """Companies whose public career page is read: ``{"name", "ats", "token"}`` each."""
    try:
        entries = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return [e for e in entries if isinstance(e, dict) and e.get("ats") and e.get("token")]


@dataclass
class CompanyBoardsSource:
    """Career pages that companies publish through their recruiting tool (no key).

    Greenhouse, Lever and Ashby each expose the open positions of a company as public JSON.
    One request per company; a company that does not answer is skipped.
    """

    companies: list[dict]
    name: str = "Company pages"

    def _greenhouse(self, client: httpx.Client, company: dict) -> list[dict]:
        response = client.get(
            f"https://boards-api.greenhouse.io/v1/boards/{company['token']}/jobs",
            params={"content": "true"},
        )
        response.raise_for_status()
        return [
            {
                "id": item.get("id"),
                "title": item.get("title", ""),
                "location": (item.get("location") or {}).get("name", ""),
                # Greenhouse returns the description as escaped HTML.
                "description": html_unescape(item.get("content", "")),
                "url": item.get("absolute_url", ""),
                "posted_at": iso_date(item.get("first_published") or item.get("updated_at")),
                "hint": "",
            }
            for item in response.json().get("jobs", [])
        ]

    def _lever(self, client: httpx.Client, company: dict) -> list[dict]:
        response = client.get(
            f"https://api.lever.co/v0/postings/{company['token']}", params={"mode": "json"}
        )
        response.raise_for_status()
        offers = []
        for item in response.json():
            categories = item.get("categories") or {}
            created = item.get("createdAt")
            offers.append(
                {
                    "id": item.get("id"),
                    "title": item.get("text", ""),
                    "location": categories.get("location", ""),
                    "description": item.get("descriptionPlain") or item.get("description", ""),
                    "url": item.get("hostedUrl", ""),
                    # Lever dates are in milliseconds.
                    "posted_at": iso_date(created / 1000)
                    if isinstance(created, int | float)
                    else "",
                    "hint": categories.get("commitment", "") or "",
                }
            )
        return offers

    def _ashby(self, client: httpx.Client, company: dict) -> list[dict]:
        response = client.get(f"https://api.ashbyhq.com/posting-api/job-board/{company['token']}")
        response.raise_for_status()
        return [
            {
                "id": item.get("id"),
                "title": item.get("title", ""),
                "location": item.get("location", ""),
                "description": item.get("descriptionPlain") or item.get("descriptionHtml", ""),
                "url": item.get("jobUrl", ""),
                "posted_at": iso_date(item.get("publishedAt")),
                "hint": item.get("employmentType", "") or "",
            }
            for item in response.json().get("jobs", [])
        ]

    def fetch(self, client: httpx.Client) -> list[dict]:
        readers = {"greenhouse": self._greenhouse, "lever": self._lever, "ashby": self._ashby}
        offers: list[dict] = []
        failures = 0
        for company in self.companies:
            reader = readers.get(str(company["ats"]).lower())
            if reader is None:
                continue
            try:
                items = reader(client, company)
            except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError) as exc:
                failures += 1
                logger.warning(
                    "career page of %s failed (%s)", company.get("name"), type(exc).__name__
                )
                continue
            for item in items:
                if not is_student_contract(item["title"], item["hint"]):
                    continue
                offers.append(
                    make_offer(
                        source=self.name,
                        external_id=f"{company['token']}-{item['id']}",
                        title=item["title"],
                        company=company.get("name") or company["token"],
                        location=item["location"] or "",
                        description=item["description"] or "",
                        url=item["url"] or "",
                        posted_at=item["posted_at"],
                        contract_hint=item["hint"],
                    )
                )
        if self.companies and failures == len(self.companies):
            raise ValueError("no career page answered")
        return offers
