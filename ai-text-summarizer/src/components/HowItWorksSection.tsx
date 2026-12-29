const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Enter or upload text",
    description: "Type or paste lengthy passages, or upload a readable .txt or .pdf document (up to 5 MB).",
  },
  {
    step: "02",
    title: "Select summary length",
    description: "Choose Short, Medium, or Detailed to control how tightly the summary compresses the source.",
  },
  {
    step: "03",
    title: "Click Summarize",
    description: "Inputs are validated for empty, very short, or oversized content before hitting the NLP engine.",
  },
  {
    step: "04",
    title: "NLP preprocessing & chunking",
    description: "Whitespace is normalized, sentences are segmented, and long texts are split into overlapping chunks.",
  },
  {
    step: "05",
    title: "Generate summary",
    description: "The selected abstractive AI model or extractive TF-IDF + MMR algorithm distills key ideas accurately.",
  },
  {
    step: "06",
    title: "View, copy or download",
    description: "Review live word-reduction metrics, copy the result to clipboard, or export it as a .txt file.",
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="py-16 lg:py-20 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1322]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            How It Works
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Every request passes through validation, sentence-aware preprocessing, and either a single pass or hierarchical chunking so long documents are never silently truncated.
          </p>
        </div>

        {/* Visual pipeline diagram */}
        <div className="mb-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-6 overflow-x-auto">
          <svg
            viewBox="0 0 980 210"
            className="w-full min-w-[740px] h-auto"
            role="img"
            aria-label="Diagram showing text input flowing through validation, preprocessing, single-pass or hierarchical chunking, NLP summarization, and final export."
          >
            {/* Connector lines */}
            <g className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.5" fill="none">
              <path d="M150 105 L195 105" />
              <path d="M345 105 L390 105" />
              {/* Branch from preprocessing to single-pass and chunked */}
              <path d="M465 75 L465 48 L525 48" />
              <path d="M465 135 L465 162 L525 162" />
              {/* Merge into summary engine */}
              <path d="M685 48 L735 48 L735 80" />
              <path d="M685 162 L735 162 L735 130" />
              <path d="M775 105 L815 105" />
            </g>

            {/* Arrowheads */}
            <g className="fill-slate-400 dark:fill-slate-500">
              <polygon points="195,105 188,101 188,109" />
              <polygon points="390,105 383,101 383,109" />
              <polygon points="525,48 518,44 518,52" />
              <polygon points="525,162 518,158 518,166" />
              <polygon points="815,105 808,101 808,109" />
            </g>

            {/* Node 1: Input */}
            <rect x="10" y="70" width="140" height="70" rx="8" className="fill-white dark:fill-slate-800 stroke-slate-200 dark:stroke-slate-700" />
            <text x="80" y="100" textAnchor="middle" className="fill-slate-900 dark:fill-white text-[13px] font-semibold">Input / Upload</text>
            <text x="80" y="120" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[11px]">Text, .txt, or .pdf</text>

            {/* Node 2: Validation */}
            <rect x="195" y="70" width="150" height="70" rx="8" className="fill-white dark:fill-slate-800 stroke-slate-200 dark:stroke-slate-700" />
            <text x="270" y="100" textAnchor="middle" className="fill-slate-900 dark:fill-white text-[13px] font-semibold">Validation</text>
            <text x="270" y="120" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[11px]">20 – 25,000 words</text>

            {/* Node 3: Preprocessing */}
            <rect x="390" y="70" width="150" height="70" rx="8" className="fill-white dark:fill-slate-800 stroke-slate-200 dark:stroke-slate-700" opacity="0" />
            <rect x="390" y="75" width="105" height="60" rx="8" className="fill-white dark:fill-slate-800 stroke-slate-200 dark:stroke-slate-700" />
            <text x="442" y="101" textAnchor="middle" className="fill-slate-900 dark:fill-white text-[12px] font-semibold">Sentence</text>
            <text x="442" y="118" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[11px]">Segmentation</text>

            {/* Branch A: Single Pass */}
            <rect x="525" y="20" width="160" height="56" rx="8" className="fill-white dark:fill-slate-800 stroke-blue-200 dark:stroke-blue-800" />
            <text x="605" y="45" textAnchor="middle" className="fill-blue-800 dark:fill-blue-300 text-[12px] font-semibold">Single-Pass NLP</text>
            <text x="605" y="62" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10.5px]">≤ 900 words</text>

            {/* Branch B: Hierarchical Chunking */}
            <rect x="525" y="134" width="160" height="56" rx="8" className="fill-white dark:fill-slate-800 stroke-blue-200 dark:stroke-blue-800" />
            <text x="605" y="159" textAnchor="middle" className="fill-blue-800 dark:fill-blue-300 text-[12px] font-semibold">Hierarchical Chunks</text>
            <text x="605" y="176" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10.5px]">Chunk → Merge (&gt; 900w)</text>

            {/* Node 5: Synthesis */}
            <rect x="695" y="75" width="80" height="60" rx="8" className="fill-blue-700 dark:fill-blue-600" />
            <text x="735" y="102" textAnchor="middle" className="fill-white text-[12px] font-semibold">NLP</text>
            <text x="735" y="118" textAnchor="middle" className="fill-blue-100 text-[10.5px]">Engine</text>

            {/* Node 6: Output */}
            <rect x="815" y="70" width="155" height="70" rx="8" className="fill-white dark:fill-slate-800 stroke-slate-200 dark:stroke-slate-700" />
            <text x="892" y="100" textAnchor="middle" className="fill-slate-900 dark:fill-white text-[13px] font-semibold">Summary &amp; Stats</text>
            <text x="892" y="120" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[11px]">Copy / Download .txt</text>
          </svg>
        </div>

        {/* 6 Workflow steps */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8">
          {WORKFLOW_STEPS.map((item) => (
            <div key={item.step} className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="font-mono text-xs font-medium text-blue-700 dark:text-blue-400 tabular-nums">
                Step {item.step}
              </div>
              <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
