"""Turn an uploaded CV (PDF, DOCX or plain text) into text, entirely in memory."""

import io
import zipfile
from xml.etree import ElementTree

import pymupdf

_W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
_MAX_DOCX_XML_BYTES = 20 * 1024 * 1024


class ExtractionError(ValueError):
    """The file cannot be read as a CV. ``status`` is the HTTP status to answer with."""

    def __init__(self, message: str, status: int = 422) -> None:
        super().__init__(message)
        self.status = status


def detect_kind(data: bytes) -> str:
    if data.startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(b"PK\x03\x04"):
        return "docx"
    if data.startswith(b"\xd0\xcf\x11\xe0"):
        raise ExtractionError("Legacy .doc files are not supported: export to PDF or DOCX.", 415)
    if b"\x00" in data[:4096]:
        raise ExtractionError("Unsupported file type: upload a PDF, DOCX or TXT file.", 415)
    return "text"


def _pdf_text(data: bytes) -> str:
    try:
        with pymupdf.open(stream=data, filetype="pdf") as document:
            if document.needs_pass:
                raise ExtractionError("This PDF is password-protected.")
            return "\n".join(page.get_text() for page in document)
    except ExtractionError:
        raise
    except Exception as exc:
        raise ExtractionError("This PDF could not be read (corrupted file?).") from exc


def _docx_text(data: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            info = archive.getinfo("word/document.xml")
            if info.file_size > _MAX_DOCX_XML_BYTES:
                raise ExtractionError("This DOCX file is too large.", 413)
            root = ElementTree.fromstring(archive.read(info))
    except ExtractionError:
        raise
    except (KeyError, zipfile.BadZipFile, ElementTree.ParseError) as exc:
        raise ExtractionError("This file is not a valid DOCX document.", 415) from exc

    paragraphs = []
    for paragraph in root.iter(f"{_W}p"):
        parts = []
        for node in paragraph.iter():
            if node.tag == f"{_W}t":
                parts.append(node.text or "")
            elif node.tag in (f"{_W}tab", f"{_W}br"):
                parts.append(" ")
        paragraphs.append("".join(parts))
    return "\n".join(paragraphs)


def _plain_text(data: bytes) -> str:
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def extract_text(data: bytes) -> str:
    """Raw text of a CV file. Raises :class:`ExtractionError` when nothing usable is found."""
    kind = detect_kind(data)
    text = {"pdf": _pdf_text, "docx": _docx_text, "text": _plain_text}[kind](data)
    if len(text.strip()) < 40:
        hint = " Scanned PDFs need OCR first." if kind == "pdf" else ""
        raise ExtractionError(f"No readable text was found in this file.{hint}")
    return text
