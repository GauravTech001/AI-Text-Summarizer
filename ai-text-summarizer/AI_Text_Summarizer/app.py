"""
app.py
------
Flask web application backend for AI Text Summarizer.
Provides routes for:
- GET  /                   -> Render main interface
- POST /api/summarize      -> Summarize submitted text (abstractive or extractive)
- POST /api/upload         -> Safely extract text from uploaded .txt or .pdf files
- GET  /api/health         -> Return server health status
"""

from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Tuple

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.utils import secure_filename

from summarizer import SummarizerError, TextSummarizerService, clean_text, count_words

try:
    from pypdf import PdfReader

    PYPDF_AVAILABLE = True
except ImportError:
    PYPDF_AVAILABLE = False

load_dotenv()

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {".txt", ".pdf"}
MAX_CONTENT_LENGTH_MB = 5

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_CONTENT_LENGTH_MB * 1024 * 1024
app.config["SECRET_KEY"] = os.getenv("FLASK_SECRET_KEY", os.urandom(32).hex())

summarizer_service = TextSummarizerService()


def is_allowed_file(filename: str) -> bool:
    return Path(filename).suffix.lower() in ALLOWED_EXTENSIONS


def extract_text_from_file(filepath: Path) -> Tuple[str, int | None]:
    """Extract clean readable text from .txt or .pdf files safely."""
    ext = filepath.suffix.lower()

    if ext == ".txt":
        raw_bytes = filepath.read_bytes()
        if b"\x00" in raw_bytes[:1024]:
            raise SummarizerError(
                "The uploaded .txt file appears to contain binary data rather than plain text.",
                code="INVALID_TEXT_FILE",
                status=400,
            )
        text = raw_bytes.decode("utf-8", errors="replace")
        return clean_text(text), None

    if ext == ".pdf":
        if not PYPDF_AVAILABLE:
            raise SummarizerError(
                "PDF extraction dependency (pypdf) is not installed. Run 'pip install -r requirements.txt'.",
                code="MISSING_PDF_LIBRARY",
                status=503,
            )
        header = filepath.read_bytes()[:5]
        if header != b"%PDF-":
            raise SummarizerError(
                "The uploaded file does not have a valid PDF header.",
                code="INVALID_PDF_HEADER",
                status=400,
            )
        try:
            reader = PdfReader(str(filepath))
            if reader.is_encrypted:
                raise SummarizerError(
                    "This PDF is password-protected and cannot be read automatically.",
                    code="ENCRYPTED_PDF",
                    status=400,
                )
            pages = [page.extract_text() or "" for page in reader.pages]
            return clean_text("\n\n".join(pages)), len(reader.pages)
        except SummarizerError:
            raise
        except Exception as exc:
            raise SummarizerError(
                "Could not read text from this PDF. It may be corrupted or scanned/image-only.",
                code="PDF_READ_ERROR",
                status=400,
            ) from exc

    raise SummarizerError(
        "Unsupported file type. Please upload a .txt or .pdf document.",
        code="UNSUPPORTED_FILE_TYPE",
        status=400,
    )


@app.errorhandler(RequestEntityTooLarge)
def handle_file_too_large(_error):
    return (
        jsonify(
            {
                "error": f"Uploaded file exceeds the {MAX_CONTENT_LENGTH_MB} MB size limit.",
                "code": "FILE_TOO_LARGE",
            }
        ),
        400,
    )


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "model": summarizer_service.model_name})


@app.route("/api/summarize", methods=["POST"])
def api_summarize():
    payload = request.get_json(silent=True) or {}
    text = payload.get("text", "")
    length = payload.get("length", "medium")
    mode = payload.get("mode", "abstractive")
    allow_fallback = bool(payload.get("allow_fallback", True))

    try:
        result = summarizer_service.summarize(
            text,
            length=length,
            mode=mode,
            allow_fallback=allow_fallback,
        )
        return jsonify(result)
    except SummarizerError as err:
        return jsonify({"error": err.message, "code": err.code}), err.status
    except Exception:
        logger.exception("Unexpected error during summarization")
        return (
            jsonify(
                {
                    "error": "An unexpected error occurred while generating the summary. Please try again.",
                    "code": "INTERNAL_ERROR",
                }
            ),
            500,
        )


@app.route("/api/upload", methods=["POST"])
def api_upload():
    if "file" not in request.files:
        return jsonify({"error": "No file was uploaded.", "code": "NO_FILE"}), 400

    uploaded = request.files["file"]
    if not uploaded.filename:
        return jsonify({"error": "Please choose a valid .txt or .pdf file.", "code": "EMPTY_FILENAME"}), 400

    safe_name = secure_filename(uploaded.filename)
    if not safe_name or not is_allowed_file(safe_name):
        return (
            jsonify(
                {
                    "error": "Unsupported file format. Please upload only .txt or .pdf documents.",
                    "code": "UNSUPPORTED_FILE_TYPE",
                }
            ),
            400,
        )

    temp_path = (UPLOAD_DIR / safe_name).resolve()
    if not str(temp_path).startswith(str(UPLOAD_DIR) + os.sep):
        return jsonify({"error": "Invalid upload filename.", "code": "INVALID_PATH"}), 400

    try:
        uploaded.save(str(temp_path))
        extracted_text, page_count = extract_text_from_file(temp_path)
        if not extracted_text:
            return (
                jsonify(
                    {
                        "error": "No readable text could be extracted from this file.",
                        "code": "EMPTY_DOCUMENT",
                    }
                ),
                400,
            )
        return jsonify(
            {
                "filename": safe_name,
                "text": extracted_text,
                "word_count": count_words(extracted_text),
                "page_count": page_count,
            }
        )
    except SummarizerError as err:
        return jsonify({"error": err.message, "code": err.code}), err.status
    except Exception:
        logger.exception("Unexpected error during file upload")
        return jsonify({"error": "Failed to process the uploaded file.", "code": "UPLOAD_ERROR"}), 500
    finally:
        # Always remove temporary uploaded files after extraction for privacy/security
        if temp_path.exists():
            try:
                temp_path.unlink()
            except OSError:
                pass


if __name__ == "__main__":
    debug_mode = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    port = int(os.getenv("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=debug_mode)
