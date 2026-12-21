"""``pathfinder-eval``: measures the pipeline on data it was not fitted on.

* Domain classification on the held-out test split (lexical, transformer, ensemble) and on
  the hand-written sample CVs of ``data/samples``.
* Ranking sanity check: share of the top-5 offers whose title belongs to the CV's domain,
  for the full ranker and for BM25 alone.

Results are printed and written to ``models/metrics.json``.
"""

import json
import re

import numpy as np

from pathfinder.config import get_settings
from pathfinder.datasets import (
    DOMAINS,
    Example,
    load_corpus_blocks,
    load_internships,
    load_labeled_cvs,
    stratified_split,
    weak_offer_examples,
)
from pathfinder.domain import DomainClassifier
from pathfinder.matching import InternshipIndex, Weights
from pathfinder.pipeline import OFFER_SAMPLE_WEIGHT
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


def domain_precision(index: InternshipIndex, cvs: list[Example], k: int = 5) -> float:
    labels = [offer_domain(job["title"]) for job in index.jobs]
    hits = []
    for cv in cvs:
        domain = DOMAINS[cv.label]
        text = clean_document(cv.text)
        top = index.rank(text, index.skills.extract(text), domain, top_k=k)
        hits.append(np.mean([labels[m.id] == domain for m in top]))
    return round(float(np.mean(hits)), 4)


def main() -> None:
    settings = get_settings()
    split = stratified_split(load_labeled_cvs(settings.labeled_cvs_dir))
    offers = weak_offer_examples(load_corpus_blocks(settings.corpus_path))
    classifier = DomainClassifier.build(
        split.train + offers,
        settings.tokenizer_path,
        settings.classifier_path,
        neural_weight=settings.neural_weight,
        sample_weight=[1.0] * len(split.train) + [OFFER_SAMPLE_WEIGHT] * len(offers),
    )

    texts = [clean_document(e.text) for e in split.test]
    truth = [e.label for e in split.test]
    lexical = classifier.lexical.predict_proba(texts)
    results: dict = {
        "dataset": {
            "train": len(split.train),
            "val": len(split.val),
            "test": len(split.test),
            "weak_offers": len(offers),
        },
        "domain_test": {"lexical": classification_report(truth, lexical.argmax(1).tolist())},
    }
    if classifier.neural is not None:
        neural = classifier.neural.predict_proba(texts)
        results["domain_test"]["transformer"] = classification_report(
            truth, neural.argmax(1).tolist()
        )
        ensemble = classifier.predict_proba(texts)
        results["domain_test"]["ensemble"] = classification_report(
            truth, ensemble.argmax(1).tolist()
        )

    samples = {}
    for path in sorted((settings.data_dir / "samples").glob("*.txt")):
        prediction = classifier.classify(clean_document(path.read_text(encoding="utf-8")))
        samples[path.stem] = {
            "expected": SAMPLE_LABELS.get(path.stem),
            "predicted": prediction.domain,
            "confidence": prediction.confidence,
            "models": {
                name: max(scores, key=scores.get) for name, scores in prediction.models.items()
            },
        }
    results["samples"] = samples

    jobs = load_internships(settings.internships_path)
    skills = SkillExtractor(s for job in jobs for s in job.get("required_skills", []))
    technical = [e for e in split.test + split.val if DOMAINS[e.label] != "Other"]
    full = InternshipIndex(
        jobs,
        skills,
        classifier,
        Weights(settings.weight_text, settings.weight_skills, settings.weight_domain),
    )
    bm25_only = InternshipIndex(jobs, skills, classifier, Weights(1.0, 0.0, 0.0))
    results["matching"] = {
        "cvs": len(technical),
        "offers": len(full),
        "offers_with_title_label": sum(offer_domain(j["title"]) is not None for j in full.jobs),
        "domain_precision_at_5": {
            "text_only": domain_precision(bm25_only, technical),
            "full_ranker": domain_precision(full, technical),
        },
    }

    settings.metrics_path.write_text(
        json.dumps(results, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(json.dumps(results, indent=2, ensure_ascii=False))
    print(f"\nwritten to {settings.metrics_path}")


if __name__ == "__main__":
    main()
