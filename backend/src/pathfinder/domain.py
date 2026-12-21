"""Domain classification of a CV: Data, Cyber, Software or Other.

Up to three models vote:

* ``lexical``     – TF-IDF + logistic regression, fitted at start-up; always present;
* ``transformer`` – the from-scratch encoder trained by ``pathfinder-train``;
* ``embedding``   – logistic regression on multilingual sentence embeddings, which also reads
  CVs written in another language than the training data.

A model that cannot be loaded simply does not vote.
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
from pathfinder.semantic import SemanticModels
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


class EmbeddingDomainClassifier:
    def __init__(self, semantic: SemanticModels, C: float = 10.0) -> None:
        self.semantic = semantic
        self.model = LogisticRegression(C=C, max_iter=2000, class_weight="balanced")

    def fit(
        self, examples: list[Example], sample_weight: list[float] | None = None
    ) -> "EmbeddingDomainClassifier":
        features = self.semantic.embed_documents([e.text for e in examples], cache=True)
        self.model.fit(features, [e.label for e in examples], sample_weight=sample_weight)
        return self

    def predict_proba(self, texts: list[str], vectors: np.ndarray | None = None) -> np.ndarray:
        features = vectors if vectors is not None else self.semantic.embed_documents(texts)
        probabilities = np.zeros((len(features), len(DOMAINS)))
        probabilities[:, self.model.classes_] = self.model.predict_proba(features)
        return probabilities


@dataclass
class DomainPrediction:
    domain: str
    confidence: float
    scores: dict[str, float]
    models: dict[str, dict[str, float]] = field(default_factory=dict)


def _as_scores(row: np.ndarray) -> dict[str, float]:
    return {domain: round(float(p), 4) for domain, p in zip(DOMAINS, row, strict=True)}


class DomainClassifier:
    """Weighted vote of the available models (weights are renormalised over those present)."""

    def __init__(
        self,
        lexical: LexicalDomainClassifier,
        neural: NeuralDomainClassifier | None = None,
        embedding: EmbeddingDomainClassifier | None = None,
        weights: dict[str, float] | None = None,
    ) -> None:
        self.lexical = lexical
        self.neural = neural
        self.embedding = embedding
        weights = weights or {}
        candidates = {"lexical": lexical, "transformer": neural, "embedding": embedding}
        self.voters = {
            name: (model, weights.get(name, 1.0))
            for name, model in candidates.items()
            if model is not None and weights.get(name, 1.0) > 0
        }
        if not self.voters:
            self.voters = {"lexical": (lexical, 1.0)}

    @classmethod
    def build(
        cls,
        examples: list[Example],
        tokenizer_path: Path,
        checkpoint_path: Path,
        *,
        sample_weight: list[float] | None = None,
        semantic: SemanticModels | None = None,
        embedding_examples: list[Example] | None = None,
        embedding_weight: list[float] | None = None,
        weights: dict[str, float] | None = None,
    ) -> "DomainClassifier":
        weights = weights or {}
        lexical = LexicalDomainClassifier().fit(examples, sample_weight)
        neural = None
        if weights.get("transformer", 1.0) > 0:
            if tokenizer_path.exists() and checkpoint_path.exists():
                try:
                    neural = NeuralDomainClassifier.load(tokenizer_path, checkpoint_path)
                except (ValueError, KeyError, RuntimeError) as exc:
                    logger.warning("Transformer classifier ignored (%s)", exc)
            else:
                logger.warning("No transformer checkpoint found: it will not vote")
        embedding = None
        if semantic is not None and weights.get("embedding", 1.0) > 0:
            embedding = EmbeddingDomainClassifier(semantic).fit(
                embedding_examples or examples,
                embedding_weight if embedding_examples else sample_weight,
            )
        return cls(lexical, neural, embedding, weights)

    def _votes(self, texts: list[str], vectors: np.ndarray | None) -> dict[str, np.ndarray]:
        votes = {}
        for name, (model, _) in self.voters.items():
            if name == "embedding":
                votes[name] = model.predict_proba(texts, vectors)
            else:
                votes[name] = model.predict_proba(texts)
        return votes

    def _combine(self, votes: dict[str, np.ndarray]) -> np.ndarray:
        total = sum(weight for _, weight in self.voters.values())
        return (
            sum(self.voters[name][1] * probabilities for name, probabilities in votes.items())
            / total
        )

    def predict_proba(self, texts: list[str], vectors: np.ndarray | None = None) -> np.ndarray:
        """``vectors``: document embeddings of ``texts`` when the caller already has them."""
        return self._combine(self._votes(texts, vectors))

    def classify(self, text: str, vector: np.ndarray | None = None) -> DomainPrediction:
        votes = self._votes([text], None if vector is None else vector[None, :])
        combined = self._combine(votes)[0]
        best = int(np.argmax(combined))
        return DomainPrediction(
            DOMAINS[best],
            round(float(combined[best]), 4),
            _as_scores(combined),
            {name: _as_scores(probabilities[0]) for name, probabilities in votes.items()},
        )
