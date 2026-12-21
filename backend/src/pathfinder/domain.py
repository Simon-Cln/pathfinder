"""Domain classification of a CV: Data, Cyber, Software or Other.

Two models vote. The lexical one (TF-IDF + logistic regression) is fitted at start-up in well
under a second; the neural one is the from-scratch transformer trained by ``pathfinder-train``.
When no checkpoint is available the lexical model answers alone.
"""

import itertools
import logging
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import torch
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from pathfinder.datasets import DOMAINS, Example
from pathfinder.nlp.bpe import BPETokenizer
from pathfinder.nlp.transformer import TextEncoder, pad_batch
from pathfinder.text import tokenize

logger = logging.getLogger(__name__)


def _unigrams_and_bigrams(text: str) -> list[str]:
    tokens = tokenize(text)
    return tokens + [f"{a} {b}" for a, b in itertools.pairwise(tokens)]


class LexicalDomainClassifier:
    def __init__(self, C: float = 10.0) -> None:
        self.vectorizer = TfidfVectorizer(
            analyzer=_unigrams_and_bigrams, sublinear_tf=True, min_df=2
        )
        self.model = LogisticRegression(C=C, max_iter=2000, class_weight="balanced")

    def fit(
        self, examples: list[Example], sample_weight: list[float] | None = None
    ) -> "LexicalDomainClassifier":
        features = self.vectorizer.fit_transform(e.text for e in examples)
        self.model.fit(features, [e.label for e in examples], sample_weight=sample_weight)
        return self

    def predict_proba(self, texts: list[str]) -> np.ndarray:
        probabilities = np.zeros((len(texts), len(DOMAINS)))
        probabilities[:, self.model.classes_] = self.model.predict_proba(
            self.vectorizer.transform(texts)
        )
        return probabilities


class NeuralDomainClassifier:
    def __init__(self, tokenizer: BPETokenizer, model: TextEncoder, max_len: int = 384) -> None:
        self.tokenizer = tokenizer
        self.model = model.eval()
        self.max_len = min(max_len, model.config.max_len)

    @classmethod
    def load(cls, tokenizer_path: Path, checkpoint_path: Path) -> "NeuralDomainClassifier":
        tokenizer = BPETokenizer.load(tokenizer_path)
        model, checkpoint = TextEncoder.load(checkpoint_path)
        if model.config.vocab_size != len(tokenizer):
            raise ValueError("tokenizer and classifier checkpoint do not match: retrain both")
        return cls(tokenizer, model, max_len=checkpoint.get("max_len", 384))

    @torch.inference_mode()
    def predict_proba(self, texts: list[str], batch_size: int = 16) -> np.ndarray:
        device = next(self.model.parameters()).device
        chunks = []
        for start in range(0, len(texts), batch_size):
            batch = [
                self.tokenizer.encode(t, max_len=self.max_len)
                for t in texts[start : start + batch_size]
            ]
            logits = self.model.forward_classify(pad_batch(batch, self.tokenizer.pad_id).to(device))
            chunks.append(torch.softmax(logits, dim=-1).cpu().numpy())
        return np.concatenate(chunks) if chunks else np.zeros((0, len(DOMAINS)))


@dataclass
class DomainPrediction:
    domain: str
    confidence: float
    scores: dict[str, float]
    models: dict[str, dict[str, float]] = field(default_factory=dict)


def _as_scores(row: np.ndarray) -> dict[str, float]:
    return {domain: round(float(p), 4) for domain, p in zip(DOMAINS, row, strict=True)}


class DomainClassifier:
    def __init__(
        self,
        lexical: LexicalDomainClassifier,
        neural: NeuralDomainClassifier | None = None,
        neural_weight: float = 0.5,
    ) -> None:
        self.lexical = lexical
        self.neural = neural
        self.neural_weight = neural_weight if neural is not None else 0.0

    @classmethod
    def build(
        cls,
        examples: list[Example],
        tokenizer_path: Path,
        checkpoint_path: Path,
        neural_weight: float = 0.5,
        sample_weight: list[float] | None = None,
    ) -> "DomainClassifier":
        lexical = LexicalDomainClassifier().fit(examples, sample_weight)
        neural = None
        if neural_weight > 0 and tokenizer_path.exists() and checkpoint_path.exists():
            try:
                neural = NeuralDomainClassifier.load(tokenizer_path, checkpoint_path)
            except (ValueError, KeyError, RuntimeError) as exc:
                logger.warning("Transformer classifier ignored (%s)", exc)
        elif neural_weight > 0:
            logger.warning("No transformer checkpoint found: lexical classifier only")
        return cls(lexical, neural, neural_weight)

    def predict_proba(self, texts: list[str]) -> np.ndarray:
        probabilities = self.lexical.predict_proba(texts)
        if self.neural is not None and self.neural_weight > 0:
            w = self.neural_weight
            probabilities = (1 - w) * probabilities + w * self.neural.predict_proba(texts)
        return probabilities

    def classify(self, text: str) -> DomainPrediction:
        lexical = self.lexical.predict_proba([text])[0]
        models = {"lexical": _as_scores(lexical)}
        combined = lexical
        if self.neural is not None and self.neural_weight > 0:
            neural = self.neural.predict_proba([text])[0]
            models["transformer"] = _as_scores(neural)
            combined = (1 - self.neural_weight) * lexical + self.neural_weight * neural
        best = int(np.argmax(combined))
        return DomainPrediction(
            DOMAINS[best], round(float(combined[best]), 4), _as_scores(combined), models
        )
