import { useEffect, useState } from "react";
import { Menu, Moon, Sun, X } from "lucide-react";
import { AboutAndCompanionSection } from "./components/AboutAndCompanionSection";
import { HowItWorksSection } from "./components/HowItWorksSection";
import { NlpConceptsSection } from "./components/NlpConceptsSection";
import { SummarizerWorkspace } from "./components/SummarizerWorkspace";
import { TestingSection } from "./components/TestingSection";

const NAV_LINKS = [
  { href: "#home", label: "Home" },
  { href: "#how-it-works", label: "How It Works" },
  { href: "#nlp-concepts", label: "NLP Concepts" },
  { href: "#testing", label: "Testing" },
  { href: "#about", label: "About" },
];

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("ai-summarizer-theme");
      if (saved === "dark") return true;
      if (saved === "light") return false;
      return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [abstractiveAvailable, setAbstractiveAvailable] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    try {
      localStorage.setItem("ai-summarizer-theme", isDark ? "dark" : "light");
    } catch {
      // Ignore storage quota errors
    }
  }, [isDark]);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => {
        if (active && typeof data.abstractiveAvailable === "boolean") {
          setAbstractiveAvailable(data.abstractiveAvailable);
        }
      })
      .catch(() => {
        // Leave default true; server will return clear error message if unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#090e1a] dark:text-slate-100">
      {/* Top Bar (Strict 3-zone contract) */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0c1322]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand mark + wordmark */}
          <a
            href="#home"
            className="inline-flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-bold text-base tracking-tight whitespace-nowrap shrink-0"
          >
            <span
              aria-hidden="true"
              className="inline-grid place-items-center w-7 h-7 rounded-md bg-blue-700 dark:bg-blue-600 text-white text-xs font-bold tracking-normal"
            >
              TS
            </span>
            <span>AI Text Summarizer</span>
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="hover:text-slate-900 dark:hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: Theme toggle + mobile menu trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label="Toggle navigation menu"
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1322] px-4 py-3 flex flex-col gap-1"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="py-2 px-2 rounded-md text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">
        <SummarizerWorkspace abstractiveAvailable={abstractiveAvailable} />
        <HowItWorksSection />
        <NlpConceptsSection />
        <TestingSection abstractiveAvailable={abstractiveAvailable} />
        <AboutAndCompanionSection />
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-6 bg-white dark:bg-[#0c1322]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>AI Text Summarizer · Turn Long Text Into Meaningful Insights.</span>
          <a
            href="/api/python-files/download"
            download="AI_Text_Summarizer_Flask.zip"
            className="hover:text-slate-900 dark:hover:text-white underline-offset-2 hover:underline"
          >
            Download Python Flask Package
          </a>
        </div>
      </footer>
    </div>
  );
}
