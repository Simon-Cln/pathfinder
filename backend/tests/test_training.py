import torch

from pathfinder.datasets import Example, stratified_split
from pathfinder.nlp.bpe import SPECIAL_TOKENS, BPETokenizer
from pathfinder.nlp.ner import align_labels
from pathfinder.nlp.transformer import EncoderConfig, TextEncoder, pad_batch
from pathfinder.training.classifier import finetune
from pathfinder.training.mlm import IGNORE_INDEX, mask_tokens, pack_sequences

TEXTS = {
    0: "analyse de données avec python pandas et machine learning",
    1: "audit de sécurité pentest firewall et analyse de malware",
}


def tokenizer() -> BPETokenizer:
    return BPETokenizer(200).train(list(TEXTS.values()) * 10)


def small_model(tok: BPETokenizer) -> TextEncoder:
    torch.manual_seed(0)
    config = EncoderConfig(
        vocab_size=len(tok), num_classes=2, d_model=32, n_heads=2, n_layers=1, d_ff=64
    )
    return TextEncoder(config)


def test_masking_spares_special_tokens_and_labels_only_masked_positions():
    tok = tokenizer()
    torch.manual_seed(0)
    ids = pad_batch([tok.encode(TEXTS[0]), tok.encode("python")], tok.pad_id).repeat(50, 1)
    inputs, labels = mask_tokens(ids, tok, probability=0.5)
    special = ids < len(SPECIAL_TOKENS)
    assert torch.equal(inputs[special], ids[special])
    assert (labels[special] == IGNORE_INDEX).all()
    changed = inputs != ids
    assert changed.any() and (labels[changed] == ids[changed]).all()


def test_packed_sequences_fit_the_window():
    tok = tokenizer()
    sequences = pack_sequences(tok, list(TEXTS.values()) * 20, seq_len=16)
    assert sequences and all(len(s) <= 16 for s in sequences)
    assert all(s[0] == tok.cls_id and s[-1] == tok.sep_id for s in sequences)


def test_padding_does_not_change_the_prediction():
    tok = tokenizer()
    model = small_model(tok).eval()
    ids = tok.encode(TEXTS[0])
    alone = model.forward_classify(torch.tensor([ids]))
    padded = model.forward_classify(torch.tensor([ids + [tok.pad_id] * 12]))
    assert torch.allclose(alone, padded, atol=1e-5)
    assert model.forward_mlm(torch.tensor([ids])).shape == (1, len(ids), len(tok))


def test_finetuning_learns_a_separable_task():
    tok = tokenizer()
    model = small_model(tok)
    examples = [Example(text, label) for label, text in TEXTS.items()] * 12
    history = finetune(
        model,
        tok,
        examples,
        examples,
        "cpu",
        epochs=12,
        batch_size=8,
        lr=3e-3,
        max_len=32,
        log=lambda _: None,
    )
    assert history[-1]["accuracy"] == 1.0


def test_checkpoint_round_trip(tmp_path):
    tok = tokenizer()
    model = small_model(tok).eval()
    model.save(tmp_path / "model.pt", labels=["a", "b"])
    loaded, checkpoint = TextEncoder.load(tmp_path / "model.pt")
    ids = torch.tensor([tok.encode(TEXTS[1])])
    assert torch.allclose(model.forward_classify(ids), loaded.forward_classify(ids))
    assert checkpoint["labels"] == ["a", "b"]


def test_split_is_stratified_disjoint_and_deterministic():
    examples = [Example(f"cv {label} {i}", label) for label in range(4) for i in range(20)]
    first, second = stratified_split(examples), stratified_split(examples)
    assert first == second
    assert len(first.train) + len(first.val) + len(first.test) == len(examples)
    assert not {e.text for e in first.train} & {e.text for e in first.test + first.val}
    assert {e.label for e in first.test} == {0, 1, 2, 3}


def test_ner_labels_follow_subword_pieces():
    ids, labels = align_labels([[7], [8, 9, 10], [11, 12]], [0, 1, 2])
    assert ids == [7, 8, 9, 10, 11, 12]
    assert labels == [0, 1, 2, 2, 2, 2]
