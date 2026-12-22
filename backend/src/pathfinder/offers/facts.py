"""Facts read from an offer that decide whether it is shown at all: where, what contract, what language.

These are rules on the offer's own words, not a model: a filter has to be predictable.
"""

import re
from dataclasses import dataclass
from datetime import date

from pathfinder.text import fold

INTERNSHIP = "internship"
APPRENTICESHIP = "apprenticeship"
STUDENT_JOB = "student_job"
VIE = "vie"
PERMANENT = "permanent"
FIXED_TERM = "fixed_term"
THESIS = "thesis"
FREELANCE = "freelance"
OTHER = "other"

_APPRENTICESHIP_RE = re.compile(
    r"\balternan\w*|\bapprenti\w*|\bcontrat pro\b|\bprofessionnalisation\b|\bwork[- ]study\b"
)
_INTERNSHIP_RE = re.compile(
    r"\bstages?\b|\bstagiaires?\b|\bintern(ship)?s?\b|\bpraktik\w*|\btrainee\b|\bpfe\b"
    r"|\bfin d'etudes\b"
)
_VIE_RE = re.compile(r"\bv\.?i\.?e\b|volontariat international")
_THESIS_RE = re.compile(r"\bcifre\b|\bthese\b|\bphd\b|\bdoctorat\b|\bdoctorant\w*")
_FREELANCE_RE = re.compile(r"\bfreelance\b|\bindependant\w*|\bportage salarial\b")
_PERMANENT_RE = re.compile(r"\bcdi\b|\bpermanent\b|duree indeterminee")
_FIXED_TERM_RE = re.compile(
    r"\bcdd\b|fixed[- ]term|\btemporary\b|\binterim\b|\bcontract\b|duree determinee"
)
_STUDENT_JOB_RE = re.compile(r"\bwerkstudent\w*|\bworking student\b|\bjob etudiant\b")

_REMOTE_RE = re.compile(r"\bremote\b|\bteletravail\b|\bfull remote\b|\bdistanciel\b")

# Ile-de-France: the region, its departments (as France Travail writes them: "92 - Nanterre")
# and the towns where most offices are.
_IDF_NAMES = (
    "paris",
    "ile-de-france",
    "ile de france",
    "hauts-de-seine",
    "seine-saint-denis",
    "val-de-marne",
    "val-d'oise",
    "yvelines",
    "essonne",
    "seine-et-marne",
    "la defense",
    "nanterre",
    "boulogne-billancourt",
    "courbevoie",
    "puteaux",
    "levallois",
    "neuilly",
    "issy-les-moulineaux",
    "montrouge",
    "saint-denis",
    "saint-ouen",
    "montreuil",
    "pantin",
    "clichy",
    "velizy",
    "massy",
    "palaiseau",
    "saclay",
    "versailles",
    "guyancourt",
    "rueil-malmaison",
    "ivry-sur-seine",
    "creteil",
    "cergy",
    "villejuif",
    "malakoff",
    "chatillon",
    "suresnes",
    "bagneux",
    "noisy-le-grand",
)
_IDF_DEPARTMENT_RE = re.compile(r"^(75|77|78|91|92|93|94|95)\b")
_IDF_ALIASES = {"paris", "ile-de-france", "ile de france", "idf", "region parisienne"}

_FRANCE_NAMES = (
    "france",
    *_IDF_NAMES,
    "lyon",
    "villeurbanne",
    "marseille",
    "aix-en-provence",
    "toulouse",
    "blagnac",
    "bordeaux",
    "merignac",
    "pessac",
    "lille",
    "villeneuve-d'ascq",
    "roubaix",
    "nantes",
    "saint-herblain",
    "rennes",
    "cesson-sevigne",
    "strasbourg",
    "montpellier",
    "nice",
    "sophia antipolis",
    "sophia-antipolis",
    "valbonne",
    "grenoble",
    "meylan",
    "rouen",
    "toulon",
    "reims",
    "dijon",
    "angers",
    "le mans",
    "brest",
    "clermont-ferrand",
    "tours",
    "orleans",
    "nancy",
    "metz",
    "caen",
    "le havre",
    "amiens",
    "limoges",
    "poitiers",
    "besancon",
    "mulhouse",
    "annecy",
    "chambery",
    "saint-etienne",
    "pau",
    "bayonne",
    "la rochelle",
    "niort",
    "lannion",
    "vannes",
    "lorient",
    "valence",
    "avignon",
    "nimes",
    "perpignan",
    "compiegne",
    "belfort",
    "troyes",
    "auvergne-rhone-alpes",
    "occitanie",
    "nouvelle-aquitaine",
    "bretagne",
    "normandie",
    "hauts-de-france",
    "grand est",
    "pays de la loire",
    "provence-alpes-cote d'azur",
    "bourgogne-franche-comte",
    "centre-val de loire",
)
# France Travail writes "<department> - <TOWN>".
_FRENCH_DEPARTMENT_RE = re.compile(r"^\d{2,3}[ab]? - ")

_OTHER_COUNTRIES: dict[str, tuple[str, ...]] = {
    "DE": (
        "germany",
        "deutschland",
        "allemagne",
        "berlin",
        "munich",
        "munchen",
        "hamburg",
        "cologne",
        "koln",
        "frankfurt",
        "stuttgart",
        "dusseldorf",
        "leipzig",
        "dresden",
        "nuremberg",
        "nurnberg",
        "hannover",
        "bremen",
        "essen",
        "dortmund",
        "bonn",
        "karlsruhe",
        "mannheim",
        "heidelberg",
        "potsdam",
        "aachen",
    ),
    "GB": ("united kingdom", "london", "manchester", "edinburgh", "cambridge", "england"),
    "ES": ("spain", "espana", "madrid", "barcelona", "valencia"),
    "NL": ("netherlands", "amsterdam", "rotterdam", "utrecht", "eindhoven"),
    "BE": ("belgium", "belgique", "brussels", "bruxelles", "antwerp", "ghent"),
    "CH": ("switzerland", "suisse", "zurich", "geneva", "geneve", "lausanne"),
    "IE": ("ireland", "dublin"),
    "US": ("united states", "usa", "new york", "san francisco", "boston", "seattle", "austin"),
}

# Experience an offer asks for. Words first ("senior", "confirmé"), then a number of years.
_SENIOR_RE = re.compile(
    r"\bsenior\b|\bsr\b|\blead\b|\bprincipal\b|\bstaff\b|\bexpert\w*|\bconfirme\w*|"
    r"\bexperimente\w*|\bhead of\b|\bdirecteur\b|\bdirectrice\b|\bmanager\b|\barchitecte?\b|\bresponsable\b"
)
_JUNIOR_RE = re.compile(
    r"\bjunior\b|\bdebutant\w*|jeune diplome|\bgraduate\b|entry[- ]level|premiere experience"
)
_YEARS_RE = re.compile(
    r"(\d{1,2})\s*(?:\+|ans? et plus|a \d{1,2})?\s*(?:ans|annees|years?|yrs)\s*"
    r"(?:minimum\s*)?(?:d'|de |of )?\s*(?:experience|exp\b)"
    r"|(?:experience|exp)\w*\s*(?:de|d'au moins|minimum de|of|:)?\s*(\d{1,2})\s*(?:\+|a \d{1,2})?\s*(?:ans|annees|years?)"
)
# Years of experience a level word stands for when the offer gives no number.
SENIOR_YEARS = 5


def years_required(title: str, description: str = "") -> int | None:
    """Years of experience an offer asks for, or ``None`` when it does not say.

    A number in the text wins ("3 ans d'expérience"); otherwise "senior", "lead" or "confirmé"
    in the title stand for five years and "junior" for none. The description is only read for
    numbers: "you will report to a senior engineer" says nothing about the candidate.
    """
    text = fold(f"{title} {description}").replace("’", "'")
    found = [int(a or b) for a, b in _YEARS_RE.findall(text)]
    found = [years for years in found if 0 < years <= 20]
    if found:
        return min(found)
    folded_title = fold(title or "")
    if _JUNIOR_RE.search(folded_title):
        return 0
    if _SENIOR_RE.search(folded_title):
        return SENIOR_YEARS
    return None


_GERMAN_MARKERS = frozenset(
    "und der die das mit fur wir sie ist bei oder zur zum eine einen deine dich uns nicht "
    "auch sowie du dein im werden".split()
)
_FRENCH_MARKERS = frozenset(
    "le la les des du et vous nous votre notre pour dans une au aux est sont sur avec".split()
)
_ENGLISH_MARKERS = frozenset(
    "the and you your our we are is of to for with will in on as that this".split()
)
_WORD_RE = re.compile(r"[a-z']+")


def _has(folded: str, names: tuple[str, ...]) -> bool:
    return any(re.search(rf"(?<![a-z]){re.escape(name)}(?![a-z])", folded) for name in names)


def country_of(location: str) -> str:
    """ISO code of the country a location names, or ``""`` when it cannot be told."""
    folded = fold(location or "").strip()
    if not folded:
        return ""
    if _FRENCH_DEPARTMENT_RE.match(folded) or _has(folded, _FRANCE_NAMES):
        return "FR"
    for code, names in _OTHER_COUNTRIES.items():
        if _has(folded, names):
            return code
    return ""


def contract_of(title: str, hint: str = "") -> str:
    """Kind of contract, from the title first, then from what the source says about the contract.

    The description is deliberately not read: "you will work with our interns" is not an internship.
    """
    for text in (fold(title or ""), fold(hint or "")):
        if _APPRENTICESHIP_RE.search(text):
            return APPRENTICESHIP
        if _STUDENT_JOB_RE.search(text):
            return STUDENT_JOB
        if _INTERNSHIP_RE.search(text):
            return INTERNSHIP
        if _VIE_RE.search(text):
            return VIE
        if _THESIS_RE.search(text):
            return THESIS
        if _FREELANCE_RE.search(text):
            return FREELANCE
        if _PERMANENT_RE.search(text):
            return PERMANENT
        if _FIXED_TERM_RE.search(text):
            return FIXED_TERM
    return OTHER


def is_remote(location: str, title: str = "") -> bool:
    return bool(_REMOTE_RE.search(fold(f"{location} {title}")))


def language_of(text: str) -> str:
    """``fr``, ``en`` or ``de``, from the function words of the first lines."""
    words = _WORD_RE.findall(fold(text[:1500]))
    counts = {
        "fr": sum(word in _FRENCH_MARKERS for word in words),
        "en": sum(word in _ENGLISH_MARKERS for word in words),
        "de": sum(word in _GERMAN_MARKERS for word in words),
    }
    best = max(counts, key=counts.get)
    return best if counts[best] else "en"


def in_area(location: str, place: str) -> bool:
    """Whether an offer's location falls in the place a candidate asked for.

    ``Paris`` and ``Île-de-France`` mean the whole region: an office in Nanterre is "in Paris"
    for someone looking there.
    """
    wanted = fold(place or "").strip()
    folded = fold(location or "").strip()
    if not wanted or not folded:
        return False
    if wanted in folded:
        return True
    if wanted in _IDF_ALIASES:
        return bool(_IDF_DEPARTMENT_RE.match(folded)) or _has(folded, _IDF_NAMES)
    return False


def age_days(posted_at: str, today: date | None = None) -> int | None:
    """Days since an offer was posted; ``None`` when the date is unknown."""
    try:
        posted = date.fromisoformat(posted_at[:10])
    except (ValueError, TypeError):
        return None
    return ((today or date.today()) - posted).days


@dataclass(frozen=True)
class Filters:
    """What an offer must satisfy to be ranked at all. An empty set means "no constraint"."""

    countries: frozenset[str] = frozenset()
    contracts: frozenset[str] = frozenset()
    languages: frozenset[str] = frozenset()
    max_age_days: int = 0
    place: str = ""
    strict_place: bool = False
    # Years of experience the candidate has; ``None``: unknown, nothing is filtered on it.
    experience_years: int | None = None

    # Order in which reasons are checked; an offer is counted under the first one it fails.
    REASONS = ("contract", "seniority", "country", "place", "language", "age")
    # An offer asking for up to this many years more than the candidate has is still shown.
    STRETCH_YEARS = 1

    def rejects(self, facts: dict, location: str, posted_at: str) -> str:
        """Name of the first constraint the offer fails, or ``""`` when it passes."""
        if self.contracts and facts["contract"] not in self.contracts:
            return "contract"
        asked = facts.get("years")
        if (
            self.experience_years is not None
            and asked is not None
            and asked > self.experience_years + self.STRETCH_YEARS
        ):
            return "seniority"
        if self.countries and facts["country"] not in self.countries:
            return "country"
        if self.strict_place and self.place and not in_area(location, self.place):
            return "place"
        if self.languages and facts["language"] not in self.languages:
            return "language"
        if self.max_age_days:
            age = age_days(posted_at)
            if age is not None and age > self.max_age_days:
                return "age"
        return ""


def parse_set(value: str | None) -> frozenset[str]:
    """``"FR, de"`` -> ``{"FR", "DE"}``-style set; ``any`` or an empty value mean no constraint."""
    items = {item.strip() for item in (value or "").split(",") if item.strip()}
    return (
        frozenset() if not items or "any" in {item.lower() for item in items} else frozenset(items)
    )
