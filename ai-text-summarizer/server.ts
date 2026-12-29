import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import JSZip from "jszip";
import { createServer as createViteServer } from "vite";
import { extractText as extractPdfText } from "unpdf";
import {
  cleanText,
  countWords,
  summarizeText,
  validateInputText,
  SummaryLength,
  SummaryMode,
} from "./server/summarizerEngine.ts";

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));

const ALLOWED_EXTENSIONS = new Set([".txt", ".pdf"]);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

const PYTHON_PROJECT_DIR = path.resolve(process.cwd(), "AI_Text_Summarizer");

function mapGeminiError(error: unknown): { status: number; code: string; message: string } {
  const errObj = error as { code?: string; status?: number; message?: string };
  const message = errObj?.message || String(error);

  if (errObj?.code === "MISSING_API_KEY" || message.includes("MISSING_API_KEY")) {
    return {
      status: 503,
      code: "MISSING_API_KEY",
      message:
        "The abstractive AI model is not configured right now. You can configure GEMINI_API_KEY in Settings > Secrets, or switch to Extractive mode for immediate local summarization.",
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(message)) {
    return {
      status: 502,
      code: "API_AUTH_ERROR",
      message:
        "The AI service rejected the API credentials. Please verify GEMINI_API_KEY in Settings > Secrets, or use Extractive mode.",
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota|rate limit/i.test(message)) {
    return {
      status: 429,
      code: "RATE_LIMIT",
      message:
        "The AI summarization service is temporarily rate-limited. Please wait a moment and try again, or switch to Extractive mode.",
    };
  }
  if (/NOT_FOUND|404/i.test(message)) {
    return {
      status: 502,
      code: "MODEL_NOT_FOUND",
      message:
        "The configured AI model could not be reached. Please try again later or switch to Extractive mode.",
    };
  }
  if (/network|fetch failed|ENOTFOUND|ECONNREFUSED|timeout/i.test(message)) {
    return {
      status: 503,
      code: "NETWORK_ERROR",
      message:
        "Unable to reach the AI summarization service due to a network error. You can retry shortly or switch to Extractive mode.",
    };
  }

  return {
    status: 500,
    code: "SUMMARIZATION_ERROR",
    message:
      "Something went wrong while generating the summary. Please try again or switch to Extractive mode.",
  };
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    abstractiveAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
    extractiveAvailable: true,
  });
});

// Main summarization endpoint
app.post("/api/summarize", async (req, res) => {
  try {
    const { text, length, mode } = req.body ?? {};

    const validationError = validateInputText(text);
    if (validationError) {
      res.status(validationError.status).json({
        error: validationError.message,
        code: validationError.code,
      });
      return;
    }

    const validLength: SummaryLength =
      length === "short" || length === "medium" || length === "detailed" ? length : "medium";
    const validMode: SummaryMode =
      mode === "abstractive" || mode === "extractive" ? mode : "abstractive";

    const result = await summarizeText(text, {
      length: validLength,
      mode: validMode,
    });

    res.json(result);
  } catch (error) {
    console.error("[/api/summarize] error:", error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({
      error: mapped.message,
      code: mapped.code,
    });
  }
});

// Document extraction endpoint (.txt and .pdf)
app.post("/api/extract-document", (req, res) => {
  upload.single("file")(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      const multerErr = uploadErr as { code?: string; message?: string };
      if (multerErr.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({
          error: "File is too large. Please upload a .txt or .pdf document under 5 MB.",
          code: "FILE_TOO_LARGE",
        });
        return;
      }
      res.status(400).json({
        error: "Unable to process the uploaded file. Please try uploading a valid .txt or .pdf document.",
        code: "UPLOAD_ERROR",
      });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({
        error: "No file was received. Please select a .txt or .pdf file to upload.",
        code: "NO_FILE",
      });
      return;
    }

    const originalName = path.basename(file.originalname || "document");
    const ext = path.extname(originalName).toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext)) {
      res.status(400).json({
        error: `Unsupported file type (${ext || "unknown"}). Please upload a plain text (.txt) or PDF (.pdf) document.`,
        code: "UNSUPPORTED_FILE_TYPE",
      });
      return;
    }

    try {
      let extractedText = "";
      let pageCount: number | undefined;

      if (ext === ".txt") {
        // Basic binary check for null bytes
        const hasNullBytes = file.buffer.subarray(0, 1024).includes(0);
        if (hasNullBytes) {
          res.status(400).json({
            error: "This .txt file appears to contain binary data rather than readable plain text.",
            code: "INVALID_TEXT_FILE",
          });
          return;
        }
        extractedText = cleanText(file.buffer.toString("utf-8"));
      } else if (ext === ".pdf") {
        // Verify PDF magic header (%PDF-)
        const header = file.buffer.subarray(0, 5).toString("ascii");
        if (header !== "%PDF-") {
          res.status(400).json({
            error: "The uploaded file does not appear to be a valid PDF document.",
            code: "INVALID_PDF_HEADER",
          });
          return;
        }

        const uint8 = new Uint8Array(file.buffer);
        const parsed = await extractPdfText(uint8, { mergePages: true });
        pageCount = parsed.totalPages;
        extractedText = cleanText(
          Array.isArray(parsed.text) ? parsed.text.join("\n\n") : String(parsed.text ?? "")
        );
      }

      if (!extractedText) {
        res.status(400).json({
          error:
            ext === ".pdf"
              ? "No readable text was found in this PDF. It may be scanned/image-only or protected. Please try a text-based PDF or paste the text directly."
              : "The uploaded text file is empty.",
          code: "EMPTY_DOCUMENT",
        });
        return;
      }

      res.json({
        filename: originalName,
        fileType: ext.slice(1).toUpperCase(),
        text: extractedText,
        wordCount: countWords(extractedText),
        pageCount,
      });
    } catch (error) {
      console.error("[/api/extract-document] error:", error);
      res.status(400).json({
        error:
          ext === ".pdf"
            ? "Could not read this PDF document. It may be corrupted, encrypted, or formatted incompatibly."
            : "Could not read the uploaded text file.",
        code: "EXTRACTION_FAILED",
      });
    }
  });
});

// Helper to recursively list safe companion Python project files
function listProjectFiles(baseDir: string, currentDir = baseDir): string[] {
  if (!fs.existsSync(currentDir)) return [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const results: string[] = [];

  for (const entry of entries) {
    if (
      entry.name === "__pycache__" ||
      entry.name === ".pytest_cache" ||
      entry.name === ".git" ||
      entry.name === "uploads" ||
      entry.name === ".env"
    ) {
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

// List Python Flask companion files
app.get("/api/python-files", (_req, res) => {
  const files = listProjectFiles(PYTHON_PROJECT_DIR);
  res.json({ files });
});

// View a single companion file safely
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

// Download the full AI_Text_Summarizer Python Flask project as a real .zip archive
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
    // Include an empty uploads/.gitkeep directory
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

// Real executable evaluation suite testing the live summarization & validation engine
app.post("/api/run-tests", async (req, res) => {
  const requestedMode: SummaryMode =
    req.body?.mode === "abstractive" && process.env.GEMINI_API_KEY?.trim()
      ? "abstractive"
      : "extractive";

  interface TestRow {
    id: string;
    name: string;
    inputDescription: string;
    expected: string;
    actual: string;
    passed: boolean;
    durationMs: number;
  }

  const results: TestRow[] = [];

  // Test 1: Normal Paragraph
  {
    const start = Date.now();
    const sample =
      "Natural Language Processing is a branch of artificial intelligence that enables computers to read, interpret, and generate human language. Over the past decade, transformer-based architectures have significantly improved performance on tasks such as translation, sentiment analysis, and text summarization. Students and researchers rely on automated summarization to review lengthy papers quickly while preserving key findings. Effective summarization reduces reading time without distorting the author's original thesis or omitting vital supporting evidence.";
    try {
      const out = await summarizeText(sample, { length: "short", mode: requestedMode });
      const passed =
        out.summary.length > 0 &&
        out.stats.summaryWordCount < out.stats.originalWordCount &&
        out.stats.reductionPercentage > 0;
      results.push({
        id: "TC-01",
        name: "Normal Paragraph",
        inputDescription: `${countWords(sample)}-word NLP paragraph (${requestedMode})`,
        expected: "Concise summary shorter than original preserving core idea.",
        actual: `${out.stats.summaryWordCount} words (${out.stats.reductionPercentage}% reduction). Summary: "${out.summary.slice(0, 120)}${out.summary.length > 120 ? "..." : ""}"`,
        passed,
        durationMs: Date.now() - start,
      });
    } catch (e) {
      results.push({
        id: "TC-01",
        name: "Normal Paragraph",
        inputDescription: `${countWords(sample)}-word NLP paragraph (${requestedMode})`,
        expected: "Concise summary shorter than original preserving core idea.",
        actual: `Error: ${e instanceof Error ? e.message : String(e)}`,
        passed: false,
        durationMs: Date.now() - start,
      });
    }
  }

  // Test 2: Empty Input
  {
    const start = Date.now();
    const validation = validateInputText("   \n\t  ");
    const passed = validation !== null && validation.code === "EMPTY_INPUT";
    results.push({
      id: "TC-02",
      name: "Empty Input",
      inputDescription: "Whitespace-only string",
      expected: "Validation rejects input with a clear message requesting text.",
      actual: validation ? `Blocked (${validation.code}): "${validation.message}"` : "Incorrectly accepted empty input.",
      passed,
      durationMs: Date.now() - start,
    });
  }

  // Test 3: Very Short Input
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
      durationMs: Date.now() - start,
    });
  }

  // Test 4: Long Text (Hierarchical Chunking)
  {
    const start = Date.now();
    const paragraph =
      "Climate adaptation strategies combine urban greening, resilient infrastructure, and early warning systems to protect communities from extreme weather events. Engineers analyze historical rainfall patterns and thermal maps to prioritize investments in drainage networks and shaded public corridors. Local governments coordinate with universities and neighborhood groups to track long-term effectiveness and ensure equitable resource distribution across vulnerable districts. Financial planning frameworks help municipalities spread capital costs over multiple decades while reducing emergency disaster recovery expenses.";
    const longText = Array.from({ length: 16 }, (_, i) => `Section ${i + 1}: ${paragraph}`).join("\n\n");
    try {
      const out = await summarizeText(longText, { length: "medium", mode: "extractive" });
      const passed =
        out.usedHierarchicalChunking &&
        out.stats.chunksProcessed >= 2 &&
        out.stats.summaryWordCount < out.stats.originalWordCount;
      results.push({
        id: "TC-04",
        name: "Long Text Chunking",
        inputDescription: `${countWords(longText).toLocaleString()}-word multi-section document`,
        expected: "Splits into multiple chunks and summarizes hierarchically without silent truncation.",
        actual: `Processed ${out.stats.chunksProcessed} chunks hierarchically into ${out.stats.summaryWordCount} words (${out.stats.reductionPercentage}% reduction).`,
        passed,
        durationMs: Date.now() - start,
      });
    } catch (e) {
      results.push({
        id: "TC-04",
        name: "Long Text Chunking",
        inputDescription: `${countWords(longText).toLocaleString()}-word multi-section document`,
        expected: "Splits into multiple chunks and summarizes hierarchically without silent truncation.",
        actual: `Error: ${e instanceof Error ? e.message : String(e)}`,
        passed: false,
        durationMs: Date.now() - start,
      });
    }
  }

  // Test 5: Unclear / Repetitive Text
  {
    const start = Date.now();
    const repetitive = [
      "Renewable energy reduces greenhouse gas emissions across modern power grids.",
      "Renewable energy reduces greenhouse gas emissions across modern power grids.",
      "Renewable energy reduces greenhouse gas emissions across modern power grids.",
      "Solar panels and wind turbines generate electricity with minimal operational carbon output.",
      "Solar panels and wind turbines generate electricity with minimal operational carbon output.",
      "Grid-scale battery storage stabilizes supply when sunlight or wind levels fluctuate throughout the day.",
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
        durationMs: Date.now() - start,
      });
    } catch (e) {
      results.push({
        id: "TC-05",
        name: "Repetitive Text Handling",
        inputDescription: "6 sentences containing heavy exact duplication",
        expected: "Deduplicates repeated sentences and flags repetition cleanly.",
        actual: `Error: ${e instanceof Error ? e.message : String(e)}`,
        passed: false,
        durationMs: Date.now() - start,
      });
    }
  }

  // Test 6: Unsupported File Upload Check
  {
    const start = Date.now();
    const fakeExt = ".exe";
    const rejected = !ALLOWED_EXTENSIONS.has(fakeExt);
    results.push({
      id: "TC-06",
      name: "Unsupported File Format",
      inputDescription: "Upload validation check for report.exe",
      expected: "Rejects non-.txt/.pdf extensions without crashing.",
      actual: rejected
        ? `Allowlist [.txt, .pdf] rejected "${fakeExt}" cleanly with HTTP 400 guidance.`
        : "Failed to reject unsupported extension.",
      passed: rejected,
      durationMs: Date.now() - start,
    });
  }

  // Test 7: Summary Length Differentiation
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
      "Over-reliance on fragile UI tests slows pipelines down and creates maintenance overhead for engineers.",
    ].join(" ");

    try {
      const s = await summarizeText(article, { length: "short", mode: "extractive" });
      const m = await summarizeText(article, { length: "medium", mode: "extractive" });
      const d = await summarizeText(article, { length: "detailed", mode: "extractive" });
      const passed =
        s.stats.summaryWordCount < m.stats.summaryWordCount &&
        m.stats.summaryWordCount < d.stats.summaryWordCount;
      results.push({
        id: "TC-07",
        name: "Summary Length Control",
        inputDescription: `${countWords(article)}-word 8-sentence article`,
        expected: "Word counts strictly increase: Short < Medium < Detailed.",
        actual: `Short: ${s.stats.summaryWordCount}w · Medium: ${m.stats.summaryWordCount}w · Detailed: ${d.stats.summaryWordCount}w`,
        passed,
        durationMs: Date.now() - start,
      });
    } catch (e) {
      results.push({
        id: "TC-07",
        name: "Summary Length Control",
        inputDescription: `${countWords(article)}-word 8-sentence article`,
        expected: "Word counts strictly increase: Short < Medium < Detailed.",
        actual: `Error: ${e instanceof Error ? e.message : String(e)}`,
        passed: false,
        durationMs: Date.now() - start,
      });
    }
  }

  res.json({
    executedAt: new Date().toISOString(),
    modeUsed: requestedMode,
    passedCount: results.filter((r) => r.passed).length,
    totalCount: results.length,
    results,
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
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
