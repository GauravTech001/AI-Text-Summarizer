"""
summarizer.py
-------------
Modular NLP Text Summarization engine for the AI Text Summarizer Flask app.

Supports:
1. Abstractive summarization using a pretrained Hugging Face Transformers model
   (default: 'sshleifer/distilbart-cnn-12-6', configurable via SUMMARIZER_MODEL).
2. Extractive summarization (TF-IDF + sentence position + redundancy filtering)
   usable directly or as a reliable fallback when model weights cannot be loaded.
3. Sentence-aligned chunking and hierarchical summarization for long documents
   that exceed the transformer model's token limit (1024 tokens for BART/DistilBART).
4. Input validation, preprocessing, word counting, and reduction calculation.
"""

from __future__ import annotations

import logging
import math
import os
import re
from collections import Counter
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

# Optional NLP / ML dependencies (gracefully handled if missing)
try:
    import nltk
    from nltk.corpus import stopwords
    from nltk.tokenize import sent_tokenize

    NLTK_AVAILABLE = True
except ImportError:
    NLTK_AVAILABLE = False

try:
    from transformers import AutoTokenizer, pipeline

    TRANSFORMERS_AVAILABLE = True
except ImportError:
    TRANSFORMERS_AVAILABLE = False

# Configuration limits
MIN_WORD_COUNT = 20
MAX_WORD_COUNT = 25000
DEFAULT_MODEL_NAME = os.getenv("SUMMARIZER_MODEL", "sshleifer/distilbart-cnn-12-6")
CHUNK_WORD_LIMIT = 650  # Stays safely under 1024-token BART limit
CHUNK_OVERLAP_WORDS = 60

# Compact built-in stop word set so extractive mode works even without NLTK downloads
FALLBACK_STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
    "can", "could", "did", "do", "does", "doing", "done", "during", "each",
    "for", "from", "further", "had", "has", "have", "having", "he", "her",
    "here", "hers", "herself", "him", "himself", "his", "how", "i", "if", "in",
    "into", "is", "it", "its", "itself", "just", "me", "more", "most", "my",
    "myself", "no", "nor", "not", "now", "of", "off", "on", "once", "only",
    "or", "other", "our", "ours", "ourselves", "out", "over", "own", "same",
    "she", "should", "so", "some", "such", "than", "that", "the", "their",
    "theirs", "them", "themselves", "then", "there", "these", "they", "this",
    "those", "through", "to", "too", "under", "until", "up", "very", "was",
    "we", "were", "what", "when", "where", "which", "while", "who", "whom",
    "why", "will", "with", "would", "you", "your", "yours", "yourself",
    "also", "may", "might", "must", "shall", "however", "therefore", "thus",
    "because", "although", "since", "unless", "whether", "about", "after",
    "before", "between", "both", "many", "much", "such", "using", "used",
}

LENGTH_CONFIG: Dict[str, Dict[str, Any]] = {
    "short": {
        "ratio": 0.22,
        "min_length": 30,
        "max_length": 85,
        "min_sentences": 1,
        "max_sentences": 3,
    },
    "medium": {
        "ratio": 0.36,
        "min_length": 65,
        "max_length": 160,
        "min_sentences": 2,
        "max_sentences": 6,
    },
    "detailed": {
        "ratio": 0.55,
        "min_length": 120,
        "max_length": 280,
        "min_sentences": 4,
        "max_sentences": 12,
    },
}


class SummarizerError(Exception):
    """Custom exception carrying a user-friendly message and error code."""

    def __init__(self, message: str, code: str = "SUMMARIZATION_ERROR", status: int = 400):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status = status


def clean_text(text: str) -> str:
    """Normalize line breaks, strip control characters, and collapse extra spaces."""
    if not text:
        return ""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def count_words(text: str) -> int:
    """Count words accurately using whitespace tokenization."""
    cleaned = text.strip()
    if not cleaned:
        return 0
    return len(cleaned.split())


def calculate_reduction_percentage(original_words: int, summary_words: int) -> float:
    """Calculate ((original - summary) / original) * 100 rounded to 1 decimal place."""
    if original_words <= 0:
        return 0.0
    reduction = ((original_words - summary_words) / original_words) * 100.0
    return round(max(0.0, reduction), 1)


def _get_stop_words() -> set:
    if NLTK_AVAILABLE:
        try:
            return set(stopwords.words("english"))
        except LookupError:
            pass
    return FALLBACK_STOP_WORDS


def split_into_sentences(text: str) -> List[str]:
    """Split text into sentences using NLTK when available, otherwise regex."""
    cleaned = clean_text(text)
    if not cleaned:
        return []

    if NLTK_AVAILABLE:
        try:
            return [s.strip() for s in sent_tokenize(cleaned) if s.strip()]
        except LookupError:
            pass

    # Regex fallback protecting common abbreviations and decimal numbers
    protected = re.sub(r"\b(Mr|Mrs|Ms|Dr|Prof|vs|etc|e\.g|i\.e|U\.S|U\.K)\.", r"\1<DOT>", cleaned, flags=re.IGNORECASE)
    protected = re.sub(r"(\d)\.(\d)", r"\1<DOT>\2", protected)
    parts = re.split(r"(?<=[.!?])\s+|\n{2,}", protected)
    return [p.replace("<DOT>", ".").strip() for p in parts if p.strip()]


def _tokenize_content(text: str, stop_words: set) -> List[str]:
    tokens = re.findall(r"[a-zA-Z][a-zA-Z'-]{2,}", text.lower())
    return [t.strip("'-") for t in tokens if t.strip("'-") not in stop_words and len(t) >= 3]


def _jaccard_similarity(set_a: set, set_b: set) -> float:
    if not set_a or not set_b:
        return 0.0
    union = len(set_a | set_b)
    return len(set_a & set_b) / union if union else 0.0


def validate_input(text: Any) -> Tuple[str, int]:
    """Validate input text against empty, short, and excessively long constraints."""
    if not isinstance(text, str):
        raise SummarizerError("Please enter valid text to summarize.", code="INVALID_TYPE", status=400)

    cleaned = clean_text(text)
    if not cleaned:
        raise SummarizerError(
            "Please enter or upload some text before requesting a summary.",
            code="EMPTY_INPUT",
            status=400,
        )

    wc = count_words(cleaned)
    if wc < MIN_WORD_COUNT:
        raise SummarizerError(
            f"Please enter at least {MIN_WORD_COUNT} words for a meaningful summary (received {wc}).",
            code="TOO_SHORT",
            status=400,
        )

    if wc > MAX_WORD_COUNT:
        raise SummarizerError(
            f"Input has {wc:,} words, exceeding the {MAX_WORD_COUNT:,}-word limit. Please split it into smaller sections.",
            code="TOO_LONG",
            status=400,
        )

    return cleaned, wc


def split_into_chunks(
    text: str, max_words: int = CHUNK_WORD_LIMIT, overlap_words: int = CHUNK_OVERLAP_WORDS
) -> List[str]:
    """Split long text into sentence-aligned chunks with overlap so no content is silently dropped."""
    sentences = split_into_sentences(text)
    if not sentences:
        return []

    if count_words(text) <= max_words:
        return [clean_text(text)]

    chunks: List[str] = []
    current_chunk: List[str] = []
    current_words = 0

    for sentence in sentences:
        s_words = count_words(sentence)

        if s_words > max_words:
            if current_chunk:
                chunks.append(" ".join(current_chunk))
                current_chunk, current_words = [], 0
            words = sentence.split()
            step = max(1, max_words - overlap_words)
            for i in range(0, len(words), step):
                chunks.append(" ".join(words[i : i + max_words]))
            continue

        if current_words + s_words > max_words and current_chunk:
            chunks.append(" ".join(current_chunk))
            overlap: List[str] = []
            o_words = 0
            for prev in reversed(current_chunk):
                pw = count_words(prev)
                if o_words + pw > overlap_words:
                    break
                overlap.insert(0, prev)
                o_words += pw
            current_chunk = overlap
            current_words = o_words

        current_chunk.append(sentence)
        current_words += s_words

    if current_chunk:
        chunks.append(" ".join(current_chunk))

    return chunks


class TextSummarizerService:
    """Service class encapsulating both abstractive and extractive summarization."""

    def __init__(self, model_name: str = DEFAULT_MODEL_NAME):
        self.model_name = model_name
        self._pipeline = None
        self._tokenizer = None
        self._model_load_error: Optional[str] = None

    def _load_transformer_pipeline(self) -> None:
        if self._pipeline is not None:
            return
        if not TRANSFORMERS_AVAILABLE:
            raise SummarizerError(
                "Hugging Face Transformers is not installed. Run 'pip install -r requirements.txt' or use Extractive mode.",
                code="MISSING_DEPENDENCIES",
                status=503,
            )
        try:
            logger.info("Loading pretrained model: %s", self.model_name)
            self._tokenizer = AutoTokenizer.from_pretrained(self.model_name)
            self._pipeline = pipeline(
                "summarization",
                model=self.model_name,
                tokenizer=self._tokenizer,
            )
            self._model_load_error = None
        except Exception as exc:
            self._model_load_error = str(exc)
            raise SummarizerError(
                f"Unable to load the pretrained model ({self.model_name}). Ensure internet access on first run or switch to Extractive mode.",
                code="MODEL_LOAD_ERROR",
                status=503,
            ) from exc

    def extractive_summarize(self, text: str, length: str = "medium") -> str:
        """Rank sentences via TF-IDF weighting, position prior, and MMR redundancy filtering."""
        sentences = split_into_sentences(text)
        if not sentences:
            return ""
        if len(sentences) <= 2:
            return " ".join(sentences)

        cfg = LENGTH_CONFIG.get(length, LENGTH_CONFIG["medium"])
        stop_words = _get_stop_words()

        # Deduplicate exact and near-duplicate sentences
        unique_items: List[Dict[str, Any]] = []
        for idx, sent in enumerate(sentences):
            tokens = _tokenize_content(sent, stop_words)
            token_set = set(tokens)
            is_dup = any(
                item["text"].lower() == sent.lower()
                or (token_set and _jaccard_similarity(item["token_set"], token_set) >= 0.85)
                for item in unique_items
            )
            if not is_dup:
                unique_items.append(
                    {"index": idx, "text": sent, "tokens": tokens, "token_set": token_set}
                )

        if len(unique_items) == 1:
            return unique_items[0]["text"]

        # Calculate term frequencies and document frequencies
        tf_counts: Counter = Counter()
        df_counts: Counter = Counter()
        for item in unique_items:
            tf_counts.update(item["tokens"])
            df_counts.update(item["token_set"])

        max_tf = max(tf_counts.values(), default=1)
        num_docs = len(unique_items)

        scored: List[Dict[str, Any]] = []
        for item in unique_items:
            tokens = item["tokens"]
            if not tokens:
                base_score = 0.0
            else:
                raw_score = sum(
                    (tf_counts[t] / max_tf) * math.log(1.0 + num_docs / (1.0 + df_counts[t]))
                    for t in tokens
                )
                base_score = raw_score / (len(tokens) ** 0.45)

            pos_ratio = item["index"] / max(1, len(sentences) - 1)
            pos_boost = 1.25 if item["index"] == 0 else (1.10 if pos_ratio <= 0.2 else (1.06 if pos_ratio >= 0.9 else 1.0))

            wc = count_words(item["text"])
            len_penalty = 0.55 if wc < 7 else (0.85 if wc > 55 else 1.0)
            scored.append({**item, "score": base_score * pos_boost * len_penalty, "wc": wc})

        raw_target = round(len(unique_items) * cfg["ratio"])
        target_count = min(
            len(unique_items) - 1,
            max(cfg["min_sentences"], min(cfg["max_sentences"], raw_target)),
        )

        # Enforce clear Short < Medium < Detailed progression
        if length == "short":
            target_count = max(1, min(target_count, max(1, int(len(unique_items) * 0.34))))
        elif length == "medium":
            target_count = max(
                min(len(unique_items) - 1, 2),
                min(target_count, max(2, int(len(unique_items) * 0.58))),
            )
        else:
            target_count = max(min(len(unique_items) - 1, 3), target_count)

        # Greedy MMR selection to reduce redundancy
        selected: List[Dict[str, Any]] = []
        remaining = list(scored)
        while remaining and len(selected) < target_count:
            best_idx = 0
            best_mmr = float("-inf")
            for i, cand in enumerate(remaining):
                max_sim = max(
                    (_jaccard_similarity(cand["token_set"], s["token_set"]) for s in selected),
                    default=0.0,
                )
                mmr = 0.72 * cand["score"] - 0.28 * max_sim
                if mmr > best_mmr:
                    best_mmr = mmr
                    best_idx = i
            selected.append(remaining.pop(best_idx))

        selected.sort(key=lambda s: s["index"])
        return " ".join(s["text"] for s in selected)

    def _abstractive_single_chunk(self, text: str, min_len: int, max_len: int) -> str:
        self._load_transformer_pipeline()
        wc = count_words(text)
        safe_max = max(25, min(max_len, int(wc * 0.85)))
        safe_min = max(12, min(min_len, safe_max - 10))
        output = self._pipeline(
            text,
            min_length=safe_min,
            max_length=safe_max,
            do_sample=False,
            truncation=True,
        )
        return output[0]["summary_text"].strip()

    def summarize(
        self,
        raw_text: Any,
        length: str = "medium",
        mode: str = "abstractive",
        allow_fallback: bool = True,
    ) -> Dict[str, Any]:
        """Run validation, optional hierarchical chunking, and chosen summarization mode."""
        cleaned, original_words = validate_input(raw_text)
        norm_length = length if length in LENGTH_CONFIG else "medium"
        norm_mode = mode if mode in ("abstractive", "extractive") else "abstractive"
        cfg = LENGTH_CONFIG[norm_length]

        chunks = split_into_chunks(cleaned, CHUNK_WORD_LIMIT, CHUNK_OVERLAP_WORDS)
        used_chunking = len(chunks) > 1
        notes: List[str] = []
        used_fallback = False

        # Warn on heavily repetitive source text
        sentences = split_into_sentences(cleaned)
        unique_lower = {s.lower() for s in sentences}
        if len(sentences) >= 4 and len(unique_lower) <= len(sentences) * 0.55:
            notes.append("Repetitive phrasing detected in input; duplicate sentences were consolidated.")

        model_label = "Extractive TF-IDF + MMR Baseline"

        if norm_mode == "abstractive":
            try:
                model_label = self.model_name
                if used_chunking:
                    chunk_summaries = [
                        self._abstractive_single_chunk(chunk, 45, 130) for chunk in chunks
                    ]
                    combined = " ".join(chunk_summaries)
                    summary = self._abstractive_single_chunk(
                        combined, cfg["min_length"], cfg["max_length"]
                    )
                    notes.append(
                        f"Long text ({original_words:,} words) was split into {len(chunks)} chunks and summarized hierarchically."
                    )
                else:
                    summary = self._abstractive_single_chunk(
                        cleaned, cfg["min_length"], cfg["max_length"]
                    )
            except SummarizerError:
                if not allow_fallback:
                    raise
                used_fallback = True
                norm_mode = "extractive"
                model_label = "Extractive TF-IDF + MMR (Fallback)"
                notes.append(
                    "Abstractive model was unavailable; fell back cleanly to the extractive baseline."
                )
                summary = self._run_extractive_hierarchical(chunks, norm_length, used_chunking, notes)
        else:
            summary = self._run_extractive_hierarchical(chunks, norm_length, used_chunking, notes)

        summary = clean_text(summary)
        summary_words = count_words(summary)
        reduction = calculate_reduction_percentage(original_words, summary_words)

        return {
            "summary": summary,
            "mode_used": norm_mode,
            "length_option": norm_length,
            "model_name": model_label,
            "used_fallback": used_fallback,
            "used_hierarchical_chunking": used_chunking,
            "stats": {
                "original_word_count": original_words,
                "summary_word_count": summary_words,
                "reduction_percentage": reduction,
                "chunks_processed": len(chunks),
            },
            "notes": notes,
        }

    def _run_extractive_hierarchical(
        self, chunks: List[str], length: str, used_chunking: bool, notes: List[str]
    ) -> str:
        if used_chunking:
            partials = [self.extractive_summarize(chunk, "medium") for chunk in chunks]
            notes.append(
                f"Long text was split into {len(chunks)} chunks and summarized hierarchically."
            )
            return self.extractive_summarize(" ".join(partials), length)
        return self.extractive_summarize(chunks[0], length)
