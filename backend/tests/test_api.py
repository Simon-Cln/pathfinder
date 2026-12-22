import pytest
from fastapi.testclient import TestClient

from pathfinder.api import app
from pathfinder.config import get_settings


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_health(client):
    body = client.get("/health").json()
    assert body["status"] == "ok" and body["internships"] > 50
    assert body["offers"]["live"] is False and body["offers"]["count"] == body["internships"]
    assert body["semantic_loaded"] is False


def test_analyze_pasted_text(client, sample_cv):
    response = client.post("/api/v1/analyze", data={"text": sample_cv("data"), "top_k": 3})
    assert response.status_code == 200
    body = response.json()
    assert body["domain"]["domain"] == "Data"
    assert len(body["matches"]) == 3
    assert all(0 <= m["score"] <= 1 for m in body["matches"])
    assert body["profile"]["skills"] and 0 <= body["profile"]["completeness"] <= 100
    assert body["file_name"] == "Texte collé"
    assert body["offers_ranked"] == 93 and body["matches"][0]["reasons"]


def test_analyze_uploaded_docx(client, sample_cv, make_docx):
    paragraphs = [line for line in sample_cv("cyber").split("\n") if line.strip()]
    files = {"file": ("cv.docx", make_docx(paragraphs), "application/octet-stream")}
    body = client.post("/api/v1/analyze", files=files).json()
    assert body["domain"]["domain"] == "Cyber"
    assert body["file_name"] == "cv.docx"


def test_non_technical_cv_gets_no_matches(client, sample_cv):
    body = client.post("/api/v1/analyze", data={"text": sample_cv("commercial")}).json()
    assert body["domain"]["domain"] == "Other" and body["matches"] == []


def test_missing_input(client):
    assert client.post("/api/v1/analyze", data={"top_k": 5}).status_code == 400


def test_unsupported_file_type(client):
    files = {"file": ("photo.png", b"\x89PNG\r\n\x1a\n" + b"\x00" * 32, "image/png")}
    response = client.post("/api/v1/analyze", files=files)
    assert response.status_code == 415 and "PDF" in response.json()["detail"]


def test_file_too_large(client):
    files = {"file": ("big.txt", b"a" * (get_settings().max_upload_bytes + 1), "text/plain")}
    assert client.post("/api/v1/analyze", files=files).status_code == 413


def test_top_k_is_validated(client, sample_cv):
    assert (
        client.post("/api/v1/analyze", data={"text": sample_cv("data"), "top_k": 0}).status_code
        == 422
    )


def test_cover_letter_from_an_analysis(client, sample_cv):
    analysis = client.post("/api/v1/analyze", data={"text": sample_cv("software")}).json()
    match = analysis["matches"][0]
    payload = {
        "profile": analysis["profile"],
        "title": match["title"],
        "company": match["company"],
        "location": match["location"],
        "matched_skills": match["matched_skills"],
        "missing_skills": match["missing_skills"],
        "name": "Lucas Bernard",
    }
    response = client.post("/api/v1/cover-letter", json=payload)
    assert response.status_code == 200
    letter = response.json()["letter"]
    assert match["company"] in letter and letter.rstrip().endswith("Lucas Bernard")


def test_samples_can_be_analyzed(client):
    samples = client.get("/api/v1/samples").json()
    assert {s["id"] for s in samples} == {"data", "cyber", "software", "commercial"}
    files = {"file": ("sample-data.txt", samples[0]["text"].encode(), "text/plain")}
    assert client.post("/api/v1/analyze", files=files).json()["domain"]["domain"] == "Data"


def test_manual_refresh_is_rate_limited(client):
    first = client.post("/api/v1/offers/refresh")
    assert first.status_code == 200 and first.json()["count"] > 50
    assert client.post("/api/v1/offers/refresh").status_code == 429


def test_recent_offers(client):
    offers = client.get("/api/v1/offers/recent", params={"limit": 4}).json()
    assert len(offers) == 4 and all(o["title"] and o["id"] for o in offers)
    assert client.get("/api/v1/offers/recent", params={"limit": 99}).status_code == 422


def test_analyze_takes_filters_and_reports_exclusions(client, sample_cv):
    form = {"text": sample_cv("data"), "top_k": "100", "country": "DE"}
    body = client.post("/api/v1/analyze", data=form).json()
    assert body["matches"] == [] and body["excluded"] == {"country": body["offers_total"]}

    form = {
        "text": sample_cv("data"),
        "top_k": "100",
        "location": "Paris",
        "strict_location": "true",
    }
    body = client.post("/api/v1/analyze", data=form).json()
    assert body["matches"] and body["excluded"].get("place", 0) > 0
    assert body["shortlist"] == {"threshold": 0.5, "size": 10}
    assert {"country", "contract", "remote", "language", "evidence", "years"} <= set(
        body["matches"][0]
    )


def test_analyze_takes_a_request(client, sample_cv):
    form = {"text": sample_cv("data"), "top_k": "20", "request": "computer vision"}
    body = client.post("/api/v1/analyze", data=form).json()
    assert body["request"] == "computer vision" and body["weights"]["request"] > 0
    assert body["request_terms"][0]["term"] == "computer vision"
    assert body["matches"][0]["breakdown"]["request"] is not None


def test_a_corrected_profile_wins_over_what_was_read(client, sample_cv):
    import json

    plain = client.post("/api/v1/analyze", data={"text": sample_cv("data"), "top_k": "5"}).json()
    dropped = plain["profile"]["skills"][0]
    corrections = {
        "name": "Sam Dupont",
        "headline": "Data scientist",
        "add_skills": ["LLM", "Tableau de bord maison"],
        "remove_skills": [dropped],
    }
    form = {"text": sample_cv("data"), "top_k": "5", "profile": json.dumps(corrections)}
    body = client.post("/api/v1/analyze", data=form).json()
    assert (
        body["profile"]["name"] == "Sam Dupont" and body["profile"]["headline"] == "Data scientist"
    )
    assert dropped not in body["profile"]["skills"]
    # An added skill is filed under its usual name when it has one, kept as typed otherwise.
    assert (
        "LLMs" in body["profile"]["skills"]
        and "Tableau de bord maison" in body["profile"]["skills"]
    )

    bad = client.post("/api/v1/analyze", data={"text": sample_cv("data"), "profile": "[1]"})
    assert bad.status_code == 400
