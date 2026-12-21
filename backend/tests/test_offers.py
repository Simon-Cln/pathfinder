import json

import httpx
import pytest

from pathfinder.config import Settings
from pathfinder.offers.base import clean_html, iso_date, looks_like_internship
from pathfinder.offers.sources import AdzunaSource, ArbeitnowSource, FranceTravailSource
from pathfinder.offers.store import OfferStore, configured_sources


def client_for(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_text_helpers():
    assert (
        clean_html("<p>Stage&nbsp;<strong>data</strong></p><ul><li>Python</li></ul>")
        == "Stage data\nPython"
    )
    assert iso_date("2026-12-18T17:17:18Z") == "2026-12-18"
    assert iso_date(1797879643) == "2026-12-21"
    assert iso_date("not a date") == ""
    assert looks_like_internship("Stage Data Analyst") and looks_like_internship("ML Intern (m/f)")
    assert not looks_like_internship("Senior Backend Engineer")


def test_france_travail_authenticates_then_keeps_internships():
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.path.endswith("/access_token"):
            return httpx.Response(200, json={"access_token": "tok"})
        if "stage" not in request.url.params["motsCles"]:
            return httpx.Response(204)
        items = [
            {
                "id": "A1",
                "intitule": "Stage Data Scientist (H/F)",
                "description": "Modèles de <b>machine learning</b>",
                "dateCreation": "2026-12-01T08:00:00.000Z",
                "lieuTravail": {"libelle": "75 - Paris"},
                "entreprise": {"nom": "ACME"},
                "origineOffre": {"urlOrigine": "https://example.org/a1"},
                "experienceLibelle": "Débutant accepté",
            },
            {"id": "A2", "intitule": "Data Scientist confirmé", "description": "CDI"},
        ]
        return httpx.Response(206, json={"resultats": items})

    source = FranceTravailSource("id", "secret", queries=("stage data", "autre"))
    offers = source.fetch(client_for(handler))
    assert [o["id"] for o in offers] == ["France Travail:A1"]
    assert offers[0] | {} == {
        "id": "France Travail:A1",
        "source": "France Travail",
        "title": "Stage Data Scientist (H/F)",
        "company": "ACME",
        "location": "75 - Paris",
        "description": "Modèles de machine learning",
        "url": "https://example.org/a1",
        "posted_at": "2026-12-01",
        "duration": "",
        "experience_level": "Débutant accepté",
        "required_skills": [],
    }
    assert seen[1].headers["authorization"] == "Bearer tok"


def test_adzuna_maps_results():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.params["app_id"] == "id" and request.url.params["what"] == "stage devops"
        item = {
            "id": 42,
            "title": "Stagiaire DevOps",
            "description": "Kubernetes, CI/CD",
            "company": {"display_name": "Globex"},
            "location": {"display_name": "Lyon, Rhône"},
            "redirect_url": "https://example.org/42",
            "created": "2026-12-10T10:00:00Z",
        }
        return httpx.Response(200, json={"results": [item]})

    offers = AdzunaSource("id", "key", queries=("stage devops",)).fetch(client_for(handler))
    assert offers[0]["id"] == "Adzuna:42" and offers[0]["company"] == "Globex"
    assert offers[0]["location"] == "Lyon, Rhône" and offers[0]["posted_at"] == "2026-12-10"


def test_arbeitnow_filters_and_stops_on_an_empty_page():
    pages = {
        "1": [
            {
                "slug": "ml-intern",
                "title": "Machine Learning Intern",
                "company_name": "Initech",
                "location": "Berlin",
                "remote": True,
                "description": "<p>PyTorch</p>",
                "url": "https://example.org/ml",
                "created_at": 1797879643,
                "job_types": [],
            },
            {"slug": "cto", "title": "CTO", "company_name": "Initech", "job_types": ["full-time"]},
        ],
        "2": [],
    }
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.params["page"])
        return httpx.Response(200, json={"data": pages[request.url.params["page"]]})

    offers = ArbeitnowSource(pages=5).fetch(client_for(handler))
    assert [o["title"] for o in offers] == ["Machine Learning Intern"]
    assert offers[0]["location"] == "Berlin (remote)" and calls == ["1", "2"]


class FakeSource:
    name = "Fake"

    def __init__(self, offers=None, error=None):
        self.offers, self.error, self.calls = offers or [], error, 0

    def fetch(self, client):
        self.calls += 1
        if self.error:
            raise self.error
        return self.offers


def offer(n: int) -> dict:
    return {
        "id": f"Fake:{n}",
        "source": "Fake",
        "title": f"Stage {n}",
        "company": "ACME",
        "location": "",
        "description": "",
        "url": "",
        "posted_at": "",
        "duration": "",
        "experience_level": "",
        "required_skills": [],
    }


@pytest.fixture
def static_path(settings):
    return settings.internships_path


def test_without_a_source_the_bundled_catalogue_is_served(static_path, tmp_path):
    snapshot = OfferStore([], static_path, tmp_path / "offers.json", 60).load()
    assert snapshot.live is False and len(snapshot.offers) == 93
    assert not (tmp_path / "offers.json").exists()


def test_live_offers_are_deduplicated_and_cached(static_path, tmp_path):
    source = FakeSource([offer(1), offer(1), offer(2)])
    store = OfferStore([source], static_path, tmp_path / "offers.json", 60)
    snapshot = store.load()
    assert snapshot.live and [o["id"] for o in snapshot.offers] == ["Fake:1", "Fake:2"]
    assert snapshot.sources == {"Fake": 3}
    assert store.load().updated_at == snapshot.updated_at and source.calls == 1  # served from cache
    store.load(force=True)
    assert source.calls == 2


def test_an_expired_cache_triggers_a_new_fetch(static_path, tmp_path):
    source = FakeSource([offer(1)])
    store = OfferStore([source], static_path, tmp_path / "offers.json", ttl_seconds=0)
    store.load()
    store.load()
    assert source.calls == 2


def test_a_failing_source_falls_back_to_cache_then_catalogue(static_path, tmp_path):
    cache = tmp_path / "offers.json"
    broken = FakeSource(error=httpx.ConnectError("https://api.example.org/?app_key=SECRET"))
    snapshot = OfferStore([broken], static_path, cache, 60).load()
    assert snapshot.live is False and len(snapshot.offers) == 93
    # The error is reported by type only: a message could quote a URL holding an API key.
    assert snapshot.errors == {"Fake": "ConnectError"} and "SECRET" not in json.dumps(
        snapshot.errors
    )

    OfferStore([FakeSource([offer(7)])], static_path, cache, 60).load()
    stale = OfferStore([broken], static_path, cache, ttl_seconds=0).load()
    assert stale.live and [o["id"] for o in stale.offers] == ["Fake:7"]


def test_sources_follow_the_configuration():
    base = {"_env_file": None}
    assert configured_sources(Settings(**base, offer_sources="auto")) == []
    keyed = Settings(
        **base,
        offer_sources="auto",
        adzuna_app_id="a",
        adzuna_app_key="b",
        france_travail_client_id="c",
        france_travail_client_secret="d",
    )
    assert [s.name for s in configured_sources(keyed)] == ["France Travail", "Adzuna"]
    keyed.offer_sources = "static"
    assert configured_sources(keyed) == []
    keyed.offer_sources = "adzuna, arbeitnow"
    assert [s.name for s in configured_sources(keyed)] == ["Adzuna", "Arbeitnow"]
    assert configured_sources(Settings(**base, offer_sources="france_travail")) == []
