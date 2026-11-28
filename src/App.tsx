import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LibraryItem } from "../shared/schemas";
import { DARK_INK, DEFAULT_PAGE_BACKGROUND, LIGHT_INK } from "../shared/tokens";
import { isBoardDark } from "../shared/domain/inkAdaptation";
import { defaultApiClient, type ApiClient, type CaptureResponse } from "./api/client";
import { BoardCanvas } from "./components/canvas/BoardCanvas";
import { PastedNotesLayer } from "./components/canvas/PastedNotesLayer";
import { ContextBar } from "./components/chrome/ContextBar";
import { LeftToolbar, type CanvasTool } from "./components/chrome/LeftToolbar";
import { TopBar } from "./components/chrome/TopBar";
import { ZoomControls } from "./components/chrome/ZoomControls";
import { LibraryDrawer } from "./components/library/LibraryDrawer";
import { BookmarkletModal } from "./components/modals/BookmarkletModal";
import { QuickCaptureModal } from "./components/modals/QuickCaptureModal";
import { useBoardData } from "./state/useBoardData";
import { useCanvasCamera } from "./state/useCanvasCamera";
import { useGlobalPaste } from "./state/useGlobalPaste";
import { usePointerDragToCanvas } from "./state/pointerDrag";
import { useSelection } from "./state/useSelection";
import { computeDefaultCardSize, getViewportCenterWorld, type Point } from "./utils/coords";
import "./styles/tokens.css";
import "./styles/canvas.css";
import "./styles/library.css";
import "./styles/modals.css";

export interface AppProps {
  api?: ApiClient;
}

export function App({ api = defaultApiClient }: AppProps) {
  const {
    boards,
    activeDetail,
    busy,
    error,
    setError,
    libraryRefreshSignal,
    bumpLibraryRefresh,
    selectBoard,
    createBoard,
    renameBoard,
    deleteBoard,
    reloadActiveBoard,
    createPlacement,
    appendPlacementsLocal,
    appendElementLocal,
    patchPlacementsLocalBatch,
    updatePlacementsBatch,
    deletePlacements,
    reorderPlacements,
  } = useBoardData(api);

  const { camera, zoomIn, zoomOut, resetCamera, zoomAtPoint, panBy } = useCanvasCamera();
  const {
    selectedItems,
    selectedPlacementIds,
    isSelected,
    selectOnly,
    toggleSelect,
    selectMany,
    clearSelection,
  } = useSelection();

  const [activeTool, setActiveTool] = useState<CanvasTool>("select");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryExpanded, setLibraryExpanded] = useState(false);
  const [libraryCount, setLibraryCount] = useState(0);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [bookmarkletOpen, setBookmarkletOpen] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setStatusToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStatusToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const quickAddCascadeRef = useRef(0);

  const handleDropLibraryItem = useCallback(
    async (item: LibraryItem, worldPoint: Point) => {
      const size = computeDefaultCardSize(item);
      const created = await createPlacement({
        libraryItemId: item.id,
        x: Math.round(worldPoint.x - size.w / 2),
        y: Math.round(worldPoint.y - size.h / 2),
        w: size.w,
        h: size.h,
      });
      if (created) {
        selectOnly("placement", created.id);
      }
    },
    [createPlacement, selectOnly],
  );

  const { dragState, startLibraryItemDrag } = usePointerDragToCanvas({
    viewportRef,
    drawerRef,
    camera,
    onDropLibraryItem: handleDropLibraryItem,
  });

  const handleSelectBoard = useCallback(
    async (boardId: string) => {
      clearSelection();
      await selectBoard(boardId);
    },
    [clearSelection, selectBoard],
  );

  const handleCreateBoard = useCallback(
    async (name: string) => {
      clearSelection();
      await createBoard(name);
    },
    [clearSelection, createBoard],
  );

  const handleDeleteBoard = useCallback(
    async (boardId: string) => {
      clearSelection();
      await deleteBoard(boardId);
    },
    [clearSelection, deleteBoard],
  );

  const getViewportCenter = useCallback((): Point => {
    const rect = viewportRef.current?.getBoundingClientRect() ?? {
      left: 0,
      top: 0,
      width: 1200,
      height: 800,
    };
    const rightInset = libraryOpen && !libraryExpanded ? 360 : 0;
    return getViewportCenterWorld(rect, camera, rightInset);
  }, [camera, libraryExpanded, libraryOpen]);

  const handleQuickAddItem = useCallback(
    async (item: LibraryItem) => {
      const center = getViewportCenter();
      const size = computeDefaultCardSize(item);
      const offset = (quickAddCascadeRef.current % 6) * 24;
      quickAddCascadeRef.current += 1;

      const created = await createPlacement({
        libraryItemId: item.id,
        x: Math.round(center.x - size.w / 2 + offset),
        y: Math.round(center.y - size.h / 2 + offset),
        w: size.w,
        h: size.h,
      });

      if (created) {
        selectOnly("placement", created.id);
      }
    },
    [createPlacement, getViewportCenter, selectOnly],
  );

  const handleCaptured = useCallback(
    (result: CaptureResponse) => {
      if (result.placement) {
        appendPlacementsLocal([result.placement]);
        selectOnly("placement", result.placement.id);
      }
      bumpLibraryRefresh();
      showToast(
        result.placement
          ? `Captured "${result.item.title}" to Library & Board`
          : `Captured "${result.item.title}" to Library`,
      );
    },
    [appendPlacementsLocal, bumpLibraryRefresh, selectOnly, showToast],
  );

  const activeBoard = activeDetail?.board ?? null;
  const pageBackground = activeBoard?.pageBackground ?? DEFAULT_PAGE_BACKGROUND;
  const placements = activeDetail?.placements ?? [];
  const elements = activeDetail?.elements ?? [];

  const handlePasteImageFiles = useCallback(
    async (files: File[]) => {
      if (!activeBoard || files.length === 0) return;
      setError(null);
      try {
        const center = getViewportCenter();
        const res = await api.uploadLibraryFiles(files, {
          boardId: activeBoard.id,
          x: Math.round(center.x - 120),
          y: Math.round(center.y - 120),
        });
        if (res.placements && res.placements.length > 0) {
          appendPlacementsLocal(res.placements);
          selectOnly("placement", res.placements[0].id);
        }
        bumpLibraryRefresh();
        showToast(`Pasted "${res.item.title}" to Library & Board`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to paste image");
      }
    },
    [
      activeBoard,
      api,
      appendPlacementsLocal,
      bumpLibraryRefresh,
      getViewportCenter,
      selectOnly,
      setError,
      showToast,
    ],
  );

  const handlePasteUrl = useCallback(
    async (url: string) => {
      if (!activeBoard) return;
      setError(null);
      try {
        const center = getViewportCenter();
        const result = await api.capture({
          url,
          boardId: activeBoard.id,
          x: Math.round(center.x - 120),
          y: Math.round(center.y - 100),
        });
        handleCaptured(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to capture pasted URL");
      }
    },
    [activeBoard, api, getViewportCenter, handleCaptured, setError],
  );

  const handlePasteText = useCallback(
    async (text: string) => {
      if (!activeBoard) return;
      setError(null);
      try {
        const center = getViewportCenter();
        const defaultInk = isBoardDark(pageBackground) ? LIGHT_INK : DARK_INK;
        const created = await api.createBoardElement(activeBoard.id, {
          kind: "note",
          payload: {
            x: Math.round(center.x - 110),
            y: Math.round(center.y - 80),
            w: 220,
            h: 160,
            rotation: 0,
            text,
            font: "hand",
            fontSizePt: 18,
            textColor: DARK_INK,
            bgColor: isBoardDark(pageBackground) ? "#1e2028" : "#fef3c7",
            ...(isBoardDark(pageBackground) ? { textColor: defaultInk } : {}),
          },
        });
        appendElementLocal(created);
        showToast("Pasted note onto Board");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to paste note");
      }
    },
    [activeBoard, api, appendElementLocal, getViewportCenter, pageBackground, setError, showToast],
  );

  const handleDropFilesOnCanvas = useCallback(
    async (files: File[], worldPoint: Point) => {
      if (!activeBoard || files.length === 0) return;
      setError(null);
      try {
        const res = await api.uploadLibraryFiles(files, {
          boardId: activeBoard.id,
          x: Math.round(worldPoint.x - 120),
          y: Math.round(worldPoint.y - 120),
        });
        if (res.placements && res.placements.length > 0) {
          appendPlacementsLocal(res.placements);
          selectOnly("placement", res.placements[0].id);
        }
        bumpLibraryRefresh();
        showToast(
          res.items.length === 1
            ? `Added "${res.item.title}" to Library & Board`
            : `Added ${res.items.length} files to Library & Board`,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to upload dropped file");
      }
    },
    [
      activeBoard,
      api,
      appendPlacementsLocal,
      bumpLibraryRefresh,
      selectOnly,
      setError,
      showToast,
    ],
  );

  useGlobalPaste({
    disabled: captureOpen || bookmarkletOpen,
    onPasteImageFiles: handlePasteImageFiles,
    onPasteUrl: handlePasteUrl,
    onPasteText: handlePasteText,
  });

  const selectedPlacements = useMemo(() => {
    const idSet = new Set(selectedPlacementIds);
    return placements.filter((p) => idSet.has(p.id));
  }, [placements, selectedPlacementIds]);

  const handleRemovePlacements = useCallback(
    async (ids: string[]) => {
      clearSelection();
      await deletePlacements(ids);
    },
    [clearSelection, deletePlacements],
  );

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedPlacementIds.length > 0) {
          e.preventDefault();
          void handleRemovePlacements(selectedPlacementIds);
        }
        return;
      }

      if (e.key === "Escape") {
        clearSelection();
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === "v" || e.key === "V") {
          setActiveTool("select");
        } else if (e.key === "h" || e.key === "H") {
          setActiveTool("pan");
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearSelection, handleRemovePlacements, selectedPlacementIds]);

  return (
    <main className="scrapbook-shell">
      <TopBar
        boards={boards}
        activeBoard={activeBoard}
        busy={busy}
        onSelectBoard={(id) => void handleSelectBoard(id)}
        onCreateBoard={handleCreateBoard}
        onRenameBoard={renameBoard}
        onDeleteBoard={handleDeleteBoard}
        libraryOpen={libraryOpen}
        libraryCount={libraryCount}
        onToggleLibrary={() => setLibraryOpen((prev) => !prev)}
        rightSlot={
          <>
            <button
              type="button"
              className="va-pill-btn"
              onClick={() => {
                setBookmarkletOpen(false);
                setCaptureOpen(true);
              }}
            >
              + Capture
            </button>
            <button
              type="button"
              className="va-pill-btn"
              onClick={() => {
                setCaptureOpen(false);
                setBookmarkletOpen(true);
              }}
            >
              Bookmarklet
            </button>
          </>
        }
      />

      <ContextBar
        selectedItems={selectedItems}
        selectedPlacements={selectedPlacements}
        onBringForward={(ids) => void reorderPlacements(ids, "forward")}
        onSendBackward={(ids) => void reorderPlacements(ids, "backward")}
        onRemovePlacements={(ids) => void handleRemovePlacements(ids)}
      />

      <LeftToolbar activeTool={activeTool} onSelectTool={setActiveTool} />

      <BoardCanvas
        viewportRef={viewportRef}
        pageBackground={pageBackground}
        camera={camera}
        activeTool={activeTool}
        placements={placements}
        isSelected={isSelected}
        selectedPlacementIds={selectedPlacementIds}
        onSelectOnly={selectOnly}
        onToggleSelect={toggleSelect}
        onSelectMany={selectMany}
        onClearSelection={clearSelection}
        onPanBy={panBy}
        onZoomAtPoint={zoomAtPoint}
        onPreviewPlacements={patchPlacementsLocalBatch}
        onCommitPlacements={updatePlacementsBatch}
        onDropFiles={(files, worldPoint) => void handleDropFilesOnCanvas(files, worldPoint)}
        notesLayer={<PastedNotesLayer elements={elements} />}
        emptyHint={
          activeBoard &&
          placements.length === 0 &&
          elements.length === 0 && (
            <div className="canvas-empty-hint font-hand">
              {activeBoard.name} — ready for your spread
            </div>
          )
        }
      />

      <ZoomControls
        zoom={camera.zoom}
        onZoomIn={() => zoomIn(viewportRef.current?.getBoundingClientRect())}
        onZoomOut={() => zoomOut(viewportRef.current?.getBoundingClientRect())}
        onResetZoom={resetCamera}
        drawerSideOpen={libraryOpen && !libraryExpanded}
      />

      <LibraryDrawer
        api={api}
        open={libraryOpen}
        drawerRef={drawerRef}
        onClose={() => setLibraryOpen(false)}
        onCountChange={setLibraryCount}
        refreshSignal={libraryRefreshSignal}
        onQuickAdd={(item) => void handleQuickAddItem(item)}
        onDragStartItem={startLibraryItemDrag}
        onLibraryMutated={() => void reloadActiveBoard()}
        onExpandedChange={setLibraryExpanded}
      />

      {dragState && (
        <div
          className="va-drag-ghost"
          data-testid="drag-ghost"
          style={{
            left: `${dragState.clientX}px`,
            top: `${dragState.clientY}px`,
          }}
        >
          {(dragState.item.thumbUrl ?? dragState.item.originalUrl) &&
            dragState.item.type !== "video" && (
              <img
                src={dragState.item.thumbUrl ?? dragState.item.originalUrl ?? ""}
                alt=""
                draggable={false}
              />
            )}
          <div className="va-drag-ghost-label">{dragState.item.title}</div>
        </div>
      )}

      <QuickCaptureModal
        open={captureOpen}
        api={api}
        activeBoardId={activeBoard?.id ?? null}
        activeBoardName={activeBoard?.name}
        getPlacementPoint={getViewportCenter}
        onClose={() => setCaptureOpen(false)}
        onCaptured={handleCaptured}
      />

      <BookmarkletModal
        open={bookmarkletOpen}
        api={api}
        onClose={() => setBookmarkletOpen(false)}
      />

      {statusToast && (
        <div role="status" className="va-info-toast">
          {statusToast}
        </div>
      )}

      {error && (
        <div role="alert" className="va-error-toast">
          {error}
        </div>
      )}
    </main>
  );
}

export default App;
