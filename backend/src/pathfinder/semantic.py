"""Semantic layer: multilingual sentence embeddings and a cross-encoder re-ranker.

Both models run locally (CPU is enough), so a CV never leaves the machine. They are optional:
when they cannot be loaded the pipeline keeps working on its lexical signals.
"""

import hashlib
import logging
import threading
from pathlib import Path

import numpy as np

logger = logging.getLogger(__name__)

_CHUNK_CHARS = 1200
_MAX_CHUNKS = 5


def _chunks(text: str) -> list[str]:
    """Split a long document on line breaks into pieces the encoder can read whole."""
    pieces: list[str] = []
    current = ""
    for line in text.split("\n"):
        if current and len(current) + len(line) > _CHUNK_CHARS:
            pieces.append(current)
            current = ""
        current = f"{current}\n{line}" if current else line
    if current.strip():
        pieces.append(current)
    return [piece[: _CHUNK_CHARS * 2] for piece in pieces[:_MAX_CHUNKS]] or [""]


class SemanticModels:
    def __init__(
        self, embedder, reranker=None, cache_path: Path | None = None, name: str = ""
    ) -> None:
        self.embedder = embedder
        self.reranker = reranker
        self.name = name
        # E5 models expect an instruction prefix on every input.
        self._prefixed = "e5" in name.lower()
        self._cache_path = cache_path
        self._cache: dict[str, np.ndarray] = {}
        self._lock = threading.Lock()
        if cache_path and cache_path.exists():
            try:
                with np.load(cache_path) as stored:
                    self._cache = {key: stored[key] for key in stored.files}
            except (OSError, ValueError):
                logger.warning("embedding cache unreadable, rebuilding it")

    @classmethod
    def load(cls, settings) -> "SemanticModels | None":
        if not settings.semantic:
            return None
        try:
            from sentence_transformers import CrossEncoder, SentenceTransformer

            embedder = SentenceTransformer(settings.embedding_model, device="cpu")
            reranker = None
            if settings.rerank:
                import torch

                # Explicit activation: some checkpoints return logits, others probabilities.
                reranker = CrossEncoder(
                    settings.reranker_model, device="cpu", activation_fn=torch.nn.Sigmoid()
                )
        except Exception as exc:  # missing package, no network on first run, corrupted download…
            logger.warning(
                "semantic models unavailable, lexical signals only (%s)", type(exc).__name__
            )
            return None
        slug = settings.embedding_model.replace("/", "--")
        return cls(
            embedder,
            reranker,
            settings.cache_dir / f"embeddings-{slug}.npz",
            settings.embedding_model,
        )

    # ------------------------------------------------------------------ embeddings
    def _encode(self, texts: list[str], prefix: str) -> np.ndarray:
        inputs = [f"{prefix}: {text}" for text in texts] if self._prefixed else texts
        with self._lock:
            return np.asarray(
                self.embedder.encode(
                    inputs, normalize_embeddings=True, batch_size=32, show_progress_bar=False
                )
            )

    def embed_passages(self, texts: list[str]) -> np.ndarray:
        """Unit vectors for offers. Cached on disk: offers change little between refreshes."""
        keys = [hashlib.sha1(text.encode()).hexdigest() for text in texts]
        missing = [
            (key, text)
            for key, text in dict(zip(keys, texts, strict=True)).items()
            if key not in self._cache
        ]
        if missing:
            vectors = self._encode([text for _, text in missing], "passage")
            for (key, _), vector in zip(missing, vectors, strict=True):
                self._cache[key] = vector
            self._save_cache()
        return np.stack([self._cache[key] for key in keys]) if keys else np.zeros((0, 0))

    def embed_document(self, text: str) -> np.ndarray:
        """One unit vector for a long document (a CV): mean of its chunk embeddings."""
        vector = self._encode(_chunks(text), "query").mean(axis=0)
        return vector / max(float(np.linalg.norm(vector)), 1e-9)

    def embed_queries(self, texts: list[str]) -> np.ndarray:
        """One unit vector for several phrasings of the same query (their normalised mean)."""
        vector = self._encode(texts, "query").mean(axis=0)
        return vector / max(float(np.linalg.norm(vector)), 1e-9)

    def embed_documents(self, texts: list[str], cache: bool = False) -> np.ndarray:
        """Vectors for several long documents.

        ``cache=True`` is for training corpora shipped with the project; a CV sent by a user is
        never written to the cache.
        """
        vectors = []
        added = False
        for text in texts:
            key = "doc:" + hashlib.sha1(text.encode()).hexdigest()
            if cache and key in self._cache:
                vectors.append(self._cache[key])
                continue
            vector = self.embed_document(text)
            if cache:
                self._cache[key] = vector
                added = True
            vectors.append(vector)
        if added:
            self._save_cache()
        return np.stack(vectors)

    def _save_cache(self) -> None:
        if not self._cache_path:
            return
        try:
            self._cache_path.parent.mkdir(parents=True, exist_ok=True)
            np.savez_compressed(self._cache_path, **self._cache)
        except OSError:
            logger.warning("could not write the embedding cache")

    # ------------------------------------------------------------------ re-ranking
    def rerank(self, pairs: list[tuple[str, str]]) -> np.ndarray | None:
        """Relevance in [0, 1] of each ``(query, document)`` pair, or ``None`` without a re-ranker."""
        if self.reranker is None or not pairs:
            return None
        with self._lock:
            return np.asarray(self.reranker.predict(pairs, show_progress_bar=False), dtype=float)
