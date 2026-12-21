"""Loading and splitting of the datasets used for training, evaluation and serving."""

import json
import random
from dataclasses import dataclass
from pathlib import Path

DOMAINS = ("Data", "Cyber", "Software", "Other")

# Role titles used by ``scripts/generate_corpus.py``; they give a weak domain label to the
# synthetic offers of the corpus.
_ROLE_DOMAINS = {
    "Data": (
        "Data Scientist",
        "ML Engineer",
        "Data Engineer",
        "Research Scientist",
        "NLP Engineer",
        "Computer Vision Engineer",
    ),
    "Cyber": (
        "Security Engineer",
        "Pentester",
        "SOC Analyst",
        "Security Architect",
        "Threat Hunter",
        "Incident Response Analyst",
    ),
    "Software": (
        "Full Stack Developer",
        "Backend Engineer",
        "DevOps Engineer",
        "Cloud Architect",
        "Software Engineer",
        "Platform Engineer",
    ),
}
_OFFER_PREFIX = "Offre de stage : "


@dataclass(frozen=True)
class Example:
    text: str
    label: int  # index in DOMAINS


@dataclass(frozen=True)
class Split:
    train: list[Example]
    val: list[Example]
    test: list[Example]


def load_labeled_cvs(folder: Path) -> list[Example]:
    examples = []
    for label, domain in enumerate(DOMAINS):
        for path in sorted((folder / domain.lower()).glob("*.txt")):
            examples.append(Example(path.read_text(encoding="utf-8"), label))
    if not examples:
        raise FileNotFoundError(f"No labelled CV found under {folder}")
    return examples


def stratified_split(
    examples: list[Example], seed: int = 13, val: float = 0.15, test: float = 0.15
) -> Split:
    """Deterministic per-class split, so every training step sees the same partition."""
    rng = random.Random(seed)
    parts: tuple[list[Example], list[Example], list[Example]] = ([], [], [])
    for label in sorted({e.label for e in examples}):
        group = [e for e in examples if e.label == label]
        rng.shuffle(group)
        n_test = max(1, round(len(group) * test))
        n_val = max(1, round(len(group) * val))
        parts[2].extend(group[:n_test])
        parts[1].extend(group[n_test : n_test + n_val])
        parts[0].extend(group[n_test + n_val :])
    for part in parts:
        rng.shuffle(part)
    return Split(*parts)


def load_corpus_blocks(path: Path) -> list[str]:
    """Blank-line separated blocks of the technical corpus, de-duplicated, order preserved."""
    blocks = (b.strip() for b in path.read_text(encoding="utf-8").split("\n\n"))
    return list(dict.fromkeys(b for b in blocks if b))


def weak_offer_examples(blocks: list[str]) -> list[Example]:
    """Corpus offers labelled from their role title ("Offre de stage : Pentester - ...")."""
    role_to_label = {
        role: DOMAINS.index(domain) for domain, roles in _ROLE_DOMAINS.items() for role in roles
    }
    examples = []
    for block in blocks:
        if not block.startswith(_OFFER_PREFIX):
            continue
        role = block[len(_OFFER_PREFIX) :].split(" - ", 1)[0].strip()
        if role in role_to_label:
            # The title would give the label away: keep the stack and responsibilities only.
            body = block.split("\n", 1)[1] if "\n" in block else ""
            if body:
                examples.append(Example(body, role_to_label[role]))
    return examples


def load_internships(path: Path) -> list[dict]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    return payload["jobs"] if isinstance(payload, dict) else payload
