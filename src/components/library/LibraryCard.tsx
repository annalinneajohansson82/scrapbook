import { useState, type PointerEvent } from "react";
import type { LibraryItem, UpdateLibraryItemInput } from "../../../shared/schemas";
import { LibraryItemEditor } from "./LibraryItemEditor";

export interface LibraryCardProps {
  item: LibraryItem;
  onUpdate: (id: string, input: UpdateLibraryItemInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSelectTag?: (tag: string) => void;
  onQuickAdd?: (item: LibraryItem) => void;
  onDragStartItem?: (item: LibraryItem, e: PointerEvent<HTMLElement>) => void;
}

function formatBoardUsage(count: number): string {
  if (count === 0) return "0 boards";
  return count === 1 ? "1 board" : `${count} boards`;
}

function formatHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function LibraryCard({
  item,
  onUpdate,
  onDelete,
  onSelectTag,
  onQuickAdd,
  onDragStartItem,
}: LibraryCardProps) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSave(input: UpdateLibraryItemInput) {
    setBusy(true);
    try {
      await onUpdate(item.id, input);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await onDelete(item.id);
    } finally {
      setBusy(false);
    }
  }

  const imageSrc = item.thumbUrl ?? item.originalUrl ?? null;

  return (
    <article
      className="lib-card"
      data-item-id={item.id}
      data-item-type={item.type}
      aria-label={item.title}
    >
      <div
        className="lib-card-media"
        onPointerDown={onDragStartItem ? (e) => onDragStartItem(item, e) : undefined}
      >
        {item.type === "image" && imageSrc && (
          <img
            className="lib-card-img"
            src={imageSrc}
            alt={item.title}
            loading="lazy"
            draggable={false}
          />
        )}

        {item.type === "video" && item.originalUrl && (
          <>
            <video
              className="lib-card-video"
              src={item.originalUrl}
              controls
              muted
              playsInline
              preload="metadata"
            />
            <span className="lib-card-type-badge">Video</span>
          </>
        )}

        {item.type === "note" && (
          <div className="lib-card-note-preview">
            <span className="lib-card-note-badge">Note</span>
            <div>{item.content ?? ""}</div>
          </div>
        )}

        {item.type === "bookmark" && (
          <>
            {imageSrc ? (
              <img
                className="lib-card-img"
                src={imageSrc}
                alt={item.title}
                loading="lazy"
                draggable={false}
              />
            ) : (
              <div className="lib-card-bookmark-fallback">
                {item.sourceUrl ? formatHostname(item.sourceUrl) : item.title}
              </div>
            )}
            <span className="lib-card-type-badge">Link</span>
          </>
        )}
      </div>

      <div className="lib-card-body">
        <div className="lib-card-title">{item.title}</div>

        <div className="lib-card-meta-row">
          <span>{formatBoardUsage(item.boardUsageCount)}</span>
          {item.sourceUrl && (
            <a
              className="lib-card-source"
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={item.sourceUrl}
            >
              {formatHostname(item.sourceUrl)}
            </a>
          )}
        </div>

        {item.tags.length > 0 && (
          <div className="lib-card-tags">
            {item.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                className="lib-card-tag"
                onClick={() => onSelectTag?.(tag)}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        <div className="lib-card-actions">
          {onQuickAdd && (
            <button
              type="button"
              className="lib-card-btn primary"
              onClick={() => onQuickAdd(item)}
              disabled={busy}
            >
              + Board
            </button>
          )}
          <button
            type="button"
            className="lib-card-btn"
            onClick={() => setEditing((v) => !v)}
            disabled={busy}
          >
            {editing ? "Close" : "Edit"}
          </button>
          <button
            type="button"
            className="lib-card-btn danger"
            onClick={() => void handleDelete()}
            disabled={busy}
          >
            Delete
          </button>
        </div>
      </div>

      {editing && (
        <LibraryItemEditor
          item={item}
          saving={busy}
          onSave={handleSave}
          onCancel={() => setEditing(false)}
        />
      )}
    </article>
  );
}
