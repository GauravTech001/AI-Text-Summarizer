const CONCEPTS = [
  {
    title: "Natural Language Processing (NLP)",
    body: "NLP combines linguistics and machine learning so computers can clean, segment, analyze, and generate human language. In this project, NLP handles whitespace normalization, abbreviation-safe sentence splitting, stop-word filtering, and term weighting before summarization runs.",
  },
  {
    title: "Extractive Summarization",
    body: "Extractive summarization identifies and keeps the most informative sentences directly from the source text. Our engine combines TF-IDF word weighting, sentence position priors (opening/closing thesis boosts), length moderation, and Maximal Marginal Relevance (MMR) to prevent repetitive output.",
  },
  {
    title: "Abstractive Summarization",
    body: "Abstractive summarization reads the source text and writes new sentences that express the main ideas fluently in concise prose. Like transformer models such as BART/DistilBART, it excels at combining scattered ideas into smooth executive summaries.",
  },
  {
    title: "Models, APIs & Limitations",
    body: "This live web workspace uses server-side Gemini (gemini-helium) for abstractive summarization while keeping API keys strictly on the backend. The downloadable Python Flask companion uses Hugging Face's pretrained sshleifer/distilbart-cnn-12-6 model. Both can occasionally lose subtle nuance on sarcastic, highly technical, or scanned image-only PDFs.",
  },
  {
    title: "Quality Evaluation",
    body: "Summary quality is evaluated across four dimensions: relevance (capturing core arguments), readability (natural sentence flow), factual accuracy (no invented claims), and preservation of the original thesis—paired with quantitative word-reduction percentage.",
  },
];

const COMPARISON_ROWS = [
  {
    aspect: "Output Style",
    extractive: "Selects verbatim sentences from the original text",
    abstractive: "Generates newly paraphrased, cohesive sentences",
  },
  {
    aspect: "Engine / Model",
    extractive: "TF-IDF + position prior + MMR redundancy penalty",
    abstractive: "Gemini (live app) / DistilBART CNN 12-6 (Flask package)",
  },
  {
    aspect: "Factual Risk",
    extractive: "Very low — never introduces outside phrasing",
    abstractive: "Low — requires human check on dense technical claims",
  },
  {
    aspect: "Readability",
    extractive: "Matches the source document's original tone",
    abstractive: "Higher fluency with smoother transitions across ideas",
  },
  {
    aspect: "Execution Cost",
    extractive: "Instantaneous, runs offline with zero external API",
    abstractive: "Requires model inference via API or PyTorch weights",
  },
];

export function NlpConceptsSection() {
  return (
    <section
      id="nlp-concepts"
      className="py-16 lg:py-20 border-t border-slate-200 dark:border-slate-800"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            NLP Concepts
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Core concepts behind automated text summarization, comparing classical extractive algorithms with modern neural abstractive models.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          {CONCEPTS.map((concept) => (
            <article
              key={concept.title}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
            >
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {concept.title}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {concept.body}
              </p>
            </article>
          ))}
        </div>

        {/* Clean comparison table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Extractive vs. Abstractive Summarization
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5 whitespace-nowrap">Criterion</th>
                  <th className="py-3 px-5 whitespace-nowrap">Extractive Summarization</th>
                  <th className="py-3 px-5 whitespace-nowrap">Abstractive Summarization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.aspect}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {row.aspect}
                    </td>
                    <td className="py-3 px-5 text-slate-600 dark:text-slate-300">
                      {row.extractive}
                    </td>
                    <td className="py-3 px-5 text-slate-600 dark:text-slate-300">
                      {row.abstractive}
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
