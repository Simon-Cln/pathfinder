"""Fine-tuning of the encoder for domain classification, with a held-out validation set."""

import copy
import random

import torch
from sklearn.metrics import accuracy_score, f1_score
from torch import nn

from pathfinder.datasets import DOMAINS, Example
from pathfinder.nlp.bpe import SPECIAL_TOKENS, BPETokenizer
from pathfinder.nlp.transformer import TextEncoder, pad_batch
from pathfinder.training.common import batches, warmup_cosine


def classification_report(labels: list[int], predictions: list[int]) -> dict:
    per_class = f1_score(
        labels, predictions, labels=list(range(len(DOMAINS))), average=None, zero_division=0
    )
    return {
        "accuracy": round(float(accuracy_score(labels, predictions)), 4),
        "macro_f1": round(float(per_class.mean()), 4),
        "f1": {
            domain: round(float(score), 4) for domain, score in zip(DOMAINS, per_class, strict=True)
        },
        "n": len(labels),
    }


def augment(text: str, rng: random.Random, drop: float = 0.3) -> str:
    """Drop and reorder lines, so the classifier learns from content rather than CV layout."""
    lines = [line for line in text.split("\n") if line.strip()]
    kept = [line for line in lines if rng.random() >= drop]
    if len(kept) < 3:
        kept = lines
    if rng.random() < 0.5:
        rng.shuffle(kept)
    return "\n".join(kept)


@torch.no_grad()
def evaluate(
    model: TextEncoder, tokenizer: BPETokenizer, examples: list[Example], device, max_len: int
) -> dict:
    model.eval()
    predictions: list[int] = []
    loss_sum = 0.0
    for batch in batches(examples, 32):
        ids = pad_batch(
            [tokenizer.encode(e.text, max_len=max_len) for e in batch], tokenizer.pad_id
        )
        logits = model.forward_classify(ids.to(device)).cpu()
        loss_sum += nn.functional.cross_entropy(
            logits, torch.tensor([e.label for e in batch]), reduction="sum"
        ).item()
        predictions.extend(logits.argmax(-1).tolist())
    report = classification_report([e.label for e in examples], predictions)
    report["loss"] = round(loss_sum / max(1, len(examples)), 4)
    return report


def finetune(
    model: TextEncoder,
    tokenizer: BPETokenizer,
    train: list[Example],
    val: list[Example],
    device,
    *,
    extra: list[Example] | None = None,
    epochs: int = 25,
    batch_size: int = 16,
    lr: float = 3e-4,
    max_len: int = 384,
    token_dropout: float = 0.1,
    patience: int = 6,
    seed: int = 13,
    log=print,
) -> list[dict]:
    """Trains in place and leaves ``model`` with the weights of the best validation epoch.

    ``extra`` holds weakly-labelled examples (corpus offers); each epoch draws as many of them
    as there are CVs, so the model also sees domain vocabulary outside the CV templates.
    """
    rng = random.Random(seed)
    extra = extra or []
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    per_epoch = len(train) + min(len(extra), len(train))
    steps = epochs * ((per_epoch + batch_size - 1) // batch_size)
    scheduler = warmup_cosine(optimizer, steps)

    best_key, best_state, stale = None, None, 0
    history = []
    for epoch in range(1, epochs + 1):
        model.train()
        running = 0.0
        drawn = rng.sample(extra, min(len(extra), len(train)))
        encoded = [
            (tokenizer.encode(augment(e.text, rng), max_len=max_len), e.label)
            for e in [*train, *drawn]
        ]
        for batch in batches(encoded, batch_size, rng):
            ids = pad_batch([ids for ids, _ in batch], tokenizer.pad_id)
            # Regularisation: hide a few tokens so the model cannot lean on a single keyword.
            hidden = (torch.rand(ids.shape) < token_dropout) & (ids >= len(SPECIAL_TOKENS))
            ids[hidden] = tokenizer.mask_id
            labels = torch.tensor([label for _, label in batch])
            loss = nn.functional.cross_entropy(
                model.forward_classify(ids.to(device)), labels.to(device)
            )
            optimizer.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()
            running += loss.item() * len(batch)

        report = evaluate(model, tokenizer, val, device, max_len)
        history.append({"epoch": epoch, "train_loss": round(running / len(encoded), 4), **report})
        log(
            f"classifier epoch {epoch}/{epochs}  train loss {running / len(encoded):.3f}  "
            f"val loss {report['loss']:.3f}  val macro-F1 {report['macro_f1']:.3f}"
        )
        key = (report["macro_f1"], -report["loss"])
        if best_key is None or key > best_key:
            best_key, stale = key, 0
            best_state = copy.deepcopy({k: v.cpu() for k, v in model.state_dict().items()})
        else:
            stale += 1
            if stale >= patience:
                log(f"early stop: no validation improvement for {patience} epochs")
                break
    if best_state is not None:
        model.load_state_dict(best_state)
    return history
