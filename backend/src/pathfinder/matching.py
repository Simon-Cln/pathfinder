"""Ranking of internship offers against a CV.

Three signals, each in [0, 1], are combined with configurable weights:

* ``text``   – lexical relevance: BM25 and TF-IDF cosine, each scaled by the best offer;
* ``skills`` – share of the offer's required skills found in the CV;
* ``domain`` – probability that the offer belongs to the CV's domain.
"""

from dataclasses import dataclass, field

import numpy as np
from rank_bm25 import BM25Okapi
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel

from pathfinder.datasets import DOMAINS
from pathfinder.domain import DomainClassifier
from pathfinder.skills import SkillExtractor
from pathfinder.text import fold, tokenize


@dataclass(frozen=True)
class Weights:
    text: float = 0.45
    skills: float = 0.35
    domain: float = 0.20
    location_bonus: float = 0.05


@dataclass
class Match:
    id: int
    title: str
    company: str
    location: str
    duration: str
    description: str
    required_skills: list[str]
    source: str
    experience_level: str
    score: float
    breakdown: dict[str, float]
    matched_skills: list[str] = field(default_factory=list)
    missing_skills: list[str] = field(default_factory=list)
    location_match: bool = False


def _scale(values: np.ndarray) -> np.ndarray:
    top = float(values.max()) if values.size else 0.0
    return values / top if top > 0 else np.zeros_like(values, dtype=float)


class InternshipIndex:
    def __init__(
        self, jobs: list[dict], skills: SkillExtractor, domains: DomainClassifier, weights: Weights
    ) -> None:
        seen: set[tuple[str, str]] = set()
        self.jobs: list[dict] = []
        for job in jobs:
            key = (fold(job.get("title", "")), fold(job.get("company", "")))
            if job.get("title") and key not in seen:
                seen.add(key)
                self.jobs.append(job)

        self.skills = skills
        self.weights = weights
        documents = [self._document(job) for job in self.jobs]
        tokenized = [tokenize(doc) for doc in documents]
        self._bm25 = BM25Okapi(tokenized)
        self._tfidf = TfidfVectorizer(analyzer=tokenize, sublinear_tf=True)
        self._job_vectors = self._tfidf.fit_transform(documents)
        # Display label and canonical name of each required skill, per offer.
        self._job_skills = [
            list(dict.fromkeys((skills.canonical(s), s) for s in job.get("required_skills", [])))
            for job in self.jobs
        ]
        self._job_domains = (
            domains.lexical.predict_proba(documents) if self.jobs else np.zeros((0, len(DOMAINS)))
        )

    @staticmethod
    def _document(job: dict) -> str:
        title = job.get("title", "")
        skills = " ".join(job.get("required_skills", []))
        return f"{title}. {title}. {job.get('description', '')} {skills}"

    def __len__(self) -> int:
        return len(self.jobs)

    def rank(
        self,
        cv_text: str,
        cv_skills: list[str],
        domain: str,
        top_k: int = 5,
        location: str | None = None,
    ) -> list[Match]:
        if not self.jobs:
            return []
        query = tokenize(cv_text)
        bm25 = _scale(np.clip(self._bm25.get_scores(list(dict.fromkeys(query))), 0, None))
        cosine = _scale(linear_kernel(self._tfidf.transform([cv_text]), self._job_vectors)[0])
        text_scores = (bm25 + cosine) / 2
        domain_scores = self._job_domains[:, DOMAINS.index(domain)]
        owned = set(cv_skills)
        wanted_location = fold(location).strip() if location else ""
        w = self.weights

        matches = []
        for i, job in enumerate(self.jobs):
            required = self._job_skills[i]
            matched = [label for name, label in required if name in owned]
            missing = [label for name, label in required if name not in owned]
            breakdown = {"text": float(text_scores[i]), "domain": float(domain_scores[i])}
            if required:
                breakdown["skills"] = len(matched) / len(required)
                score = (
                    w.text * breakdown["text"]
                    + w.skills * breakdown["skills"]
                    + w.domain * breakdown["domain"]
                )
                score /= w.text + w.skills + w.domain
            else:  # nothing to cover: rank on the two remaining signals
                breakdown["skills"] = 0.0
                score = (w.text * breakdown["text"] + w.domain * breakdown["domain"]) / (
                    w.text + w.domain
                )
            location_match = bool(wanted_location) and wanted_location in fold(
                job.get("location", "")
            )
            if location_match:
                score = min(1.0, score + w.location_bonus)
            matches.append(
                Match(
                    id=i,
                    title=job["title"],
                    company=job.get("company", ""),
                    location=job.get("location", ""),
                    duration=job.get("duration", ""),
                    description=job.get("description", ""),
                    required_skills=list(job.get("required_skills", [])),
                    source=job.get("source", ""),
                    experience_level=job.get("experience_level", ""),
                    score=round(score, 4),
                    breakdown={k: round(v, 4) for k, v in breakdown.items()},
                    matched_skills=matched,
                    missing_skills=missing,
                    location_match=location_match,
                )
            )
        matches.sort(key=lambda m: (-m.score, m.id))
        return matches[:top_k]
