import { GoogleGenAI } from "@google/genai";

export type SummaryLength = "short" | "medium" | "detailed";
export type SummaryMode = "abstractive" | "extractive";

export interface SummarizationStats {
  originalWordCount: number;
  summaryWordCount: number;
  originalCharCount: number;
  summaryCharCount: number;
  reductionPercentage: number;
  originalSentenceCount: number;
  summarySentenceCount: number;
  originalReadingMinutes: number;
  summaryReadingMinutes: number;
  chunksProcessed: number;
  processingTimeMs: number;
}

export interface SummarizationResult {
  summary: string;
  modeUsed: SummaryMode;
  lengthOption: SummaryLength;
  modelName: string;
  stats: SummarizationStats;
  keyTerms: string[];
  notes: string[];
  usedHierarchicalChunking: boolean;
}

export interface ValidationError {
  code: string;
  message: string;
  status: number;
}

// Validation limits
export const MIN_WORD_COUNT = 20;
export const MAX_WORD_COUNT = 25000;
export const CHUNK_WORD_LIMIT = 900;
export const CHUNK_OVERLAP_WORDS = 80;
export const ABSTRACTIVE_MODEL = "gemini-helium";

const STOP_WORDS = new Set<string>([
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
  "yourselves", "also", "may", "might", "must", "shall", "well", "even",
  "still", "however", "therefore", "thus", "hence", "because", "although",
  "though", "since", "unless", "whether", "about", "above", "after", "again",
  "against", "all", "am", "any", "both", "between", "before", "below", "down",
  "few", "many", "much", "one", "two", "three", "first", "second", "new",
  "used", "using", "use", "make", "made", "like", "often", "within", "without",
  "across", "toward", "towards", "among", "upon", "per", "via"
]);

const ABBREVIATIONS = [
  "Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Sr.", "Jr.", "St.", "vs.", "etc.",
  "e.g.", "i.e.", "U.S.", "U.K.", "Ph.D.", "Fig.", "No.", "Vol.", "Inc.", "Ltd."
];

let sharedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return sharedAiClient;
}

/**
 * Normalizes line breaks, removes non-printable control characters,
 * and collapses redundant horizontal whitespace while keeping paragraph breaks.
 */
export function cleanText(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Counts words using Unicode-aware tokenization.
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

/**
 * Computes reduction percentage: ((original - summary) / original) * 100
 */
export function calculateReductionPercentage(originalWords: number, summaryWords: number): number {
  if (originalWords <= 0) return 0;
  const pct = ((originalWords - summaryWords) / originalWords) * 100;
  return Math.round(Math.max(0, pct) * 10) / 10;
}

/**
 * Splits text into clean sentences while protecting common abbreviations and decimals.
 */
export function splitIntoSentences(text: string): string[] {
  const cleaned = cleanText(text);
  if (!cleaned) return [];

  // Temporarily mask dots inside common abbreviations and decimal numbers
  let masked = cleaned;
  const dotPlaceholder = "\u2024";
  for (const abbr of ABBREVIATIONS) {
    const escaped = abbr.replace(/\./g, "\\.");
    const regex = new RegExp(`\\b${escaped}`, "gi");
    masked = masked.replace(regex, (match) => match.replace(/\./g, dotPlaceholder));
  }
  // Mask decimal points like 3.14
  masked = masked.replace(/(\d)\.(\d)/g, `$1${dotPlaceholder}$2`);

  // Split on sentence-ending punctuation followed by whitespace or newline
  const rawParts = masked
    .split(/(?<=[.!?])\s+|\n{2,}/)
    .map((part) => part.replace(new RegExp(dotPlaceholder, "g"), ".").replace(/\s+/g, " ").trim())
    .filter((part) => part.length > 0);

  // Merge tiny trailing fragments back if needed
  const sentences: string[] = [];
  for (const part of rawParts) {
    if (part.length < 4 && sentences.length > 0) {
      sentences[sentences.length - 1] += " " + part;
    } else {
      sentences.push(part);
    }
  }
  return sentences;
}

/**
 * Tokenizes a text string into lowercase content tokens without stop words.
 */
function tokenizeContent(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ""))
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

/**
 * Extracts top key terms using normalized term frequency with modest length weighting.
 */
export function extractKeyTerms(text: string, limit = 6): string[] {
  const tokens = tokenizeContent(text);
  if (tokens.length === 0) return [];

  const freq = new Map<string, number>();
  for (const token of tokens) {
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }

  return Array.from(freq.entries())
    .map(([term, count]) => ({
      term,
      score: count * (1 + Math.min(term.length, 10) * 0.03),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.term);
}

/**
 * Calculates Jaccard token similarity between two sentences for redundancy removal.
 */
function tokenJaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Validates input text before running summarization.
 */
export function validateInputText(rawText: unknown): ValidationError | null {
  if (typeof rawText !== "string") {
    return {
      code: "INVALID_TYPE",
      message: "Please enter valid text to summarize.",
      status: 400,
    };
  }
  const cleaned = cleanText(rawText);
  if (!cleaned) {
    return {
      code: "EMPTY_INPUT",
      message: "Please enter or upload some text before requesting a summary.",
      status: 400,
    };
  }
  const wordCount = countWords(cleaned);
  if (wordCount < MIN_WORD_COUNT) {
    return {
      code: "TOO_SHORT",
      message: `Please provide at least ${MIN_WORD_COUNT} words for a meaningful summary (currently ${wordCount} word${wordCount === 1 ? "" : "s"}).`,
      status: 400,
    };
  }
  if (wordCount > MAX_WORD_COUNT) {
    return {
      code: "TOO_LONG",
      message: `Your input contains ${wordCount.toLocaleString()} words, which exceeds the ${MAX_WORD_COUNT.toLocaleString()}-word limit. Please split the document into smaller sections and try again.`,
      status: 400,
    };
  }
  return null;
}

/**
 * Splits long text into sentence-aligned chunks so no sentence or concept is cut off.
 */
export function splitIntoChunks(
  text: string,
  maxWords = CHUNK_WORD_LIMIT,
  overlapWords = CHUNK_OVERLAP_WORDS
): string[] {
  const sentences = splitIntoSentences(text);
  if (sentences.length === 0) return [];

  const totalWords = countWords(text);
  if (totalWords <= maxWords) {
    return [cleanText(text)];
  }

  const chunks: string[] = [];
  let currentChunk: string[] = [];
  let currentWords = 0;

  for (const sentence of sentences) {
    const sWords = countWords(sentence);

    // Handle unusually long single sentence safely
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

      // Retain trailing overlap sentences for continuity across chunk boundaries
      const overlap: string[] = [];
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

/**
 * Returns target ratio and instruction profile for each summary length option.
 */
function getLengthProfile(length: SummaryLength): {
  ratio: number;
  minSentences: number;
  maxSentences: number;
  instruction: string;
} {
  switch (length) {
    case "short":
      return {
        ratio: 0.22,
        minSentences: 1,
        maxSentences: 3,
        instruction:
          "Produce a very concise executive summary capturing only the single most important takeaway and core conclusion in 2 to 3 crisp sentences (roughly 15–25% of the original length). Omit minor examples and tangents.",
      };
    case "detailed":
      return {
        ratio: 0.55,
        minSentences: 4,
        maxSentences: 12,
        instruction:
          "Produce a comprehensive, well-structured summary preserving all major ideas, key arguments, important numbers or dates, and supporting explanations (roughly 45–60% of the original length). Write clearly in cohesive paragraphs.",
      };
    case "medium":
    default:
      return {
        ratio: 0.36,
        minSentences: 2,
        maxSentences: 6,
        instruction:
          "Produce a balanced, readable summary covering the main thesis and key supporting points in roughly 30–40% of the original length. Maintain neutral tone and complete accuracy.",
      };
  }
}

/**
 * Genuine extractive summarizer using normalized TF weighting,
 * sentence position bonus, length moderation, and MMR redundancy filtering.
 */
export function extractiveSummarize(text: string, length: SummaryLength): string {
  const sentences = splitIntoSentences(text);
  if (sentences.length === 0) return "";
  if (sentences.length <= 2) {
    return sentences.join(" ");
  }

  const profile = getLengthProfile(length);

  // Deduplicate exact or near-identical sentences first
  const uniqueSentences: Array<{ text: string; index: number; tokens: string[]; tokenSet: Set<string> }> = [];
  for (let i = 0; i < sentences.length; i++) {
    const tokens = tokenizeContent(sentences[i]);
    const tokenSet = new Set(tokens);
    const isNearDuplicate = uniqueSentences.some(
      (existing) =>
        existing.text.toLowerCase() === sentences[i].toLowerCase() ||
        (tokenSet.size > 0 && tokenJaccardSimilarity(existing.tokenSet, tokenSet) >= 0.85)
    );
    if (!isNearDuplicate) {
      uniqueSentences.push({ text: sentences[i], index: i, tokens, tokenSet });
    }
  }

  if (uniqueSentences.length === 1) {
    return uniqueSentences[0].text;
  }

  // Compute global content-term frequencies
  const termFreq = new Map<string, number>();
  const docFreq = new Map<string, number>();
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

  // Score each sentence with TF-IDF-inspired weight + position prior + length balance
  const scored = uniqueSentences.map((s) => {
    const baseScore =
      s.tokens.length === 0
        ? 0
        : s.tokens.reduce((sum, token) => {
            const tf = (termFreq.get(token) ?? 0) / maxFreq;
            const idf = Math.log(1 + numDocs / (1 + (docFreq.get(token) ?? 0)));
            return sum + tf * idf;
          }, 0) / Math.pow(s.tokens.length, 0.45);

    // Slight preference for opening and closing sentences (typical thesis/conclusion placement)
    const positionRatio = s.index / Math.max(1, sentences.length - 1);
    const positionBoost =
      s.index === 0 ? 1.25 : positionRatio <= 0.2 ? 1.1 : positionRatio >= 0.9 ? 1.06 : 1.0;

    // Penalize very short fragments and overly sprawling run-on sentences
    const wCount = countWords(s.text);
    const lengthPenalty = wCount < 7 ? 0.55 : wCount > 55 ? 0.85 : 1.0;

    return {
      ...s,
      wordCount: wCount,
      score: baseScore * positionBoost * lengthPenalty,
    };
  });

  // Determine target sentence count strictly scaled to input length and option
  const totalUniqueWords = uniqueSentences.reduce((sum, s) => sum + countWords(s.text), 0);
  const targetWordBudget = Math.max(18, Math.round(totalUniqueWords * profile.ratio));
  const rawCount = Math.round(uniqueSentences.length * profile.ratio);
  const targetSentenceCount = Math.min(
    uniqueSentences.length - 1,
    Math.max(profile.minSentences, Math.min(profile.maxSentences, rawCount))
  );

  // Enforce strict Short <= Medium <= Detailed ordering even on medium-sized paragraphs
  const orderedCount =
    length === "short"
      ? Math.max(1, Math.min(targetSentenceCount, Math.max(1, Math.floor(uniqueSentences.length * 0.34))))
      : length === "medium"
        ? Math.max(
            Math.min(uniqueSentences.length - 1, 2),
            Math.min(targetSentenceCount, Math.max(2, Math.floor(uniqueSentences.length * 0.58)))
          )
        : Math.max(
            Math.min(uniqueSentences.length - 1, 3),
            Math.min(uniqueSentences.length - 1, targetSentenceCount)
          );

  // Maximal Marginal Relevance (MMR) greedy selection to avoid repetitive sentences
  const selected: typeof scored = [];
  const remaining = [...scored];
  let currentWords = 0;

  while (remaining.length > 0 && selected.length < orderedCount) {
    let bestIdx = 0;
    let bestMmr = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const maxSim =
        selected.length === 0
          ? 0
          : Math.max(...selected.map((sel) => tokenJaccardSimilarity(candidate.tokenSet, sel.tokenSet)));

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

  // Restore original narrative order for smooth readability
  selected.sort((a, b) => a.index - b.index);
  return selected.map((s) => s.text).join(" ");
}

/**
 * Calls server-side Gemini API (Interactions API) with retry handling for transient errors.
 */
async function callGeminiSummarize(
  text: string,
  systemInstruction: string
): Promise<string> {
  const ai = getAiClient();
  if (!ai) {
    const err = new Error("MISSING_API_KEY") as Error & { code?: string };
    err.code = "MISSING_API_KEY";
    throw err;
  }

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: ABSTRACTIVE_MODEL,
        input: text,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "low",
        },
        store: false,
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

/**
 * Main entry point supporting both single-pass and hierarchical chunked summarization.
 */
export async function summarizeText(
  rawText: string,
  options: { length: SummaryLength; mode: SummaryMode }
): Promise<SummarizationResult> {
  const startTime = Date.now();
  const cleaned = cleanText(rawText);
  const originalWordCount = countWords(cleaned);
  const originalSentences = splitIntoSentences(cleaned);
  const keyTerms = extractKeyTerms(cleaned, 6);
  const chunks = splitIntoChunks(cleaned, CHUNK_WORD_LIMIT, CHUNK_OVERLAP_WORDS);
  const usedHierarchicalChunking = chunks.length > 1;
  const notes: string[] = [];

  // Detect repetitive input so we can inform the user honestly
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
      "Return ONLY the summary text with no preamble, markdown headers, labels, or commentary.",
    ].join(" ");

    if (usedHierarchicalChunking) {
      const chunkSummaries: string[] = [];
      for (let i = 0; i < chunks.length; i++) {
        const chunkInstruction = `${baseRules} Summarize section ${i + 1} of ${chunks.length} thoroughly while preserving all important facts, arguments, and terminology (aim for 3–5 concise sentences).`;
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

  // Normalize final summary spacing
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
      originalReadingMinutes: Math.max(0.1, Math.round((originalWordCount / 200) * 10) / 10),
      summaryReadingMinutes: Math.max(0.1, Math.round((summaryWordCount / 200) * 10) / 10),
      chunksProcessed: chunks.length,
      processingTimeMs: Date.now() - startTime,
    },
    keyTerms,
    notes,
    usedHierarchicalChunking,
  };
}
