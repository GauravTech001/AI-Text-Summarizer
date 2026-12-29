import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileUp,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { SAMPLE_DOCUMENTS } from "../data/samples";
import type { SummarizationResult, SummaryLength, SummaryMode } from "../types";

interface SummarizerWorkspaceProps {
  abstractiveAvailable: boolean;
}

const LENGTH_OPTIONS: Array<{ value: SummaryLength; label: string; hint: string }> = [
  { value: "short", label: "Short", hint: "Key takeaway (15–25%)" },
  { value: "medium", label: "Medium", hint: "Balanced points (30–40%)" },
  { value: "detailed", label: "Detailed", hint: "Comprehensive (45–60%)" },
];

const MODE_OPTIONS: Array<{ value: SummaryMode; label: string }> = [
  { value: "abstractive", label: "Abstractive" },
  { value: "extractive", label: "Extractive" },
];

function countWordsClient(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function SummarizerWorkspace({ abstractiveAvailable }: SummarizerWorkspaceProps) {
  const [sourceText, setSourceText] = useState("");
  const [lengthOption, setLengthOption] = useState<SummaryLength>("medium");
  const [modeOption, setModeOption] = useState<SummaryMode>(
    abstractiveAvailable ? "abstractive" : "extractive"
  );
  const [result, setResult] = useState<SummarizationResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const originalWords = useMemo(() => countWordsClient(sourceText), [sourceText]);
  const originalChars = sourceText.length;
  const estimatedReadMin = Math.max(0, Math.round((originalWords / 200) * 10) / 10);
  const willChunk = originalWords > 900;

  const clearFeedback = () => {
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleFileUpload = async (file: File) => {
    clearFeedback();
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".txt") && !lowerName.endsWith(".pdf")) {
      setErrorMessage(
        `Unsupported file format ("${file.name}"). Please upload a plain text (.txt) or PDF (.pdf) document.`
      );
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/extract-document", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(data.error || "Unable to extract text from the uploaded file.");
        return;
      }

      setSourceText(data.text);
      setUploadedFileName(data.filename);
      setResult(null);
      setSuccessMessage(
        `Loaded ${data.wordCount.toLocaleString()} words from ${data.filename}${
          data.pageCount ? ` (${data.pageCount} page${data.pageCount === 1 ? "" : "s"})` : ""
        }.`
      );
    } catch {
      setErrorMessage(
        "A network error occurred while uploading the document. Please try again."
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleFileUpload(file);
    }
  };

  const handleSummarize = async (overrideMode?: SummaryMode) => {
    clearFeedback();
    const chosenMode = overrideMode ?? modeOption;

    if (!sourceText.trim()) {
      setErrorMessage("Please enter or upload some text before clicking Summarize.");
      return;
    }
    if (originalWords < 20) {
      setErrorMessage(
        `Please provide at least 20 words for a meaningful summary (currently ${originalWords} word${
          originalWords === 1 ? "" : "s"
        }).`
      );
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sourceText,
          length: lengthOption,
          mode: chosenMode,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(data.error || "Unable to generate a summary right now.");
        return;
      }

      setResult(data as SummarizationResult);
      setSuccessMessage("Summary generated successfully.");
    } catch {
      setErrorMessage(
        "Could not reach the summarization server. Check your connection and try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.summary) return;
    try {
      await navigator.clipboard.writeText(result.summary);
      setCopied(true);
      setSuccessMessage("Summary copied to clipboard.");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMessage("Clipboard access failed. Please select and copy the summary manually.");
    }
  };

  const handleDownload = () => {
    if (!result?.summary) return;
    const content = [
      "AI TEXT SUMMARIZER — SUMMARY EXPORT",
      "-----------------------------------",
      `Method: ${result.modeUsed === "abstractive" ? "Abstractive" : "Extractive"} (${result.modelName})`,
      `Length: ${result.lengthOption}`,
      `Original Words: ${result.stats.originalWordCount}`,
      `Summary Words: ${result.stats.summaryWordCount}`,
      `Reduction: ${result.stats.reductionPercentage}%`,
      "",
      result.summary,
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ai-text-summary.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setSuccessMessage("Summary downloaded as ai-text-summary.txt.");
  };

  const handleClearInput = () => {
    setSourceText("");
    setUploadedFileName(null);
    clearFeedback();
  };

  const handleClearOutput = () => {
    setResult(null);
    clearFeedback();
  };

  const activeLengthHint = LENGTH_OPTIONS.find((opt) => opt.value === lengthOption)?.hint ?? "";

  const displayOriginalWords = result ? result.stats.originalWordCount : originalWords;
  const displaySummaryWords = result ? result.stats.summaryWordCount : 0;
  const displayReduction = result ? result.stats.reductionPercentage : 0;
  const displayTimeSaved = result
    ? Math.max(
        0,
        Math.round((result.stats.originalReadingMinutes - result.stats.summaryReadingMinutes) * 10) /
          10
      )
    : 0;

  return (
    <section id="home" className="pt-10 pb-16 lg:pt-14 lg:pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Hero heading */}
        <div className="max-w-3xl mb-8">
          <h1
            className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.15]"
            style={{ textWrap: "balance" }}
          >
            Turn Long Text Into Meaningful Insights.
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
            Paste an article or upload a <span className="font-mono text-sm">.txt</span> or{" "}
            <span className="font-mono text-sm">.pdf</span> document to generate accurate
            abstractive or extractive summaries with live reduction statistics.
          </p>
        </div>

        {/* Status banner */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-start justify-between gap-3 px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200 text-sm animate-fade-in"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            {modeOption === "abstractive" && (
              <button
                type="button"
                onClick={() => {
                  setModeOption("extractive");
                  void handleSummarize("extractive");
                }}
                className="text-xs font-semibold underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Retry in Extractive mode
              </button>
            )}
          </div>
        )}

        {successMessage && !errorMessage && (
          <div
            role="status"
            className="mb-5 flex items-center gap-2.5 px-4 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-sm animate-fade-in"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Two-column workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Input Panel */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col rounded-xl bg-white dark:bg-slate-900 border transition-colors ${
              isDragging
                ? "border-blue-600 dark:border-blue-400"
                : "border-slate-200 dark:border-slate-800"
            }`}
          >
            {/* Panel header */}
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Source Text
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileUpload(file);
                  }}
                  className="hidden"
                  id="document-upload-input"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {isUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {isUploading ? "Extracting..." : "Upload .txt / .pdf"}
                </button>
                <button
                  type="button"
                  onClick={handleClearInput}
                  disabled={!sourceText && !uploadedFileName}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Clear
                </button>
              </div>
            </div>

            {/* Textarea */}
            <div className="flex-1 flex flex-col px-5 pt-4 pb-3">
              <label htmlFor="source-text-input" className="sr-only">
                Source text to summarize
              </label>
              <textarea
                id="source-text-input"
                value={sourceText}
                onChange={(e) => {
                  setSourceText(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Type or paste lengthy text here, or drag and drop a .txt or .pdf document (minimum 20 words)..."
                className="w-full flex-1 min-h-[290px] resize-y bg-transparent text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
              />

              {/* Metadata line (unboxed typography, zero pills) */}
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                    {originalWords.toLocaleString()} word{originalWords === 1 ? "" : "s"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{originalChars.toLocaleString()} chars</span>
                  {originalWords > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>~{estimatedReadMin} min read</span>
                    </>
                  )}
                  {willChunk && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-blue-700 dark:text-blue-400 font-medium">
                        Hierarchical chunking active
                      </span>
                    </>
                  )}
                </div>
                {uploadedFileName && (
                  <span className="truncate max-w-[200px] text-slate-600 dark:text-slate-300">
                    File: {uploadedFileName}
                  </span>
                )}
              </div>

              {/* Sample loaders */}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="text-slate-400 dark:text-slate-500">Try sample:</span>
                {SAMPLE_DOCUMENTS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    title={sample.description}
                    onClick={() => {
                      setSourceText(sample.text);
                      setUploadedFileName(null);
                      setResult(null);
                      clearFeedback();
                    }}
                    className="text-blue-700 dark:text-blue-400 hover:underline underline-offset-2 font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Controls bar */}
            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 rounded-b-xl flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                {/* Summary length */}
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                    Summary Length · <span className="font-normal">{activeLengthHint}</span>
                  </div>
                  <div
                    role="group"
                    aria-label="Summary length"
                    className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 gap-0.5"
                  >
                    {LENGTH_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setLengthOption(opt.value)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          lengthOption === opt.value
                            ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Method */}
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                    Method
                  </div>
                  <div
                    role="group"
                    aria-label="Summarization method"
                    className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 gap-0.5"
                  >
                    {MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setModeOption(opt.value)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          modeOption === opt.value
                            ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleSummarize()}
                disabled={isLoading || isUploading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    {willChunk ? "Summarizing chunks hierarchically..." : "Generating summary..."}
                  </>
                ) : (
                  "Summarize Text"
                )}
              </button>
            </div>
          </div>

          {/* Output Panel */}
          <div className="flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {/* Panel header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Generated Summary
              </h2>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  disabled={!result || isLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!result || isLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download .txt
                </button>
                <button
                  type="button"
                  onClick={() => void handleSummarize()}
                  disabled={!sourceText.trim() || isLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={handleClearOutput}
                  disabled={!result || isLoading}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Dynamic statistics strip (single-elevation hairline dividers, tabular numbers) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800">
              <div className="px-4 py-3">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Original Words
                </div>
                <div className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {displayOriginalWords.toLocaleString()}
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Summary Words
                </div>
                <div className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {displaySummaryWords.toLocaleString()}
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Text Reduction
                </div>
                <div className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                  {displayReduction}%
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Time Saved
                </div>
                <div className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {displayTimeSaved}m
                </div>
              </div>
            </div>

            {/* Summary body */}
            <div className="flex-1 flex flex-col justify-between p-5 min-h-[290px]">
              {isLoading ? (
                <div className="flex-1 flex flex-col justify-center items-start gap-3">
                  <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    <span>
                      {modeOption === "abstractive"
                        ? willChunk
                          ? "Running hierarchical abstractive summarization across chunks..."
                          : "Synthesizing summary with the abstractive AI model..."
                        : "Scoring sentences with TF-IDF and MMR redundancy filtering..."}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                    Processing your text on the server. Statistics will update as soon as the model completes.
                  </p>
                </div>
              ) : result ? (
                <div className="animate-fade-in space-y-5">
                  <p className="text-[15px] leading-[1.7] text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                    {result.summary}
                  </p>

                  {result.notes.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {result.notes.map((note, idx) => (
                        <p key={idx}>{note}</p>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col justify-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No summary generated yet
                  </p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
                    Enter text or load one of the samples on the left, choose your desired length and method, then click Summarize Text.
                  </p>
                </div>
              )}

              {/* Bottom metadata bar (unboxed clean text) */}
              <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-col gap-1.5">
                {result ? (
                  <>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                      <span>
                        Method: <strong className="font-medium text-slate-700 dark:text-slate-200">{result.modeUsed === "abstractive" ? "Abstractive" : "Extractive"}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{result.modelName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{result.stats.chunksProcessed} chunk{result.stats.chunksProcessed === 1 ? "" : "s"}</span>
                      <span aria-hidden="true">·</span>
                      <span>{result.stats.summarySentenceCount} sentence{result.stats.summarySentenceCount === 1 ? "" : "s"}</span>
                    </div>
                    {result.keyTerms.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-slate-400 dark:text-slate-500">Top terms:</span>
                        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {result.keyTerms.join(" · ")}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    Reduction Percentage = ((Original Word Count − Summary Word Count) ÷ Original Word Count) × 100
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
