import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LibraryItem } from "../shared/schemas";
import { DEFAULT_PAGE_BACKGROUND } from "../shared/tokens";
import { defaultApiClient, type ApiClient } from "./api/client";
import { BoardCanvas } from "./components/canvas/BoardCanvas";
import { PlacementFrameControls } from "./components/canvas/PlacementFrameControls";
import { PlacementNode } from "./components/canvas/PlacementNode";
import { ContextBar } from "./components/chrome/ContextBar";
import { LeftToolbar, type CanvasTool } from "./components/chrome/LeftToolbar";
import { TopBar } from "./components/chrome/TopBar";
import { ZoomControls } from "./components/chrome/ZoomControls";
import { LibraryDrawer } from "./components/library/LibraryDrawer";
import { useBoardData } from "./state/useBoardData";
import { useCanvasCamera } from "./state/useCanvasCamera";
import { usePointerDragToCanvas } from "./state/pointerDrag";
import { useSelection } from "./state/useSelection";
import { computeDefaultCardSize, getViewportCenterWorld, type Point } from "./utils/coords";
import "./styles/tokens.css";
import "./styles/canvas.css";
import "./styles/frames.css";
import "./styles/library.css";

export interface AppProps {
  api?: ApiClient;
}

export function App({ api = defaultApiClient }: AppProps) {
  const {
    boards,
    activeDetail,
    busy,
    error,
    libraryRefreshSignal,
    selectBoard,
    createBoard,
    renameBoard,
    deleteBoard,
    reloadActiveBoard,
    createPlacement,
    patchPlacementsLocalBatch,
    updatePlacement,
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
  const [editingCaptionPlacementId, setEditingCaptionPlacementId] = useState<string | null>(null);
  const [cropAdjustPlacementId, setCropAdjustPlacementId] = useState<string | null>(null);

  useEffect(() => {
    if (
      editingCaptionPlacementId &&
      !selectedPlacementIds.includes(editingCaptionPlacementId)
    ) {
      setEditingCaptionPlacementId(null);
    }
    if (cropAdjustPlacementId && !selectedPlacementIds.includes(cropAdjustPlacementId)) {
      setCropAdjustPlacementId(null);
    }
  }, [cropAdjustPlacementId, editingCaptionPlacementId, selectedPlacementIds]);

  const handleStartEditCaption = useCallback(
    (placementId: string) => {
      selectOnly("placement", placementId);
      setEditingCaptionPlacementId(placementId);
    },
    [selectOnly],
  );

  const handleCommitCaption = useCallback(
    (placementId: string, boardNote: string) => {
      setEditingCaptionPlacementId(null);
      void updatePlacement(placementId, { boardNote });
    },
    [updatePlacement],
  );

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

  const handleQuickAddItem = useCallback(
    async (item: LibraryItem) => {
      const rect = viewportRef.current?.getBoundingClientRect() ?? {
        left: 0,
        top: 0,
        width: 1200,
        height: 800,
      };
      const rightInset = libraryOpen && !libraryExpanded ? 360 : 0;
      const center = getViewportCenterWorld(rect, camera, rightInset);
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
    [camera, createPlacement, libraryExpanded, libraryOpen, selectOnly],
  );

  const activeBoard = activeDetail?.board ?? null;
  const pageBackground = activeBoard?.pageBackground ?? DEFAULT_PAGE_BACKGROUND;
  const placements = activeDetail?.placements ?? [];
  const elements = activeDetail?.elements ?? [];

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
      />

      <ContextBar
        selectedItems={selectedItems}
        selectedPlacements={selectedPlacements}
        onBringForward={(ids) => void reorderPlacements(ids, "forward")}
        onSendBackward={(ids) => void reorderPlacements(ids, "backward")}
        onRemovePlacements={(ids) => void handleRemovePlacements(ids)}
        renderPlacementControls={(placement) => (
          <PlacementFrameControls
            placement={placement}
            editingCaption={editingCaptionPlacementId === placement.id}
            cropOpen={cropAdjustPlacementId === placement.id}
            onUpdatePlacement={(id, input) => void updatePlacement(id, input)}
            onStartEditCaption={handleStartEditCaption}
            onSetCropOpen={(open) => setCropAdjustPlacementId(open ? placement.id : null)}
          />
        )}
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
        renderPlacementNode={({
          placement,
          selected,
          onPointerDownMove,
          onPointerDownResize,
          onPointerDownRotate,
        }) => (
          <PlacementNode
            placement={placement}
            selected={selected}
            onPointerDownMove={onPointerDownMove}
            onPointerDownResize={onPointerDownResize}
            onPointerDownRotate={onPointerDownRotate}
            editingCaption={editingCaptionPlacementId === placement.id}
            onStartEditCaption={(p) => handleStartEditCaption(p.id)}
            onCommitCaption={handleCommitCaption}
            onCancelEditCaption={() => setEditingCaptionPlacementId(null)}
          />
        )}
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

      {error && (
        <div role="alert" className="va-error-toast">
          {error}
        </div>
      )}
    </main>
  );
}

export default App;
