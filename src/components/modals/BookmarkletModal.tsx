import { useEffect, useRef, useState } from "react";
import type { ApiClient, BookmarkletInfo } from "../../api/client";

export interface BookmarkletModalProps {
  open: boolean;
  api: ApiClient;
  onClose: () => void;
}

function getBrowserOrigin(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const origin = window.location?.origin;
  if (origin && (origin.startsWith("http://") || origin.startsWith("https://"))) {
    return origin;
  }
  return undefined;
}

export function BookmarkletModal({ open, api, onClose }: BookmarkletModalProps) {
  const [info, setInfo] = useState<BookmarkletInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const linkRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setCopied(false);

    void api
      .getBookmarklet(getBrowserOrigin())
      .then((data) => {
        if (!cancelled) {
          setInfo(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load bookmarklet");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [api, open, onClose]);

  useEffect(() => {
    if (linkRef.current && info?.code) {
      linkRef.current.setAttribute("href", info.code);
    }
  }, [info?.code]);

  if (!open) return null;

  async function handleCopy() {
    if (!info?.code) return;
    try {
      await navigator.clipboard?.writeText(info.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy automatically — drag the button to your bookmarks bar instead.");
    }
  }

  return (
    <div
      className="va-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="va-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Browser Bookmarklet"
      >
        <div className="va-modal-header">
          <h2 className="va-modal-title">Browser Bookmarklet</h2>
          <button
            type="button"
            className="va-pill-btn"
            aria-label="Close Bookmarklet"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <p className="va-modal-subtitle">
          Drag the button below onto your browser&apos;s bookmarks bar. Click it on any webpage or
          direct image to save it straight to your Scrapbook Library without leaving the tab.
        </p>

        {loading && <div className="va-modal-subtitle">Generating bookmarklet…</div>}

        {error && (
          <div role="alert" className="va-modal-error">
            {error}
          </div>
        )}

        {info && (
          <>
            <div className="va-bookmarklet-well">
              <a
                ref={linkRef}
                className="va-bookmarklet-drag-btn"
                draggable
                onClick={(e) => e.preventDefault()}
              >
                <span aria-hidden="true">✦</span>
                <span>{info.label}</span>
              </a>
              <span className="va-bookmarklet-hint">
                Drag this button to your bookmarks bar
              </span>
            </div>

            <div className="va-modal-field">
              <span className="va-modal-label">Capture endpoint</span>
              <div className="va-bookmarklet-endpoint">{info.captureUrl}</div>
            </div>
          </>
        )}

        <div className="va-modal-actions">
          {info && (
            <button type="button" className="va-pill-btn" onClick={() => void handleCopy()}>
              {copied ? "Copied ✓" : "Copy snippet"}
            </button>
          )}
          <button type="button" className="va-pill-btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
