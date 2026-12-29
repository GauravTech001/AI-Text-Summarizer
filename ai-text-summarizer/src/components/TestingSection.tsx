import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import type { SummaryMode, TestSuiteResponse } from "../types";

interface TestingSectionProps {
  abstractiveAvailable: boolean;
}

const PLANNED_CASES = [
  { id: "TC-01", name: "Normal Paragraph", input: "Standard NLP paragraph", expected: "Concise summary shorter than original preserving core idea." },
  { id: "TC-02", name: "Empty Input", input: "Whitespace-only string", expected: "Validation rejects input with a clear message requesting text." },
  { id: "TC-03", name: "Very Short Input", input: "7-word sentence", expected: "Clear minimum-word requirement error message." },
  { id: "TC-04", name: "Long Text Chunking", input: "1,000+ word multi-section text", expected: "Splits into multiple chunks and summarizes hierarchically without silent truncation." },
  { id: "TC-05", name: "Repetitive Text Handling", input: "6 sentences with exact duplicates", expected: "Deduplicates repeated sentences and flags repetition cleanly." },
  { id: "TC-06", name: "Unsupported File Format", input: "Upload check for report.exe", expected: "Rejects non-.txt/.pdf extensions without crashing." },
  { id: "TC-07", name: "Summary Length Control", input: "8-sentence article", expected: "Word counts strictly increase: Short < Medium < Detailed." },
];

export function TestingSection({ abstractiveAvailable }: TestingSectionProps) {
  const [suite, setSuite] = useState<TestSuiteResponse | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [testMode, setTestMode] = useState<SummaryMode>("extractive");
  const [error, setError] = useState<string | null>(null);

  const runLiveTests = async () => {
    setIsRunning(true);
    setError(null);
    try {
      const response = await fetch("/api/run-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: testMode }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to execute the test suite.");
        return;
      }
      setSuite(data as TestSuiteResponse);
    } catch {
      setError("Network error while running the evaluation tests.");
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <section
      id="testing"
      className="py-16 lg:py-20 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1322]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Testing &amp; Evaluation
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Execute seven real validation and summarization test cases directly against the backend engine. Tests are never marked as passed until actually run.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            {abstractiveAvailable && (
              <div
                role="group"
                aria-label="Test case 1 engine mode"
                className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 gap-0.5"
              >
                <button
                  type="button"
                  onClick={() => setTestMode("extractive")}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    testMode === "extractive"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Extractive
                </button>
                <button
                  type="button"
                  onClick={() => setTestMode("abstractive")}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    testMode === "abstractive"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Abstractive TC-01
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void runLiveTests()}
              disabled={isRunning}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Running tests...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Run Test Suite
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-sm text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {suite && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="font-semibold text-slate-900 dark:text-white">
              Result: {suite.passedCount} / {suite.totalCount} passed
            </span>
            <span aria-hidden="true">·</span>
            <span>TC-01 mode: {suite.modeUsed}</span>
            <span aria-hidden="true">·</span>
            <span>Executed at {new Date(suite.executedAt).toLocaleTimeString()}</span>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 whitespace-nowrap">Test Case</th>
                  <th className="py-3 px-4 whitespace-nowrap">Input</th>
                  <th className="py-3 px-4">Expected Result</th>
                  <th className="py-3 px-4">Actual Result</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {suite
                  ? suite.results.map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors align-top"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {row.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {row.id} · {row.durationMs}ms
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-xs max-w-[190px]">
                          {row.inputDescription}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-xs max-w-[230px]">
                          {row.expected}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-200 text-xs font-mono max-w-[300px] leading-relaxed">
                          {row.actual}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right text-xs font-semibold whitespace-nowrap ${
                            row.passed
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-red-700 dark:text-red-400"
                          }`}
                        >
                          {row.passed ? "Passed" : "Failed"}
                        </td>
                      </tr>
                    ))
                  : PLANNED_CASES.map((row) => (
                      <tr key={row.id} className="align-top">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {row.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                            {row.id}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-xs">
                          {row.input}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-xs">
                          {row.expected}
                        </td>
                        <td className="py-3.5 px-4 text-slate-400 dark:text-slate-500 text-xs">
                          Click Run Test Suite to execute
                        </td>
                        <td className="py-3.5 px-4 text-right text-xs font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                          Not run
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
