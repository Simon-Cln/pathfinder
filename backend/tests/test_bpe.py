from pathfinder.nlp.bpe import EOW, SPECIAL_TOKENS, BPETokenizer

CORPUS = [
    "le machine learning et le deep learning",
    "machine learning en production avec python",
    "python pour le machine learning",
    "deep learning avec pytorch et python",
] * 5


def trained(vocab_size: int = 120) -> BPETokenizer:
    return BPETokenizer(vocab_size).train(CORPUS)


def test_merges_are_learned_and_applied():
    tok = trained()
    assert len(tok.merges) > 20
    # A frequent word ends up as a single sub-word token instead of one token per character.
    assert tok.encode("learning", add_special=False) == [tok.token_to_id["learning" + EOW]]


def test_vocabulary_respects_target_size():
    assert len(trained(60)) <= 60


def test_training_is_deterministic():
    assert trained().merges == trained().merges


def test_special_tokens_and_truncation():
    tok = trained()
    ids = tok.encode("python machine learning deep learning", max_len=5)
    assert len(ids) == 5
    assert ids[0] == tok.cls_id and ids[-1] == tok.sep_id
    assert [tok.id_to_token[i] for i in range(5)] == list(SPECIAL_TOKENS)


def test_decode_round_trip():
    tok = trained()
    assert tok.decode(tok.encode("machine learning avec python")) == "machine learning avec python"


def test_unknown_characters_map_to_unk():
    tok = trained()
    assert tok.unk_id in tok.encode("日本", add_special=False)


def test_unseen_word_is_split_into_known_pieces():
    tok = trained()
    ids = tok.encode("pythonic", add_special=False)
    assert len(ids) > 1 and tok.unk_id not in ids


def test_save_and_load(tmp_path):
    tok = trained()
    tok.save(tmp_path / "tokenizer.json")
    loaded = BPETokenizer.load(tmp_path / "tokenizer.json")
    text = "deep learning avec pytorch"
    assert loaded.encode(text) == tok.encode(text)
    assert len(loaded) == len(tok)
