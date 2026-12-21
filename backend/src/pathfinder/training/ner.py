"""Training of the experimental BiLSTM skill tagger.

Corpus format: one sentence per line, ``token label token label ...`` with labels
0 = O, 1 = B-SKILL, 2 = I-SKILL.
"""

import random
from pathlib import Path

import torch
from torch import nn

from pathfinder.nlp.bpe import BPETokenizer
from pathfinder.nlp.ner import IGNORE_INDEX, SkillTagger, align_labels
from pathfinder.training.common import batches


def read_corpus(path: Path) -> list[tuple[list[str], list[int]]]:
    sentences = []
    for line in path.read_text(encoding="utf-8").splitlines():
        parts = line.split()
        if len(parts) >= 2 and len(parts) % 2 == 0:
            sentences.append((parts[0::2], [int(label) for label in parts[1::2]]))
    return sentences


def _collate(
    batch: list[tuple[list[int], list[int]]], pad_id: int
) -> tuple[torch.Tensor, torch.Tensor]:
    width = max(len(ids) for ids, _ in batch)
    ids = torch.tensor([i + [pad_id] * (width - len(i)) for i, _ in batch])
    labels = torch.tensor([tags + [IGNORE_INDEX] * (width - len(tags)) for _, tags in batch])
    return ids, labels


def train_ner(
    tokenizer: BPETokenizer,
    corpus_path: Path,
    device,
    *,
    epochs: int = 30,
    lr: float = 3e-3,
    seed: int = 13,
    log=print,
) -> tuple[SkillTagger, dict]:
    rng = random.Random(seed)
    data = [
        align_labels(tokenizer.encode_words(words), labels)
        for words, labels in read_corpus(corpus_path)
    ]
    rng.shuffle(data)
    n_val = max(1, len(data) // 5)
    val, train = data[:n_val], data[n_val:]

    model = SkillTagger(len(tokenizer), pad_id=tokenizer.pad_id).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr)
    for _ in range(epochs):
        model.train()
        for batch in batches(train, 8, rng):
            ids, labels = _collate(batch, tokenizer.pad_id)
            logits = model(ids.to(device))
            loss = nn.functional.cross_entropy(
                logits.view(-1, logits.size(-1)),
                labels.to(device).view(-1),
                ignore_index=IGNORE_INDEX,
            )
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()

    model.eval()
    tp = fp = fn = 0
    with torch.no_grad():
        for batch in batches(val, 8):
            ids, labels = _collate(batch, tokenizer.pad_id)
            predicted = model(ids.to(device)).argmax(-1).cpu()
            valid = labels != IGNORE_INDEX
            tp += int(((predicted > 0) & (labels > 0) & valid).sum())
            fp += int(((predicted > 0) & (labels == 0) & valid).sum())
            fn += int(((predicted == 0) & (labels > 0) & valid).sum())
    precision = tp / max(1, tp + fp)
    recall = tp / max(1, tp + fn)
    metrics = {
        "train_sentences": len(train),
        "val_sentences": len(val),
        "skill_token_precision": round(precision, 3),
        "skill_token_recall": round(recall, 3),
    }
    log(f"NER: {metrics}")
    return model, metrics
