"""BiLSTM skill tagger (experimental: trained by ``pathfinder-train ner``, not used for serving)."""

from torch import nn

NER_LABELS = ("O", "B-SKILL", "I-SKILL")
IGNORE_INDEX = -100


class SkillTagger(nn.Module):
    def __init__(self, vocab_size: int, hidden_dim: int = 128, pad_id: int = 0) -> None:
        super().__init__()
        self.embedding = nn.Embedding(vocab_size, hidden_dim, padding_idx=pad_id)
        self.lstm = nn.LSTM(hidden_dim, hidden_dim, batch_first=True, bidirectional=True)
        self.classifier = nn.Linear(hidden_dim * 2, len(NER_LABELS))

    def forward(self, input_ids):
        hidden, _ = self.lstm(self.embedding(input_ids))
        return self.classifier(hidden)


def align_labels(
    word_pieces: list[list[int]], word_labels: list[int]
) -> tuple[list[int], list[int]]:
    """Spread word-level labels over sub-word pieces.

    The first piece keeps the word label; the following pieces of a skill word continue the
    entity (``I-SKILL``) and the following pieces of an ``O`` word stay ``O``.
    """
    ids: list[int] = []
    labels: list[int] = []
    for pieces, label in zip(word_pieces, word_labels, strict=True):
        continuation = 0 if label == 0 else 2
        ids.extend(pieces)
        labels.extend([label] + [continuation] * (len(pieces) - 1))
    return ids, labels
