"""Byte-pair encoding tokenizer, written from scratch.

Words are split into characters (the last one carries an end-of-word marker) and the most
frequent adjacent pair is merged repeatedly until the vocabulary reaches its target size.
Training never touches the corpus on disk.
"""

import itertools
import json
import re
from collections import Counter, defaultdict
from collections.abc import Iterable
from pathlib import Path

SPECIAL_TOKENS = ("<PAD>", "<UNK>", "<CLS>", "<SEP>", "<MASK>")
EOW = "</w>"
_WORD_RE = re.compile(r"\w+[+#]*|[^\w\s]")


def pre_tokenize(text: str) -> list[str]:
    """Lowercase and split into words and punctuation marks ("c++" stays whole)."""
    return _WORD_RE.findall(text.lower())


def _merge(symbols: tuple[str, ...], pair: tuple[str, str]) -> tuple[str, ...]:
    a, b = pair
    out: list[str] = []
    i = 0
    while i < len(symbols):
        if i < len(symbols) - 1 and symbols[i] == a and symbols[i + 1] == b:
            out.append(a + b)
            i += 2
        else:
            out.append(symbols[i])
            i += 1
    return tuple(out)


class BPETokenizer:
    pad_id, unk_id, cls_id, sep_id, mask_id = range(5)

    def __init__(self, vocab_size: int = 4000) -> None:
        self.vocab_size = vocab_size
        self.id_to_token: list[str] = list(SPECIAL_TOKENS)
        self.token_to_id: dict[str, int] = {t: i for i, t in enumerate(self.id_to_token)}
        self.merges: list[tuple[str, str]] = []
        self._ranks: dict[tuple[str, str], int] = {}
        self._cache: dict[str, tuple[int, ...]] = {}

    def __len__(self) -> int:
        return len(self.id_to_token)

    # ------------------------------------------------------------------ training
    def train(self, texts: Iterable[str], min_frequency: int = 2) -> "BPETokenizer":
        word_freqs: Counter[str] = Counter()
        for text in texts:
            word_freqs.update(pre_tokenize(text))

        words = [(*w[:-1], w[-1] + EOW) for w in word_freqs]
        freqs = list(word_freqs.values())
        for symbol in sorted({s for word in words for s in word}):
            self._add_token(symbol)

        pair_counts: Counter[tuple[str, str]] = Counter()
        where: defaultdict[tuple[str, str], set[int]] = defaultdict(set)
        for i, word in enumerate(words):
            for pair in itertools.pairwise(word):
                pair_counts[pair] += freqs[i]
                where[pair].add(i)

        while len(self) < self.vocab_size and pair_counts:
            # Highest count wins; ties are broken on the pair itself, so training is deterministic.
            best, count = max(pair_counts.items(), key=lambda kv: (kv[1], kv[0]))
            if count < min_frequency:
                break
            for i in where.pop(best, ()):
                old, freq = words[i], freqs[i]
                new = _merge(old, best)
                if new == old:
                    continue
                for pair in itertools.pairwise(old):
                    pair_counts[pair] -= freq
                    if pair_counts[pair] <= 0:
                        del pair_counts[pair]
                for pair in itertools.pairwise(new):
                    pair_counts[pair] += freq
                    where[pair].add(i)
                words[i] = new
            pair_counts.pop(best, None)
            self.merges.append(best)
            self._add_token(best[0] + best[1])

        self._ranks = {pair: rank for rank, pair in enumerate(self.merges)}
        self._cache.clear()
        return self

    def _add_token(self, token: str) -> None:
        if token not in self.token_to_id:
            self.token_to_id[token] = len(self.id_to_token)
            self.id_to_token.append(token)

    # ------------------------------------------------------------------ encoding
    def _encode_word(self, word: str) -> tuple[int, ...]:
        cached = self._cache.get(word)
        if cached is not None:
            return cached
        symbols: tuple[str, ...] = (*word[:-1], word[-1] + EOW)
        while len(symbols) > 1:
            ranked = [(self._ranks[p], p) for p in itertools.pairwise(symbols) if p in self._ranks]
            if not ranked:
                break
            symbols = _merge(symbols, min(ranked)[1])
        ids = tuple(self.token_to_id.get(s, self.unk_id) for s in symbols)
        if len(self._cache) < 50_000:
            self._cache[word] = ids
        return ids

    def encode_words(self, words: Iterable[str]) -> list[list[int]]:
        """Sub-word ids for each (already split) word, without special tokens."""
        return [list(self._encode_word(w.lower())) for w in words if w]

    def encode(self, text: str, max_len: int | None = None, add_special: bool = True) -> list[int]:
        ids = [i for word in pre_tokenize(text) for i in self._encode_word(word)]
        if not add_special:
            return ids[:max_len] if max_len else ids
        if max_len:
            ids = ids[: max_len - 2]
        return [self.cls_id, *ids, self.sep_id]

    def decode(self, ids: Iterable[int]) -> str:
        tokens = [self.id_to_token[i] for i in ids if i >= len(SPECIAL_TOKENS) or i == self.unk_id]
        return "".join(tokens).replace(EOW, " ").strip()

    # ------------------------------------------------------------------ persistence
    def save(self, path: str | Path) -> None:
        payload = {
            "version": 2,
            "vocab_size": self.vocab_size,
            "vocab": self.id_to_token,
            "merges": self.merges,
        }
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Path(path).write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    @classmethod
    def load(cls, path: str | Path) -> "BPETokenizer":
        payload = json.loads(Path(path).read_text(encoding="utf-8"))
        if payload.get("version") != 2:
            raise ValueError(
                f"{path}: unsupported tokenizer format, retrain with `pathfinder-train`"
            )
        tok = cls(vocab_size=payload["vocab_size"])
        tok.id_to_token = list(payload["vocab"])
        tok.token_to_id = {t: i for i, t in enumerate(tok.id_to_token)}
        tok.merges = [tuple(pair) for pair in payload["merges"]]
        tok._ranks = {pair: rank for rank, pair in enumerate(tok.merges)}
        return tok
