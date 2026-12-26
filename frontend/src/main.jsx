import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUp,
  BookOpen,
  BrainCircuit,
  Check,
  CheckCircle2,
  FileText,
  LoaderCircle,
  MessageSquareText,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import "./styles.css";

const suggestions = [
  "What are the key findings?",
  "Summarize the methodology",
  "Compare the main arguments",
];

async function responseError(response) {
  try {
    const body = await response.json();
    return body.detail || body.error || `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}

function App() {
  const [documents, setDocuments] = useState([]);
  const [selected, setSelected] = useState({});
  const [messages, setMessages] = useState([]);
  const [history, setHistory] = useState([]);
  const [question, setQuestion] = useState("");
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [documentError, setDocumentError] = useState("");
  const [sending, setSending] = useState(false);
  const conversationRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);
  const inputRef = useRef(null);

  async function loadDocuments() {
    setLoadingDocs(true);
    setDocumentError("");
    try {
      const response = await fetch("/api/documents");
      if (!response.ok) throw new Error(await responseError(response));
      const result = await response.json();
      const entries = Object.entries(result);
      setDocuments(entries);
      setSelected((current) =>
        Object.fromEntries(entries.map(([id]) => [id, current[id] ?? true])),
      );
    } catch (error) {
      setDocumentError(error.message);
    } finally {
      setLoadingDocs(false);
    }
  }

  useEffect(() => {
    loadDocuments();
  }, []);

  useLayoutEffect(() => {
    const conversation = conversationRef.current;
    if (conversation && shouldAutoScrollRef.current) {
      conversation.scrollTop = conversation.scrollHeight;
    }
  }, [messages]);

  async function uploadFiles(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;

    setUploading(true);
    setDocumentError("");
    const errors = [];
    for (const file of files) {
      setUploadStatus(`Adding ${file.name}…`);
      const formData = new FormData();
      formData.append("file", file);
      try {
        const response = await fetch("/api/documents", {
          method: "POST",
          body: formData,
        });
        if (!response.ok) errors.push(`${file.name}: ${await responseError(response)}`);
      } catch (error) {
        errors.push(`${file.name}: ${error.message}`);
      }
    }

    await loadDocuments();
    setUploading(false);
    setUploadStatus(errors.length ? errors.join(" · ") : "Your papers are ready.");
  }

  async function deleteDocument(id, name) {
    setDocumentError("");
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(await responseError(response));
      setDocuments((current) => current.filter(([docId]) => docId !== id));
      setSelected((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      setUploadStatus(`${name} removed.`);
    } catch (error) {
      setDocumentError(error.message);
    }
  }

  function updateMessage(id, update) {
    setMessages((current) =>
      current.map((message) =>
        message.id === id ? { ...message, ...update(message) } : message,
      ),
    );
  }

  async function sendQuestion(text = question) {
    const prompt = text.trim();
    if (!prompt || sending) return;

    const userMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: prompt,
      sources: [],
    };
    const assistantMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      status: "Preparing your question...",
      sources: [],
      error: "",
      isStreaming: true,
    };
    const previousHistory = history;
    setMessages((current) => [...current, userMessage, assistantMessage]);
    setQuestion("");
    setSending(true);

    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: prompt,
          doc_ids: Object.entries(selected)
            .filter(([, isSelected]) => isSelected)
            .map(([id]) => id),
          history: previousHistory,
        }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      if (!response.body) throw new Error("The response stream is unavailable.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      let sources = [];
      let status = assistantMessage.status;
      let streamError = "";

      function handleEvent(line) {
        if (!line.trim()) return;
        const event = JSON.parse(line);
        if (event.token) answer += event.token;
        if (event.sources) sources = event.sources;
        if (event.status) status = event.status;
        if (event.error) streamError = event.error;
        updateMessage(assistantMessage.id, () => ({
          content: streamError ? `Unable to answer: ${streamError}` : answer,
          status,
          sources,
          error: streamError,
        }));
      }

      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        const lines = buffer.split("\n");
        buffer = lines.pop();
        lines.forEach(handleEvent);
        if (done) break;
      }
      if (buffer.trim()) handleEvent(buffer);

      if (!streamError) {
        setHistory([
          ...previousHistory,
          { role: "user", content: prompt },
          { role: "assistant", content: answer },
        ]);
      }
    } catch (error) {
      updateMessage(assistantMessage.id, () => ({
        content: `Unable to answer: ${error.message}`,
        error: error.message,
      }));
    } finally {
      updateMessage(assistantMessage.id, () => ({ isStreaming: false, status: "" }));
      setSending(false);
      inputRef.current?.focus();
    }
  }

  const selectedCount = Object.values(selected).filter(Boolean).length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><BrainCircuit size={21} strokeWidth={2.2} /></div>
          <span>Neuro<span>Docs</span></span>
        </div>
        <p className="brand-caption">Your private research space</p>

        <div className="sidebar-section">
          <div className="section-heading">
            <span>Your library</span>
            <span className="count-badge">{documents.length}</span>
          </div>
          <label className={`upload-button ${uploading ? "is-uploading" : ""}`}>
            {uploading ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}
            <span>{uploading ? "Adding papers…" : "Add papers"}</span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              multiple
              disabled={uploading}
              onChange={uploadFiles}
              aria-label="Add PDF papers"
            />
          </label>

          <div className="document-list" aria-live="polite">
            {loadingDocs ? (
              <div className="library-message"><LoaderCircle className="spin" size={16} /> Loading papers…</div>
            ) : documents.length ? (
              documents.map(([id, name]) => (
                <div className="document-row" key={id}>
                  <button
                    className={`document-select ${selected[id] ? "selected" : ""}`}
                    type="button"
                    onClick={() =>
                      setSelected((current) => ({ ...current, [id]: !current[id] }))
                    }
                    aria-label={`${selected[id] ? "Exclude" : "Include"} ${name}`}
                    aria-pressed={Boolean(selected[id])}
                  >
                    {selected[id] && <Check size={12} strokeWidth={3} />}
                  </button>
                  <FileText className="document-icon" size={16} />
                  <span className="document-name" title={name}>{name}</span>
                  <button
                    type="button"
                    className="icon-button delete-button"
                    aria-label={`Remove ${name}`}
                    title="Remove paper"
                    onClick={() => deleteDocument(id, name)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            ) : (
              <div className="empty-library">
                <BookOpen size={19} />
                <p>No papers yet</p>
                <span>Add a PDF to start asking questions about your research.</span>
              </div>
            )}
          </div>
          {documentError && (
            <div className="inline-error" role="alert">
              <span>{documentError}</span>
              <button type="button" onClick={loadDocuments} aria-label="Retry loading papers">
                Try again
              </button>
            </div>
          )}
          {uploadStatus && !documentError && (
            <p className="upload-status" role="status">{uploadStatus}</p>
          )}
        </div>

        <div className="sidebar-footer">
          <div className="privacy-mark"><CheckCircle2 size={16} /></div>
          <div>
            <strong>Private by design</strong>
            <span>Your documents stay on this machine.</span>
          </div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span><span className="breadcrumb-divider">/</span><strong>Research chat</strong>
          </div>
          <div className="topbar-meta">
            <span className="connection-dot" />
            <span>Local &amp; private</span>
          </div>
        </header>

        <section
          ref={conversationRef}
          className={`conversation ${messages.length ? "has-messages" : ""}`}
          onScroll={(event) => {
            const element = event.currentTarget;
            shouldAutoScrollRef.current =
              element.scrollHeight - element.clientHeight - element.scrollTop <= 24;
          }}
        >
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-icon"><Sparkles size={23} /></div>
              <p className="eyebrow">YOUR RESEARCH, IN CONTEXT</p>
              <h1>A little clarity<br />goes a long way.</h1>
              <p className="welcome-copy">
                Ask questions across your papers and get answers grounded in the research you trust.
              </p>
              <div className="suggestion-heading">TRY ASKING</div>
              <div className="suggestions">
                {suggestions.map((suggestion) => (
                  <button
                    type="button"
                    key={suggestion}
                    className="suggestion-card"
                    disabled={sending}
                    onClick={() => sendQuestion(suggestion)}
                  >
                    <span>{suggestion}</span><ArrowUp size={15} />
                  </button>
                ))}
              </div>
              {!documents.length && !loadingDocs && (
                <div className="welcome-hint">
                  <Upload size={15} />
                  <span>Add a PDF from your library to get answers with sources.</span>
                </div>
              )}
            </div>
          ) : (
            <div className="message-list">
              {messages.map((message) => (
                <article
                  className={`message ${message.role === "user" ? "user-message" : "assistant-message"}`}
                  key={message.id}
                >
                  {message.role === "assistant" && (
                    <div className="assistant-avatar"><BrainCircuit size={17} /></div>
                  )}
                  <div className="message-body">
                    {message.role === "assistant" && (
                      <div className="message-label">NeuroDocs <span>·</span> Research assistant</div>
                    )}
                    {message.role === "assistant" && message.isStreaming && (
                      <div className="work-status" role="status">
                        <LoaderCircle className="spin" size={14} />
                        <span>{message.status || "Gemma is preparing your answer..."}</span>
                      </div>
                    )}
                    <div className={`message-content ${message.error ? "message-error" : ""}`}>
                      {message.content}
                      {message.isStreaming && message.content && <span className="stream-cursor" />}
                    </div>
                    {message.sources.length > 0 && (
                      <details className="sources">
                        <summary><BookOpen size={15} /> Sources <span>{message.sources.length}</span></summary>
                        <div className="source-list">
                          {message.sources.map((source, index) => (
                            <div className="source-card" key={`${source.name}-${source.page}-${index}`}>
                              <div className="source-title">
                                <span className="source-number">{index + 1}</span>
                                <strong>{source.name}</strong>
                                <span className="source-page">Page {source.page}</span>
                              </div>
                              <p>{source.text}</p>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <div className="composer-wrap">
          {documents.length > 0 && (
            <div className="context-note">
              <span className="context-icon"><FileText size={14} /></span>
              {selectedCount === documents.length
                ? `Using all ${documents.length} ${documents.length === 1 ? "paper" : "papers"}`
                : `${selectedCount} of ${documents.length} papers selected`}
            </div>
          )}
          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              sendQuestion();
            }}
          >
            <MessageSquareText className="composer-icon" size={19} />
            <input
              ref={inputRef}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask a question about your papers…"
              aria-label="Your question"
              autoComplete="off"
              disabled={sending}
            />
            <button
              type="submit"
              className="send-button"
              disabled={sending || !question.trim()}
              aria-label={sending ? "Answer is being generated" : "Send question"}
            >
              {sending ? <LoaderCircle className="spin" size={18} /> : <ArrowUp size={19} />}
            </button>
          </form>
          <p className="composer-footnote">NeuroDocs can make mistakes. Check the cited passages in your papers.</p>
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode><App /></React.StrictMode>,
);
