# Internship Report Notes & Chapter Guide

This file maps the project implementation directly to the 15-chapter formal internship report structure so you can assemble your report with verified facts and zero fabricated results.

## Chapter Outline

1. **Cover Page**: Project Title (*AI Text Summarizer*), Name, Roll/ID, Institution, Internship Organization, Guide Name, Date.
2. **Abstract**: 150–200 word overview covering motivation, NLP pipeline (extractive + abstractive), hierarchical chunking, and outcome metrics.
3. **Introduction**: Growth of digital text, importance of automated summarization, and scope of the minor project.
4. **Problem Statement**: Time cost of reading long texts, loss of meaning from naive truncation, and need for accessible summarization tools.
5. **Objectives**: Functional, technical, validation, and testing goals listed in `README.md`.
6. **Background and NLP Concepts**: Tokenization, stop-word removal, TF-IDF sentence scoring, Maximal Marginal Relevance (MMR), encoder-decoder Transformers (BART/DistilBART), and evaluation metrics (relevance, readability, factual fidelity, reduction percentage).
7. **Requirements**:
   - Functional: Text input, `.txt`/`.pdf` extraction, length control, copy/download, dynamic stats, error handling.
   - Non-Functional: Responsive UI, light/dark themes, fast validation, safe temporary file cleanup, no leaked secrets.
   - Hardware/Software: Python 3.10+, 4–8 GB RAM recommended for DistilBART CPU inference, modern browser.
8. **System Workflow and Architecture**:
   `User (Browser UI) -> Flask API (app.py) -> Validation & Preprocessing (summarizer.py) -> Single-Pass or Hierarchical Chunking -> DistilBART / TF-IDF+MMR -> Summary + Statistics JSON -> UI Display / Export`.
9. **Tools and Technologies**: Flask, HTML5/CSS3/JS, Hugging Face Transformers, PyTorch, NLTK, pypdf, pytest, VS Code, Git/GitHub.
10. **Implementation**: Key modules (`app.py`, `summarizer.py`, `templates/index.html`, `static/js/script.js`), formulas, and security safeguards (`secure_filename`, magic-byte PDF verification, immediate temp-file deletion).
11. **Screenshots**: Insert genuine screenshots captured from your running app (light mode, dark mode, uploaded PDF, long text chunking note, error validation banner).
12. **Testing and Results**: Paste the real terminal output of `pytest -v` into the table:
    `Test Case | Input | Expected Result | Actual Result | Status`
13. **Limitations and Future Scope**: First-run model download size, CPU latency, scanned PDF OCR limitation, future multilingual & ROUGE evaluation.
14. **Conclusion**: Summary of skills gained across NLP, ML model integration, API design, error handling, and testing.
15. **References**: Cite BART paper, Hugging Face model card, Flask, NLTK, and pypdf documentation.

## Viva / Evaluation Quick Q&A

- **What is the reduction percentage formula?**
  `((Original Word Count - Summary Word Count) / Original Word Count) * 100`.
- **How do you handle long text that exceeds model token limits?**
  Sentence-aligned chunking (`split_into_chunks`) with overlap preserves sentence boundaries, summarizes each chunk, and runs a final hierarchical synthesis pass so no trailing content is silently dropped.
- **How do you handle repetitive text?**
  Exact/near-duplicate sentences (Jaccard similarity >= 0.85) are filtered, and MMR penalizes candidates similar to already-selected sentences.
- **Why include an extractive baseline alongside abstractive summarization?**
  Extractive mode runs instantaneously with zero network or GPU requirement, serves as a reproducible NLP baseline for comparison, and ensures graceful fallback if transformer weights cannot be loaded.
