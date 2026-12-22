import pytest

from pathfinder.datasets import DOMAINS

DATA_CV = (
    "Étudiante en Master Data & AI. Compétences : Python, SQL, Machine Learning, Power BI. "
    "Projet de data science : modèles de prévision et analyse de données avec pandas."
)

from pathfinder.offers.facts import Filters, in_area  # noqa: E402


def test_ranking_shape_and_bounds(pipeline):
    skills = pipeline.skills.extract(DATA_CV)
    matches = pipeline.index.rank(DATA_CV, skills, "Data", top_k=5)
    assert len(matches) == 5
    assert [m.score for m in matches] == sorted((m.score for m in matches), reverse=True)
    for match in matches:
        assert 0 <= match.score <= 1
        assert set(match.breakdown) == {"text", "semantic", "skills", "domain", "rerank", "request"}
        assert all(0 <= match.breakdown[key] <= 1 for key in ("text", "skills", "domain"))
        # The semantic models are switched off in this suite: their signals are reported absent.
        assert match.breakdown["semantic"] is None and match.breakdown["rerank"] is None
        # Every skill asked for is stated in the CV, close to it, or missing: exactly one of them.
        close = [item["skill"] for item in match.implied_skills]
        assert sorted(match.matched_skills + close + match.missing_skills) == sorted(
            set(match.required_skills)
        )
    assert any("Python" in m.matched_skills for m in matches)


def test_skill_coverage_matches_the_breakdown(pipeline):
    match = pipeline.index.rank(DATA_CV, pipeline.skills.extract(DATA_CV), "Data", top_k=1)[0]
    credited = len(match.matched_skills) + 0.5 * len(match.implied_skills)
    expected = credited / len(set(match.required_skills))
    assert match.breakdown["skills"] == pytest.approx(expected, abs=1e-3)


def test_offers_are_deduplicated(pipeline):
    keys = [(job["title"].lower(), job["company"].lower()) for job in pipeline.index.jobs]
    assert len(keys) == len(set(keys))


def test_domain_changes_the_ranking(pipeline):
    skills = pipeline.skills.extract(DATA_CV)
    as_data = pipeline.index.rank(DATA_CV, skills, "Data", top_k=10)
    as_cyber = pipeline.index.rank(DATA_CV, skills, "Cyber", top_k=10)
    assert [m.id for m in as_data] != [m.id for m in as_cyber]


def test_location_preference_gives_a_bonus(pipeline):
    skills = pipeline.skills.extract(DATA_CV)
    baseline = {m.id: m for m in pipeline.index.rank(DATA_CV, skills, "Data", top_k=100)}
    boosted = pipeline.index.rank(DATA_CV, skills, "Data", top_k=100, location="paris")
    flagged = [m for m in boosted if m.location_match]
    # "Paris" means the region: an office in Nanterre counts.
    assert flagged and all(in_area(m.location, "paris") for m in flagged)
    assert all(m.score >= baseline[m.id].score for m in boosted)
    assert any(m.score > baseline[m.id].score for m in flagged)


@pytest.mark.parametrize(
    ("name", "domain"),
    [
        ("data", "Data"),
        ("cyber", "Cyber"),
        ("software", "Software"),
        ("other", "Other"),
        ("commercial", "Other"),
    ],
)
def test_sample_cvs_end_to_end(pipeline, sample_cv, name, domain):
    analysis = pipeline.analyze(sample_cv(name))
    assert analysis.domain.domain == domain
    assert analysis.domain.scores.keys() == set(DOMAINS)
    assert bool(analysis.matches) == (domain != "Other")


def test_skills_are_read_from_the_text_when_an_offer_lists_none(pipeline):
    from pathfinder.matching import InternshipIndex, Weights

    offers = [
        {"id": "x:1", "title": "Stage data", "description": "Analyse avec Python, SQL et Tableau."},
        {"id": "x:2", "title": "Stage accueil", "description": "Accueil des visiteurs."},
    ]
    index = InternshipIndex(offers, pipeline.skills, pipeline.domains, Weights())
    first, second = index.rank("Python et SQL", ["Python", "SQL"], "Data", top_k=2)
    assert first.id == "x:1" and first.skills_inferred
    assert first.matched_skills == ["Python", "SQL"] and first.missing_skills == ["Tableau"]
    assert second.required_skills == [] and 0 <= second.score <= 1
    assert second.breakdown["skills"] is None  # unknown, not zero


def test_reasons_put_the_score_into_words(pipeline):
    from pathfinder.matching import explain

    match = pipeline.index.rank(DATA_CV, pipeline.skills.extract(DATA_CV), "Data", top_k=1)[0]
    assert match.reasons and {r["tone"] for r in match.reasons} <= {
        "positive",
        "negative",
        "neutral",
    }

    partial = explain(
        domain="Data",
        content=0.8,
        semantic_available=True,
        domain_fit=0.9,
        matched=["Python", "SQL"],
        missing=["Tableau"],
        rerank=0.9,
        located=True,
    )
    assert [r["text"] for r in partial] == [
        "2 des 3 compétences sont dans votre CV : Python, SQL",
        "Absent de votre CV : Tableau",
        "Très proche de votre profil par ce qu’elle décrit",
        "Un poste en Data, comme votre profil",
        "Confirmé par une seconde lecture, plus attentive",
        "À l’endroit que vous cherchez",
    ]
    weak = explain(
        domain="Cyber",
        content=0.1,
        semantic_available=False,
        domain_fit=0.1,
        matched=[],
        missing=[],
        rerank=0.01,
        located=False,
    )
    assert [r["tone"] for r in weak] == ["neutral", "negative", "negative", "negative"]


def test_a_client_can_recompute_scores_from_the_breakdown(pipeline, sample_cv):
    """The interface re-weights the ranking itself: the formula and the data must agree."""
    plain = pipeline.analyze(sample_cv("software"), top_k=40)
    asked = pipeline.analyze(sample_cv("software"), top_k=40, request="backend Python")
    w = plain.weights
    assert len(plain.matches) == 40 and w["request"] > 0
    for match in plain.matches + asked.matches:
        b = match.breakdown
        has_semantic = b["semantic"] is not None
        w_text = w["text"] if has_semantic else w["text"] + w["semantic"]
        w_semantic = w["semantic"] if has_semantic else 0.0
        coverage = b["skills"] if b["skills"] is not None else w["assumed_coverage"]
        w_request = w["request"] if b["request"] is not None else 0.0
        total = w_text + w_semantic + w["skills"] + w["domain"] + w_request
        base = (
            w_text * b["text"]
            + w_semantic * (b["semantic"] or 0)
            + w["skills"] * coverage
            + w["domain"] * b["domain"]
            + w_request * (b["request"] or 0)
        ) / total
        if b["rerank"] is not None:
            base = (1 - w["rerank"]) * base + w["rerank"] * b["rerank"]
        assert match.score == pytest.approx(base, abs=2e-3)


def test_offers_carry_their_own_field(pipeline, sample_cv):
    matches = pipeline.analyze(sample_cv("data"), top_k=60).matches
    assert {m.offer_domain for m in matches} <= {"Data", "Cyber", "Software", "Other"}
    assert matches[0].offer_domain == "Data"


def test_offers_and_candidate_share_a_map(pipeline, sample_cv):
    analysis = pipeline.analyze(sample_cv("data"), top_k=40)
    assert all(-1.26 <= m.x <= 1.26 and -1.26 <= m.y <= 1.26 for m in analysis.matches)
    assert len({(round(m.x, 1), round(m.y, 1)) for m in analysis.matches}) > 8  # spread out
    assert -1.26 <= analysis.origin["x"] <= 1.26 and -1.26 <= analysis.origin["y"] <= 1.26


def test_hard_filters_keep_an_offer_out_whatever_its_score(pipeline):
    skills = pipeline.skills.extract(DATA_CV)
    everything = pipeline.index.rank(DATA_CV, skills, "Data", top_k=100)
    assert pipeline.index.last_excluded == {}

    abroad = Filters(countries=frozenset({"DE"}))
    assert pipeline.index.rank(DATA_CV, skills, "Data", top_k=100, filters=abroad) == []
    assert pipeline.index.last_excluded == {"country": len(pipeline.index)}

    paris = Filters(countries=frozenset({"FR"}), place="Paris", strict_place=True)
    near = pipeline.index.rank(DATA_CV, skills, "Data", top_k=100, location="Paris", filters=paris)
    assert near and len(near) < len(everything)
    assert all(in_area(m.location, "Paris") for m in near)
    assert pipeline.index.last_excluded["place"] == len(pipeline.index) - len(near)
    # Filtering removes offers; it does not re-order the ones that stay.
    kept = {m.id for m in near}
    boosted = pipeline.index.rank(DATA_CV, skills, "Data", top_k=100, location="Paris")
    assert [m.id for m in boosted if m.id in kept] == [m.id for m in near]


def test_analysis_reports_what_was_left_out_and_quotes_the_cv(pipeline, sample_cv):
    analysis = pipeline.analyze(sample_cv("data"), top_k=100, contracts="apprenticeship")
    # The bundled catalogue holds internships only.
    assert analysis.matches == []
    assert analysis.excluded == {"contract": analysis.offers_total}
    assert analysis.offers_ranked == 0

    analysis = pipeline.analyze(sample_cv("data"), top_k=100)
    assert analysis.offers_ranked == analysis.offers_total - sum(analysis.excluded.values())
    assert analysis.shortlist == {"threshold": 0.5, "size": 10}
    assert all(m.country == "FR" and m.contract == "internship" for m in analysis.matches)
    cv = sample_cv("data")
    quoted = [e for m in analysis.matches for e in m.evidence]
    assert quoted, "at least one offer is backed by a line of the CV"
    assert all(e["text"] in cv for e in quoted)  # quoted as written, never rephrased
    for match in analysis.matches:
        assert {e["skill"] for e in match.evidence} <= set(match.matched_skills)


def test_a_skill_that_follows_from_the_cv_counts_for_half_and_is_not_claimed(pipeline):
    from pathfinder.matching import InternshipIndex
    from pathfinder.pipeline import ranking_weights
    from pathfinder.skills import implied_skills

    assert implied_skills(["RAG", "Python"]) == {
        "LLMs": "RAG",
        "NLP": "RAG",
        "Embeddings": "RAG",
        "Semantic Search": "RAG",
        "Deep Learning": "RAG",
        "Machine Learning": "RAG",
    }
    assert "Python" not in implied_skills(["Pandas", "Python"])  # already stated

    offers = [
        {
            "id": "a",
            "title": "Stage IA générative",
            "description": "Assistant interne.",
            "required_skills": ["LLMs", "Python", "Kubernetes"],
        },
        {
            "id": "b",
            "title": "Stage data",
            "description": "Tableaux de bord.",
            "required_skills": ["SQL"],
        },
        {
            "id": "c",
            "title": "Stage web",
            "description": "Site vitrine.",
            "required_skills": ["PHP"],
        },
    ]
    index = InternshipIndex(
        offers, pipeline.skills, pipeline.domains, ranking_weights(pipeline.settings)
    )
    cv = "Pipeline RAG en Python pour répondre aux tickets."
    match = next(m for m in index.rank(cv, ["RAG", "Python"], "Data", top_k=3) if m.id == "a")
    assert match.matched_skills == ["Python"]
    assert match.implied_skills == [{"skill": "LLMs", "source": "RAG"}]
    assert match.missing_skills == ["Kubernetes"]
    assert match.breakdown["skills"] == pytest.approx(1.5 / 3)
    assert any(
        "proche de ce que vous faites : LLMs (vous citez RAG)" in r["text"] for r in match.reasons
    )


def test_a_request_steers_the_ranking_without_replacing_the_cv(pipeline, sample_cv):
    from pathfinder.matching import request_terms

    assert request_terms(
        "trouve moi plutôt les offres liées à la computer vision, ou aux world models"
    ) == [
        "computer vision",
        "world models",
    ]
    plain = pipeline.analyze(sample_cv("data"), top_k=100)
    asked = pipeline.analyze(sample_cv("data"), top_k=100, request="plutôt du NLP")
    assert plain.request == "" and all(m.breakdown["request"] is None for m in plain.matches)
    assert asked.request == "plutôt du NLP" and asked.request_terms[0]["term"] == "nlp"
    assert asked.request_terms[0]["offers"] > 0
    assert all(0 <= m.breakdown["request"] <= 1 for m in asked.matches)

    def rank_of_nlp(analysis):
        return next(i for i, m in enumerate(analysis.matches) if "nlp" in m.title.lower())

    assert rank_of_nlp(asked) < rank_of_nlp(plain)  # an NLP offer moves up
    assert asked.matches[0].offer_domain == "Data"  # and the CV still decides the field
    assert any(r["text"] == "Proche de votre demande" for r in asked.matches[0].reasons)

    nothing = pipeline.analyze(sample_cv("data"), top_k=100, request="world models")
    assert nothing.request_terms == [{"term": "world models", "offers": 0}]
