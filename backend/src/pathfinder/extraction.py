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
        raise ExtractionError(
            "Les anciens fichiers .doc ne sont pas pris en charge : exportez en PDF ou DOCX.", 415
        )
    if b"\x00" in data[:4096]:
        raise ExtractionError(
            "Format non pris en charge : envoyez un fichier PDF, DOCX ou TXT.", 415
        )
    return "text"


def _pdf_text(data: bytes) -> str:
    try:
        with pymupdf.open(stream=data, filetype="pdf") as document:
            if document.needs_pass:
                raise ExtractionError("Ce PDF est protégé par un mot de passe.")
            return "\n".join(page.get_text() for page in document)
    except ExtractionError:
        raise
    except Exception as exc:
        raise ExtractionError("Ce PDF n’a pas pu être lu (fichier corrompu ?).") from exc


def _docx_text(data: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            info = archive.getinfo("word/document.xml")
            if info.file_size > _MAX_DOCX_XML_BYTES:
                raise ExtractionError("Ce fichier DOCX est trop volumineux.", 413)
            root = ElementTree.fromstring(archive.read(info))
    except ExtractionError:
        raise
    except (KeyError, zipfile.BadZipFile, ElementTree.ParseError) as exc:
        raise ExtractionError("Ce fichier n’est pas un document DOCX valide.", 415) from exc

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
        hint = (
            " Un PDF scanné doit d’abord passer par une reconnaissance de caractères (OCR)."
            if kind == "pdf"
            else ""
        )
        raise ExtractionError(f"Aucun texte lisible n’a été trouvé dans ce fichier.{hint}")
    return text
