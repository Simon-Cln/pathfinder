"""Common shape of an internship offer, whatever its origin."""

import html
import re
from datetime import UTC, datetime
from typing import Protocol

import httpx

from pathfinder.offers.facts import OTHER, contract_of, country_of

_TAG_RE = re.compile(r"<[^>]+>")
_SPACE_RE = re.compile(r"[ \t\u00a0]+")
MAX_DESCRIPTION_CHARS = 2500


def clean_html(text: str | None) -> str:
    """Plain text from an HTML fragment (tags dropped, entities decoded)."""
    if not text:
        return ""
    text = re.sub(r"</(p|div|li|h\d)>|<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = html.unescape(_TAG_RE.sub("", text))
    lines = [_SPACE_RE.sub(" ", line).strip() for line in text.split("\n")]
    return "\n".join(line for line in lines if line)


def is_student_contract(title: str, hint: str = "") -> bool:
    """Internship, apprenticeship or student job: what a source keeps out of everything it lists."""
    return contract_of(title, hint) != OTHER


def iso_date(value: str | int | float | None) -> str:
    """Best-effort ISO date (``YYYY-MM-DD``) from an ISO string or a Unix timestamp."""
    if value is None or value == "":
        return ""
    try:
        if isinstance(value, int | float):
            return datetime.fromtimestamp(value, UTC).date().isoformat()
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).date().isoformat()
    except (ValueError, OverflowError, OSError):
        return ""


def make_offer(
    *,
    source: str,
    external_id: str,
    title: str,
    company: str = "",
    location: str = "",
    description: str = "",
    url: str = "",
    posted_at: str = "",
    duration: str = "",
    experience_level: str = "",
    required_skills: list[str] | None = None,
    country: str = "",
    contract: str = "",
    contract_hint: str = "",
) -> dict:
    """Normalised offer record: the only shape the rest of the pipeline reads."""
    return {
        "id": f"{source}:{external_id}",
        "source": source,
        "title": _SPACE_RE.sub(" ", title).strip(),
        "company": company.strip(),
        "location": location.strip(),
        "description": clean_html(description)[:MAX_DESCRIPTION_CHARS],
        "url": url.strip(),
        "posted_at": posted_at,
        "duration": duration.strip(),
        "experience_level": experience_level.strip(),
        "required_skills": list(required_skills or []),
        # A source that knows the country says so; otherwise it is read from the location.
        "country": country or country_of(location),
        "contract": contract or contract_of(title, contract_hint),
    }


class OfferSource(Protocol):
    """A provider of offers. ``fetch`` raises ``httpx.HTTPError`` or ``ValueError`` on failure."""

    name: str

    def fetch(self, client: httpx.Client) -> list[dict]: ...
