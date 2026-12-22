"""HTTP API. Run with ``uv run pathfinder-api`` (or ``uvicorn pathfinder.api:app``)."""

import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager, suppress
from dataclasses import asdict

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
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
    OffersStatus,
    OfferSummary,
    SampleCV,
)

logger = logging.getLogger("pathfinder")


MIN_REFRESH_INTERVAL_SECONDS = 60


async def _refresh_periodically(pipeline: Pipeline, interval: float) -> None:
    while True:
        await asyncio.sleep(interval)
        try:
            await run_in_threadpool(pipeline.refresh_offers)
        except Exception:  # a failed refresh must never stop the next one
            logger.exception("periodic offer refresh failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    settings = get_settings()
    pipeline = Pipeline(settings)
    app.state.pipeline = pipeline
    app.state.last_manual_refresh = float("-inf")
    logger.info(
        "Ready: %d offers (%s), transformer %s, semantic models %s",
        len(pipeline.index),
        "live" if pipeline.snapshot.live else "bundled catalogue",
        "loaded" if pipeline.domains.neural else "absent",
        "loaded" if pipeline.semantic else "absent (lexical ranking only)",
    )
    refresher = None
    if pipeline.store.sources:
        refresher = asyncio.create_task(
            _refresh_periodically(pipeline, settings.offers_ttl_minutes * 60)
        )
    yield
    if refresher:
        refresher.cancel()
        with suppress(asyncio.CancelledError):
            await refresher


app = FastAPI(title="PathFinder API", version="0.4.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def _pipeline(request: Request) -> Pipeline:
    return request.app.state.pipeline


def _offers_status(pipeline: Pipeline) -> OffersStatus:
    snapshot = pipeline.snapshot
    return OffersStatus(
        count=len(pipeline.index),
        live=snapshot.live,
        updated_at=snapshot.updated_at,
        sources=snapshot.sources,
        errors=snapshot.errors,
    )


@app.get("/health", response_model=Health)
def health(request: Request) -> Health:
    pipeline = _pipeline(request)
    return Health(
        status="ok",
        internships=len(pipeline.index),
        transformer_loaded=pipeline.domains.neural is not None,
        semantic_loaded=pipeline.semantic is not None,
        reranker_loaded=pipeline.semantic is not None and pipeline.semantic.reranker is not None,
        offers=_offers_status(pipeline),
    )


@app.post("/api/v1/offers/refresh", response_model=OffersStatus)
def refresh_offers(request: Request) -> OffersStatus:
    """Fetch the live sources again (at most once a minute)."""
    pipeline = _pipeline(request)
    now = time.monotonic()
    if now - request.app.state.last_manual_refresh < MIN_REFRESH_INTERVAL_SECONDS:
        raise HTTPException(429, "Les offres ont été actualisées il y a moins d’une minute.")
    request.app.state.last_manual_refresh = now
    pipeline.refresh_offers(force=True)
    return _offers_status(pipeline)


@app.get("/api/v1/offers/recent", response_model=list[OfferSummary])
def recent_offers(
    request: Request, limit: int = Query(default=12, ge=1, le=30)
) -> list[OfferSummary]:
    """The most recently posted offers of the catalogue (undated offers come last)."""
    jobs = _pipeline(request).index.jobs
    ordered = sorted(jobs, key=lambda job: job.get("posted_at") or "", reverse=True)
    return [
        OfferSummary(
            id=str(job.get("id", "")),
            title=job["title"],
            company=job.get("company", ""),
            location=job.get("location", ""),
            source=job.get("source", ""),
            url=job.get("url", ""),
            posted_at=job.get("posted_at", ""),
        )
        for job in ordered[:limit]
    ]


# Synthetic CVs shipped with the project, so the app can be tried without a file at hand.
SAMPLE_CVS = {
    "data": "Étudiant Data & IA",
    "cyber": "Étudiant cybersécurité",
    "software": "Étudiant génie logiciel",
    "commercial": "Étudiant école de commerce",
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
    top_k: int = Form(default=5, ge=1, le=100),
    strict_location: bool = Form(default=False, description="Only offers in `location`"),
    country: str | None = Form(default=None, max_length=40, description="ISO codes, or `any`"),
    request_text: str | None = Form(
        default=None,
        alias="request",
        max_length=300,
        description="What the candidate is looking for, in their own words",
    ),
    experience_years: int | None = Form(
        default=None, ge=0, le=60, description="Years of experience the candidate has"
    ),
    profile_overrides: str | None = Form(
        default=None,
        alias="profile",
        max_length=6000,
        description="JSON: name, headline, education, add_skills, remove_skills, as corrected by the person",
    ),
    contracts: str | None = Form(
        default=None, max_length=80, description="internship, apprenticeship, student_job, other"
    ),
) -> AnalyzeResponse:
    settings = get_settings()
    if file is not None:
        data = file.file.read(settings.max_upload_bytes + 1)
        if len(data) > settings.max_upload_bytes:
            limit = settings.max_upload_bytes // (1024 * 1024)
            raise HTTPException(413, f"Fichier trop volumineux : la limite est de {limit} Mo.")
        try:
            raw_text = extract_text(data)
        except ExtractionError as exc:
            raise HTTPException(exc.status, str(exc)) from exc
        file_name = file.filename or "CV"
    elif text and text.strip():
        if len(text.encode()) > settings.max_upload_bytes:
            raise HTTPException(413, "Texte trop volumineux.")
        raw_text, file_name = text, "Texte collé"
    else:
        raise HTTPException(400, "Envoyez un fichier de CV (`file`) ou son texte (`text`).")

    overrides = None
    if profile_overrides:
        try:
            overrides = json.loads(profile_overrides)
        except ValueError as exc:
            raise HTTPException(400, "`profile` doit être un objet JSON.") from exc
        if not isinstance(overrides, dict):
            raise HTTPException(400, "`profile` doit être un objet JSON.")

    # CV content is personal data: only sizes are logged, and nothing is written to disk.
    analysis = _pipeline(request).analyze(
        raw_text,
        top_k=top_k,
        location=location,
        strict_location=strict_location,
        country=country,
        contracts=contracts,
        request=request_text,
        overrides=overrides,
        experience_years=experience_years,
    )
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
        headline=body.profile.headline,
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
