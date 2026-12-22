"""Ranking of internship offers against a CV, in two stages.

Stage 1 scores every offer on up to four signals, each in [0, 1]:

* ``text``     – lexical relevance: BM25 and TF-IDF cosine, each scaled by the best offer;
* ``semantic`` – cosine between multilingual embeddings of a short profile summary and of the
  opening of the offer, rescaled over the catalogue (finds an offer that describes the same
  work in other words, or in another language);
* ``skills``   – share of the offer's skills found in the CV;
* ``domain``   – probability that the offer belongs to the CV's domain.

Stage 2 hands the shortlist to a cross-encoder, which reads the profile summary and the offer
together (the summary is written in the language of each offer) and blends its relevance into
the final score. Unlike the stage-1 signals it is an absolute judgement, so a catalogue with
nothing relevant yields low scores instead of a flattering "best of a bad lot".

Without the semantic models, stage 1 runs on the three other signals and stage 2 is skipped.
"""

import re
from dataclasses import dataclass, field

import numpy as np
from rank_bm25 import BM25Okapi
from sklearn.decomposition import PCA, TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel

from pathfinder.datasets import DOMAINS
from pathfinder.domain import DomainClassifier
from pathfinder.offers.facts import (
    Filters,
    contract_of,
    country_of,
    in_area,
    is_remote,
    language_of,
    years_required,
)
from pathfinder.semantic import SemanticModels
from pathfinder.skills import SkillExtractor, implied_skills
from pathfinder.text import detect_language, fold, tokenize

MAX_INFERRED_SKILLS = 12
# Fewer skills than this read from an offer's text say too little to score coverage on.
MIN_INFERRED_SKILLS = 3
# Characters of an offer read by the domain classifiers and the re-ranker: the opening of a
# posting says what the job is, the rest is mostly company presentation and perks.
HEAD_CHARS = 700
# Coverage assumed for an offer whose skills are unknown, when no other offer gives a reference.
UNKNOWN_COVERAGE = 0.25


@dataclass(frozen=True)
class Weights:
    text: float = 0.15
    semantic: float = 0.30
    skills: float = 0.35
    domain: float = 0.20
    location_bonus: float = 0.05
    rerank: float = 0.3
    rerank_top_n: int = 100
    # What the candidate asked for in their own words, when they did.
    request: float = 1.0


@dataclass
class Match:
    id: str
    title: str
    company: str
    location: str
    duration: str
    description: str
    required_skills: list[str]
    source: str
    experience_level: str
    url: str
    posted_at: str
    score: float
    breakdown: dict[str, float | None]
    matched_skills: list[str] = field(default_factory=list)
    missing_skills: list[str] = field(default_factory=list)
    skills_inferred: bool = False
    location_match: bool = False
    reasons: list[dict[str, str]] = field(default_factory=list)
    # Where the offer sits around the candidate on the map: offers with similar content
    # share a direction (radians), and the distance is the score.
    x: float = 0.0
    y: float = 0.0
    offer_domain: str = ""
    country: str = ""
    contract: str = ""
    remote: bool = False
    language: str = ""
    years: int | None = None
    evidence: list[dict] = field(default_factory=list)
    implied_skills: list[dict] = field(default_factory=list)


def _list(items: list[str], limit: int = 3) -> str:
    shown = ", ".join(items[:limit])
    return f"{shown} et {len(items) - limit} autres" if len(items) > limit else shown


def explain(
    *,
    domain: str,
    content: float,
    semantic_available: bool,
    domain_fit: float,
    matched: list[str],
    missing: list[str],
    rerank: float | None,
    located: bool,
    implied: list[dict] | None = None,
    wanted: float | None = None,
) -> list[dict[str, str]]:
    """The score put into words: what speaks for this offer, and what speaks against it.

    Each reason is ``{"tone": "positive" | "negative" | "neutral", "text": ...}``.
    """
    reasons: list[tuple[str, str]] = []
    # What was asked for comes first: it is what the person is looking at the list for.
    if wanted is not None:
        if wanted >= 0.6:
            reasons.append(("positive", "Proche de votre demande"))
        elif wanted < 0.3:
            reasons.append(("negative", "Loin de votre demande"))
    implied = implied or []
    total = len(matched) + len(missing) + len(implied)
    if total == 0:
        reasons.append(("neutral", "L’offre ne cite aucune compétence précise"))
    elif not missing and not implied:
        reasons.append(
            ("positive", f"Toutes les compétences demandées sont dans votre CV ({_list(matched)})")
        )
    elif matched:
        reasons.append(
            (
                "positive",
                f"{len(matched)} des {total} compétences sont dans votre CV : {_list(matched)}",
            )
        )
        reasons.append(("negative", f"Absent de votre CV : {_list(missing)}"))
    elif missing:
        reasons.append(
            ("negative", f"Aucune de ses compétences n’est dans votre CV ({_list(missing)})")
        )
    if implied:
        # Not written in the CV, but a short step from what it shows.
        close = _list([f"{item['skill']} (vous citez {item['source']})" for item in implied])
        reasons.append(
            ("neutral", f"Pas écrit dans votre CV, mais proche de ce que vous faites : {close}")
        )

    if content >= 0.5:
        closeness = "Très proche" if content >= 0.75 else "Proche"
        basis = (
            "de votre profil par ce qu’elle décrit"
            if semantic_available
            else "de votre CV par le vocabulaire"
        )
        reasons.append(("positive", f"{closeness} {basis}"))
    elif content < 0.3:
        reasons.append(("negative", "Sa description a peu en commun avec votre profil"))

    if domain_fit >= 0.5:
        reasons.append(("positive", f"Un poste en {domain}, comme votre profil"))
    elif domain_fit < 0.25:
        reasons.append(("negative", f"Ne ressemble pas à un poste en {domain}"))

    if rerank is not None:
        if rerank >= 0.6:
            reasons.append(("positive", "Confirmé par une seconde lecture, plus attentive"))
        elif rerank < 0.1:
            reasons.append(("negative", "Une seconde lecture, plus attentive, la juge peu adaptée"))
    if located:
        reasons.append(("positive", "À l’endroit que vous cherchez"))
    return [{"tone": tone, "text": text} for tone, text in reasons]


def _scale(values: np.ndarray) -> np.ndarray:
    top = float(values.max()) if values.size else 0.0
    return values / top if top > 0 else np.zeros_like(values, dtype=float)


def _min_max(values: np.ndarray) -> np.ndarray:
    low, high = float(values.min()), float(values.max())
    return (values - low) / (high - low) if high > low else np.ones_like(values, dtype=float)


_REQUEST_SPLIT_RE = re.compile(r"[,;/]|\bou\b|\bor\b|\bet\b|\band\b")
# Words of a request that say "I want", not what is wanted.
_REQUEST_FILLER = frozenset(
    "plutot trouve trouver moi veux voudrais cherche recherche offre offres liee liees lie lies "
    "stage stages alternance alternances poste postes domaine autour find looking want jobs job "
    "offers offer related rather internship internships position positions field around".split()
)


def request_terms(request: str) -> list[str]:
    """The things a request names ("computer vision", "world models"), filler words removed."""
    terms = []
    for part in _REQUEST_SPLIT_RE.split(fold(request)):
        words = [w for w in tokenize(part) if w not in _REQUEST_FILLER]
        if words and len(words) <= 4:
            terms.append(" ".join(words))
    return list(dict.fromkeys(terms))


# Share of a skill credited when the CV does not state it but states one that leads to it.
IMPLIED_CREDIT = 0.5


class InternshipIndex:
    def __init__(
        self,
        jobs: list[dict],
        skills: SkillExtractor,
        domains: DomainClassifier,
        weights: Weights,
        semantic: SemanticModels | None = None,
    ) -> None:
        self.jobs = [job for job in jobs if job.get("title")]
        self.skills = skills
        self.weights = weights
        self.semantic = semantic

        documents = [self._document(job) for job in self.jobs]
        self._documents = documents
        self._bm25 = BM25Okapi([tokenize(doc) or ["-"] for doc in documents]) if documents else None
        self._tfidf = TfidfVectorizer(analyzer=tokenize, sublinear_tf=True)
        self._job_vectors = self._tfidf.fit_transform(documents) if documents else None

        # (canonical name, display label) of each skill expected by an offer. Offers from live
        # sources rarely list skills: they are then read from the offer text.
        self._job_skills: list[list[tuple[str, str]]] = []
        self._inferred: list[bool] = []
        for job, document in zip(self.jobs, documents, strict=True):
            declared = job.get("required_skills") or []
            if declared:
                pairs = list(dict.fromkeys((skills.canonical(s), s) for s in declared))
            else:
                found = skills.extract(document)[:MAX_INFERRED_SKILLS]
                pairs = (
                    [(name, name) for name in found] if len(found) >= MIN_INFERRED_SKILLS else []
                )
            self._job_skills.append(pairs)
            self._inferred.append(not declared)

        self._heads = [self._head(job) for job in self.jobs]
        self._languages = [detect_language(head) for head in self._heads]
        # Old cached offers carry no country or contract: they are read again here.
        self._facts = [
            {
                "country": job.get("country") or country_of(job.get("location", "")),
                "contract": job.get("contract") or contract_of(job.get("title", "")),
                "remote": is_remote(job.get("location", ""), job.get("title", "")),
                "language": language_of(head),
                "years": years_required(job.get("title", ""), job.get("description", "")),
            }
            for job, head in zip(self.jobs, self._heads, strict=True)
        ]
        self.last_excluded: dict[str, int] = {}
        self.last_request_terms: list[dict] = []
        self._embeddings = semantic.embed_passages(self._heads) if semantic and documents else None
        self._job_domains = (
            domains.predict_proba(self._heads, self._embeddings)
            if documents
            else np.zeros((0, len(DOMAINS)))
        )
        self._layout()
        self.last_origin = (0.0, 0.0)

    def _layout(self) -> None:
        """Places every offer on a plane, from the two main axes of variation of the catalogue.

        Offers that talk about the same things end up near each other. It is a layout aid, not
        a measurement: two dimensions cannot hold everything the embeddings know.
        """
        count = len(self.jobs)
        self._project = None
        if count < 3:
            turn = np.linspace(0, 2 * np.pi, count, endpoint=False)
            self._plane = np.stack([np.cos(turn), np.sin(turn)], axis=1) * 0.6
        else:
            features = self._embeddings if self._embeddings is not None else self._job_vectors
            reducer = PCA if self._embeddings is not None else TruncatedSVD
            model = reducer(n_components=2, random_state=13).fit(features)
            raw = model.transform(features)
            centre = raw.mean(axis=0)
            scale = float(np.quantile(np.abs(raw - centre), 0.95)) or 1.0
            # Half true distance, half rank: offers keep their neighbours, yet the map is
            # used edge to edge instead of leaving most of them in one heap at the centre.
            ordered = np.sort(raw, axis=0)
            even = np.linspace(-1.0, 1.0, count)

            def project(rows) -> np.ndarray:
                values = model.transform(rows)
                true = np.clip((values - centre) / scale, -1.25, 1.25)
                rank = np.stack(
                    [np.interp(values[:, k], ordered[:, k], even) for k in range(2)], axis=1
                )
                return 0.4 * true + 0.6 * rank

            self._plane = project(features)
            self._project = project

    @staticmethod
    def _document(job: dict) -> str:
        title = job.get("title", "")
        skills = " ".join(job.get("required_skills") or [])
        return f"{title}. {title}. {job.get('description', '')} {skills}".strip()

    @staticmethod
    def _head(job: dict) -> str:
        skills = ", ".join(job.get("required_skills") or [])
        return f"{job.get('title', '')}. {job.get('description', '')[:HEAD_CHARS]} {skills}".strip()

    def __len__(self) -> int:
        return len(self.jobs)

    def rank(
        self,
        cv_text: str,
        cv_skills: list[str],
        domain: str,
        top_k: int = 5,
        location: str | None = None,
        query_vector: np.ndarray | None = None,
        queries: dict[str, str] | None = None,
        filters: Filters | None = None,
        request: str = "",
        request_vector: np.ndarray | None = None,
    ) -> list[Match]:
        """``queries``: profile summary per language (``fr``, ``en``); ``query_vector``: its embedding."""
        if not self.jobs:
            return []
        w = self.weights
        tokens = list(dict.fromkeys(tokenize(cv_text)))
        bm25 = _scale(np.clip(self._bm25.get_scores(tokens), 0, None))
        cosine = _scale(linear_kernel(self._tfidf.transform([cv_text]), self._job_vectors)[0])
        text = (bm25 + cosine) / 2
        domain_fit = self._job_domains[:, DOMAINS.index(domain)]

        use_semantic = self._embeddings is not None and query_vector is not None
        semantic = _min_max(self._embeddings @ query_vector) if use_semantic else None
        # Without embeddings, the lexical signal carries the whole "content" weight.
        w_text = w.text if use_semantic else w.text + w.semantic
        w_semantic = w.semantic if use_semantic else 0.0

        owned = set(cv_skills)
        # Skills the CV does not state but that follow from what it states count for half.
        near = implied_skills(self.skills.canonical(s) for s in cv_skills)
        coverage = np.zeros(len(self.jobs))
        has_skills = np.zeros(len(self.jobs), dtype=bool)
        for i, pairs in enumerate(self._job_skills):
            if pairs:
                has_skills[i] = True
                stated = sum(name in owned for name, _ in pairs)
                close = sum(name in near and name not in owned for name, _ in pairs)
                coverage[i] = (stated + IMPLIED_CREDIT * close) / len(pairs)

        # An offer whose skills are unknown is credited with the average coverage of the others:
        # not knowing must not rank above a partial match.
        known = coverage[has_skills]
        assumed = float(known.mean()) if known.size else UNKNOWN_COVERAGE
        # What the candidate asked for ("rather computer vision"): closeness of each offer to
        # that sentence, by meaning when the model is on, by shared words otherwise.
        wanted = None
        if request.strip():
            if self._embeddings is not None and request_vector is not None:
                wanted = _min_max(self._embeddings @ request_vector)
            else:
                wanted = _scale(
                    linear_kernel(self._tfidf.transform([request]), self._job_vectors)[0]
                )
            # A two-word request is a thin thing to compare by meaning alone. An offer that
            # names what was asked for is close to it by definition: fully so when its title
            # does, largely so when only its text does.
            terms = [
                re.compile(rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])")
                for term in request_terms(request)
            ]
            if terms:
                named = np.array(
                    [
                        1.0
                        if any(t.search(fold(job.get("title", ""))) for t in terms)
                        else 0.75
                        if any(t.search(fold(doc)) for t in terms)
                        else 0.0
                        for job, doc in zip(self.jobs, self._documents, strict=True)
                    ]
                )
                wanted = np.maximum(0.8 * wanted, named)
        w_request = w.request if wanted is not None else 0.0

        content = w_text * text + (w_semantic * semantic if use_semantic else 0.0)
        base = (
            content
            + w.skills * np.where(has_skills, coverage, assumed)
            + w.domain * domain_fit
            + (w_request * wanted if wanted is not None else 0.0)
        ) / (w_text + w_semantic + w.skills + w.domain + w_request)

        located = np.array([in_area(job.get("location", ""), location or "") for job in self.jobs])
        base = np.minimum(1.0, base + w.location_bonus * located)

        # Hard filters: an offer that fails one is never ranked, however well it scores.
        excluded: dict[str, int] = {}
        eligible = np.ones(len(self.jobs), dtype=bool)
        if filters is not None:
            for i, job in enumerate(self.jobs):
                reason = filters.rejects(
                    self._facts[i], job.get("location", ""), job.get("posted_at", "")
                )
                if reason:
                    eligible[i] = False
                    excluded[reason] = excluded.get(reason, 0) + 1
        self.last_excluded = excluded
        if not eligible.any():
            return []

        # How many of the offers shown actually name each thing asked for: a ranking by
        # meaning always has a first, even when nothing fits, and the person should know.
        self.last_request_terms = [
            {
                "term": term,
                "offers": int(
                    sum(
                        bool(re.search(rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])", fold(doc)))
                        for doc, ok in zip(self._documents, eligible, strict=True)
                        if ok
                    )
                ),
            }
            for term in request_terms(request)
        ]

        ranked = np.argsort(-np.where(eligible, base, -1.0), kind="stable")
        shortlist = ranked[: min(int(eligible.sum()), max(top_k, w.rerank_top_n))]
        rerank = None
        final = base.copy()
        self.last_assumed_coverage = assumed
        # Where the candidate stands on the same plane as the offers.
        if self._project is None:
            self.last_origin = (0.0, 0.0)
        elif self._embeddings is None:
            origin = self._project(self._tfidf.transform([cv_text]))[0]
            self.last_origin = (round(float(origin[0]), 4), round(float(origin[1]), 4))
        elif query_vector is not None:
            origin = self._project(query_vector[None, :])[0]
            self.last_origin = (round(float(origin[0]), 4), round(float(origin[1]), 4))
        if use_semantic and queries and w.rerank > 0:
            pairs = [
                (queries.get(self._languages[i], queries["en"]), self._heads[i]) for i in shortlist
            ]
            rerank = self.semantic.rerank(pairs)
            if rerank is not None:
                final[shortlist] = (1 - w.rerank) * base[shortlist] + w.rerank * rerank

        order = sorted(range(len(shortlist)), key=lambda k: (-final[shortlist[k]], shortlist[k]))
        matches = []
        for k in order[:top_k]:
            i = int(shortlist[k])
            job = self.jobs[i]
            pairs = self._job_skills[i]
            matched = [label for name, label in pairs if name in owned]
            implied = [
                {"skill": label, "source": near[name]}
                for name, label in pairs
                if name not in owned and name in near
            ]
            missing = [label for name, label in pairs if name not in owned and name not in near]
            matches.append(
                Match(
                    id=str(job.get("id", i)),
                    title=job["title"],
                    company=job.get("company", ""),
                    location=job.get("location", ""),
                    duration=job.get("duration", ""),
                    description=job.get("description", ""),
                    required_skills=[label for _, label in pairs],
                    source=job.get("source", ""),
                    experience_level=job.get("experience_level", ""),
                    url=job.get("url", ""),
                    posted_at=job.get("posted_at", ""),
                    score=round(float(final[i]), 4),
                    breakdown={
                        "text": round(float(text[i]), 4),
                        "semantic": round(float(semantic[i]), 4) if use_semantic else None,
                        "skills": round(float(coverage[i]), 4) if has_skills[i] else None,
                        "domain": round(float(domain_fit[i]), 4),
                        "rerank": round(float(rerank[k]), 4) if rerank is not None else None,
                        "request": round(float(wanted[i]), 4) if wanted is not None else None,
                    },
                    matched_skills=matched,
                    missing_skills=missing,
                    implied_skills=implied,
                    skills_inferred=self._inferred[i],
                    location_match=bool(located[i]),
                    x=round(float(self._plane[i, 0]), 4),
                    y=round(float(self._plane[i, 1]), 4),
                    offer_domain=DOMAINS[int(np.argmax(self._job_domains[i]))],
                    **self._facts[i],
                    reasons=explain(
                        domain=domain,
                        content=float(semantic[i] if use_semantic else text[i]),
                        semantic_available=use_semantic,
                        domain_fit=float(domain_fit[i]),
                        matched=matched,
                        missing=missing,
                        rerank=float(rerank[k]) if rerank is not None else None,
                        located=bool(located[i]),
                        implied=implied,
                        wanted=float(wanted[i]) if wanted is not None else None,
                    ),
                )
            )
        return matches
