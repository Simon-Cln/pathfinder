"""``pathfinder-train``: tokenizer -> MLM pre-training -> domain fine-tuning.

uv run pathfinder-train all          # full pipeline (a few minutes on a laptop)
uv run pathfinder-train finetune --no-pretrain
uv run pathfinder-train ner          # experimental skill tagger
"""

import argparse
import json
import time

import torch

from pathfinder.config import get_settings
from pathfinder.datasets import (
    DOMAINS,
    load_corpus_blocks,
    load_labeled_cvs,
    stratified_split,
    weak_offer_examples,
)
from pathfinder.nlp.bpe import BPETokenizer
from pathfinder.nlp.transformer import EncoderConfig, TextEncoder, best_device
from pathfinder.training.classifier import evaluate, finetune
from pathfinder.training.common import set_seed
from pathfinder.training.mlm import pretrain_mlm
from pathfinder.training.ner import train_ner

MLM_CHECKPOINT = "encoder_mlm.pt"
MAX_LEN = 384


def _unlabelled_texts(settings, split) -> list[str]:
    """Corpus used for the tokenizer and MLM: technical corpus + training CVs (never val/test)."""
    return load_corpus_blocks(settings.corpus_path) + [e.text for e in split.train]


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="pathfinder-train", description=__doc__.split("\n")[0])
    parser.add_argument("stage", choices=["all", "tokenizer", "pretrain", "finetune", "ner"])
    parser.add_argument("--vocab-size", type=int, default=4000)
    parser.add_argument("--mlm-epochs", type=int, default=40)
    parser.add_argument("--epochs", type=int, default=25)
    parser.add_argument("--seed", type=int, default=13)
    parser.add_argument("--device", default="auto", help="auto, cpu, mps or cuda")
    parser.add_argument("--no-pretrain", action="store_true", help="fine-tune from random weights")
    args = parser.parse_args(argv)

    settings = get_settings()
    settings.models_dir.mkdir(parents=True, exist_ok=True)
    device = best_device() if args.device == "auto" else torch.device(args.device)
    set_seed(args.seed)
    split = stratified_split(load_labeled_cvs(settings.labeled_cvs_dir), seed=args.seed)
    print(
        f"device: {device} | CVs: {len(split.train)} train / {len(split.val)} val / {len(split.test)} test"
    )
    started = time.perf_counter()

    if args.stage in ("all", "tokenizer"):
        tokenizer = BPETokenizer(args.vocab_size).train(_unlabelled_texts(settings, split))
        tokenizer.save(settings.tokenizer_path)
        print(
            f"tokenizer: {len(tokenizer)} tokens, {len(tokenizer.merges)} merges -> {settings.tokenizer_path}"
        )
    else:
        tokenizer = BPETokenizer.load(settings.tokenizer_path)

    if args.stage == "ner":
        model, _ = train_ner(tokenizer, settings.ner_corpus_path, device, seed=args.seed)
        torch.save(model.state_dict(), settings.models_dir / "ner_tagger.pt")
        return

    config = EncoderConfig(
        vocab_size=len(tokenizer), num_classes=len(DOMAINS), pad_id=tokenizer.pad_id
    )
    model = TextEncoder(config).to(device)
    mlm_path = settings.models_dir / MLM_CHECKPOINT
    report: dict = {"seed": args.seed, "vocab_size": len(tokenizer), "pretrained": False}

    if args.stage in ("all", "pretrain") and not args.no_pretrain:
        history = pretrain_mlm(
            model,
            tokenizer,
            _unlabelled_texts(settings, split),
            device,
            epochs=args.mlm_epochs,
            seed=args.seed,
        )
        model.save(mlm_path)
        report["mlm"] = history[-1]
    if args.stage == "pretrain":
        return

    if args.stage == "finetune" and not args.no_pretrain and mlm_path.exists():
        model, _ = TextEncoder.load(mlm_path, device)
    report["pretrained"] = not args.no_pretrain and (args.stage == "all" or mlm_path.exists())

    offers = weak_offer_examples(load_corpus_blocks(settings.corpus_path))
    history = finetune(
        model,
        tokenizer,
        split.train,
        split.val,
        device,
        extra=offers,
        epochs=args.epochs,
        max_len=MAX_LEN,
        seed=args.seed,
    )
    report["parameters"] = sum(p.numel() for p in model.parameters())
    report["epochs_run"] = len(history)
    report["val"] = evaluate(model, tokenizer, split.val, device, MAX_LEN)
    report["test"] = evaluate(model, tokenizer, split.test, device, MAX_LEN)
    model.save(settings.classifier_path, labels=list(DOMAINS), max_len=MAX_LEN, training=report)
    (settings.models_dir / "training_report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(
        f"classifier saved to {settings.classifier_path} ({report['parameters']:,} parameters) | "
        f"test accuracy {report['test']['accuracy']:.3f}, macro-F1 {report['test']['macro_f1']:.3f} | "
        f"{time.perf_counter() - started:.0f}s"
    )


if __name__ == "__main__":
    main()
