"""Heuristic structure extraction from CV text: name, sections, experiences, projects."""

import re
from dataclasses import dataclass, field

from pathfinder.text import fold

SECTION_HEADINGS: dict[str, tuple[str, ...]] = {
    "summary": (
        "objectif",
        "profil",
        "a propos",
        "resume",
        "summary",
        "profile",
        "about",
        "objective",
        "resume du parcours",
        "summary of career path",
    ),
    "education": (
        "formation",
        "formations",
        "education",
        "etudes",
        "diplomes",
        "parcours academique",
    ),
    "experience": (
        "experience",
        "experiences",
        "experiences professionnelles",
        "experience professionnelle",
        "professional experience",
        "work experience",
        "stages",
        "experiences significatives",
        "significant experiences",
        "parcours professionnel",
    ),
    "skills": (
        "competences",
        "competences techniques",
        "skills",
        "technical skills",
        "hard skills",
        "outils",
    ),
    "projects": (
        "projets",
        "projects",
        "projets academiques",
        "projets personnels",
        "realisations",
    ),
    "languages": ("langues", "languages"),
    "certifications": ("certifications", "certification", "certificats"),
    "contributions": ("contributions", "publications", "engagements"),
    "interests": ("centres d'interet", "interets", "hobbies", "interests", "loisirs"),
}
_HEADING_LOOKUP = {
    heading: section for section, names in SECTION_HEADINGS.items() for heading in names
}
# Longest first, so "experiences professionnelles" wins over "experiences".
_HEADINGS_BY_LENGTH = sorted(_HEADING_LOOKUP, key=len, reverse=True)

_EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_PHONE_RE = re.compile(r"(?:\+\d{1,3}[ .]?)?(?:\(?0?\d\)?[ .-]?){1,2}(?:\d{2}[ .-]?){3,4}\d{2}")
_LINK_RE = re.compile(r"(?:https?://|www\.|linkedin|github)", re.IGNORECASE)
_YEAR_RE = re.compile(r"(?:19|20)\d{2}")
_BULLET_RE = re.compile(r"^[\-–•·*▪◦●○■□►➢]\s*")
_DEGREE_RE = re.compile(
    r"master|bachelor|licence|ingenieur|engineer|msc|mba|bts|\bbut\b|\bdut\b|doctorat|phd|\bm[12]\b|bac\s*\+",
    re.I,
)
_NAME_WORD_RE = re.compile(r"^[A-ZÀ-Ý][A-Za-zÀ-ÿ'’-]+$")
_NOT_A_NAME_RE = re.compile(
    r"^(etudiant|etudiante|formation|master|stage|cv|curriculum|profil|about|summary|actuellement|"
    r"competences|skills|experience|education|contact|projets|projects|langues|objectif)",
    re.I,
)


@dataclass
class Entry:
    title: str
    details: list[str] = field(default_factory=list)


@dataclass
class Profile:
    name: str = ""
    headline: str = ""
    education: str = ""
    skills: list[str] = field(default_factory=list)
    experiences: list[Entry] = field(default_factory=list)
    projects: list[Entry] = field(default_factory=list)
    sections: list[str] = field(default_factory=list)
    checklist: list[dict] = field(default_factory=list)
    completeness: int = 0


def _heading(line: str) -> tuple[str, str] | None:
    """``(section, rest of line)`` when the line opens a section.

    Extraction sometimes glues a heading to its first sentence ("OBJECTIFActuellement en…"),
    so an upper-case heading directly followed by text is accepted too.
    """
    stripped = line.strip()
    folded = fold(stripped).rstrip(" :")
    if folded in _HEADING_LOOKUP and len(stripped) <= 40:
        return _HEADING_LOOKUP[folded], ""
    for heading in _HEADINGS_BY_LENGTH:
        prefix = stripped[: len(heading)]
        if fold(prefix) == heading and prefix.isupper():
            rest = stripped[len(heading) :]
            if rest[:1].isupper() and rest[1:2].islower():
                return _HEADING_LOOKUP[heading], rest
    return None


def split_sections(text: str, name: str = "") -> dict[str, list[str]]:
    """Lines of the CV by section. ``name``: the candidate's name, when it was found.

    In a two-column CV the text of the side column often comes out after the experiences: the
    line carrying the name then opens the header again, so the title and the summary that
    follow it are not read as the end of the last job.
    """
    sections: dict[str, list[str]] = {"header": []}
    current = "header"
    for line in text.split("\n"):
        line = line.strip()
        if not line:
            continue
        if name and line.startswith(name) and len(line) <= len(name) + 3:
            current = "header"
            sections[current].append(line)
            continue
        heading = _heading(line)
        if heading:
            current, rest = heading
            sections.setdefault(current, [])
            if rest:
                sections[current].append(rest)
        else:
            sections[current].append(line)
    return sections


_TITLE_RE = re.compile(
    r"consultant|developp|developer|engineer|ingenieur|etudiant|student|analyst|scientist|"
    r"stagiaire|alternant|architect|designer|chef de projet|product|manager|devops|"
    r"\bdata\b|\bia\b|\bai\b|cyber|securit|research|chercheu|doctorant|technicien|administrat"
)
_SELF_INTRODUCTION_RE = re.compile(
    r"(?:je m'appelle|je suis|my name is|i am|i'm)\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ'’-]+)", re.IGNORECASE
)


def _as_name(line: str) -> str:
    """The line as a person's name ("Camille Petit", "Simon CALARN"), or ``""``."""
    line = re.split(r"[|\[(@\d+]", line, maxsplit=1)[0]
    line = re.sub(r"\s+[-–—]\s+.*$", "", line).strip(" ,;:-–—")
    if not line or _NOT_A_NAME_RE.match(fold(line)):
        return ""
    words = line.split()
    if 2 <= len(words) <= 4 and all(_NAME_WORD_RE.match(w) for w in words):
        return " ".join(words)
    return ""


def extract_name(text: str) -> str:
    """Best-effort candidate name.

    A CV does not always open with the name: columns come out in any order, and a company in
    capitals looks like one. So, in order: the name the candidate gives when introducing
    themselves, a name-like line directly followed by a job title, then the first lines.
    """
    lines = [line.strip() for line in text.replace("’", "'").split("\n") if line.strip()]
    candidates = [(index, _as_name(line)) for index, line in enumerate(lines)]
    candidates = [(index, name) for index, name in candidates if name]

    introduced = _SELF_INTRODUCTION_RE.search(text.replace("’", "'"))
    if introduced:
        first = fold(introduced.group(1))
        for _, name in candidates:
            if first in fold(name).split():
                return name
    for index, name in candidates:
        following = lines[index + 1] if index + 1 < len(lines) else ""
        if len(following) <= 60 and _TITLE_RE.search(fold(following)) and not _as_name(following):
            return name
    for index, name in candidates:
        if index < 5:
            return name
    return ""


def extract_headline(text: str, name: str) -> str:
    """The job title a candidate writes under their name ("Consultant Data & IA")."""
    if not name:
        return ""
    lines = [line.strip() for line in text.split("\n") if line.strip()]
    for index, line in enumerate(lines[:-1]):
        if line.startswith(name):
            following = lines[index + 1]
            if len(following) <= 60 and _TITLE_RE.search(fold(following)):
                return following
            return ""
    return ""


def _entries(lines: list[str], *, header_needs_year: bool) -> list[Entry]:
    """Group section lines into entries: a header line followed by its detail lines."""
    has_bullets = any(_BULLET_RE.match(line) for line in lines)
    has_years = any(_YEAR_RE.search(line) for line in lines)
    if header_needs_year and has_years:
        # A header cut in two by the layout ("Company – Client –" / "Mission, March 2026"):
        # the undated first half belongs with the dated line that follows it.
        joined: list[str] = []
        for line in lines:
            previous = joined[-1] if joined else ""
            open_header = (
                previous
                and not _BULLET_RE.match(previous)
                and not _BULLET_RE.match(line)
                and _YEAR_RE.search(line)
            )
            # "Company – Client –" then "Mission, March 2026": the first half ends on a dash.
            unfinished = open_header and previous.rstrip().endswith(("–", "-", "—", ",", "/"))
            # "… April 2025" then "to Sept 2025": the end of a date range pushed to the next line.
            tail = open_header and len(line) <= 16 and bool(_YEAR_RE.search(previous))
            # "… / Computer Vision" then "industrielle, November 2025": a title wrapped mid-phrase.
            wrapped = open_header and line[:1].islower()
            if unfinished or tail or wrapped:
                joined[-1] = f"{previous.rstrip()} {line}"
            else:
                joined.append(line)
        lines = joined
    entries: list[Entry] = []
    for line in lines:
        bullet = bool(_BULLET_RE.match(line))
        text = _BULLET_RE.sub("", line).strip()
        if not text:
            continue
        if header_needs_year and has_years:
            is_header = bool(_YEAR_RE.search(line)) and not bullet
        elif has_bullets:
            is_header = not bullet
        else:
            is_header = True
        if is_header or not entries:
            entries.append(Entry(text))
        else:
            entries[-1].details.append(text)
    return entries


_SCHOOL_RE = re.compile(r"ecole|universit|institut|school|college|efrei|epita|insa|iut|faculte")
_DEGREE_PHRASE_RE = re.compile(
    r"\b(?:master|mastere|bachelor|licence|msc|mba|bts|but|dut|doctorat|phd|"
    r"diplome d'ingenieur|cycle ingenieur|engineering degree|master's degree)\b[^,.;\n]{3,90}"
)


def _education(lines: list[str], text: str = "") -> str:
    """The degree line of the education section, else a degree named anywhere in the CV.

    "Formations" sometimes lists short training courses: a line is only taken as the degree
    when it names one, never because it comes first.
    """
    for line in lines:
        if _DEGREE_RE.search(fold(line)) and not _BULLET_RE.match(line):
            return re.sub(r"\s*\(?(?:19|20)\d{2}\s*[-–/]\s*(?:19|20)\d{2}\)?", "", line).strip(
                " -–,"
            )
    # A degree mentioned in a sentence: "Diplômé du Master Data & IA de l'Efrei Paris, j'ai…"
    for line in text.replace("’", "'").split("\n"):
        folded = fold(line)
        match = _DEGREE_PHRASE_RE.search(folded)
        if match and _SCHOOL_RE.search(folded):
            return line[match.start() : match.end()].strip(" -–,")
    plain = [
        line for line in lines if not _BULLET_RE.match(line) and not line.startswith(("“", '"'))
    ]
    return plain[0] if plain else ""


def build_profile(text: str, skills: list[str]) -> Profile:
    name = extract_name(text)
    sections = split_sections(text, name)
    experiences = _entries(sections.get("experience", []), header_needs_year=True)
    projects = _entries(sections.get("projects", []), header_needs_year=False)
    checklist = [
        {"key": "email", "label": "Adresse e-mail", "done": bool(_EMAIL_RE.search(text))},
        {"key": "phone", "label": "Numéro de téléphone", "done": bool(_PHONE_RE.search(text))},
        {"key": "link", "label": "Lien LinkedIn ou GitHub", "done": bool(_LINK_RE.search(text))},
        {
            "key": "education",
            "label": "Formation",
            "done": bool(_education(sections.get("education", []), text)),
        },
        {"key": "experience", "label": "Expérience professionnelle", "done": bool(experiences)},
        {"key": "skills", "label": "Compétences (5 ou plus)", "done": len(skills) >= 5},
        {"key": "projects", "label": "Projets", "done": bool(projects)},
        {"key": "languages", "label": "Langues", "done": bool(sections.get("languages"))},
    ]
    done = sum(item["done"] for item in checklist)
    return Profile(
        name=name,
        headline=extract_headline(text, name),
        education=_education(sections.get("education", []), text),
        skills=skills,
        experiences=experiences[:6],
        projects=projects[:6],
        sections=[name for name in SECTION_HEADINGS if sections.get(name)],
        checklist=checklist,
        completeness=round(100 * done / len(checklist)),
    )
