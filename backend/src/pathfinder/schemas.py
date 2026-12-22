"""Public API contract (mirrored by ``frontend/src/lib/types.ts``)."""

from pydantic import BaseModel, Field


class DomainPrediction(BaseModel):
    domain: str
    confidence: float
    scores: dict[str, float]
    models: dict[str, dict[str, float]] = {}


class Entry(BaseModel):
    title: str = Field(max_length=300)
    details: list[str] = []


class ChecklistItem(BaseModel):
    key: str
    label: str
    done: bool


class Profile(BaseModel):
    name: str = ""
    headline: str = Field(default="", description="Job title written under the name")
    education: str = ""
    skills: list[str] = []
    experiences: list[Entry] = []
    projects: list[Entry] = []
    sections: list[str] = []
    checklist: list[ChecklistItem] = []
    completeness: int = 0


class Breakdown(BaseModel):
    text: float
    semantic: float | None = Field(default=None, description="None when the embedding model is off")
    skills: float | None = Field(default=None, description="None when the offer names no skill")
    domain: float
    rerank: float | None = Field(default=None, description="Cross-encoder relevance, if it ran")
    request: float | None = Field(
        default=None,
        description="Closeness to what the candidate asked for; None without a request",
    )


class Reason(BaseModel):
    tone: str = Field(description="positive, negative or neutral")
    text: str


class Evidence(BaseModel):
    skill: str
    text: str


class ImpliedSkill(BaseModel):
    skill: str
    source: str = Field(description="The skill stated in the CV that leads to it")


class Match(BaseModel):
    id: str
    title: str
    company: str
    location: str
    duration: str
    description: str
    required_skills: list[str]
    source: str
    experience_level: str
    url: str = ""
    posted_at: str = ""
    score: float = Field(ge=0, le=1, description="Overall relevance, 0 to 1")
    breakdown: Breakdown
    matched_skills: list[str]
    missing_skills: list[str]
    implied_skills: list[ImpliedSkill] = Field(
        default=[],
        description="Asked for, not stated in the CV, but one step from a skill it states; "
        "each counts for half in the skill coverage",
    )
    skills_inferred: bool = Field(
        default=False,
        description="True when the offer listed no skills and they were read from its text",
    )
    location_match: bool
    reasons: list[Reason] = []
    x: float = Field(
        default=0.0,
        description="Position on the map, about -1.25 to 1.25: similar offers are close",
    )
    y: float = 0.0
    offer_domain: str = ""
    country: str = Field(default="", description="ISO code, empty when the location does not say")
    contract: str = Field(
        default="", description="internship, apprenticeship, student_job or other"
    )
    remote: bool = False
    language: str = Field(default="", description="Language the offer is written in: fr, en, de")
    years: int | None = Field(
        default=None, description="Years of experience the offer asks for, when it says"
    )
    evidence: list[Evidence] = Field(
        default=[], description="Lines of the CV that show a skill the offer asks for"
    )


class RankingWeights(BaseModel):
    """Everything a client needs to recompute a score from a match's breakdown."""

    text: float
    semantic: float
    skills: float
    domain: float
    rerank: float
    location_bonus: float
    request: float = Field(default=0.0, description="Weight of the candidate's own request")
    assumed_coverage: float = Field(
        description="Skill coverage credited to an offer that names no skill"
    )


class Point(BaseModel):
    x: float
    y: float


class Shortlist(BaseModel):
    """Which offers are worth applying to: at least ``threshold``, at most ``size`` of them."""

    threshold: float
    size: int


class RequestTerm(BaseModel):
    term: str
    offers: int


class AnalyzeResponse(BaseModel):
    file_name: str
    domain: DomainPrediction
    profile: Profile
    matches: list[Match]
    message: str
    cv_text: str
    processing_ms: int
    offers_ranked: int = Field(
        description="Offers that passed the filters and were scored (0 for a non-technical profile)"
    )
    weights: RankingWeights
    origin: Point = Field(description="Where the candidate stands on the map of offers")
    offers_total: int = Field(default=0, description="Offers in the catalogue, before filtering")
    excluded: dict[str, int] = Field(
        default={},
        description="Offers left out, by the first constraint they fail: contract, seniority, "
        "country, place, language, age",
    )
    shortlist: Shortlist
    request: str = Field(default="", description="What the candidate asked for, as it was used")
    request_terms: list[RequestTerm] = Field(
        default=[], description="The things the request names, and how many offers name each"
    )


class CoverLetterRequest(BaseModel):
    profile: Profile
    title: str = Field(min_length=1, max_length=300)
    company: str = Field(default="", max_length=200)
    location: str = Field(default="", max_length=200)
    matched_skills: list[str] = Field(default=[], max_length=50)
    missing_skills: list[str] = Field(default=[], max_length=50)
    name: str = Field(default="", max_length=120)
    email: str = Field(default="", max_length=200)


class CoverLetterResponse(BaseModel):
    letter: str


class OffersStatus(BaseModel):
    count: int
    live: bool = Field(description="False when the bundled demo catalogue is served")
    updated_at: str
    sources: dict[str, int]
    errors: dict[str, str] = {}


class Health(BaseModel):
    status: str
    internships: int
    transformer_loaded: bool
    semantic_loaded: bool
    reranker_loaded: bool
    offers: OffersStatus


class SampleCV(BaseModel):
    id: str
    label: str
    text: str


class OfferSummary(BaseModel):
    id: str
    title: str
    company: str
    location: str
    source: str
    url: str
    posted_at: str
