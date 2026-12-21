"""Text normalisation shared by retrieval, skill extraction and classification."""

import re
import unicodedata

STOPWORDS_FR = frozenset(
    """
    a afin ai ainsi au aussi aux avec avoir ce ces cet cette chez comme dans de des du donc elle
    elles en entre est et etc ete etre eu il ils je la le les leur leurs lors lui ma mais me mes
    mon ne nos notre nous on ont ou par pas plus pour qu que qui sa sans se ses son sont sous sur
    ta te tes ton tous tout toute toutes tres un une vers via vos votre vous y
    """.split()
)
STOPWORDS_EN = frozenset(
    """
    a about an and are as at be been by for from has have i in is it its my of on or our that the
    their this to was we were will with you your
    """.split()
)
STOPWORDS = STOPWORDS_FR | STOPWORDS_EN

# A token is alphanumeric, may carry ``+``/``#`` (c++, c#) and inner dots (node.js).
_TOKEN_RE = re.compile(r"[a-z0-9][a-z0-9+#]*(?:\.[a-z0-9+#]+)*")
_APOSTROPHES = str.maketrans({"’": "'", "‘": "'", "`": "'"})


def fold(text: str) -> str:
    """Lowercase and strip accents so that ``Sécurité`` and ``securite`` compare equal."""
    text = text.translate(_APOSTROPHES).lower()
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def tokenize(text: str, *, drop_stopwords: bool = True) -> list[str]:
    """Split folded text into retrieval tokens (stop words and single letters removed)."""
    tokens = _TOKEN_RE.findall(fold(text))
    if not drop_stopwords:
        return tokens
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


def clean_document(text: str, max_chars: int | None = None) -> str:
    """Normalise raw extracted text: unify newlines, drop control chars, squeeze blank lines."""
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
    text = "".join(ch for ch in text if ch in "\n\t" or unicodedata.category(ch)[0] != "C")
    lines = [re.sub(r"[ \t\u00a0]+", " ", line).strip() for line in text.split("\n")]
    text = re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()
    return text[:max_chars] if max_chars else text
