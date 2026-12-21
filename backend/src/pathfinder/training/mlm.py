"""Masked-language-model pre-training of the encoder on the technical corpus."""

import random

import torch
from torch import nn

from pathfinder.nlp.bpe import SPECIAL_TOKENS, BPETokenizer
from pathfinder.nlp.transformer import TextEncoder, pad_batch
from pathfinder.training.common import batches, warmup_cosine

IGNORE_INDEX = -100


def pack_sequences(tokenizer: BPETokenizer, texts: list[str], seq_len: int) -> list[list[int]]:
    """Concatenate encoded texts (separated by <SEP>) into sequences of at most ``seq_len`` ids."""
    sequences: list[list[int]] = []
    buffer: list[int] = []
    room = seq_len - 2  # <CLS> ... <SEP>
    for text in texts:
        ids = tokenizer.encode(text, add_special=False)
        while ids:
            take = room - len(buffer)
            buffer.extend(ids[:take])
            ids = ids[take:]
            if len(buffer) >= room:
                sequences.append([tokenizer.cls_id, *buffer, tokenizer.sep_id])
                buffer = []
        if buffer and len(buffer) < room:
            buffer.append(tokenizer.sep_id)
    if len(buffer) >= 8:
        sequences.append([tokenizer.cls_id, *buffer[:room], tokenizer.sep_id])
    return sequences


def mask_tokens(
    input_ids: torch.Tensor, tokenizer: BPETokenizer, probability: float = 0.15
) -> tuple[torch.Tensor, torch.Tensor]:
    """BERT-style masking: 80% <MASK>, 10% random token, 10% unchanged. Special tokens are kept."""
    inputs = input_ids.clone()
    labels = input_ids.clone()
    maskable = input_ids >= len(SPECIAL_TOKENS)
    selected = (torch.rand(input_ids.shape) < probability) & maskable
    labels[~selected] = IGNORE_INDEX

    roll = torch.rand(input_ids.shape)
    inputs[selected & (roll < 0.8)] = tokenizer.mask_id
    randomized = selected & (roll >= 0.8) & (roll < 0.9)
    random_ids = torch.randint(len(SPECIAL_TOKENS), len(tokenizer), input_ids.shape)
    inputs[randomized] = random_ids[randomized]
    return inputs, labels


@torch.no_grad()
def evaluate_mlm(
    model: TextEncoder, tokenizer: BPETokenizer, sequences: list[list[int]], device
) -> dict:
    model.eval()
    generator_state = torch.random.get_rng_state()
    torch.manual_seed(0)  # same masks at every evaluation
    loss_sum, correct, total = 0.0, 0, 0
    for batch in batches(sequences, 64):
        inputs, labels = mask_tokens(pad_batch(batch, tokenizer.pad_id), tokenizer)
        logits = model.forward_mlm(inputs.to(device)).cpu()
        target = labels != IGNORE_INDEX
        loss_sum += nn.functional.cross_entropy(
            logits[target], labels[target], reduction="sum"
        ).item()
        correct += (logits[target].argmax(-1) == labels[target]).sum().item()
        total += int(target.sum())
    torch.random.set_rng_state(generator_state)
    return {"loss": loss_sum / max(1, total), "accuracy": correct / max(1, total)}


def pretrain_mlm(
    model: TextEncoder,
    tokenizer: BPETokenizer,
    texts: list[str],
    device,
    *,
    epochs: int = 8,
    batch_size: int = 32,
    lr: float = 1e-3,
    seq_len: int = 128,
    seed: int = 13,
    log=print,
) -> list[dict]:
    rng = random.Random(seed)
    sequences = pack_sequences(tokenizer, texts, seq_len)
    rng.shuffle(sequences)
    n_val = max(1, len(sequences) // 20)
    val, train = sequences[:n_val], sequences[n_val:]
    log(
        f"MLM: {len(train)} training sequences, {len(val)} validation sequences of <= {seq_len} tokens"
    )

    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    steps = epochs * ((len(train) + batch_size - 1) // batch_size)
    scheduler = warmup_cosine(optimizer, steps)
    history = []
    for epoch in range(1, epochs + 1):
        model.train()
        running, seen = 0.0, 0
        for batch in batches(train, batch_size, rng):
            inputs, labels = mask_tokens(pad_batch(batch, tokenizer.pad_id), tokenizer)
            logits = model.forward_mlm(inputs.to(device))
            loss = nn.functional.cross_entropy(
                logits.view(-1, logits.size(-1)),
                labels.to(device).view(-1),
                ignore_index=IGNORE_INDEX,
            )
            optimizer.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()
            running += loss.item() * len(batch)
            seen += len(batch)
        metrics = evaluate_mlm(model, tokenizer, val, device)
        history.append(
            {
                "epoch": epoch,
                "train_loss": running / seen,
                "val_loss": metrics["loss"],
                "val_accuracy": metrics["accuracy"],
            }
        )
        log(
            f"MLM epoch {epoch}/{epochs}  train loss {running / seen:.3f}  "
            f"val loss {metrics['loss']:.3f}  val masked-token accuracy {metrics['accuracy']:.3f}"
        )
    return history
