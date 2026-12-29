import { useEffect, useState } from "react";
import { Download, FileCode2, Loader2 } from "lucide-react";

const REPORT_CHAPTERS = [
  "01. Cover Page",
  "02. Abstract",
  "03. Introduction",
  "04. Problem Statement",
  "05. Objectives",
  "06. Background and NLP Concepts",
  "07. Requirements",
  "08. System Workflow and Architecture",
  "09. Tools and Technologies",
  "10. Implementation",
  "11. Screenshots",
  "12. Testing and Results",
  "13. Limitations and Future Scope",
  "14. Conclusion",
  "15. References",
];

export function AboutAndCompanionSection() {
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [fileContent, setFileContent] = useState<string>("");
  const [loadingContent, setLoadingContent] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/python-files")
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const list: string[] = Array.isArray(data.files) ? data.files : [];
        setFiles(list);
        const preferred = list.includes("summarizer.py") ? "summarizer.py" : list[0];
        if (preferred) {
          setSelectedFile(preferred);
        }
      })
      .catch(() => {
        if (active) setFiles([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedFile) return;
    let active = true;
    setLoadingContent(true);
    fetch(`/api/python-files/content?path=${encodeURIComponent(selectedFile)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setFileContent(typeof data.content === "string" ? data.content : "");
      })
      .catch(() => {
        if (active) setFileContent("Unable to load file preview.");
      })
      .finally(() => {
        if (active) setLoadingContent(false);
      });
    return () => {
      active = false;
    };
  }, [selectedFile]);

  return (
    <section
      id="about"
      className="py-16 lg:py-20 border-t border-slate-200 dark:border-slate-800"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* About Project details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              About This Project
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              <strong>AI Text Summarizer</strong> is an AI-powered web application designed to summarize lengthy textual content into concise, meaningful insights using Natural Language Processing techniques. It demonstrates text preprocessing, extractive and abstractive summarization, hierarchical chunking for long inputs, document upload extraction, input validation, error handling, and automated testing.
            </p>

            <dl className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 border-t border-slate-200 dark:border-slate-800 text-sm">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Project Name</dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">AI Text Summarizer</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Project Type</dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">Artificial Intelligence / ML / NLP</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Project Level</dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">Beginner to Intermediate</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Live &amp; Companion Engines</dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">
                  Gemini (live) · DistilBART (Flask zip)
                </dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 leading-relaxed space-y-1.5">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                AI Tools, Models &amp; Libraries Disclosure
              </p>
              <p>
                Live preview runs on Express + React with server-side Gemini (<span className="font-mono">gemini-helium</span>) for abstractive summarization, custom TF-IDF + MMR extractive baseline, and <span className="font-mono">unpdf</span> for PDF extraction. The downloadable internship package uses Python, Flask, Hugging Face Transformers (<span className="font-mono">sshleifer/distilbart-cnn-12-6</span>), PyTorch, NLTK, <span className="font-mono">pypdf</span>, and <span className="font-mono">pytest</span>. API credentials remain strictly server-side in environment variables.
              </p>
            </div>
          </div>

          {/* 15-Chapter Report Outline */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Internship Report Chapter Guide
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Supporting notes mapped to these chapters are included inside <span className="font-mono">documentation/project_notes.md</span>.
            </p>
            <ol className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              {REPORT_CHAPTERS.map((chapter) => (
                <li key={chapter} className="truncate">
                  {chapter}
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Downloadable Python Flask Project Companion */}
        {files.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Python / Flask / Hugging Face Source Package
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Complete modular <span className="font-mono">AI_Text_Summarizer/</span> repository ready for VS Code, GitHub, and local <span className="font-mono">pytest</span> execution.
                </p>
              </div>
              <a
                href="/api/python-files/download"
                download="AI_Text_Summarizer_Flask.zip"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download Flask Project (.zip)
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 min-h-[340px]">
              {/* File tree list */}
              <div className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-2 overflow-y-auto max-h-[380px]">
                {files.map((filePath) => (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => setSelectedFile(filePath)}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left text-xs font-mono transition-colors cursor-pointer ${
                      selectedFile === filePath
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-medium"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                    <span className="truncate">{filePath}</span>
                  </button>
                ))}
              </div>

              {/* Code viewer */}
              <div className="md:col-span-8 lg:col-span-9 flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
                <div className="px-4 py-2 border-b border-slate-800 text-[11px] font-mono text-slate-400">
                  AI_Text_Summarizer/{selectedFile}
                </div>
                <div className="flex-1 overflow-auto max-h-[345px] p-4">
                  {loadingContent ? (
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      Loading file...
                    </div>
                  ) : (
                    <pre className="text-[12px] leading-relaxed font-mono whitespace-pre">
                      {fileContent}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
