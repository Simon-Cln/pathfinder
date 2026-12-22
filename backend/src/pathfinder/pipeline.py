"""End-to-end analysis: CV text -> skills, profile, domain, ranked internships."""

import logging
import random
import threading
import time
from dataclasses import dataclass

from pathfinder.config import Settings
from pathfinder.datasets import (
    DOMAINS,
    Example,
    load_corpus_blocks,
    load_labeled_cvs,
    weak_offer_examples,
)
from pathfinder.domain import DomainClassifier, DomainPrediction
from pathfinder.matching import InternshipIndex, Match, Weights
from pathfinder.offers.store import OfferSnapshot, OfferStore, configured_sources
from pathfinder.profile import Profile, build_profile
from pathfinder.semantic import SemanticModels
from pathfinder.skills import SkillExtractor
from pathfinder.text import clean_document

logger = logging.getLogger(__name__)

# Weight of a synthetic corpus offer relative to a labelled CV when fitting a classifier.
OFFER_SAMPLE_WEIGHT = 0.25
# Corpus offers embedded for the embedding classifier (the corpus holds thousands of near-duplicates).
EMBEDDING_OFFER_SAMPLE = 400

MESSAGE_OTHER = (
    "PathFinder covers Data, Cybersecurity and Software internships. Your CV reads as a "
    "non-technical profile, so no offer from the current catalogue is a reliable fit."
)


@dataclass
class Analysis:
    domain: DomainPrediction
    profile: Profile
    matches: list[Match]
    message: str
    cv_text: str
    processing_ms: int
    offers_ranked: int = 0
    weights: dict | None = None
    origin: dict | None = None


def domain_weights(settings: Settings) -> dict[str, float]:
    return {
        "lexical": settings.domain_weight_lexical,
        "transformer": settings.domain_weight_transformer,
        "embedding": settings.domain_weight_embedding,
    }


def ranking_weights(settings: Settings) -> Weights:
    return Weights(
        settings.weight_text,
        settings.weight_semantic,
        settings.weight_skills,
        settings.weight_domain,
        settings.location_bonus,
        settings.weight_rerank if settings.rerank else 0.0,
        settings.rerank_top_n,
    )


def build_domain_classifier(
    settings: Settings, cvs: list[Example] | None = None, semantic: SemanticModels | None = None
) -> DomainClassifier:
    """Classifiers fitted on labelled CVs plus weakly-labelled corpus offers."""
    cvs = cvs if cvs is not None else load_labeled_cvs(settings.labeled_cvs_dir)
    offers = (
        weak_offer_examples(load_corpus_blocks(settings.corpus_path))
        if settings.corpus_path.exists()
        else []
    )
    sample = random.Random(13).sample(offers, min(len(offers), EMBEDDING_OFFER_SAMPLE))
    return DomainClassifier.build(
        cvs + offers,
        settings.tokenizer_path,
        settings.classifier_path,
        sample_weight=[1.0] * len(cvs) + [OFFER_SAMPLE_WEIGHT] * len(offers),
        semantic=semantic,
        embedding_examples=cvs + sample,
        embedding_weight=[1.0] * len(cvs) + [OFFER_SAMPLE_WEIGHT] * len(sample),
        weights=domain_weights(settings),
    )


_DOMAIN_NAMES = {
    "Data": {"fr": "data science", "en": "data science"},
    "Cyber": {"fr": "cybersécurité", "en": "cybersecurity"},
    "Software": {"fr": "développement logiciel", "en": "software engineering"},
}


def profile_queries(domain: str, profile: Profile) -> dict[str, str]:
    """What the candidate is looking for, in French and in English.

    This short summary (field, degree, skills) is what gets embedded and what the re-ranker
    reads: in the evaluation it matched offers far better than the full CV text.
    """
    names = _DOMAIN_NAMES.get(domain, {"fr": domain, "en": domain})
    skills = ", ".join(profile.skills[:12])
    education = f" {profile.education}." if profile.education else ""
    return {
        "fr": f"Stage {names['fr']}.{education} Compétences : {skills}",
        "en": f"{names['en'].capitalize()} internship.{education} Skills: {skills}",
    }


class Pipeline:
    def __init__(self, settings: Settings, store: OfferStore | None = None) -> None:
        self.settings = settings
        self.semantic = SemanticModels.load(settings)
        self.domains = build_domain_classifier(settings, semantic=self.semantic)
        self.store = store or OfferStore(
            configured_sources(settings),
            settings.internships_path,
            settings.cache_dir / "offers.json",
            settings.offers_ttl_minutes * 60,
        )
        self._refresh_lock = threading.Lock()
        self._install(self.store.load())

    def _install(self, snapshot: OfferSnapshot) -> None:
        skills = SkillExtractor(
            s for job in snapshot.offers for s in job.get("required_skills", [])
        )
        index = InternshipIndex(
            snapshot.offers, skills, self.domains, ranking_weights(self.settings), self.semantic
        )
        # Swapped together: a request sees either the old catalogue or the new one, never a mix.
        self.skills, self.index, self.snapshot = skills, index, snapshot

    def refresh_offers(self, force: bool = False) -> OfferSnapshot:
        """Reload the offers (live sources or cache) and rebuild the index."""
        with self._refresh_lock:
            snapshot = self.store.load(force=force)
            if force or snapshot.updated_at != self.snapshot.updated_at:
                self._install(snapshot)
                logger.info("offers reloaded: %d (%s)", len(snapshot.offers), snapshot.sources)
            return self.snapshot

    def analyze(
        self, raw_text: str, top_k: int | None = None, location: str | None = None
    ) -> Analysis:
        started = time.perf_counter()
        skills_extractor, index = self.skills, self.index
        text = clean_document(raw_text, self.settings.max_cv_chars)
        skills = skills_extractor.extract(text)
        profile = build_profile(text, skills)
        vector = self.semantic.embed_document(text) if self.semantic else None
        domain = self.domains.classify(text, vector)
        if domain.domain == "Other":
            matches: list[Match] = []
            message = MESSAGE_OTHER
        else:
            queries = profile_queries(domain.domain, profile)
            vector = self.semantic.embed_queries(list(queries.values())) if self.semantic else None
            matches = index.rank(
                text,
                skills,
                domain.domain,
                top_k or self.settings.top_k,
                location,
                query_vector=vector,
                queries=queries,
            )
            message = f"Your CV matches the {domain.domain} domain."
        elapsed = round((time.perf_counter() - started) * 1000)
        ranked = len(index) if domain.domain != "Other" else 0
        w = index.weights
        weights = {
            "text": w.text,
            "semantic": w.semantic,
            "skills": w.skills,
            "domain": w.domain,
            "rerank": w.rerank if self.semantic and self.semantic.reranker else 0.0,
            "location_bonus": w.location_bonus,
            "assumed_coverage": getattr(index, "last_assumed_coverage", 0.25),
        }
        x, y = getattr(index, "last_origin", (0.0, 0.0)) if matches else (0.0, 0.0)
        return Analysis(
            domain, profile, matches, message, text, elapsed, ranked, weights, {"x": x, "y": y}
        )


__all__ = ["DOMAINS", "Analysis", "Pipeline", "build_domain_classifier", "profile_queries"]
