(() => {
  const sourceText = document.getElementById("sourceText");
  const originalWordCount = document.getElementById("originalWordCount");
  const uploadNotice = document.getElementById("uploadNotice");
  const fileInput = document.getElementById("fileInput");
  const clearInputBtn = document.getElementById("clearInputBtn");
  const summarizeBtn = document.getElementById("summarizeBtn");
  const copyBtn = document.getElementById("copyBtn");
  const downloadBtn = document.getElementById("downloadBtn");
  const regenBtn = document.getElementById("regenBtn");
  const clearOutputBtn = document.getElementById("clearOutputBtn");
  const summaryOutput = document.getElementById("summaryOutput");
  const statusMessage = document.getElementById("statusMessage");
  const resultMeta = document.getElementById("resultMeta");
  const themeToggle = document.getElementById("themeToggle");

  const statOriginal = document.getElementById("statOriginal");
  const statSummary = document.getElementById("statSummary");
  const statReduction = document.getElementById("statReduction");
  const statChunks = document.getElementById("statChunks");

  let selectedLength = "medium";
  let selectedMode = "abstractive";
  let lastSummary = "";

  const countWords = (text) => {
    const t = text.trim();
    return t ? t.split(/\s+/).length : 0;
  };

  const showStatus = (message, type = "ok") => {
    statusMessage.textContent = message;
    statusMessage.className = `status-banner ${type}`;
    statusMessage.hidden = false;
  };

  const clearStatus = () => {
    statusMessage.hidden = true;
    statusMessage.textContent = "";
  };

  const setOutputActionsEnabled = (enabled) => {
    copyBtn.disabled = !enabled;
    downloadBtn.disabled = !enabled;
    regenBtn.disabled = !enabled;
    clearOutputBtn.disabled = !enabled;
  };

  const updateWordCount = () => {
    const wc = countWords(sourceText.value);
    originalWordCount.textContent = `${wc.toLocaleString()} word${wc === 1 ? "" : "s"}`;
    statOriginal.textContent = wc.toLocaleString();
  };

  // Segmented controls
  document.querySelectorAll("[data-length]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-length]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedLength = btn.dataset.length;
    });
  });

  document.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-mode]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedMode = btn.dataset.mode;
    });
  });

  // Theme toggle
  const savedTheme = localStorage.getItem("summarizer-theme");
  if (savedTheme === "dark") {
    document.body.classList.add("dark");
    themeToggle.textContent = "Light Mode";
  }

  themeToggle.addEventListener("click", () => {
    const isDark = document.body.classList.toggle("dark");
    themeToggle.textContent = isDark ? "Light Mode" : "Dark Mode";
    localStorage.setItem("summarizer-theme", isDark ? "dark" : "light");
  });

  sourceText.addEventListener("input", updateWordCount);

  clearInputBtn.addEventListener("click", () => {
    sourceText.value = "";
    uploadNotice.textContent = "";
    updateWordCount();
    clearStatus();
  });

  clearOutputBtn.addEventListener("click", () => {
    lastSummary = "";
    summaryOutput.textContent = "Your generated summary will appear here after you enter text and click Summarize Text.";
    summaryOutput.classList.add("empty");
    statSummary.textContent = "0";
    statReduction.textContent = "0%";
    statChunks.textContent = "0";
    resultMeta.hidden = true;
    clearStatus();
    setOutputActionsEnabled(false);
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    clearStatus();
    uploadNotice.textContent = `Extracting ${file.name}...`;

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        uploadNotice.textContent = "";
        showStatus(data.error || "Unable to read the uploaded document.", "error");
        return;
      }
      sourceText.value = data.text;
      updateWordCount();
      uploadNotice.textContent = `Loaded ${data.filename}`;
      showStatus(`Extracted ${data.word_count.toLocaleString()} words from ${data.filename}.`, "ok");
    } catch {
      uploadNotice.textContent = "";
      showStatus("Network error while uploading the document.", "error");
    } finally {
      fileInput.value = "";
    }
  });

  const runSummarization = async () => {
    clearStatus();
    const text = sourceText.value;
    if (!text.trim()) {
      showStatus("Please enter or upload some text before summarizing.", "error");
      return;
    }

    summarizeBtn.disabled = true;
    summarizeBtn.textContent = "Summarizing...";
    summaryOutput.textContent = "Processing input text with the NLP pipeline...";
    summaryOutput.classList.add("empty");

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          length: selectedLength,
          mode: selectedMode,
          allow_fallback: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        summaryOutput.textContent = "Unable to generate a summary for the current input.";
        showStatus(data.error || "Failed to generate summary.", "error");
        return;
      }

      lastSummary = data.summary;
      summaryOutput.textContent = data.summary;
      summaryOutput.classList.remove("empty");
      statOriginal.textContent = data.stats.original_word_count.toLocaleString();
      statSummary.textContent = data.stats.summary_word_count.toLocaleString();
      statReduction.textContent = `${data.stats.reduction_percentage}%`;
      statChunks.textContent = String(data.stats.chunks_processed);

      const notesText = (data.notes || []).length ? ` · ${data.notes.join(" ")}` : "";
      resultMeta.textContent = `Mode: ${data.mode_used} · Model: ${data.model_name}${notesText}`;
      resultMeta.hidden = false;

      showStatus("Summary generated successfully.", "ok");
      setOutputActionsEnabled(true);
    } catch {
      summaryOutput.textContent = "A connection error occurred while contacting the server.";
      showStatus("Network error. Make sure the Flask server is running.", "error");
    } finally {
      summarizeBtn.disabled = false;
      summarizeBtn.textContent = "Summarize Text";
    }
  };

  summarizeBtn.addEventListener("click", runSummarization);
  regenBtn.addEventListener("click", runSummarization);

  copyBtn.addEventListener("click", async () => {
    if (!lastSummary) return;
    try {
      await navigator.clipboard.writeText(lastSummary);
      showStatus("Summary copied to clipboard.", "ok");
    } catch {
      showStatus("Could not copy automatically. Please select and copy the text manually.", "error");
    }
  });

  downloadBtn.addEventListener("click", () => {
    if (!lastSummary) return;
    const blob = new Blob([lastSummary], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "summary.txt";
    a.click();
    URL.revokeObjectURL(url);
    showStatus("Summary downloaded as summary.txt.", "ok");
  });

  updateWordCount();
})();
