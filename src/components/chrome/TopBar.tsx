import { useState, type FormEvent, type ReactNode } from "react";
import type { Board } from "../../../shared/schemas";

export interface TopBarProps {
  boards: Board[];
  activeBoard: Board | null;
  busy?: boolean;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: (name: string) => Promise<void>;
  onRenameBoard: (boardId: string, name: string) => Promise<void>;
  onDeleteBoard: (boardId: string) => Promise<void>;
  libraryOpen?: boolean;
  libraryCount?: number;
  onToggleLibrary?: () => void;
  backgroundOpen?: boolean;
  onToggleBackground?: () => void;
  rightSlot?: ReactNode;
}

type BarMode = "idle" | "creating" | "renaming";

export function TopBar({
  boards,
  activeBoard,
  busy = false,
  onSelectBoard,
  onCreateBoard,
  onRenameBoard,
  onDeleteBoard,
  libraryOpen = false,
  libraryCount = 0,
  onToggleLibrary,
  backgroundOpen = false,
  onToggleBackground,
  rightSlot,
}: TopBarProps) {
  const [mode, setMode] = useState<BarMode>("idle");
  const [draftName, setDraftName] = useState("");

  const canDelete = Boolean(activeBoard) && boards.length > 1 && !busy;

  function openCreate() {
    setDraftName("");
    setMode("creating");
  }

  function openRename() {
    if (!activeBoard) return;
    setDraftName(activeBoard.name);
    setMode("renaming");
  }

  function cancelEdit() {
    setMode("idle");
    setDraftName("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) return;

    if (mode === "creating") {
      await onCreateBoard(trimmed);
      cancelEdit();
    } else if (mode === "renaming" && activeBoard) {
      await onRenameBoard(activeBoard.id, trimmed);
      cancelEdit();
    }
  }

  return (
    <header className="va-top-bar" aria-label="Board navigation">
      <div className="va-pill">
        <span className="va-brand">
          <span className="va-brand-spark" aria-hidden="true">
            ✦
          </span>
          <span>Scrapbook</span>
        </span>

        <span className="va-divider" aria-hidden="true" />

        {mode === "idle" ? (
          <>
            <select
              className="va-board-select"
              aria-label="Active board"
              value={activeBoard?.id ?? ""}
              disabled={busy || boards.length === 0}
              onChange={(e) => onSelectBoard(e.target.value)}
            >
              {boards.map((board) => (
                <option key={board.id} value={board.id}>
                  {board.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="va-pill-btn"
              onClick={openCreate}
              disabled={busy}
            >
              + New
            </button>

            <button
              type="button"
              className="va-pill-btn"
              onClick={openRename}
              disabled={busy || !activeBoard}
            >
              Rename
            </button>

            <button
              type="button"
              className="va-pill-btn danger"
              onClick={() => activeBoard && void onDeleteBoard(activeBoard.id)}
              disabled={!canDelete}
              title={boards.length <= 1 ? "Keep at least one board" : "Delete active board"}
            >
              Delete
            </button>
          </>
        ) : (
          <form className="va-inline-form" onSubmit={handleSubmit}>
            <input
              type="text"
              className="va-inline-input"
              aria-label={mode === "creating" ? "New board name" : "Rename board"}
              placeholder={mode === "creating" ? "New board name…" : "Board name…"}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") cancelEdit();
              }}
              autoFocus
            />
            <button
              type="submit"
              className="va-pill-btn primary"
              disabled={busy || !draftName.trim()}
            >
              {mode === "creating" ? "Create" : "Save"}
            </button>
            <button type="button" className="va-pill-btn" onClick={cancelEdit} disabled={busy}>
              Cancel
            </button>
          </form>
        )}
      </div>

      <div className="va-pill">
        {onToggleBackground && (
          <button
            type="button"
            className={`va-pill-btn${backgroundOpen ? " primary" : ""}`}
            aria-expanded={backgroundOpen}
            disabled={!activeBoard}
            onClick={onToggleBackground}
          >
            🎨 Background
          </button>
        )}
        {rightSlot}
        {onToggleLibrary ? (
          <button
            type="button"
            className={`va-pill-btn${libraryOpen ? " primary" : ""}`}
            aria-expanded={libraryOpen}
            onClick={onToggleLibrary}
          >
            Library ({libraryCount})
          </button>
        ) : (
          !rightSlot && (
            <span className="va-status-badge">
              {activeBoard
                ? `${activeBoard.placementCount ?? 0} ${
                    (activeBoard.placementCount ?? 0) === 1 ? "item" : "items"
                  }`
                : "Loading…"}
            </span>
          )
        )}
      </div>
    </header>
  );
}
