import pytest

from pathfinder.skills import SkillExtractor
from pathfinder.text import fold, tokenize


@pytest.fixture(scope="module")
def skills():
    return SkillExtractor(["Financial Data Analysis", "Rigueur"])


def test_fold_and_tokenize():
    assert fold("Sécurité des Réseaux") == "securite des reseaux"
    assert tokenize("Développement en C++ et Node.js pour l'équipe") == [
        "developpement",
        "c++",
        "node.js",
        "equipe",
    ]


def test_languages_in_a_list(skills):
    assert skills.extract("Langages : Python, R, SQL, C, C++ et JavaScript") == [
        "Python",
        "R",
        "SQL",
        "C",
        "C++",
        "JavaScript",
    ]


@pytest.mark.parametrize(
    "text",
    [
        "J'ai travaillé en R&D pendant deux ans",
        "Niveau C1 en anglais",
        "j'ai aimé ce stage",  # "ai" is not the AI skill
        "Reste à définir",
    ],
)
def test_no_false_positive_on_short_names(skills, text):
    found = skills.extract(text)
    assert "R" not in found and "C" not in found and "AI" not in found


def test_substrings_are_not_skills(skills):
    assert skills.extract("Développeur JavaScript et PostgreSQL") == ["JavaScript", "PostgreSQL"]


def test_french_and_english_aliases(skills):
    text = "Apprentissage automatique, tests d'intrusion, sécurité informatique et visualisation de données"
    assert skills.extract(text) == [
        "Machine Learning",
        "Pentest",
        "Cybersecurity",
        "Data Visualization",
    ]


def test_acronyms_are_case_sensitive(skills):
    assert skills.extract("Projets IA et BI") == ["AI", "Business Intelligence"]
    assert skills.extract("Tableaux de bord Power BI") == ["Power BI"]


def test_plural_and_canonical_names(skills):
    assert skills.extract("Conception d'APIs et de LLMs") == ["API Development", "LLMs"]
    assert skills.canonical("sklearn") == "scikit-learn"
    assert skills.canonical("Statistical Analysis") == "Statistics"


def test_skills_from_the_offer_catalogue_are_recognised(skills):
    assert skills.canonical("financial data analysis") == "Financial Data Analysis"
    assert "Rigueur" in skills.extract("Qualités : rigueur et autonomie")


def test_language_detection():
    from pathfinder.text import detect_language

    assert (
        detect_language("Nous recherchons un stagiaire pour notre équipe de développement") == "fr"
    )
    assert detect_language("We are looking for an intern to join our engineering team") == "en"
    assert detect_language("Wir suchen einen Werkstudenten für unser Team") == "en"


def test_modern_ai_terms_and_the_esco_vocabulary(settings):
    from pathfinder.pipeline import build_skill_extractor

    extractor = build_skill_extractor(settings, [])
    found = extractor.extract(
        "Pipeline Python/RAG/MCP avec des agents spécialisés, embeddings, Vision Transformers, "
        "CNN, données synthétiques. Usine qui code selon le DDD et l'architecture hexagonale. "
        "Déploiement avec Ansible et Jenkins, base PostgreSQL."
    )
    assert {
        "RAG",
        "MCP",
        "AI Agents",
        "Embeddings",
        "Transformers",
        "CNN",
        "Synthetic Data",
    } <= set(found)
    assert {"Domain-Driven Design", "Hexagonal Architecture"} <= set(found)
    # From the ESCO digital collection; Jenkins was already known, as a way of doing CI/CD.
    assert {"Ansible", "PostgreSQL", "CI/CD"} <= set(found)
    # One-word ESCO labels that are everyday words are not skills.
    plain = extractor.extract(
        "Open source contributor. A blank canvas and a pinch of salt. We rage on."
    )
    assert not {"Source", "Canvas", "Salt", "RAGE", "RAG"} & set(plain)
