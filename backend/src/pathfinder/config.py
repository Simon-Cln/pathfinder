"""Runtime configuration. Every value can be overridden with a ``PATHFINDER_*`` env var."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="PATHFINDER_", env_file=".env", extra="ignore")

    data_dir: Path = BACKEND_ROOT / "data"
    models_dir: Path = BACKEND_ROOT / "models"

    host: str = "127.0.0.1"
    port: int = 8000
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    max_upload_bytes: int = 5 * 1024 * 1024
    max_cv_chars: int = 20_000
    top_k: int = 5

    # Ranking weights. Without the semantic model its weight is added to the lexical one.
    weight_text: float = 0.15
    weight_semantic: float = 0.30
    weight_skills: float = 0.35
    weight_domain: float = 0.20
    location_bonus: float = 0.05

    # Semantic layer: multilingual embeddings, and a cross-encoder that re-scores the shortlist.
    semantic: bool = True
    embedding_model: str = "intfloat/multilingual-e5-small"
    reranker_model: str = "cross-encoder/mmarco-mMiniLMv2-L12-H384-v1"
    rerank: bool = True
    # Offers read by the re-ranker, and the most a client can ask for: each carries all its
    # signals, so a client can re-weight the ranking without another request.
    rerank_top_n: int = 100
    weight_rerank: float = 0.3

    # Votes of the three domain classifiers (0 disables one).
    domain_weight_lexical: float = 1.0
    # The in-house transformer was trained on French CVs only and is the weakest voter on
    # other inputs (2/6 on the English samples), so it counts for half a vote.
    domain_weight_transformer: float = 0.5
    domain_weight_embedding: float = 1.0

    # Live offers. "auto": every source whose credentials are set; "static": bundled catalogue
    # only; or a comma-separated list among france_travail, adzuna, arbeitnow.
    offer_sources: str = "auto"
    offers_ttl_minutes: int = 360
    france_travail_client_id: str = ""
    france_travail_client_secret: str = ""
    adzuna_app_id: str = ""
    adzuna_app_key: str = ""
    cache_dir: Path = BACKEND_ROOT / "var"

    @property
    def internships_path(self) -> Path:
        return self.data_dir / "internships.json"

    @property
    def labeled_cvs_dir(self) -> Path:
        return self.data_dir / "labeled_cvs"

    @property
    def corpus_path(self) -> Path:
        return self.data_dir / "corpus" / "corpus_tech.txt"

    @property
    def ner_corpus_path(self) -> Path:
        return self.data_dir / "corpus" / "ner_corpus.txt"

    @property
    def tokenizer_path(self) -> Path:
        return self.models_dir / "tokenizer.json"

    @property
    def classifier_path(self) -> Path:
        return self.models_dir / "domain_classifier.pt"

    @property
    def metrics_path(self) -> Path:
        return self.models_dir / "metrics.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()
