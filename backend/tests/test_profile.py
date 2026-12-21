from pathfinder.profile import build_profile, extract_name, split_sections

CV = """Camille Petit
75 Rue Saint-Michel, 13006 Marseille - 06.12.34.56.78 - pro@yahoo.fr - https://github.com/candidat123

FORMATION
Master 2 Data & AI - EFREI Paris (2023-2025)
Licence Informatique - Université de Lyon (2020-2023)

EXPÉRIENCES PROFESSIONNELLES
Stage Data Analyst - Société Générale (2024)
- Création de tableaux de bord Power BI
- Automatisation de rapports en Python
Projet freelance - Data Mining (2022)
- Scraping et nettoyage de données web

OBJECTIFActuellement en Master 2, je recherche un stage de fin d'études.

PROJETS
Détection de fraude (Python, scikit-learn)
Pipeline Big Data (Kafka, Spark)

LANGUES
Anglais courant
"""


def test_sections_including_a_glued_heading():
    sections = split_sections(CV)
    assert set(sections) >= {
        "header",
        "education",
        "experience",
        "summary",
        "projects",
        "languages",
    }
    assert sections["summary"] == [
        "Actuellement en Master 2, je recherche un stage de fin d'études."
    ]


def test_profile_structure():
    profile = build_profile(CV, ["Python", "Power BI", "Spark", "Kafka", "scikit-learn"])
    assert profile.name == "Camille Petit"
    assert profile.education == "Master 2 Data & AI - EFREI Paris"
    assert [e.title for e in profile.experiences] == [
        "Stage Data Analyst - Société Générale (2024)",
        "Projet freelance - Data Mining (2022)",
    ]
    assert profile.experiences[0].details == [
        "Création de tableaux de bord Power BI",
        "Automatisation de rapports en Python",
    ]
    assert [p.title for p in profile.projects] == [
        "Détection de fraude (Python, scikit-learn)",
        "Pipeline Big Data (Kafka, Spark)",
    ]
    assert profile.completeness == 100
    assert all(item["done"] for item in profile.checklist)


def test_completeness_reflects_missing_parts():
    profile = build_profile(
        "Jean Dupont\n\nFORMATION\nMaster Informatique\n\nCOMPÉTENCES\nPython", ["Python"]
    )
    assert 0 < profile.completeness < 40
    missing = {item["key"] for item in profile.checklist if not item["done"]}
    assert {"email", "phone", "experience", "projects"} <= missing


def test_name_extraction():
    assert extract_name("Médéric ZHOU SUN +33 6 00 00 00 00 | a@b.fr") == "Médéric ZHOU SUN"
    assert (
        extract_name("Etudiant en Data & AI (M2 EFREI)\n\nSophie Martin[Adresse] - [Email]")
        == "Sophie Martin"
    )
    assert extract_name("curriculum vitae\nstage de fin d'études") == ""
