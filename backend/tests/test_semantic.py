"""Tests of the embedding and re-ranking models. They download about 1 GB on first run, so
they only run with PATHFINDER_TEST_SEMANTIC=1."""

import os

import numpy as np
import pytest

from pathfinder.config import Settings
from pathfinder.matching import InternshipIndex, Weights
from pathfinder.semantic import SemanticModels, _chunks

pytestmark = pytest.mark.skipif(
    os.environ.get("PATHFINDER_TEST_SEMANTIC") != "1", reason="set PATHFINDER_TEST_SEMANTIC=1"
)

OFFERS = [
    {
        "id": "a",
        "title": "Stage data scientist",
        "description": "Modèles de machine learning en Python.",
    },
    {
        "id": "b",
        "title": "Stage pentester",
        "description": "Tests d'intrusion et audits de sécurité.",
    },
    {"id": "c", "title": "Stage développeur web", "description": "Applications React et Node.js."},
]


@pytest.fixture(scope="module")
def semantic(tmp_path_factory):
    settings = Settings(_env_file=None, semantic=True, cache_dir=tmp_path_factory.mktemp("cache"))
    models = SemanticModels.load(settings)
    assert models is not None
    return models


def test_chunks_cover_a_long_document():
    text = "\n".join(f"ligne {i} " + "x" * 80 for i in range(100))
    pieces = _chunks(text)
    assert 1 < len(pieces) <= 5 and all(len(piece) <= 2400 for piece in pieces)


def test_embeddings_are_unit_vectors_and_cached(semantic):
    texts = [f"{o['title']}. {o['description']}" for o in OFFERS]
    vectors = semantic.embed_passages(texts)
    assert vectors.shape == (3, 384)
    assert np.allclose(np.linalg.norm(vectors, axis=1), 1, atol=1e-4)
    assert np.allclose(semantic.embed_passages(texts), vectors)
    assert semantic._cache_path.exists()


def test_a_cv_is_never_written_to_the_cache(semantic):
    before = set(semantic._cache)
    semantic.embed_document("Jane Doe, Python developer")
    assert set(semantic._cache) == before


def test_an_english_cv_finds_the_french_offer(semantic, pipeline):
    index = InternshipIndex(OFFERS, pipeline.skills, pipeline.domains, Weights(), semantic)
    cv = "Security student: penetration testing, vulnerability assessment, ethical hacking"
    queries = {
        "fr": "Stage cybersécurité. Compétences : pentest",
        "en": "Cybersecurity internship. Skills: pentest",
    }
    vector = semantic.embed_queries(list(queries.values()))
    top = index.rank(cv, [], "Cyber", top_k=3, query_vector=vector, queries=queries)
    assert top[0].id == "b"
    assert top[0].breakdown["semantic"] == 1.0 and top[0].breakdown["rerank"] > 0.5
    assert top[-1].breakdown["rerank"] < 0.1
    assert all(0 <= m.score <= 1 for m in top)


def test_reranker_scores_are_probabilities(semantic):
    documents = [f"{o['title']}. {o['description']}" for o in OFFERS]
    scores = semantic.rerank([("stage machine learning", doc) for doc in documents])
    assert scores.argmax() == 0 and ((scores >= 0) & (scores <= 1)).all()
