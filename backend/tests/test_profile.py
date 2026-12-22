from pathfinder.profile import build_profile, extract_name, split_sections

CV = """Camille Petit
75 Rue Saint-Michel, 13006 Marseille - 06.12.34.56.78 - pro@yahoo.fr - https://github.com/candidat123

FORMATION
Master 2 Data & AI - ENSI Paris (2023-2025)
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
    assert profile.education == "Master 2 Data & AI - ENSI Paris"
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
        extract_name("Etudiant en Data & AI (M2 ENSI)\n\nSophie Martin[Adresse] - [Email]")
        == "Sophie Martin"
    )
    assert extract_name("curriculum vitae\nstage de fin d'études") == ""


# Two columns read one after the other: the experiences first, the name in the middle.
TWO_COLUMNS = """Expériences significatives
ACME Technology – Client du secteur mobilité –
Rétro-documentation SI, Mars 2026 – Aujourd'hui
●Développement d'un pipeline Python/RAG structuré par des agents spécialisés.
ACME Technology – Vision industrielle, Novembre 2025 – Février 2026
●Création d'une interface React pour expliquer le pipeline au client.
Camille PETIT
Consultante Data & IA
Je m'appelle Camille, consultante junior en Data et Intelligence Artificielle.
Diplômée du Master Data & IA de l'Université de Lyon, j'ai mené mes premiers projets chez ACME.
Résumé du parcours
Certifications
●
Deep Learning Specialization
Compétences
●
Python
●
SQL
Formations
●“Apprendre à concevoir des
services numériques responsables”
"""


def test_a_two_column_cv_is_read_by_what_lines_say_not_where_they_are():
    profile = build_profile(TWO_COLUMNS, ["Python", "SQL"])
    assert profile.name == "Camille PETIT"  # not the company in capitals on the first lines
    assert profile.headline == "Consultante Data & IA"
    # The degree is named in a sentence; "Formations" only lists a short course.
    assert profile.education == "Master Data & IA de l'Université de Lyon"
    assert [e.title for e in profile.experiences] == [
        "ACME Technology – Client du secteur mobilité – Rétro-documentation SI, Mars 2026 – Aujourd'hui",
        "ACME Technology – Vision industrielle, Novembre 2025 – Février 2026",
    ]
    # The name closes the experiences: the summary is not a detail of the last job.
    assert all("Je m'appelle" not in d for e in profile.experiences for d in e.details)
    assert next(i for i in profile.checklist if i["key"] == "education")["done"]


def test_name_falls_back_to_the_first_lines():
    assert extract_name("Camille Petit\n06 12 34 56 78\nFORMATION\nMaster 2") == "Camille Petit"
    assert (
        extract_name("ACME Technology – Client\nMission, 2026\nSans nom ici") == "ACME Technology"
    )
