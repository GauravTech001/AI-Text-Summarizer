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

export interface TestCaseResult {
  id: string;
  name: string;
  inputDescription: string;
  expected: string;
  actual: string;
  passed: boolean;
  durationMs: number;
}

export interface TestSuiteResponse {
  executedAt: string;
  modeUsed: SummaryMode;
  passedCount: number;
  totalCount: number;
  results: TestCaseResult[];
}
