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
    # Set on the first answers given by a person (specs/007): on those, an offer's field said
    # most about whether it was wanted, and shared keywords said nothing.
    weight_text: float = 0.05
    weight_semantic: float = 0.25
    weight_skills: float = 0.25
    weight_domain: float = 0.45
    location_bonus: float = 0.05
    # Weight of what the candidate asks for in their own words, when they do. Not measured.
    weight_request: float = 1.0

    # Semantic layer: multilingual embeddings, and a cross-encoder that re-scores the shortlist.
    semantic: bool = True
    embedding_model: str = "intfloat/multilingual-e5-small"
    reranker_model: str = "cross-encoder/mmarco-mMiniLMv2-L12-H384-v1"
    rerank: bool = True
    # Offers read by the re-ranker, and the most a client can ask for: each carries all its
    # signals, so a client can re-weight the ranking without another request.
    rerank_top_n: int = 100
    # A light touch: on the judged answers 0.1 ordered more pairs correctly than 0, 0.2 or 0.3.
    weight_rerank: float = 0.1

    # Votes of the three domain classifiers (0 disables one).
    domain_weight_lexical: float = 1.0
    # The in-house transformer was trained on French CVs only and is the weakest voter on
    # other inputs (2/6 on the English samples), so it counts for half a vote.
    domain_weight_transformer: float = 0.5
    domain_weight_embedding: float = 1.0

    # Live offers. "auto": every source whose credentials are set; "static": bundled catalogue
    # only; or a comma-separated list among france_travail, adzuna, companies, arbeitnow.
    offer_sources: str = "auto"
    offers_ttl_minutes: int = 360
    france_travail_client_id: str = ""
    france_travail_client_secret: str = ""
    adzuna_app_id: str = ""
    adzuna_app_key: str = ""
    # Calls to Adzuna allowed per day, all refreshes included (a refresh makes 12). The free
    # plan allows more; this keeps a wide margin and survives restarts.
    adzuna_daily_calls: int = 40
    cache_dir: Path = BACKEND_ROOT / "var"

    # What an offer must satisfy to be ranked at all ("any" lifts a constraint). A request can
    # override the country, the contracts and the place.
    filter_countries: str = "FR"
    filter_contracts: str = "internship,apprenticeship"
    filter_languages: str = "fr,en"
    max_offer_age_days: int = 45
    # Offers scoring at least this much, and at most this many, are "worth applying to". The
    # threshold is a setting, not a calibrated value: no human-judged set exists yet.
    shortlist_threshold: float = 0.5
    shortlist_size: int = 10

    @property
    def skills_vocabulary_path(self) -> Path:
        return self.data_dir / "esco_digital_skills.json"

    @property
    def companies_path(self) -> Path:
        return self.data_dir / "companies.json"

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
