"""``pathfinder-eval``: measures the pipeline on data it was not fitted on.

* Domain classification, per model and for the ensemble, on the held-out French test split,
  on the hand-written French samples and on English CVs (a language absent from training).
* Ranking sanity check: share of the top-5 offers whose title belongs to the CV's domain, for
  each ranking configuration (lexical, + embeddings, + re-ranker), on French and English CVs.

Results are printed and written to ``models/metrics.json``.
"""

import json
import re
from dataclasses import replace

import numpy as np

from pathfinder.config import get_settings
from pathfinder.datasets import DOMAINS, Example, load_labeled_cvs, stratified_split
from pathfinder.domain import DomainClassifier
from pathfinder.matching import InternshipIndex
from pathfinder.offers.store import OfferStore
from pathfinder.pipeline import build_domain_classifier, profile_queries, ranking_weights
from pathfinder.profile import build_profile
from pathfinder.semantic import SemanticModels
from pathfinder.skills import SkillExtractor
from pathfinder.text import clean_document, fold
from pathfinder.training.classifier import classification_report

SAMPLE_LABELS = {
    "data": "Data",
    "cyber": "Cyber",
    "software": "Software",
    "other": "Other",
    "commercial": "Other",
}

# Title keywords used only here, as an independent (and rough) domain label for offers.
_TITLE_RULES = {
    "Cyber": r"cyber|securit|security|pentest|\bsoc\b|risk|risque|forensic|\bgrc\b|privacy",
    "Data": r"data|donnees|machine learning|\bml\b|\bia\b|\bai\b|nlp|llm|analyst|statisti|\bbi\b|vision|quant",
    "Software": r"develop|software|logiciel|fullstack|full stack|backend|frontend|devops|cloud|web|mobile|embarqu|embedded|\bqa\b",
}


def offer_domain(title: str) -> str | None:
    folded = fold(title)
    for domain, pattern in _TITLE_RULES.items():
        if re.search(pattern, folded):
            return domain
    return None


def load_folder(folder, labels: dict[str, str] | None = None) -> list[Example]:
    """CVs named ``<domain>[_n].txt``; ``labels`` overrides the domain read from the file name."""
    examples = []
    for path in sorted(folder.glob("*.txt")):
        stem = path.stem.split("_")[0]
        domain = (labels or {}).get(stem, stem.capitalize())
        if domain in DOMAINS:
            examples.append(Example(path.read_text(encoding="utf-8"), DOMAINS.index(domain)))
    return examples


def classification(classifier: DomainClassifier, examples: list[Example]) -> dict:
    """Accuracy of each voter and of the ensemble."""
    texts = [clean_document(e.text) for e in examples]
    truth = [e.label for e in examples]
    vectors = classifier.embedding.semantic.embed_documents(texts) if classifier.embedding else None
    votes = classifier._votes(texts, vectors)
    report = {name: classification_report(truth, p.argmax(1).tolist()) for name, p in votes.items()}
    report["ensemble"] = classification_report(truth, classifier._combine(votes).argmax(1).tolist())
    return {name: {"accuracy": r["accuracy"], "n": r["n"]} for name, r in report.items()}


def domain_precision(index: InternshipIndex, cvs: list[Example], k: int = 5) -> float:
    """Share of the top-k offers in the CV's true domain (the domain is given, not predicted)."""
    labels = {str(job.get("id", i)): offer_domain(job["title"]) for i, job in enumerate(index.jobs)}
    hits = []
    for cv in cvs:
        domain = DOMAINS[cv.label]
        text = clean_document(cv.text)
        skills = index.skills.extract(text)
        queries = profile_queries(domain, build_profile(text, skills))
        vector = index.semantic.embed_queries(list(queries.values())) if index.semantic else None
        top = index.rank(text, skills, domain, top_k=k, query_vector=vector, queries=queries)
        hits.append(np.mean([labels[m.id] == domain for m in top]))
    return round(float(np.mean(hits)), 4)


def main() -> None:
    settings = get_settings()
    split = stratified_split(load_labeled_cvs(settings.labeled_cvs_dir))
    semantic = SemanticModels.load(settings)
    classifier = build_domain_classifier(settings, cvs=split.train, semantic=semantic)

    samples_fr = load_folder(settings.data_dir / "samples", SAMPLE_LABELS)
    samples_en = load_folder(settings.data_dir / "samples_en")
    results: dict = {
        "dataset": {
            "train": len(split.train),
            "val": len(split.val),
            "test": len(split.test),
            "samples_fr": len(samples_fr),
            "samples_en": len(samples_en),
        },
        "models": {
            "transformer": classifier.neural is not None,
            "embedding": settings.embedding_model if semantic else None,
            "reranker": settings.reranker_model if semantic and semantic.reranker else None,
        },
        "domain": {
            "test_fr": classification(classifier, split.test),
            "samples_fr": classification(classifier, samples_fr),
            "samples_en": classification(classifier, samples_en),
        },
    }

    snapshot = OfferStore(
        [], settings.internships_path, settings.cache_dir / "unused.json", 0
    ).static_snapshot()
    skills = SkillExtractor(s for job in snapshot.offers for s in job.get("required_skills", []))
    weights = ranking_weights(settings)
    configurations = {"lexical": (None, weights)}
    if semantic:
        configurations["lexical + embeddings"] = (semantic, replace(weights, rerank=0.0))
        if semantic.reranker and weights.rerank > 0:
            configurations["lexical + embeddings + re-ranker"] = (semantic, weights)

    technical = [e for e in split.test + split.val if DOMAINS[e.label] != "Other"]
    ranking: dict = {
        "offers": len(snapshot.offers),
        "cvs_fr": len(technical),
        "cvs_en": len(samples_en),
    }
    for name, (models, w) in configurations.items():
        index = InternshipIndex(snapshot.offers, skills, classifier, w, models)
        ranking[name] = {
            "domain_precision_at_5_fr": domain_precision(index, technical),
            "domain_precision_at_5_en": domain_precision(index, samples_en),
        }
    results["ranking"] = ranking

    settings.metrics_path.write_text(
        json.dumps(results, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(json.dumps(results, indent=2, ensure_ascii=False))
    print(f"\nwritten to {settings.metrics_path}")


if __name__ == "__main__":
    main()
