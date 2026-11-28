import { useEffect, useState, type FormEvent } from "react";
import type { Settings } from "../../../shared/schemas";
import type { ApiClient } from "../../api/client";

export interface SettingsModalProps {
  open: boolean;
  api: ApiClient;
  onClose: () => void;
  onSaved?: (settings: Settings) => void;
}

export function SettingsModal({ open, api, onClose, onSaved }: SettingsModalProps) {
  const [inboxFolderPath, setInboxFolderPath] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    void api
      .getSettings()
      .then((settings) => {
        if (!cancelled) {
          setInboxFolderPath(settings.inboxFolderPath ?? "");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load settings");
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

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const trimmed = inboxFolderPath.trim();
      const updated = await api.updateSettings({
        inboxFolderPath: trimmed.length > 0 ? trimmed : null,
      });
      setInboxFolderPath(updated.inboxFolderPath ?? "");
      onSaved?.(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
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
        aria-label="Settings"
      >
        <div className="va-modal-header">
          <h2 className="va-modal-title">Settings</h2>
          <button
            type="button"
            className="va-pill-btn"
            aria-label="Close Settings"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <p className="va-modal-subtitle">
          Point Scrapbook at a local Inbox Folder (such as a synced Google Drive, Dropbox, or
          Syncthing folder). Clicking <strong>Sync</strong> in the Library imports images, GIFs,
          short videos, <code>.txt</code>/<code>.md</code> notes, and link files, then moves them
          into <code>imported/</code>.
        </p>

        {loading ? (
          <div className="va-modal-subtitle">Loading settings…</div>
        ) : (
          <form className="va-modal-form" onSubmit={(e) => void handleSubmit(e)}>
            <label className="va-modal-field">
              <span className="va-modal-label">Inbox Folder Path</span>
              <input
                type="text"
                className="va-modal-input"
                placeholder="/path/to/Scrapbook-Inbox"
                value={inboxFolderPath}
                onChange={(e) => setInboxFolderPath(e.target.value)}
                disabled={saving}
                autoFocus
              />
            </label>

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
                disabled={saving}
              >
                Cancel
              </button>
              <button type="submit" className="va-pill-btn primary" disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
