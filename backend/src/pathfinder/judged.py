"""Ranking quality against relevance judgements made by a person.

A judged set is a JSON file exported by the app: one CV and the offers its owner marked as
relevant or not. The offers are stored with the judgement, so a set stays usable after the
offers have left the catalogue.

A set holding a real CV is personal data: keep it under ``backend/var/`` (not versioned).
"""

import json
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from pathfinder.datasets import DOMAINS
from pathfinder.domain import DomainClassifier
from pathfinder.matching import InternshipIndex, Weights
from pathfinder.pipeline import profile_queries
from pathfinder.profile import build_profile
from pathfinder.semantic import SemanticModels
from pathfinder.skills import SkillExtractor
from pathfinder.text import clean_document

# Below this many judgements, or with a single class, a set says nothing about ranking.
MIN_JUDGEMENTS = 4


@dataclass
class JudgedSet:
    name: str
    cv_text: str
    offers: list[dict]
    relevant: list[bool]


def load_judged(path: Path) -> JudgedSet:
    """Reads a file exported by the app. Raises ``ValueError`` when it is not one."""
    try:
        payload = json.loads(Path(path).read_text(encoding="utf-8"))
        offers = [dict(item["offer"]) for item in payload["judgments"]]
        relevant = [bool(item["relevant"]) for item in payload["judgments"]]
        text = str(payload["cv"]["text"])
        name = str(payload["cv"].get("name") or Path(path).stem)
    except (OSError, KeyError, TypeError, json.JSONDecodeError) as exc:
        raise ValueError(f"{path}: not a judged set ({type(exc).__name__})") from exc
    if not text.strip() or not all(offer.get("title") for offer in offers):
        raise ValueError(f"{path}: a judged set needs the CV text and a title for each offer")
    return JudgedSet(name, text, offers, relevant)


def ndcg(ranked: list[bool], k: int = 10) -> float:
    """Normalised discounted gain of the first ``k`` results, for yes/no judgements."""
    discounts = 1 / np.log2(np.arange(2, k + 2))
    gained = float(np.sum(np.array(ranked[:k], dtype=float) * discounts[: len(ranked[:k])]))
    ideal = sorted(ranked, reverse=True)[:k]
    best = float(np.sum(np.array(ideal, dtype=float) * discounts[: len(ideal)]))
    return gained / best if best else 0.0


def average_precision(ranked: list[bool]) -> float:
    hits, total = 0, 0.0
    for position, relevant in enumerate(ranked, start=1):
        if relevant:
            hits += 1
            total += hits / position
    return total / hits if hits else 0.0


def pair_accuracy(ranked: list[bool]) -> float:
    """Share of (relevant, not relevant) pairs where the relevant offer is ranked first."""
    wrong = irrelevant_above = 0
    for relevant in ranked:
        if relevant:
            wrong += irrelevant_above  # each irrelevant offer above it is a pair in the wrong order
        else:
            irrelevant_above += 1
    pairs = sum(ranked) * (len(ranked) - sum(ranked))
    return (pairs - wrong) / pairs if pairs else 0.0


def evaluate_set(
    judged: JudgedSet,
    classifier: DomainClassifier,
    weights: Weights,
    semantic: SemanticModels | None,
    skills: SkillExtractor | None = None,
    max_cv_chars: int = 20_000,
) -> dict | None:
    """Ranks the judged offers of one CV and compares the order with the judgements."""
    if len(judged.offers) < MIN_JUDGEMENTS or len(set(judged.relevant)) < 2:
        return None
    started = time.perf_counter()
    text = clean_document(judged.cv_text, max_cv_chars)
    skills = skills or SkillExtractor(
        s for o in judged.offers for s in o.get("required_skills") or []
    )
    cv_skills = skills.extract(text)
    vector = semantic.embed_document(text) if semantic else None
    prediction = classifier.classify(text, vector)
    domain = prediction.domain
    if domain == "Other":
        # The owner judged technical offers: rank them under the closest technical field.
        technical = {d: s for d, s in prediction.scores.items() if d != "Other"}
        domain = max(technical, key=technical.get) if technical else DOMAINS[0]
    queries = profile_queries(domain, build_profile(text, cv_skills))
    query_vector = semantic.embed_queries(list(queries.values())) if semantic else None
    # Offers get a position-based id so two exports of the same offer cannot collide.
    offers = [{**offer, "id": str(i)} for i, offer in enumerate(judged.offers)]
    index = InternshipIndex(offers, skills, classifier, weights, semantic)
    matches = index.rank(
        text, cv_skills, domain, top_k=len(offers), query_vector=query_vector, queries=queries
    )
    ranked = [judged.relevant[int(match.id)] for match in matches]
    return {
        "name": judged.name,
        "judged": len(ranked),
        "relevant": int(sum(ranked)),
        "ndcg_at_10": round(ndcg(ranked), 4),
        "precision_at_5": round(float(np.mean(ranked[:5])), 4),
        "average_precision": round(average_precision(ranked), 4),
        "pair_accuracy": round(pair_accuracy(ranked), 4),
        "seconds": round(time.perf_counter() - started, 2),
    }


def evaluate_judged(
    sets: list[JudgedSet],
    classifier: DomainClassifier,
    weights: Weights,
    semantic: SemanticModels | None,
    skills: SkillExtractor | None = None,
) -> dict:
    """Per-CV results and their mean. Sets too small to say anything are listed as skipped."""
    results, skipped = [], []
    for judged in sets:
        result = evaluate_set(judged, classifier, weights, semantic, skills)
        if result is None:
            skipped.append(judged.name)
        else:
            results.append(result)
    keys = ("ndcg_at_10", "precision_at_5", "average_precision", "pair_accuracy", "seconds")
    mean = (
        {key: round(float(np.mean([r[key] for r in results])), 4) for key in keys}
        if results
        else {}
    )
    return {
        "cvs": len(results),
        "judgements": sum(r["judged"] for r in results),
        "mean": mean,
        "per_cv": results,
        "skipped": skipped,
    }
