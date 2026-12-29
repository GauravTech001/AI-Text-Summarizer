"""
Unit tests for AI Text Summarizer (Python / Flask backend).
Run with: pytest -v
"""

import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import app
from summarizer import (
    SummarizerError,
    TextSummarizerService,
    calculate_reduction_percentage,
    count_words,
    split_into_chunks,
    validate_input,
)

service = TextSummarizerService()


def test_normal_paragraph_extractive():
    text = (
        "Natural Language Processing is a branch of artificial intelligence that enables computers "
        "to read, interpret, and generate human language. Over the past decade, transformer-based "
        "architectures have improved translation, sentiment analysis, and text summarization. "
        "Students and researchers rely on automated summarization to review lengthy papers quickly "
        "while preserving key findings. Effective summarization reduces reading time without "
        "distorting the author's original thesis or omitting vital supporting evidence."
    )
    result = service.summarize(text, length="short", mode="extractive")
    assert result["summary"]
    assert result["stats"]["summary_word_count"] < result["stats"]["original_word_count"]
    assert result["stats"]["reduction_percentage"] > 0


def test_empty_input_rejected():
    try:
        validate_input("   \n\t  ")
        assert False, "Expected SummarizerError for empty input"
    except SummarizerError as err:
        assert err.code == "EMPTY_INPUT"


def test_short_input_rejected():
    try:
        validate_input("AI summarization helps students read faster.")
        assert False, "Expected SummarizerError for short input"
    except SummarizerError as err:
        assert err.code == "TOO_SHORT"


def test_long_text_chunking_hierarchical():
    paragraph = (
        "Climate adaptation strategies combine urban greening, resilient infrastructure, and early "
        "warning systems to protect communities from extreme weather events. Engineers analyze "
        "historical rainfall patterns and thermal maps to prioritize drainage upgrades. Local "
        "governments partner with universities to track effectiveness and distribute resources fairly. "
    )
    long_text = " ".join(f"Section {i}: {paragraph}" for i in range(1, 20))
    chunks = split_into_chunks(long_text, max_words=650, overlap_words=60)
    assert len(chunks) >= 2

    result = service.summarize(long_text, length="medium", mode="extractive")
    assert result["used_hierarchical_chunking"] is True
    assert result["stats"]["chunks_processed"] >= 2
    assert result["stats"]["summary_word_count"] < result["stats"]["original_word_count"]


def test_repetitive_text_deduplicated():
    text = " ".join(
        [
            "Solar panels reduce carbon emissions across modern electricity grids.",
            "Solar panels reduce carbon emissions across modern electricity grids.",
            "Solar panels reduce carbon emissions across modern electricity grids.",
            "Battery storage stabilizes power supply when sunlight fluctuates.",
            "Battery storage stabilizes power supply when sunlight fluctuates.",
            "Grid modernization connects renewable generation with urban demand centers.",
        ]
    )
    result = service.summarize(text, length="short", mode="extractive")
    assert any("repetitive" in note.lower() for note in result["notes"])
    assert result["stats"]["summary_word_count"] > 0


def test_unsupported_file_upload_rejected():
    client = app.test_client()
    response = client.post(
        "/api/upload",
        data={"file": (io.BytesIO(b"binary"), "script.exe")},
        content_type="multipart/form-data",
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "UNSUPPORTED_FILE_TYPE"


def test_summary_length_progression():
    text = (
        "Automated testing is essential for building reliable software applications used in production. "
        "Unit tests verify individual functions in isolation so developers detect regressions immediately. "
        "Integration tests confirm that separate modules such as databases and APIs work together properly. "
        "End-to-end tests simulate realistic user workflows in a browser from login to data export. "
        "Continuous integration servers execute test suites automatically on every pull request. "
        "Clear failure logs reduce debugging time and improve confidence during scheduled releases. "
        "Teams that balance unit, integration, and end-to-end coverage ship faster with fewer defects. "
        "Over-reliance on fragile UI tests slows pipelines down and creates maintenance overhead."
    )
    short = service.summarize(text, length="short", mode="extractive")
    medium = service.summarize(text, length="medium", mode="extractive")
    detailed = service.summarize(text, length="detailed", mode="extractive")
    assert short["stats"]["summary_word_count"] < medium["stats"]["summary_word_count"]
    assert medium["stats"]["summary_word_count"] < detailed["stats"]["summary_word_count"]


def test_reduction_percentage_formula():
    assert calculate_reduction_percentage(100, 35) == 65.0
    assert calculate_reduction_percentage(0, 0) == 0.0
    assert count_words("One two three four") == 4
