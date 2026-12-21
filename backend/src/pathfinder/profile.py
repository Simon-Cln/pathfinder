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
_BULLET_RE = re.compile(r"^[\-–•·*▪◦]\s*")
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


def split_sections(text: str) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {"header": []}
    current = "header"
    for line in text.split("\n"):
        line = line.strip()
        if not line:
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


def extract_name(text: str) -> str:
    """Best-effort candidate name, looked for in the first lines of the CV."""
    lines = [line.strip() for line in text.split("\n") if line.strip()][:5]
    for line in lines:
        line = re.split(r"[|\[(@\d+]", line, maxsplit=1)[0]
        line = re.sub(r"\s+[-–—]\s+.*$", "", line).strip(" ,;:-–—")
        if not line or _NOT_A_NAME_RE.match(fold(line)):
            continue
        words = line.split()
        if 2 <= len(words) <= 4 and all(_NAME_WORD_RE.match(w) for w in words):
            return " ".join(words)
    return ""


def _entries(lines: list[str], *, header_needs_year: bool) -> list[Entry]:
    """Group section lines into entries: a header line followed by its detail lines."""
    has_bullets = any(_BULLET_RE.match(line) for line in lines)
    has_years = any(_YEAR_RE.search(line) for line in lines)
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


def _education(lines: list[str]) -> str:
    for line in lines:
        if _DEGREE_RE.search(fold(line)):
            return re.sub(r"\s*\(?(?:19|20)\d{2}\s*[-–/]\s*(?:19|20)\d{2}\)?", "", line).strip(
                " -–,"
            )
    return lines[0] if lines else ""


def build_profile(text: str, skills: list[str]) -> Profile:
    sections = split_sections(text)
    experiences = _entries(sections.get("experience", []), header_needs_year=True)
    projects = _entries(sections.get("projects", []), header_needs_year=False)
    checklist = [
        {"key": "email", "label": "Email address", "done": bool(_EMAIL_RE.search(text))},
        {"key": "phone", "label": "Phone number", "done": bool(_PHONE_RE.search(text))},
        {"key": "link", "label": "LinkedIn or GitHub link", "done": bool(_LINK_RE.search(text))},
        {"key": "education", "label": "Education", "done": bool(sections.get("education"))},
        {"key": "experience", "label": "Professional experience", "done": bool(experiences)},
        {"key": "skills", "label": "Skills (5 or more)", "done": len(skills) >= 5},
        {"key": "projects", "label": "Projects", "done": bool(projects)},
        {"key": "languages", "label": "Languages", "done": bool(sections.get("languages"))},
    ]
    done = sum(item["done"] for item in checklist)
    return Profile(
        name=extract_name(text),
        education=_education(sections.get("education", [])),
        skills=skills,
        experiences=experiences[:6],
        projects=projects[:6],
        sections=[name for name in SECTION_HEADINGS if sections.get(name)],
        checklist=checklist,
        completeness=round(100 * done / len(checklist)),
    )
