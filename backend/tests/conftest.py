import io
import os
import zipfile
from xml.sax.saxutils import escape

import pytest

# The default suite is hermetic: no model download, no call to a job API. The semantic layer
# has its own tests, enabled with PATHFINDER_TEST_SEMANTIC=1.
os.environ["PATHFINDER_SEMANTIC"] = "false"
os.environ["PATHFINDER_OFFER_SOURCES"] = "static"

from pathfinder.config import get_settings
from pathfinder.pipeline import Pipeline


@pytest.fixture(scope="session")
def settings():
    return get_settings()


@pytest.fixture(scope="session")
def pipeline(settings):
    return Pipeline(settings)


@pytest.fixture(scope="session")
def sample_cv(settings):
    def read(name: str) -> str:
        return (settings.data_dir / "samples" / f"{name}.txt").read_text(encoding="utf-8")

    return read


@pytest.fixture
def make_docx():
    def build(paragraphs: list[str]) -> bytes:
        body = "".join(f"<w:p><w:r><w:t>{escape(p)}</w:t></w:r></w:p>" for p in paragraphs)
        xml = (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            f"<w:body>{body}</w:body></w:document>"
        )
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("word/document.xml", xml)
        return buffer.getvalue()

    return build
