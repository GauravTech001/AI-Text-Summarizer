// server.ts
import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import JSZip from "jszip";
import { createServer as createViteServer } from "vite";
import { extractText as extractPdfText } from "unpdf";

// server/summarizerEngine.ts
import { GoogleGenAI } from "@google/genai";
var MIN_WORD_COUNT = 20;
var MAX_WORD_COUNT = 25e3;
var CHUNK_WORD_LIMIT = 900;
var CHUNK_OVERLAP_WORDS = 80;
var ABSTRACTIVE_MODEL = "gemini-helium";
var STOP_WORDS = /* @__PURE__ */ new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "been",
  "being",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "doing",
  "done",
  "during",
  "each",
  "for",
  "from",
  "further",
  "had",
  "has",
  "have",
  "having",
  "he",
  "her",
  "here",
  "hers",
  "herself",
  "him",
  "himself",
  "his",
  "how",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "itself",
  "just",
  "me",
  "more",
  "most",
  "my",
  "myself",
  "no",
  "nor",
  "not",
  "now",
  "of",
  "off",
  "on",
  "once",
  "only",
  "or",
  "other",
  "our",
  "ours",
  "ourselves",
  "out",
  "over",
  "own",
  "same",
  "she",
  "should",
  "so",
  "some",
  "such",
  "than",
  "that",
  "the",
  "their",
  "theirs",
  "them",
  "themselves",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "through",
  "to",
  "too",
  "under",
  "until",
  "up",
  "very",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "while",
  "who",
  "whom",
  "why",
  "will",
  "with",
  "would",
  "you",
  "your",
  "yours",
  "yourself",
  "yourselves",
  "also",
  "may",
  "might",
  "must",
  "shall",
  "well",
  "even",
  "still",
  "however",
  "therefore",
  "thus",
  "hence",
  "because",
  "although",
  "though",
  "since",
  "unless",
  "whether",
  "about",
  "above",
  "after",
  "again",
  "against",
  "all",
  "am",
  "any",
  "both",
  "between",
  "before",
  "below",
  "down",
  "few",
  "many",
  "much",
  "one",
  "two",
  "three",
  "first",
  "second",
  "new",
  "used",
  "using",
  "use",
  "make",
  "made",
  "like",
  "often",
  "within",
  "without",
  "across",
  "toward",
  "towards",
  "among",
  "upon",
  "per",
  "via"
]);
var ABBREVIATIONS = [
  "Mr.",
  "Mrs.",
  "Ms.",
  "Dr.",
  "Prof.",
  "Sr.",
  "Jr.",
  "St.",
  "vs.",
  "etc.",
  "e.g.",
  "i.e.",
  "U.S.",
  "U.K.",
  "Ph.D.",
  "Fig.",
  "No.",
  "Vol.",
  "Inc.",
  "Ltd."
];
var sharedAiClient = null;
function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
  }
  return sharedAiClient;
}
function cleanText(input) {
  return input.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
function countWords(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}
function calculateReductionPercentage(originalWords, summaryWords) {
  if (originalWords <= 0) return 0;
  const pct = (originalWords - summaryWords) / originalWords * 100;
  return Math.round(Math.max(0, pct) * 10) / 10;
}
function splitIntoSentences(text) {
  const cleaned = cleanText(text);
  if (!cleaned) return [];
  let masked = cleaned;
  const dotPlaceholder = "\u2024";
  for (const abbr of ABBREVIATIONS) {
    const escaped = abbr.replace(/\./g, "\\.");
    const regex = new RegExp(`\\b${escaped}`, "gi");
    masked = masked.replace(regex, (match) => match.replace(/\./g, dotPlaceholder));
  }
  masked = masked.replace(/(\d)\.(\d)/g, `$1${dotPlaceholder}$2`);
  const rawParts = masked.split(/(?<=[.!?])\s+|\n{2,}/).map((part) => part.replace(new RegExp(dotPlaceholder, "g"), ".").replace(/\s+/g, " ").trim()).filter((part) => part.length > 0);
  const sentences = [];
  for (const part of rawParts) {
    if (part.length < 4 && sentences.length > 0) {
      sentences[sentences.length - 1] += " " + part;
    } else {
      sentences.push(part);
    }
  }
  return sentences;
}
function tokenizeContent(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").split(/\s+/).map((w) => w.replace(/^['-]+|['-]+$/g, "")).filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}
function extractKeyTerms(text, limit = 6) {
  const tokens = tokenizeContent(text);
  if (tokens.length === 0) return [];
  const freq = /* @__PURE__ */ new Map();
  for (const token of tokens) {
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }
  return Array.from(freq.entries()).map(([term, count]) => ({
    term,
    score: count * (1 + Math.min(term.length, 10) * 0.03)
  })).sort((a, b) => b.score - a.score).slice(0, limit).map((entry) => entry.term);
}
function tokenJaccardSimilarity(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
function validateInputText(rawText) {
  if (typeof rawText !== "string") {
    return {
      code: "INVALID_TYPE",
      message: "Please enter valid text to summarize.",
      status: 400
    };
  }
  const cleaned = cleanText(rawText);
  if (!cleaned) {
    return {
      code: "EMPTY_INPUT",
      message: "Please enter or upload some text before requesting a summary.",
      status: 400
    };
  }
  const wordCount = countWords(cleaned);
  if (wordCount < MIN_WORD_COUNT) {
    return {
      code: "TOO_SHORT",
      message: `Please provide at least ${MIN_WORD_COUNT} words for a meaningful summary (currently ${wordCount} word${wordCount === 1 ? "" : "s"}).`,
      status: 400
    };
  }
  if (wordCount > MAX_WORD_COUNT) {
    return {
      code: "TOO_LONG",
      message: `Your input contains ${wordCount.toLocaleString()} words, which exceeds the ${MAX_WORD_COUNT.toLocaleString()}-word limit. Please split the document into smaller sections and try again.`,
      status: 400
    };
  }
  return null;
}
function splitIntoChunks(text, maxWords = CHUNK_WORD_LIMIT, overlapWords = CHUNK_OVERLAP_WORDS) {
  const sentences = splitIntoSentences(text);
  if (sentences.length === 0) return [];
  const totalWords = countWords(text);
  if (totalWords <= maxWords) {
    return [cleanText(text)];
  }
  const chunks = [];
  let currentChunk = [];
  let currentWords = 0;
  for (const sentence of sentences) {
    const sWords = countWords(sentence);
    if (sWords > maxWords) {
      if (currentChunk.length > 0) {
        chunks.push(currentChunk.join(" "));
        currentChunk = [];
        currentWords = 0;
      }
      const words = sentence.split(/\s+/);
      for (let i = 0; i < words.length; i += maxWords - overlapWords) {
        chunks.push(words.slice(i, i + maxWords).join(" "));
      }
      continue;
    }
    if (currentWords + sWords > maxWords && currentChunk.length > 0) {
      chunks.push(currentChunk.join(" "));
      const overlap = [];
      let oWords = 0;
      for (let i = currentChunk.length - 1; i >= 0; i--) {
        const w = countWords(currentChunk[i]);
        if (oWords + w > overlapWords) break;
        overlap.unshift(currentChunk[i]);
        oWords += w;
      }
      currentChunk = [...overlap];
      currentWords = oWords;
    }
    currentChunk.push(sentence);
    currentWords += sWords;
  }
  if (currentChunk.length > 0) {
    chunks.push(currentChunk.join(" "));
  }
  return chunks;
}
function getLengthProfile(length) {
  switch (length) {
    case "short":
      return {
        ratio: 0.22,
        minSentences: 1,
        maxSentences: 3,
        instruction: "Produce a very concise executive summary capturing only the single most important takeaway and core conclusion in 2 to 3 crisp sentences (roughly 15\u201325% of the original length). Omit minor examples and tangents."
      };
    case "detailed":
      return {
        ratio: 0.55,
        minSentences: 4,
        maxSentences: 12,
        instruction: "Produce a comprehensive, well-structured summary preserving all major ideas, key arguments, important numbers or dates, and supporting explanations (roughly 45\u201360% of the original length). Write clearly in cohesive paragraphs."
      };
    case "medium":
    default:
      return {
        ratio: 0.36,
        minSentences: 2,
        maxSentences: 6,
        instruction: "Produce a balanced, readable summary covering the main thesis and key supporting points in roughly 30\u201340% of the original length. Maintain neutral tone and complete accuracy."
      };
  }
}
function extractiveSummarize(text, length) {
  const sentences = splitIntoSentences(text);
  if (sentences.length === 0) return "";
  if (sentences.length <= 2) {
    return sentences.join(" ");
  }
  const profile = getLengthProfile(length);
  const uniqueSentences = [];
  for (let i = 0; i < sentences.length; i++) {
    const tokens = tokenizeContent(sentences[i]);
    const tokenSet = new Set(tokens);
    const isNearDuplicate = uniqueSentences.some(
      (existing) => existing.text.toLowerCase() === sentences[i].toLowerCase() || tokenSet.size > 0 && tokenJaccardSimilarity(existing.tokenSet, tokenSet) >= 0.85
    );
    if (!isNearDuplicate) {
      uniqueSentences.push({ text: sentences[i], index: i, tokens, tokenSet });
    }
  }
  if (uniqueSentences.length === 1) {
    return uniqueSentences[0].text;
  }
  const termFreq = /* @__PURE__ */ new Map();
  const docFreq = /* @__PURE__ */ new Map();
  for (const s of uniqueSentences) {
    for (const token of s.tokens) {
      termFreq.set(token, (termFreq.get(token) ?? 0) + 1);
    }
    for (const uniqueToken of s.tokenSet) {
      docFreq.set(uniqueToken, (docFreq.get(uniqueToken) ?? 0) + 1);
    }
  }
  const maxFreq = Math.max(1, ...termFreq.values());
  const numDocs = uniqueSentences.length;
  const scored = uniqueSentences.map((s) => {
    const baseScore = s.tokens.length === 0 ? 0 : s.tokens.reduce((sum, token) => {
      const tf = (termFreq.get(token) ?? 0) / maxFreq;
      const idf = Math.log(1 + numDocs / (1 + (docFreq.get(token) ?? 0)));
      return sum + tf * idf;
    }, 0) / Math.pow(s.tokens.length, 0.45);
    const positionRatio = s.index / Math.max(1, sentences.length - 1);
    const positionBoost = s.index === 0 ? 1.25 : positionRatio <= 0.2 ? 1.1 : positionRatio >= 0.9 ? 1.06 : 1;
    const wCount = countWords(s.text);
    const lengthPenalty = wCount < 7 ? 0.55 : wCount > 55 ? 0.85 : 1;
    return {
      ...s,
      wordCount: wCount,
      score: baseScore * positionBoost * lengthPenalty
    };
  });
  const totalUniqueWords = uniqueSentences.reduce((sum, s) => sum + countWords(s.text), 0);
  const targetWordBudget = Math.max(18, Math.round(totalUniqueWords * profile.ratio));
  const rawCount = Math.round(uniqueSentences.length * profile.ratio);
  const targetSentenceCount = Math.min(
    uniqueSentences.length - 1,
    Math.max(profile.minSentences, Math.min(profile.maxSentences, rawCount))
  );
  const orderedCount = length === "short" ? Math.max(1, Math.min(targetSentenceCount, Math.max(1, Math.floor(uniqueSentences.length * 0.34)))) : length === "medium" ? Math.max(
    Math.min(uniqueSentences.length - 1, 2),
    Math.min(targetSentenceCount, Math.max(2, Math.floor(uniqueSentences.length * 0.58)))
  ) : Math.max(
    Math.min(uniqueSentences.length - 1, 3),
    Math.min(uniqueSentences.length - 1, targetSentenceCount)
  );
  const selected = [];
  const remaining = [...scored];
  let currentWords = 0;
  while (remaining.length > 0 && selected.length < orderedCount) {
    let bestIdx = 0;
    let bestMmr = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const maxSim = selected.length === 0 ? 0 : Math.max(...selected.map((sel) => tokenJaccardSimilarity(candidate.tokenSet, sel.tokenSet)));
      const mmrScore = 0.72 * candidate.score - 0.28 * maxSim;
      if (mmrScore > bestMmr) {
        bestMmr = mmrScore;
        bestIdx = i;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0];
    selected.push(chosen);
    currentWords += chosen.wordCount;
    if (selected.length >= profile.minSentences && currentWords >= targetWordBudget * 1.15 && length === "short") {
      break;
    }
  }
  selected.sort((a, b) => a.index - b.index);
  return selected.map((s) => s.text).join(" ");
}
async function callGeminiSummarize(text, systemInstruction) {
  const ai = getAiClient();
  if (!ai) {
    const err = new Error("MISSING_API_KEY");
    err.code = "MISSING_API_KEY";
    throw err;
  }
  const maxAttempts = 2;
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: ABSTRACTIVE_MODEL,
        input: text,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "low"
        },
        store: false
      });
      const output = interaction.output_text?.trim();
      if (!output) {
        throw new Error("The AI model returned an empty summary.");
      }
      return output;
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isTransient = /429|503|500|timeout|network|ECONNRESET|temporarily/i.test(msg);
      if (!isTransient || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}
async function summarizeText(rawText, options) {
  const startTime = Date.now();
  const cleaned = cleanText(rawText);
  const originalWordCount = countWords(cleaned);
  const originalSentences = splitIntoSentences(cleaned);
  const keyTerms = extractKeyTerms(cleaned, 6);
  const chunks = splitIntoChunks(cleaned, CHUNK_WORD_LIMIT, CHUNK_OVERLAP_WORDS);
  const usedHierarchicalChunking = chunks.length > 1;
  const notes = [];
  const uniqueLowerSentences = new Set(originalSentences.map((s) => s.toLowerCase()));
  if (originalSentences.length >= 4 && uniqueLowerSentences.size <= originalSentences.length * 0.55) {
    notes.push("Repetitive phrasing detected in source text; duplicate points were consolidated.");
  }
  let summary = "";
  let modelName = "Extractive TF-IDF + MMR Engine";
  if (options.mode === "extractive") {
    if (usedHierarchicalChunking) {
      const chunkSummaries = chunks.map((chunk) => extractiveSummarize(chunk, "medium"));
      summary = extractiveSummarize(chunkSummaries.join(" "), options.length);
      notes.push(`Long input was split into ${chunks.length} sentence-aligned chunks and summarized hierarchically.`);
    } else {
      summary = extractiveSummarize(cleaned, options.length);
    }
  } else {
    const profile = getLengthProfile(options.length);
    modelName = `Gemini (${ABSTRACTIVE_MODEL})`;
    const baseRules = [
      "You are an expert NLP summarization engine.",
      "Rewrite and synthesize the source text accurately using your own concise, clear prose.",
      "Do NOT invent facts, statistics, names, or claims that are not present in the source text.",
      "If the source text is repetitive or unclear, distill only the verifiable core idea once without speculating.",
      "Return ONLY the summary text with no preamble, markdown headers, labels, or commentary."
    ].join(" ");
    if (usedHierarchicalChunking) {
      const chunkSummaries = [];
      for (let i = 0; i < chunks.length; i++) {
        const chunkInstruction = `${baseRules} Summarize section ${i + 1} of ${chunks.length} thoroughly while preserving all important facts, arguments, and terminology (aim for 3\u20135 concise sentences).`;
        const part = await callGeminiSummarize(chunks[i], chunkInstruction);
        chunkSummaries.push(part);
      }
      const mergeInstruction = `${baseRules} ${profile.instruction} Synthesize the following section summaries into one cohesive, non-repetitive final summary.`;
      summary = await callGeminiSummarize(
        chunkSummaries.map((s, idx) => `Section ${idx + 1}: ${s}`).join("\n\n"),
        mergeInstruction
      );
      notes.push(`Long input (${originalWordCount.toLocaleString()} words) was processed in ${chunks.length} chunks using hierarchical summarization.`);
    } else {
      const instruction = `${baseRules} ${profile.instruction}`;
      summary = await callGeminiSummarize(cleaned, instruction);
    }
  }
  summary = cleanText(summary);
  const summaryWordCount = countWords(summary);
  const summarySentences = splitIntoSentences(summary);
  const reductionPercentage = calculateReductionPercentage(originalWordCount, summaryWordCount);
  return {
    summary,
    modeUsed: options.mode,
    lengthOption: options.length,
    modelName,
    stats: {
      originalWordCount,
      summaryWordCount,
      originalCharCount: cleaned.length,
      summaryCharCount: summary.length,
      reductionPercentage,
      originalSentenceCount: originalSentences.length,
      summarySentenceCount: summarySentences.length,
      originalReadingMinutes: Math.max(0.1, Math.round(originalWordCount / 200 * 10) / 10),
      summaryReadingMinutes: Math.max(0.1, Math.round(summaryWordCount / 200 * 10) / 10),
      chunksProcessed: chunks.length,
      processingTimeMs: Date.now() - startTime
    },
    keyTerms,
    notes,
    usedHierarchicalChunking
  };
}

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
var app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));
var ALLOWED_EXTENSIONS = /* @__PURE__ */ new Set([".txt", ".pdf"]);
var MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
var upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1
  }
});
var PYTHON_PROJECT_DIR = path.resolve(process.cwd(), "AI_Text_Summarizer");
function mapGeminiError(error) {
  const errObj = error;
  const message = errObj?.message || String(error);
  if (errObj?.code === "MISSING_API_KEY" || message.includes("MISSING_API_KEY")) {
    return {
      status: 503,
      code: "MISSING_API_KEY",
      message: "The abstractive AI model is not configured right now. You can configure GEMINI_API_KEY in Settings > Secrets, or switch to Extractive mode for immediate local summarization."
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(message)) {
    return {
      status: 502,
      code: "API_AUTH_ERROR",
      message: "The AI service rejected the API credentials. Please verify GEMINI_API_KEY in Settings > Secrets, or use Extractive mode."
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota|rate limit/i.test(message)) {
    return {
      status: 429,
      code: "RATE_LIMIT",
      message: "The AI summarization service is temporarily rate-limited. Please wait a moment and try again, or switch to Extractive mode."
    };
  }
  if (/NOT_FOUND|404/i.test(message)) {
    return {
      status: 502,
      code: "MODEL_NOT_FOUND",
      message: "The configured AI model could not be reached. Please try again later or switch to Extractive mode."
    };
  }
  if (/network|fetch failed|ENOTFOUND|ECONNREFUSED|timeout/i.test(message)) {
    return {
      status: 503,
      code: "NETWORK_ERROR",
      message: "Unable to reach the AI summarization service due to a network error. You can retry shortly or switch to Extractive mode."
    };
  }
  return {
    status: 500,
    code: "SUMMARIZATION_ERROR",
    message: "Something went wrong while generating the summary. Please try again or switch to Extractive mode."
  };
}
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    abstractiveAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
    extractiveAvailable: true
  });
});
app.post("/api/summarize", async (req, res) => {
  try {
    const { text, length, mode } = req.body ?? {};
    const validationError = validateInputText(text);
    if (validationError) {
      res.status(validationError.status).json({
        error: validationError.message,
        code: validationError.code
      });
      return;
    }
    const validLength = length === "short" || length === "medium" || length === "detailed" ? length : "medium";
    const validMode = mode === "abstractive" || mode === "extractive" ? mode : "abstractive";
    const result = await summarizeText(text, {
      length: validLength,
      mode: validMode
    });
    res.json(result);
  } catch (error) {
    console.error("[/api/summarize] error:", error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({
      error: mapped.message,
      code: mapped.code
    });
  }
});
app.post("/api/extract-document", (req, res) => {
  upload.single("file")(req, res, async (uploadErr) => {
    if (uploadErr) {
      const multerErr = uploadErr;
      if (multerErr.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({
          error: "File is too large. Please upload a .txt or .pdf document under 5 MB.",
          code: "FILE_TOO_LARGE"
        });
        return;
      }
      res.status(400).json({
        error: "Unable to process the uploaded file. Please try uploading a valid .txt or .pdf document.",
        code: "UPLOAD_ERROR"
      });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({
        error: "No file was received. Please select a .txt or .pdf file to upload.",
        code: "NO_FILE"
      });
      return;
    }
    const originalName = path.basename(file.originalname || "document");
    const ext = path.extname(originalName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      res.status(400).json({
        error: `Unsupported file type (${ext || "unknown"}). Please upload a plain text (.txt) or PDF (.pdf) document.`,
        code: "UNSUPPORTED_FILE_TYPE"
      });
      return;
    }
    try {
      let extractedText = "";
      let pageCount;
      if (ext === ".txt") {
        const hasNullBytes = file.buffer.subarray(0, 1024).includes(0);
        if (hasNullBytes) {
          res.status(400).json({
            error: "This .txt file appears to contain binary data rather than readable plain text.",
            code: "INVALID_TEXT_FILE"
          });
          return;
        }
        extractedText = cleanText(file.buffer.toString("utf-8"));
      } else if (ext === ".pdf") {
        const header = file.buffer.subarray(0, 5).toString("ascii");
        if (header !== "%PDF-") {
          res.status(400).json({
            error: "The uploaded file does not appear to be a valid PDF document.",
            code: "INVALID_PDF_HEADER"
          });
          return;
        }
        const uint8 = new Uint8Array(file.buffer);
        const parsed = await extractPdfText(uint8, { mergePages: true });
        pageCount = parsed.totalPages;
        extractedText = cleanText(
          typeof parsed.text === "string" ? parsed.text : (parsed.text ?? []).join("\n\n")
        );
      }
      if (!extractedText) {
        res.status(400).json({
          error: ext === ".pdf" ? "No readable text was found in this PDF. It may be scanned/image-only or protected. Please try a text-based PDF or paste the text directly." : "The uploaded text file is empty.",
          code: "EMPTY_DOCUMENT"
        });
        return;
      }
      res.json({
        filename: originalName,
        fileType: ext.slice(1).toUpperCase(),
        text: extractedText,
        wordCount: countWords(extractedText),
        pageCount
      });
    } catch (error) {
      console.error("[/api/extract-document] error:", error);
      res.status(400).json({
        error: ext === ".pdf" ? "Could not read this PDF document. It may be corrupted, encrypted, or formatted incompatibly." : "Could not read the uploaded text file.",
        code: "EXTRACTION_FAILED"
      });
    }
  });
});
function listProjectFiles(baseDir, currentDir = baseDir) {
  if (!fs.existsSync(currentDir)) return [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    if (entry.name === "__pycache__" || entry.name === ".pytest_cache" || entry.name === ".git" || entry.name === "uploads" || entry.name === ".env") {
      continue;
    }
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listProjectFiles(baseDir, fullPath));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, fullPath).replace(/\\/g, "/"));
    }
  }
  return results.sort();
}
app.get("/api/python-files", (_req, res) => {
  const files = listProjectFiles(PYTHON_PROJECT_DIR);
  res.json({ files });
});
app.get("/api/python-files/content", (req, res) => {
  const relPath = typeof req.query.path === "string" ? req.query.path : "";
  if (!relPath || relPath.includes("\0")) {
    res.status(400).json({ error: "Invalid file path." });
    return;
  }
  const resolved = path.resolve(PYTHON_PROJECT_DIR, relPath);
  if (!resolved.startsWith(PYTHON_PROJECT_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: "File not found." });
    return;
  }
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) {
    res.status(400).json({ error: "Requested path is not a file." });
    return;
  }
  const content = fs.readFileSync(resolved, "utf-8");
  res.json({ path: relPath.replace(/\\/g, "/"), content });
});
app.get("/api/python-files/download", async (_req, res) => {
  try {
    if (!fs.existsSync(PYTHON_PROJECT_DIR)) {
      res.status(404).json({ error: "Companion Python project directory not found." });
      return;
    }
    const zip = new JSZip();
    const folder = zip.folder("AI_Text_Summarizer");
    const files = listProjectFiles(PYTHON_PROJECT_DIR);
    for (const rel of files) {
      const fullPath = path.resolve(PYTHON_PROJECT_DIR, rel);
      if (fullPath.startsWith(PYTHON_PROJECT_DIR + path.sep)) {
        const data = fs.readFileSync(fullPath);
        folder?.file(rel, data);
      }
    }
    folder?.file("uploads/.gitkeep", "");
    const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="AI_Text_Summarizer_Flask.zip"');
    res.send(buffer);
  } catch (error) {
    console.error("[/api/python-files/download] error:", error);
    res.status(500).json({ error: "Failed to package the Python project archive." });
  }
});
app.post("/api/run-tests", async (req, res) => {
  const requestedMode = req.body?.mode === "abstractive" && process.env.GEMINI_API_KEY?.trim() ? "abstractive" : "extractive";
  const results = [];
  {
    const start = Date.now();
    const sample = "Natural Language Processing is a branch of artificial intelligence that enables computers to read, interpret, and generate human language. Over the past decade, transformer-based architectures have significantly improved performance on tasks such as translation, sentiment analysis, and text summarization. Students and researchers rely on automated summarization to review lengthy papers quickly while preserving key findings. Effective summarization reduces reading time without distorting the author's original thesis or omitting vital supporting evidence.";
    try {
      const out = await summarizeText(sample, { length: "short", mode: requestedMode });
      const passed = out.summary.length > 0 && out.stats.summaryWordCount < out.stats.originalWordCount && out.stats.reductionPercentage > 0;
      results.push({
        id: "TC-01",
        name: "Normal Paragraph",
        inputDescription: `${countWords(sample)}-word NLP paragraph (${requestedMode})`,
        expected: "Concise summary shorter than original preserving core idea.",
        actual: `${out.stats.summaryWordCount} words (${out.stats.reductionPercentage}% reduction). Summary: "${out.summary.slice(0, 120)}${out.summary.length > 120 ? "..." : ""}"`,
        passed,
        durationMs: Date.now() - start
      });
    } catch (e) {
      results.push({
        id: "TC-01",
        name: "Normal Paragraph",
        inputDescription: `${countWords(sample)}-word NLP paragraph (${requestedMode})`,
        expected: "Concise summary shorter than original preserving core idea.",
        actual: `Error: ${e instanceof Error ? e.message : String(e)}`,
        passed: false,
        durationMs: Date.now() - start
      });
    }
  }
  {
    const start = Date.now();
    const validation = validateInputText("   \n	  ");
    const passed = validation !== null && validation.code === "EMPTY_INPUT";
    results.push({
      id: "TC-02",
      name: "Empty Input",
      inputDescription: "Whitespace-only string",
      expected: "Validation rejects input with a clear message requesting text.",
      actual: validation ? `Blocked (${validation.code}): "${validation.message}"` : "Incorrectly accepted empty input.",
      passed,
      durationMs: Date.now() - start
    });
  }
  {
    const start = Date.now();
    const validation = validateInputText("AI summarization is useful for quick reading.");
    const passed = validation !== null && validation.code === "TOO_SHORT";
    results.push({
      id: "TC-03",
      name: "Very Short Input",
      inputDescription: "7-word sentence",
      expected: "Clear minimum-word requirement error message.",
      actual: validation ? `Blocked (${validation.code}): "${validation.message}"` : "Incorrectly accepted short input.",
      passed,
      durationMs: Date.now() - start
    });
  }
  {
    const start = Date.now();
    const paragraph = "Climate adaptation strategies combine urban greening, resilient infrastructure, and early warning systems to protect communities from extreme weather events. Engineers analyze historical rainfall patterns and thermal maps to prioritize investments in drainage networks and shaded public corridors. Local governments coordinate with universities and neighborhood groups to track long-term effectiveness and ensure equitable resource distribution across vulnerable districts. Financial planning frameworks help municipalities spread capital costs over multiple decades while reducing emergency disaster recovery expenses.";
    const longText = Array.from({ length: 16 }, (_, i) => `Section ${i + 1}: ${paragraph}`).join("\n\n");
    try {
      const out = await summarizeText(longText, { length: "medium", mode: "extractive" });
      const passed = out.usedHierarchicalChunking && out.stats.chunksProcessed >= 2 && out.stats.summaryWordCount < out.stats.originalWordCount;
      results.push({
        id: "TC-04",
        name: "Long Text Chunking",
        inputDescription: `${countWords(longText).toLocaleString()}-word multi-section document`,
        expected: "Splits into multiple chunks and summarizes hierarchically without silent truncation.",
        actual: `Processed ${out.stats.chunksProcessed} chunks hierarchically into ${out.stats.summaryWordCount} words (${out.stats.reductionPercentage}% reduction).`,
        passed,
        durationMs: Date.now() - start
      });
    } catch (e) {
      results.push({
        id: "TC-04",
        name: "Long Text Chunking",
        inputDescription: `${countWords(longText).toLocaleString()}-word multi-section document`,
        expected: "Splits into multiple chunks and summarizes hierarchically without silent truncation.",
        actual: `Error: ${e instanceof Error ? e.message : String(e)}`,
        passed: false,
        durationMs: Date.now() - start
      });
    }
  }
  {
    const start = Date.now();
    const repetitive = [
      "Renewable energy reduces greenhouse gas emissions across modern power grids.",
      "Renewable energy reduces greenhouse gas emissions across modern power grids.",
      "Renewable energy reduces greenhouse gas emissions across modern power grids.",
      "Solar panels and wind turbines generate electricity with minimal operational carbon output.",
      "Solar panels and wind turbines generate electricity with minimal operational carbon output.",
      "Grid-scale battery storage stabilizes supply when sunlight or wind levels fluctuate throughout the day."
    ].join(" ");
    try {
      const out = await summarizeText(repetitive, { length: "short", mode: "extractive" });
      const hasNote = out.notes.some((n) => n.toLowerCase().includes("repetitive"));
      const uniqueSentCount = new Set(
        out.summary.split(/(?<=[.!?])\s+/).map((s) => s.trim().toLowerCase()).filter(Boolean)
      ).size;
      const totalSentCount = out.summary.split(/(?<=[.!?])\s+/).filter(Boolean).length;
      const passed = hasNote && uniqueSentCount === totalSentCount && out.summary.length > 0;
      results.push({
        id: "TC-05",
        name: "Repetitive Text Handling",
        inputDescription: "6 sentences containing heavy exact duplication",
        expected: "Deduplicates repeated sentences and flags repetition cleanly.",
        actual: `Output has ${uniqueSentCount} unique sentence(s) (${out.stats.summaryWordCount} words). Repetition note: ${hasNote ? "Shown" : "Missing"}.`,
        passed,
        durationMs: Date.now() - start
      });
    } catch (e) {
      results.push({
        id: "TC-05",
        name: "Repetitive Text Handling",
        inputDescription: "6 sentences containing heavy exact duplication",
        expected: "Deduplicates repeated sentences and flags repetition cleanly.",
        actual: `Error: ${e instanceof Error ? e.message : String(e)}`,
        passed: false,
        durationMs: Date.now() - start
      });
    }
  }
  {
    const start = Date.now();
    const fakeExt = ".exe";
    const rejected = !ALLOWED_EXTENSIONS.has(fakeExt);
    results.push({
      id: "TC-06",
      name: "Unsupported File Format",
      inputDescription: "Upload validation check for report.exe",
      expected: "Rejects non-.txt/.pdf extensions without crashing.",
      actual: rejected ? `Allowlist [.txt, .pdf] rejected "${fakeExt}" cleanly with HTTP 400 guidance.` : "Failed to reject unsupported extension.",
      passed: rejected,
      durationMs: Date.now() - start
    });
  }
  {
    const start = Date.now();
    const article = [
      "Automated testing is essential for building reliable software applications used in production.",
      "Unit tests verify individual functions in isolation so developers detect regressions immediately.",
      "Integration tests confirm that separate modules such as databases, APIs, and authentication work together properly.",
      "End-to-end tests simulate realistic user workflows in a browser from login to data export.",
      "Continuous integration servers execute test suites automatically on every pull request before code merges.",
      "Clear test failure logs reduce debugging time and improve confidence during scheduled releases.",
      "Teams that balance unit, integration, and end-to-end coverage ship faster with fewer critical defects.",
      "Over-reliance on fragile UI tests slows pipelines down and creates maintenance overhead for engineers."
    ].join(" ");
    try {
      const s = await summarizeText(article, { length: "short", mode: "extractive" });
      const m = await summarizeText(article, { length: "medium", mode: "extractive" });
      const d = await summarizeText(article, { length: "detailed", mode: "extractive" });
      const passed = s.stats.summaryWordCount < m.stats.summaryWordCount && m.stats.summaryWordCount < d.stats.summaryWordCount;
      results.push({
        id: "TC-07",
        name: "Summary Length Control",
        inputDescription: `${countWords(article)}-word 8-sentence article`,
        expected: "Word counts strictly increase: Short < Medium < Detailed.",
        actual: `Short: ${s.stats.summaryWordCount}w \xB7 Medium: ${m.stats.summaryWordCount}w \xB7 Detailed: ${d.stats.summaryWordCount}w`,
        passed,
        durationMs: Date.now() - start
      });
    } catch (e) {
      results.push({
        id: "TC-07",
        name: "Summary Length Control",
        inputDescription: `${countWords(article)}-word 8-sentence article`,
        expected: "Word counts strictly increase: Short < Medium < Detailed.",
        actual: `Error: ${e instanceof Error ? e.message : String(e)}`,
        passed: false,
        durationMs: Date.now() - start
      });
    }
  }
  res.json({
    executedAt: (/* @__PURE__ */ new Date()).toISOString(),
    modeUsed: requestedMode,
    passedCount: results.filter((r) => r.passed).length,
    totalCount: results.length,
    results
  });
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AI Text Summarizer running on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
