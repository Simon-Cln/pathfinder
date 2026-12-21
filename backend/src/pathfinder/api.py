"""HTTP API. Run with ``uv run pathfinder-api`` (or ``uvicorn pathfinder.api:app``)."""

import logging
from contextlib import asynccontextmanager
from dataclasses import asdict

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from pathfinder import profile as profile_module
from pathfinder.config import get_settings
from pathfinder.extraction import ExtractionError, extract_text
from pathfinder.letter import generate_cover_letter
from pathfinder.pipeline import Pipeline
from pathfinder.schemas import (
    AnalyzeResponse,
    CoverLetterRequest,
    CoverLetterResponse,
    Health,
    SampleCV,
)

logger = logging.getLogger("pathfinder")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    app.state.pipeline = Pipeline(get_settings())
    logger.info(
        "Ready: %d internships indexed, transformer %s",
        len(app.state.pipeline.index),
        "loaded" if app.state.pipeline.domains.neural else "absent (lexical classifier only)",
    )
    yield


app = FastAPI(title="PathFinder API", version="0.2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def _pipeline(request: Request) -> Pipeline:
    return request.app.state.pipeline


@app.get("/health", response_model=Health)
def health(request: Request) -> Health:
    pipeline = _pipeline(request)
    return Health(
        status="ok",
        internships=len(pipeline.index),
        transformer_loaded=pipeline.domains.neural is not None,
    )


# Synthetic CVs shipped with the project, so the app can be tried without a file at hand.
SAMPLE_CVS = {
    "data": "Data & AI student",
    "cyber": "Cybersecurity student",
    "software": "Software engineering student",
    "commercial": "Business student",
}


@app.get("/api/v1/samples", response_model=list[SampleCV])
def samples() -> list[SampleCV]:
    folder = get_settings().data_dir / "samples"
    return [
        SampleCV(id=name, label=label, text=(folder / f"{name}.txt").read_text(encoding="utf-8"))
        for name, label in SAMPLE_CVS.items()
        if (folder / f"{name}.txt").exists()
    ]


@app.post("/api/v1/analyze", response_model=AnalyzeResponse)
def analyze(
    request: Request,
    file: UploadFile | None = File(default=None, description="CV as PDF, DOCX or TXT"),
    text: str | None = Form(default=None, description="CV pasted as plain text"),
    location: str | None = Form(default=None, max_length=120),
    top_k: int = Form(default=5, ge=1, le=20),
) -> AnalyzeResponse:
    settings = get_settings()
    if file is not None:
        data = file.file.read(settings.max_upload_bytes + 1)
        if len(data) > settings.max_upload_bytes:
            limit = settings.max_upload_bytes // (1024 * 1024)
            raise HTTPException(413, f"File too large: the limit is {limit} MB.")
        try:
            raw_text = extract_text(data)
        except ExtractionError as exc:
            raise HTTPException(exc.status, str(exc)) from exc
        file_name = file.filename or "CV"
    elif text and text.strip():
        if len(text.encode()) > settings.max_upload_bytes:
            raise HTTPException(413, "Text too large.")
        raw_text, file_name = text, "Pasted text"
    else:
        raise HTTPException(400, "Send a CV file (`file`) or its text (`text`).")

    # CV content is personal data: only sizes are logged, and nothing is written to disk.
    analysis = _pipeline(request).analyze(raw_text, top_k=top_k, location=location)
    logger.info(
        "analysis: %d chars, domain=%s, %d matches, %d ms",
        len(analysis.cv_text),
        analysis.domain.domain,
        len(analysis.matches),
        analysis.processing_ms,
    )
    return AnalyzeResponse(file_name=file_name, **asdict(analysis))


@app.post("/api/v1/cover-letter", response_model=CoverLetterResponse)
def cover_letter(request: Request, body: CoverLetterRequest) -> CoverLetterResponse:
    profile = profile_module.Profile(
        name=body.profile.name,
        education=body.profile.education,
        skills=body.profile.skills,
        experiences=[profile_module.Entry(e.title, e.details) for e in body.profile.experiences],
        projects=[profile_module.Entry(p.title, p.details) for p in body.profile.projects],
    )
    letter = generate_cover_letter(
        profile,
        title=body.title,
        company=body.company,
        location=body.location,
        matched_skills=body.matched_skills,
        missing_skills=body.missing_skills,
        skills=_pipeline(request).skills,
        name=body.name,
        email=body.email,
    )
    return CoverLetterResponse(letter=letter)


def run() -> None:
    import uvicorn

    settings = get_settings()
    uvicorn.run("pathfinder.api:app", host=settings.host, port=settings.port)
