import pymupdf
import pytest

from pathfinder.extraction import ExtractionError, extract_text
from pathfinder.text import clean_document

LINES = ["Camille Petit", "Étudiante en Master 2 Data & AI", "Compétences : Python, SQL, Spark"]


def test_plain_text_utf8_and_cp1252():
    text = "\n".join(LINES)
    assert extract_text(text.encode("utf-8")) == text
    assert "Étudiante" in extract_text(text.encode("cp1252"))


def test_docx(make_docx):
    assert extract_text(make_docx(LINES)).split("\n") == LINES


def test_pdf():
    document = pymupdf.open()
    page = document.new_page()
    page.insert_text((72, 72), "\n".join(LINES))
    text = extract_text(document.tobytes())
    assert "Camille Petit" in text and "Python, SQL, Spark" in text


def test_pdf_without_text_layer_is_rejected():
    document = pymupdf.open()
    document.new_page()
    with pytest.raises(ExtractionError, match="OCR") as error:
        extract_text(document.tobytes())
    assert error.value.status == 422


@pytest.mark.parametrize(
    "data",
    [
        b"\xd0\xcf\x11\xe0" + b"\x00" * 64,
        b"\x89PNG\r\n\x1a\n" + b"\x00" * 64,
        b"PK\x03\x04 not really a zip archive, just bytes",
    ],
)
def test_unsupported_files_are_rejected(data):
    with pytest.raises(ExtractionError) as error:
        extract_text(data)
    assert error.value.status == 415


def test_clean_document():
    assert clean_document("A\r\n\r\n\r\n\r\n  B\tC\x00 \n") == "A\n\nB C"
    assert len(clean_document("x" * 50, max_chars=10)) == 10
