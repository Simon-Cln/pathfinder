import json

import pytest

from pathfinder.judged import (
    average_precision,
    evaluate_judged,
    load_judged,
    ndcg,
    pair_accuracy,
)
from pathfinder.pipeline import ranking_weights


def test_metrics_on_known_orders():
    perfect = [True, True, False, False]
    worst = [False, False, True, True]
    assert ndcg(perfect) == 1.0 and average_precision(perfect) == 1.0
    assert pair_accuracy(perfect) == 1.0 and pair_accuracy(worst) == 0.0
    assert pair_accuracy([True, False, True, False]) == 0.75
    assert 0 < ndcg(worst) < 1 and average_precision(worst) == pytest.approx((1 / 3 + 2 / 4) / 2)
    assert ndcg([False, False]) == 0.0 and pair_accuracy([True, True]) == 0.0


@pytest.fixture
def judged_file(pipeline, sample_cv, tmp_path):
    """A data CV whose owner wants the data offers of the catalogue, not the security ones."""
    jobs = pipeline.index.jobs
    data = [j for j in jobs if "data" in j["title"].lower()][:5]
    cyber = [j for j in jobs if "cyber" in j["title"].lower() or "sécurité" in j["title"].lower()][
        :5
    ]
    assert len(data) == 5 and len(cyber) == 5
    payload = {
        "version": 1,
        "cv": {"name": "sample-data.txt", "text": sample_cv("data")},
        "judgments": [{"offer": j, "relevant": True} for j in data]
        + [{"offer": j, "relevant": False} for j in cyber],
    }
    path = tmp_path / "judged.json"
    path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    return path


def test_a_judged_set_measures_the_ranking(pipeline, settings, judged_file):
    judged = load_judged(judged_file)
    report = evaluate_judged([judged], pipeline.domains, ranking_weights(settings), None)
    assert report["cvs"] == 1 and report["judgements"] == 10 and report["skipped"] == []
    assert report["per_cv"][0]["relevant"] == 5
    # Data offers against security offers for a data CV: the ranking has to get this right.
    assert report["mean"]["pair_accuracy"] >= 0.9 and report["mean"]["precision_at_5"] >= 0.8


def test_sets_that_say_nothing_are_skipped(pipeline, settings, judged_file, tmp_path):
    payload = json.loads(judged_file.read_text(encoding="utf-8"))
    payload["judgments"] = [j for j in payload["judgments"] if j["relevant"]]  # one class only
    one_sided = tmp_path / "one-sided.json"
    one_sided.write_text(json.dumps(payload), encoding="utf-8")
    report = evaluate_judged(
        [load_judged(one_sided)], pipeline.domains, ranking_weights(settings), None
    )
    assert report["cvs"] == 0 and report["skipped"] == ["sample-data.txt"] and report["mean"] == {}

    broken = tmp_path / "broken.json"
    broken.write_text("{}", encoding="utf-8")
    with pytest.raises(ValueError):
        load_judged(broken)
