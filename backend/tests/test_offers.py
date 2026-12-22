import json

import httpx
import pytest

from pathfinder.config import Settings
from pathfinder.offers.base import clean_html, is_student_contract, iso_date
from pathfinder.offers.facts import (
    Filters,
    contract_of,
    country_of,
    in_area,
    language_of,
    years_required,
)
from pathfinder.offers.sources import (
    AdzunaSource,
    ArbeitnowSource,
    CallBudget,
    CompanyBoardsSource,
    FranceTravailSource,
)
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
    assert is_student_contract("Stage Data Analyst") and is_student_contract("ML Intern (m/f)")
    assert not is_student_contract("Senior Backend Engineer")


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
        "country": "FR",
        "contract": "internship",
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

    offers = AdzunaSource("id", "key", queries=("stage devops",), pause=0).fetch(
        client_for(handler)
    )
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


def test_changing_the_sources_does_not_serve_the_old_cache(static_path, tmp_path):
    cache = tmp_path / "offers.json"
    OfferStore([FakeSource([offer(1)])], static_path, cache, ttl_seconds=3600).load()
    other = FakeSource([offer(2)])
    other.name = "Other"
    snapshot = OfferStore([other], static_path, cache, ttl_seconds=3600).load()
    assert other.calls == 1 and [o["id"] for o in snapshot.offers] == ["Fake:2"]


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
    # Career pages need no key but are opt-in, and need a list of companies.
    listed = [s.name for s in configured_sources(Settings(**base, offer_sources="companies"))]
    assert listed == ["Company pages"]


@pytest.mark.parametrize(
    ("location", "country"),
    [
        ("Paris, France", "FR"),
        ("92 - Nanterre", "FR"),
        ("Sophia Antipolis", "FR"),
        ("Berlin", "DE"),
        ("Köln (remote)", "DE"),
        ("London, UK", "GB"),
        ("Remote", ""),
        ("", ""),
        ("Parisian Road, Dublin", "IE"),  # "paris" inside a longer word is not Paris
    ],
)
def test_country_is_read_from_the_location(location, country):
    assert country_of(location) == country


@pytest.mark.parametrize(
    ("title", "hint", "contract"),
    [
        ("Stage Data Scientist (H/F)", "", "internship"),
        ("Machine Learning Intern", "", "internship"),
        ("Alternance - Développeur Python", "", "apprenticeship"),
        ("Data Engineer", "Contrat apprentissage", "apprenticeship"),
        ("Werkstudent IT (m/w/d)", "", "student_job"),
        ("Senior Data Engineer", "CDI", "permanent"),
        ("Internal Tools Engineer", "", "other"),  # "internal" is not "intern"
        ("V.I.E Data Analyst - Singapour", "", "vie"),
        ("Data Scientist junior", "permanent full_time", "permanent"),
        ("Développeur Python (CDD 6 mois)", "", "fixed_term"),
        ("Thèse CIFRE - Vision par ordinateur", "", "thesis"),
        ("Data engineer freelance", "", "freelance"),
    ],
)
def test_contract_is_read_from_the_title_then_the_source(title, hint, contract):
    assert contract_of(title, hint) == contract


def test_language_and_area():
    assert language_of("Nous recherchons un stagiaire pour notre équipe data") == "fr"
    assert language_of("We are looking for an intern to join our data team") == "en"
    assert language_of("Wir suchen einen Werkstudenten für unser Team und die Entwicklung") == "de"
    assert in_area("92 - Nanterre", "Paris") and in_area("Levallois-Perret", "Île-de-France")
    assert in_area("Lyon 3e", "lyon") and not in_area("Lyon", "Paris")


def test_filters_name_the_first_constraint_an_offer_fails():
    filters = Filters(
        countries=frozenset({"FR"}),
        contracts=frozenset({"internship", "apprenticeship"}),
        languages=frozenset({"fr", "en"}),
        max_age_days=45,
    )
    facts = {"country": "FR", "contract": "internship", "remote": False, "language": "fr"}
    assert filters.rejects(facts, "Paris", "") == ""  # an undated offer is not too old
    assert filters.rejects(facts | {"contract": "other"}, "Paris", "") == "contract"
    assert filters.rejects(facts | {"country": "DE"}, "Berlin", "") == "country"
    assert filters.rejects(facts | {"country": ""}, "Remote", "") == "country"
    assert filters.rejects(facts | {"language": "de"}, "Paris", "") == "language"
    assert filters.rejects(facts, "Paris", "2020-01-01") == "age"
    assert Filters().rejects(facts | {"country": "DE", "contract": "other"}, "Berlin", "") == ""


def test_company_pages_are_read_from_three_recruiting_tools():
    def handler(request: httpx.Request) -> httpx.Response:
        host, path = request.url.host, request.url.path
        if host == "boards-api.greenhouse.io" and path.endswith("/acme/jobs"):
            jobs = [
                {
                    "id": 1,
                    "title": "Data Science Intern",
                    "location": {"name": "Paris, France"},
                    "content": "&lt;p&gt;Build models&lt;/p&gt;",
                    "absolute_url": "https://example.org/gh/1",
                    "updated_at": "2026-12-10T09:00:00-05:00",
                },
                {"id": 2, "title": "Staff Engineer", "location": {"name": "Paris"}},
            ]
            return httpx.Response(200, json={"jobs": jobs})
        if host == "api.lever.co" and path.endswith("/globex"):
            postings = [
                {
                    "id": "abc",
                    "text": "Backend Engineer",
                    "categories": {"location": "Lyon", "commitment": "Alternance"},
                    "descriptionPlain": "APIs en Python",
                    "hostedUrl": "https://example.org/lever/abc",
                    "createdAt": 1797879643000,
                }
            ]
            return httpx.Response(200, json=postings)
        if host == "api.ashbyhq.com" and path.endswith("/initech"):
            jobs = [
                {
                    "id": "x1",
                    "title": "Security Engineer Intern",
                    "location": "New York",
                    "employmentType": "Intern",
                    "descriptionPlain": "Detection engineering",
                    "jobUrl": "https://example.org/ashby/x1",
                    "publishedAt": "2026-12-15T10:00:00.000Z",
                }
            ]
            return httpx.Response(200, json={"jobs": jobs})
        return httpx.Response(404)

    companies = [
        {"name": "Acme", "ats": "greenhouse", "token": "acme"},
        {"name": "Globex", "ats": "lever", "token": "globex"},
        {"name": "Initech", "ats": "ashby", "token": "initech"},
        {"name": "Gone", "ats": "lever", "token": "gone"},  # 404: skipped, not fatal
    ]
    offers = CompanyBoardsSource(companies).fetch(client_for(handler))
    assert [(o["company"], o["title"], o["country"], o["contract"]) for o in offers] == [
        ("Acme", "Data Science Intern", "FR", "internship"),
        ("Globex", "Backend Engineer", "FR", "apprenticeship"),
        ("Initech", "Security Engineer Intern", "US", "internship"),
    ]
    assert offers[0]["description"] == "Build models" and offers[0]["posted_at"] == "2026-12-10"
    assert offers[1]["posted_at"] == "2026-12-21"

    with pytest.raises(ValueError):
        CompanyBoardsSource([companies[3]]).fetch(client_for(handler))


def test_adzuna_stays_within_its_daily_budget(tmp_path):
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.params["what"])
        assert request.url.params["max_days_old"] == "45"
        return httpx.Response(200, json={"results": []})

    budget = CallBudget(tmp_path / "calls.json", per_day=5)
    source = AdzunaSource("id", "key", queries=("a", "b"), budget=budget, pause=0)
    source.fetch(client_for(handler))
    source.fetch(client_for(handler))
    assert calls == ["a", "b", "a", "b"] and budget.remaining() == 1
    # One call left, two needed: the refresh does not start, and nothing is spent.
    with pytest.raises(ValueError):
        source.fetch(client_for(handler))
    assert len(calls) == 4 and budget.remaining() == 1
    # The count is on disk: a new process sees the same budget.
    assert CallBudget(tmp_path / "calls.json", per_day=5).remaining() == 1


@pytest.mark.parametrize(
    ("title", "description", "years"),
    [
        ("Senior Data Engineer", "", 5),
        ("Lead Developer Python", "", 5),
        ("Data Scientist confirmé (H/F)", "", 5),
        ("Data Scientist junior", "", 0),
        ("Data Scientist", "Vous justifiez de 3 ans d'expérience minimum en machine learning.", 3),
        ("Senior Data Scientist", "Au moins 7 years of experience.", 7),  # a number wins
        ("Ingénieur ML", "Expérience de 2 à 4 ans souhaitée.", 2),
        ("Data Analyst", "Vous travaillerez avec un senior de l'équipe.", None),
        ("Stage Data Scientist", "", None),
    ],
)
def test_years_of_experience_an_offer_asks_for(title, description, years):
    assert years_required(title, description) == years


def test_an_offer_asking_for_much_more_experience_is_left_out():
    facts = {"country": "FR", "contract": "permanent", "remote": False, "language": "fr"}
    two_years = Filters(experience_years=2)
    assert two_years.rejects(facts | {"years": 5}, "Paris", "") == "seniority"
    assert two_years.rejects(facts | {"years": 3}, "Paris", "") == ""  # one year of stretch
    assert two_years.rejects(facts | {"years": None}, "Paris", "") == ""  # says nothing: kept
    assert Filters().rejects(facts | {"years": 10}, "Paris", "") == ""  # experience unknown
