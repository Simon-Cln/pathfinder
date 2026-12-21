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

    # Ranking weights (text relevance / skill coverage / domain agreement).
    weight_text: float = 0.45
    weight_skills: float = 0.35
    weight_domain: float = 0.20
    location_bonus: float = 0.05

    # Share of the transformer in the domain ensemble (0 disables it).
    neural_weight: float = 0.5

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
