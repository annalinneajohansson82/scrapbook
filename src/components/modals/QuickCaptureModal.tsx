import { useEffect, useState, type FormEvent } from "react";
import type { CapturePayload } from "../../../shared/schemas";
import type { ApiClient, CaptureResponse } from "../../api/client";
import type { Point } from "../../utils/coords";

export interface QuickCaptureModalProps {
  open: boolean;
  api: ApiClient;
  activeBoardId: string | null;
  activeBoardName?: string;
  getPlacementPoint: () => Point;
  onClose: () => void;
  onCaptured: (result: CaptureResponse) => void;
}

type CaptureMode = "url" | "note";

function parseTagInput(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim().replace(/^#+/, "").trim())
    .filter(Boolean);
}

export function QuickCaptureModal({
  open,
  api,
  activeBoardId,
  activeBoardName,
  getPlacementPoint,
  onClose,
  onCaptured,
}: QuickCaptureModalProps) {
  const [mode, setMode] = useState<CaptureMode>("url");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [placeOnBoard, setPlaceOnBoard] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const payload: CapturePayload = {};
    if (mode === "url") {
      const trimmedUrl = url.trim();
      if (!trimmedUrl) {
        setError("Enter a webpage, image, or GIF URL to capture.");
        return;
      }
      payload.url = trimmedUrl;
    } else {
      if (!text.trim()) {
        setError("Enter some note text to save.");
        return;
      }
      payload.text = text;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle) {
      payload.title = trimmedTitle;
    }

    const tags = parseTagInput(tagsText);
    if (tags.length > 0) {
      payload.tags = tags;
    }

    if (placeOnBoard && activeBoardId) {
      const pt = getPlacementPoint();
      payload.boardId = activeBoardId;
      payload.x = Math.round(pt.x - 120);
      payload.y = Math.round(pt.y - 100);
    }

    setSubmitting(true);
    try {
      const result = await api.capture(payload);
      setUrl("");
      setText("");
      setTitle("");
      setTagsText("");
      onCaptured(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to capture item");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="va-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        className="va-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Quick Capture"
      >
        <div className="va-modal-header">
          <h2 className="va-modal-title">Quick Capture</h2>
          <button
            type="button"
            className="va-pill-btn"
            aria-label="Close Quick Capture"
            onClick={onClose}
            disabled={submitting}
          >
            ✕
          </button>
        </div>

        <p className="va-modal-subtitle">
          Image &amp; GIF URLs download locally so links never rot. Webpages cache their title and
          thumbnail automatically.
        </p>

        <div className="va-modal-tabs" role="tablist" aria-label="Capture type">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "url"}
            className={`va-modal-tab${mode === "url" ? " active" : ""}`}
            onClick={() => {
              setMode("url");
              setError(null);
            }}
          >
            Link / Image URL
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "note"}
            className={`va-modal-tab${mode === "note" ? " active" : ""}`}
            onClick={() => {
              setMode("note");
              setError(null);
            }}
          >
            Text Note
          </button>
        </div>

        <form className="va-modal-form" onSubmit={handleSubmit}>
          {mode === "url" ? (
            <label className="va-modal-field">
              <span className="va-modal-label">URL</span>
              <input
                type="url"
                className="va-modal-input"
                placeholder="https://example.com/reference-or-image.png"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={submitting}
                autoFocus
              />
            </label>
          ) : (
            <label className="va-modal-field">
              <span className="va-modal-label">Note text</span>
              <textarea
                className="va-modal-textarea"
                placeholder="Write or paste a quote, snippet, or markdown note…"
                value={text}
                onChange={(e) => setText(e.target.value)}
                disabled={submitting}
                autoFocus
              />
            </label>
          )}

          <label className="va-modal-field">
            <span className="va-modal-label">Title (optional)</span>
            <input
              type="text"
              className="va-modal-input"
              placeholder="Auto-detected if left blank"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
            />
          </label>

          <label className="va-modal-field">
            <span className="va-modal-label">Tags (comma-separated)</span>
            <input
              type="text"
              className="va-modal-input"
              placeholder="editorial, texture, color"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              disabled={submitting}
            />
          </label>

          {activeBoardId && (
            <label className="va-modal-checkbox-row">
              <input
                type="checkbox"
                checked={placeOnBoard}
                onChange={(e) => setPlaceOnBoard(e.target.checked)}
                disabled={submitting}
              />
              <span>
                Also place on active board
                {activeBoardName ? ` (${activeBoardName})` : ""}
              </span>
            </label>
          )}

          {error && (
            <div role="alert" className="va-modal-error">
              {error}
            </div>
          )}

          <div className="va-modal-actions">
            <button
              type="button"
              className="va-pill-btn"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="va-pill-btn primary"
              disabled={submitting}
            >
              {submitting ? "Capturing…" : "Capture"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
