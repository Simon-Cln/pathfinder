"""End-to-end analysis: CV text -> skills, profile, domain, ranked internships."""

import time
from dataclasses import dataclass

from pathfinder.config import Settings
from pathfinder.datasets import (
    load_corpus_blocks,
    load_internships,
    load_labeled_cvs,
    weak_offer_examples,
)
from pathfinder.domain import DomainClassifier, DomainPrediction
from pathfinder.matching import InternshipIndex, Match, Weights
from pathfinder.profile import Profile, build_profile
from pathfinder.skills import SkillExtractor
from pathfinder.text import clean_document

# Weight of a synthetic corpus offer relative to a labelled CV when fitting the lexical model.
OFFER_SAMPLE_WEIGHT = 0.25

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


def build_domain_classifier(settings: Settings, examples=None) -> DomainClassifier:
    """Lexical model fitted on labelled CVs plus weakly-labelled corpus offers."""
    cvs = examples if examples is not None else load_labeled_cvs(settings.labeled_cvs_dir)
    offers = (
        weak_offer_examples(load_corpus_blocks(settings.corpus_path))
        if settings.corpus_path.exists()
        else []
    )
    weights = [1.0] * len(cvs) + [OFFER_SAMPLE_WEIGHT] * len(offers)
    return DomainClassifier.build(
        cvs + offers,
        settings.tokenizer_path,
        settings.classifier_path,
        neural_weight=settings.neural_weight,
        sample_weight=weights,
    )


class Pipeline:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        jobs = load_internships(settings.internships_path)
        self.skills = SkillExtractor(s for job in jobs for s in job.get("required_skills", []))
        self.domains = build_domain_classifier(settings)
        weights = Weights(
            settings.weight_text,
            settings.weight_skills,
            settings.weight_domain,
            settings.location_bonus,
        )
        self.index = InternshipIndex(jobs, self.skills, self.domains, weights)

    def analyze(
        self, raw_text: str, top_k: int | None = None, location: str | None = None
    ) -> Analysis:
        started = time.perf_counter()
        text = clean_document(raw_text, self.settings.max_cv_chars)
        skills = self.skills.extract(text)
        profile = build_profile(text, skills)
        domain = self.domains.classify(text)
        if domain.domain == "Other":
            matches: list[Match] = []
            message = MESSAGE_OTHER
        else:
            matches = self.index.rank(
                text, skills, domain.domain, top_k or self.settings.top_k, location
            )
            message = f"Your CV matches the {domain.domain} domain."
        elapsed = round((time.perf_counter() - started) * 1000)
        return Analysis(domain, profile, matches, message, text, elapsed)
