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
    education: str = ""
    skills: list[str] = []
    experiences: list[Entry] = []
    projects: list[Entry] = []
    sections: list[str] = []
    checklist: list[ChecklistItem] = []
    completeness: int = 0


class Breakdown(BaseModel):
    text: float
    skills: float
    domain: float


class Match(BaseModel):
    id: int
    title: str
    company: str
    location: str
    duration: str
    description: str
    required_skills: list[str]
    source: str
    experience_level: str
    score: float = Field(ge=0, le=1, description="Overall relevance, 0 to 1")
    breakdown: Breakdown
    matched_skills: list[str]
    missing_skills: list[str]
    location_match: bool


class AnalyzeResponse(BaseModel):
    file_name: str
    domain: DomainPrediction
    profile: Profile
    matches: list[Match]
    message: str
    cv_text: str
    processing_ms: int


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


class Health(BaseModel):
    status: str
    internships: int
    transformer_loaded: bool


class SampleCV(BaseModel):
    id: str
    label: str
    text: str
