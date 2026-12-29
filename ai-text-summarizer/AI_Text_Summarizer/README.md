# AI Text Summarizer

> **Turn Long Text Into Meaningful Insights.**

An AI-powered text summarization web application built as an AI/ML & NLP internship minor project. It supports both **abstractive summarization** (using a pretrained Hugging Face Transformer model) and **extractive summarization** (using TF-IDF weighting, position priors, and MMR redundancy filtering), plus `.txt`/`.pdf` upload extraction and hierarchical chunking for long documents.

---

## 1. Project Overview

Reading lengthy articles, academic papers, and technical reports takes significant time. This application takes raw text or uploaded documents, validates and preprocesses the content, handles documents exceeding model token limits via sentence-aligned chunking, and produces a concise summary with dynamic word-count and reduction statistics.

## 2. Problem Statement

Students, researchers, and professionals frequently work with long, unstructured documents. Manual reading and note-taking are slow, while naive truncation cuts off conclusions and critical evidence. There is a need for an accessible, reliable web tool that summarizes text accurately while keeping the entire document's meaning intact.

## 3. Objectives

- Convert lengthy text into shorter, readable, accurate summaries.
- Demonstrate practical NLP preprocessing, sentence segmentation, and summarization techniques.
- Provide both abstractive (Hugging Face Transformers) and extractive (TF-IDF + MMR) pipelines.
- Support `.txt` and `.pdf` uploads safely with clear validation errors.
- Avoid silent truncation via sentence-aligned chunking and hierarchical summarization.
- Expose transparent word count, reduction percentage, and automated evaluation tests.

## 4. Features

- Large editable text area with live word counting.
- Safe `.txt` and `.pdf` document upload and text extraction (max 5 MB; temporary files removed immediately after extraction).
- Abstractive summarization (`sshleifer/distilbart-cnn-12-6`) with extractive baseline/fallback.
- Three summary lengths: **Short**, **Medium**, and **Detailed**.
- Hierarchical chunking for long inputs exceeding model token limits.
- Statistics panel: Original word count, summary word count, reduction percentage, and chunk count.
- Copy to clipboard, Download as `.txt`, Regenerate, and Clear controls.
- Responsive Light & Dark mode interface.
- Automated `pytest` test suite covering core functionality and edge cases.

## 5. Technologies Used

- **Backend:** Python 3.10+, Flask, `python-dotenv`, `pypdf`, `gunicorn`
- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **AI / NLP:** Hugging Face `transformers`, PyTorch (`torch`), `sentencepiece`, `nltk`
- **Testing:** `pytest`
- **Tooling:** VS Code, Git, GitHub

## 6. Extractive vs. Abstractive Summarization

| Aspect | Extractive (Baseline) | Abstractive (Transformer) |
| :--- | :--- | :--- |
| How it works | Selects and orders top-ranked original sentences | Generates new sentences paraphrasing key ideas |
| Algorithm / Model | TF-IDF + position prior + MMR deduplication | `sshleifer/distilbart-cnn-12-6` (BART encoder-decoder) |
| Factual fidelity | High (verbatim source sentences) | High with occasional risk of paraphrasing errors |
| Fluency | Dependent on source sentence phrasing | Smooth, human-like transitions |
| Compute cost | Instant, runs offline on CPU | Higher memory/CPU or GPU; downloads weights once |

## 7. System Workflow

1. User enters text or uploads a `.txt` / `.pdf` file.
2. User chooses summary length (`Short` / `Medium` / `Detailed`) and mode (`Abstractive` / `Extractive`).
3. Flask validates input length, file extension, and magic headers.
4. `summarizer.py` normalizes whitespace and segments sentences.
5. Long text exceeding `CHUNK_WORD_LIMIT` is split into overlapping sentence-aligned chunks and summarized hierarchically.
6. The summary, reduction percentage, and notes are returned to the frontend for display, copy, or `.txt` download.

## 8. Installation Instructions

```bash
# 1. Navigate into the project directory
cd AI_Text_Summarizer

# 2. Create and activate a virtual environment
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
.venv\Scripts\Activate.ps1

# 3. Install dependencies
pip install -r requirements.txt

# 4. Copy environment template
cp .env.example .env

# 5. (Optional) Download NLTK tokenizer and stopwords
python -c "import nltk; nltk.download('punkt'); nltk.download('punkt_tab'); nltk.download('stopwords')"
```

## 9. How to Run the Project

```bash
python app.py
```

Open `http://127.0.0.1:5000` in your browser.

For production deployment (e.g., Render, Railway, or a Linux VM):

```bash
gunicorn app:app --bind 0.0.0.0:5000 --workers 2 --timeout 120
```

## 10. Screenshots

Capture screenshots after running the app locally and place them in `static/images/`:
- `static/images/home_light.png` — Main dashboard (Light mode)
- `static/images/home_dark.png` — Main dashboard (Dark mode)
- `static/images/summary_result.png` — Generated summary with statistics

## 11. Testing Information

Run the automated test suite with:

```bash
pytest -v
```

Test cases included in `tests/test_summarizer.py`:
1. Normal paragraph summarization (extractive mode).
2. Empty / whitespace-only input rejection.
3. Very short input rejection (< 20 words).
4. Long text hierarchical chunking verification.
5. Repetitive text consolidation & notice verification.
6. Unsupported file upload (`.exe`) rejection via Flask test client.
7. Summary length progression (`Short` < `Medium` < `Detailed`).
8. Reduction percentage formula accuracy.

*(Note: Mark tests as Passed in your internship report only after executing `pytest -v` in your own environment and recording the real terminal output.)*

## 12. Limitations

- First run of abstractive mode downloads ~1.2 GB of pretrained weights from Hugging Face.
- Scanned / image-only PDFs require OCR and cannot be parsed by `pypdf` alone.
- Extremely subtle domain jargon or sarcasm may reduce summary nuance.
- Very large documents processed sequentially on CPU may take longer to summarize.

## 13. Future Improvements

- Add OCR support (`pytesseract`) for scanned PDFs.
- Add ROUGE-1, ROUGE-2, and ROUGE-L benchmark scoring against reference summaries.
- Add multilingual summarization support (e.g., mBART / mT5).
- Export summaries as formatted PDF or DOCX reports.

## 14. References

- Hugging Face Transformers Documentation: https://huggingface.co/docs/transformers
- DistilBART CNN 12-6 Model Card: https://huggingface.co/sshleifer/distilbart-cnn-12-6
- Lewis et al. (2020), *BART: Denoising Sequence-to-Sequence Pre-training for Natural Language Generation, Translation, and Comprehension*.
- NLTK Documentation: https://www.nltk.org/
- Flask Documentation: https://flask.palletsprojects.com/

## 15. AI Tools and Model Usage Disclosure

- **Pretrained Model:** `sshleifer/distilbart-cnn-12-6` (Hugging Face) for abstractive summarization.
- **Fallback Algorithm:** Custom TF-IDF + position prior + MMR extractive summarizer implemented in `summarizer.py`.
- **Libraries:** Flask, Transformers, PyTorch, SentencePiece, NLTK, pypdf, python-dotenv, pytest.
- **Development Assistance:** Code architecture and starter implementation were prepared with AI coding assistance and should be reviewed, tested locally, and explained in your own words during internship evaluation.
