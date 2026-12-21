from pathfinder.letter import NAME_PLACEHOLDER, generate_cover_letter
from pathfinder.profile import Entry, Profile

OFFER = {"title": "Data Analyst", "company": "VINCI", "location": "Nanterre, France"}


def full_profile() -> Profile:
    return Profile(
        name="Camille Petit",
        education="Master 2 Data & AI - EFREI Paris",
        skills=["Python", "SQL", "Docker", "Git"],
        experiences=[
            Entry("Stage développeur web - Acme (2023)", ["Développement d'une API en Node.js"]),
            Entry(
                "Stage Data Analyst - BNP (2024)", ["Automatisation de rapports en Python et SQL"]
            ),
        ],
        projects=[Entry("Détection de fraude (Python, scikit-learn)")],
    )


def test_letter_uses_cv_and_offer_facts():
    letter = generate_cover_letter(
        full_profile(), **OFFER, matched_skills=["Python", "SQL"], missing_skills=["Power BI"]
    )
    assert "candidature au stage « Data Analyst »" in letter
    assert "proposé par VINCI à Nanterre" in letter
    assert "Actuellement en Master 2 Data & AI - EFREI Paris" in letter
    assert "Python et SQL" in letter
    # The experience that mentions the required skills is the one quoted.
    assert "Stage Data Analyst - BNP (2024)" in letter and "Acme" not in letter
    assert "Power BI" in letter
    assert letter.rstrip().endswith("Camille Petit")


def test_nothing_is_invented_for_an_empty_profile():
    letter = generate_cover_letter(Profile(), **OFFER)
    assert "expérience" not in letter and "projet" not in letter and "compétences" not in letter
    assert letter.startswith(NAME_PLACEHOLDER) and letter.rstrip().endswith(NAME_PLACEHOLDER)
    assert "Je vous adresse ma candidature" in letter


def test_name_and_email_overrides():
    letter = generate_cover_letter(
        full_profile(), **OFFER, name="C. Petit", email="c.petit@example.org"
    )
    assert letter.startswith("C. Petit\nc.petit@example.org\n")
    assert letter.rstrip().endswith("C. Petit")


def test_stage_prefix_is_not_repeated():
    letter = generate_cover_letter(Profile(), title="Stage - Data Analyst", company="VINCI")
    assert "le stage « Data Analyst »" in letter
