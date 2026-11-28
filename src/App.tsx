import { useCallback, useEffect, useState } from "react";
import type { Board } from "../shared/schemas";
import { DEFAULT_PAGE_BACKGROUND } from "../shared/tokens";
import {
  defaultApiClient,
  type ApiClient,
  type BoardDetailResponse,
} from "./api/client";
import { PaperBackdrop } from "./components/canvas/PaperBackdrop";
import { TopBar } from "./components/chrome/TopBar";
import { LibraryDrawer } from "./components/library/LibraryDrawer";
import "./styles/tokens.css";
import "./styles/canvas.css";
import "./styles/library.css";

const ACTIVE_BOARD_STORAGE_KEY = "scrapbook.activeBoardId";
const DEFAULT_BOARD_NAME = "My First Spread";

function readSavedBoardId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_BOARD_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveActiveBoardId(boardId: string | null): void {
  try {
    if (boardId) {
      window.localStorage.setItem(ACTIVE_BOARD_STORAGE_KEY, boardId);
    } else {
      window.localStorage.removeItem(ACTIVE_BOARD_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export interface AppProps {
  api?: ApiClient;
}

export function App({ api = defaultApiClient }: AppProps) {
  const [boards, setBoards] = useState<Board[]>([]);
  const [activeDetail, setActiveDetail] = useState<BoardDetailResponse | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryCount, setLibraryCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBoardDetail = useCallback(
    async (boardId: string) => {
      const detail = await api.getBoard(boardId);
      setActiveDetail(detail);
      saveActiveBoardId(detail.board.id);
    },
    [api],
  );

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setBusy(true);
      setError(null);
      try {
        let list = await api.listBoards();
        if (list.length === 0) {
          const created = await api.createBoard({ name: DEFAULT_BOARD_NAME });
          list = [created];
        }
        if (cancelled) return;

        setBoards(list);

        const savedId = readSavedBoardId();
        const initial = list.find((b) => b.id === savedId) ?? list[0];
        const detail = await api.getBoard(initial.id);
        if (cancelled) return;

        setActiveDetail(detail);
        saveActiveBoardId(detail.board.id);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load boards");
        }
      } finally {
        if (!cancelled) {
          setBusy(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [api]);

  const handleSelectBoard = useCallback(
    async (boardId: string) => {
      if (!boardId || boardId === activeDetail?.board.id) return;
      setBusy(true);
      setError(null);
      try {
        await loadBoardDetail(boardId);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to switch board");
      } finally {
        setBusy(false);
      }
    },
    [activeDetail?.board.id, loadBoardDetail],
  );

  const handleCreateBoard = useCallback(
    async (name: string) => {
      setBusy(true);
      setError(null);
      try {
        const created = await api.createBoard({ name });
        setBoards((prev) => [...prev, created]);
        await loadBoardDetail(created.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to create board");
      } finally {
        setBusy(false);
      }
    },
    [api, loadBoardDetail],
  );

  const handleRenameBoard = useCallback(
    async (boardId: string, name: string) => {
      setBusy(true);
      setError(null);
      try {
        const updated = await api.updateBoard(boardId, { name });
        setBoards((prev) => prev.map((b) => (b.id === boardId ? updated : b)));
        setActiveDetail((prev) =>
          prev && prev.board.id === boardId ? { ...prev, board: updated } : prev,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to rename board");
      } finally {
        setBusy(false);
      }
    },
    [api],
  );

  const handleDeleteBoard = useCallback(
    async (boardId: string) => {
      if (boards.length <= 1) return;
      setBusy(true);
      setError(null);
      try {
        const idx = boards.findIndex((b) => b.id === boardId);
        await api.deleteBoard(boardId);
        const remaining = boards.filter((b) => b.id !== boardId);

        if (remaining.length === 0) {
          const fallback = await api.createBoard({ name: DEFAULT_BOARD_NAME });
          setBoards([fallback]);
          await loadBoardDetail(fallback.id);
          return;
        }

        setBoards(remaining);
        const nextBoard = remaining[Math.min(idx, remaining.length - 1)] ?? remaining[0];
        await loadBoardDetail(nextBoard.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete board");
      } finally {
        setBusy(false);
      }
    },
    [api, boards, loadBoardDetail],
  );

  const activeBoard = activeDetail?.board ?? null;
  const pageBackground = activeBoard?.pageBackground ?? DEFAULT_PAGE_BACKGROUND;

  return (
    <main className="scrapbook-shell">
      <TopBar
        boards={boards}
        activeBoard={activeBoard}
        busy={busy}
        onSelectBoard={(id) => void handleSelectBoard(id)}
        onCreateBoard={handleCreateBoard}
        onRenameBoard={handleRenameBoard}
        onDeleteBoard={handleDeleteBoard}
        libraryOpen={libraryOpen}
        libraryCount={libraryCount}
        onToggleLibrary={() => setLibraryOpen((prev) => !prev)}
      />

      <PaperBackdrop pageBackground={pageBackground}>
        {activeBoard &&
          activeDetail &&
          activeDetail.placements.length === 0 &&
          activeDetail.elements.length === 0 && (
            <div className="canvas-empty-hint font-hand">
              {activeBoard.name} — ready for your spread
            </div>
          )}
      </PaperBackdrop>

      <LibraryDrawer
        api={api}
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onCountChange={setLibraryCount}
      />

      {error && (
        <div role="alert" className="va-error-toast">
          {error}
        </div>
      )}
    </main>
  );
}

export default App;
