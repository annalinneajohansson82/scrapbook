import { useState, type FormEvent } from "react";
import type { LibraryItem, UpdateLibraryItemInput } from "../../../shared/schemas";

export interface LibraryItemEditorProps {
  item: LibraryItem;
  saving?: boolean;
  onSave: (input: UpdateLibraryItemInput) => Promise<void>;
  onCancel: () => void;
}

export function LibraryItemEditor({
  item,
  saving = false,
  onSave,
  onCancel,
}: LibraryItemEditorProps) {
  const [title, setTitle] = useState(item.title);
  const [tagsText, setTagsText] = useState(item.tags.join(", "));
  const [sourceUrl, setSourceUrl] = useState(item.sourceUrl ?? "");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Title is required.");
      return;
    }

    const trimmedSource = sourceUrl.trim();
    const parsedTags = tagsText
      .split(",")
      .map((t) => t.trim().replace(/^#+/, "").trim())
      .filter(Boolean);

    setError(null);
    try {
      await onSave({
        title: trimmedTitle,
        tags: parsedTags,
        sourceUrl: trimmedSource ? trimmedSource : null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save changes");
    }
  }

  return (
    <form className="lib-editor-form" onSubmit={handleSubmit} aria-label={`Edit ${item.title}`}>
      <label className="lib-editor-field">
        <span className="lib-editor-label">Title</span>
        <input
          type="text"
          className="lib-editor-input"
          aria-label="Item title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={saving}
        />
      </label>

      <label className="lib-editor-field">
        <span className="lib-editor-label">Tags (comma-separated)</span>
        <input
          type="text"
          className="lib-editor-input"
          aria-label="Item tags"
          placeholder="editorial, warmth, ceramics"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          disabled={saving}
        />
      </label>

      <label className="lib-editor-field">
        <span className="lib-editor-label">Source URL</span>
        <input
          type="url"
          className="lib-editor-input"
          aria-label="Source URL"
          placeholder="https://example.com"
          value={sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
          disabled={saving}
        />
      </label>

      {error && (
        <div role="alert" className="lib-editor-error">
          {error}
        </div>
      )}

      <div className="lib-editor-actions">
        <button type="submit" className="lib-card-btn primary" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" className="lib-card-btn" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
