"""Connectors to public job APIs.

Only fixed search keywords are sent to these services: never anything taken from a CV.
"""

from dataclasses import dataclass, field

import httpx

from pathfinder.offers.base import iso_date, looks_like_internship, make_offer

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
                if not looks_like_internship(title, item.get("natureContrat", "")):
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
                    )
                )
        return offers


@dataclass
class AdzunaSource:
    """Adzuna job search (free key: https://developer.adzuna.com)."""

    app_id: str
    app_key: str
    country: str = "fr"
    queries: tuple[str, ...] = DEFAULT_QUERIES
    per_query: int = 50
    name: str = "Adzuna"

    def fetch(self, client: httpx.Client) -> list[dict]:
        offers = []
        for query in self.queries:
            response = client.get(
                f"https://api.adzuna.com/v1/api/jobs/{self.country}/search/1",
                params={
                    "app_id": self.app_id,
                    "app_key": self.app_key,
                    "what": query,
                    "results_per_page": self.per_query,
                    "content-type": "application/json",
                },
            )
            response.raise_for_status()
            for item in response.json().get("results", []):
                title = item.get("title", "")
                if not looks_like_internship(title, item.get("description", "")):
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
                if not looks_like_internship(title, " ".join(item.get("job_types") or [])):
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
                    )
                )
        return offers
