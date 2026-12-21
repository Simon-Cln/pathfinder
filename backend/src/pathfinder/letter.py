"""Cover-letter template generation (French, like the offers).

The letter is assembled only from facts found in the CV and in the offer: a paragraph whose
source data is missing is left out rather than filled with an invented example.
"""

import re

from pathfinder.profile import Entry, Profile
from pathfinder.skills import SkillExtractor

NAME_PLACEHOLDER = "[Prénom NOM]"


def _enumerate(items: list[str]) -> str:
    if len(items) <= 1:
        return "".join(items)
    return f"{', '.join(items[:-1])} et {items[-1]}"


def _lower_first(text: str) -> str:
    if len(text) > 1 and text[0].isupper() and not text[1].isupper():
        return text[0].lower() + text[1:]
    return text


def _most_relevant(
    entries: list[Entry], wanted: set[str], skills: SkillExtractor
) -> tuple[Entry, list[str]] | None:
    """The entry that mentions the most skills required by the offer (first one on a tie)."""
    best: tuple[Entry, list[str]] | None = None
    for entry in entries:
        found = [
            s for s in skills.extract(" , ".join([entry.title, *entry.details])) if s in wanted
        ]
        if best is None or len(found) > len(best[1]):
            best = (entry, found)
    return best


def generate_cover_letter(
    profile: Profile,
    *,
    title: str,
    company: str,
    location: str = "",
    matched_skills: list[str] | None = None,
    missing_skills: list[str] | None = None,
    skills: SkillExtractor | None = None,
    name: str = "",
    email: str = "",
) -> str:
    matched = list(matched_skills or [])
    missing = list(missing_skills or [])
    extractor = skills or SkillExtractor()
    wanted = {extractor.canonical(s) for s in matched + missing}
    signature = name.strip() or profile.name or NAME_PLACEHOLDER
    # "Stage - Data Analyst" would read "le stage « Stage - Data Analyst »".
    title = re.sub(r"^stage\s*[-–—:]\s*", "", title.strip(), flags=re.IGNORECASE) or title
    company = company.strip() or "votre entreprise"

    header = [signature]
    if email.strip():
        header.append(email.strip())
    header.append("")
    header.append(f"Objet : candidature au stage « {title} »")

    study = f"Actuellement en {profile.education}, je" if profile.education else "Je"
    place = f" à {location.split(',')[0].strip()}" if location.strip() else ""
    paragraphs = [
        "Madame, Monsieur,",
        f"{study} vous adresse ma candidature pour le stage « {title} » proposé par {company}{place}.",
    ]

    if matched:
        sentence = (
            f"Votre offre met en avant {_enumerate(matched[:5])} : ce sont des compétences que "
            "j'ai mobilisées au cours de ma formation et de mes projets."
        )
        others = [s for s in profile.skills if extractor.canonical(s) not in wanted][:4]
        if others:
            sentence += f" Je m'appuie également sur {_enumerate(others)}."
        paragraphs.append(sentence)
    elif profile.skills:
        paragraphs.append(
            f"Mes compétences en {_enumerate(profile.skills[:5])} constituent une base solide "
            "pour contribuer à vos projets."
        )

    experience = _most_relevant(profile.experiences, wanted, extractor)
    if experience:
        entry, found = experience
        sentence = f"Mon expérience « {entry.title} » m'a permis de gagner en autonomie sur des missions concrètes"
        if entry.details:
            sentence += f", notamment : {_lower_first(entry.details[0].rstrip('. '))}"
        sentence += "."
        if found:
            sentence += f" J'y ai pratiqué {_enumerate(found[:4])}."
        paragraphs.append(sentence)

    project = _most_relevant(profile.projects, wanted, extractor)
    if project:
        entry, found = project
        sentence = f"J'ai par ailleurs mené le projet « {entry.title.rstrip('. ')} »"
        if found:
            sentence += f", qui m'a permis de pratiquer {_enumerate(found[:4])}"
        paragraphs.append(sentence + ".")

    if missing:
        topic = "ce sujet" if len(missing[:2]) == 1 else "ces sujets"
        paragraphs.append(
            f"Votre annonce mentionne aussi {_enumerate(missing[:2])} : je suis motivé(e) à "
            f"approfondir {topic} à vos côtés."
        )

    paragraphs.append(
        f"Je serais ravi(e) d'échanger avec vous lors d'un entretien afin de vous présenter plus "
        f"en détail ma motivation à rejoindre {company}."
    )
    paragraphs.append(
        "Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées."
    )
    paragraphs.append(signature)
    return "\n".join(header) + "\n\n" + "\n\n".join(paragraphs)
