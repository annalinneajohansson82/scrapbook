import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  adaptInkColorForBg,
  defaultInkForBoard,
  syncDefaultInkToBoard,
} from "../shared/domain/inkAdaptation";
import type {
  LibraryItem,
  NotePayload,
  PageBackground,
  UpdatePageBackgroundInput,
} from "../shared/schemas";
import { DARK_INK, DEFAULT_PAGE_BACKGROUND } from "../shared/tokens";
import { defaultApiClient, type ApiClient } from "./api/client";
import { BoardCanvas } from "./components/canvas/BoardCanvas";
import { PlacementFrameControls } from "./components/canvas/PlacementFrameControls";
import { PlacementNode } from "./components/canvas/PlacementNode";
import {
  NoteContextControls,
  NotesLayer,
  type NoteBoardElement,
} from "./components/canvas/NoteNode";
import { BackgroundPopover } from "./components/chrome/BackgroundPopover";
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
import "./styles/background.css";
import "./styles/canvas.css";
import "./styles/frames.css";
import "./styles/library.css";
import "./styles/notes.css";

const ENABLED_TOOLS: CanvasTool[] = ["select", "pan", "note"];
const DEFAULT_NOTE_WIDTH = 220;
const DEFAULT_NOTE_HEIGHT = 130;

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
    updatePageBackground,
    uploadBackgroundImage,
    deleteBoard,
    reloadActiveBoard,
    createPlacement,
    patchPlacementsLocalBatch,
    updatePlacement,
    updatePlacementsBatch,
    deletePlacements,
    reorderPlacements,
    createElement,
    patchElementLocal,
    updateElement,
    deleteElements,
    reorderElements,
    promoteNoteElement,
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
  const [customInkColor, setCustomInkColor] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [bgPopoverOpen, setBgPopoverOpen] = useState(false);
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
      setEditingNoteId(null);
      clearSelection();
      await selectBoard(boardId);
    },
    [clearSelection, selectBoard],
  );

  const handleCreateBoard = useCallback(
    async (name: string) => {
      setEditingNoteId(null);
      clearSelection();
      await createBoard(name);
    },
    [clearSelection, createBoard],
  );

  const handleDeleteBoard = useCallback(
    async (boardId: string) => {
      setEditingNoteId(null);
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
  const activeInkColor = customInkColor ?? defaultInkForBoard(pageBackground);

  const prevBoardRef = useRef<{ id: string | null; bg: PageBackground } | null>(null);

  useEffect(() => {
    if (!activeBoard) return;
    const prev = prevBoardRef.current;
    if (!prev || prev.id !== activeBoard.id) {
      setCustomInkColor((ink) =>
        ink === null ? null : syncDefaultInkToBoard(ink, activeBoard.pageBackground),
      );
    } else if (prev.bg !== activeBoard.pageBackground) {
      setCustomInkColor((ink) =>
        ink === null ? null : adaptInkColorForBg(ink, prev.bg, activeBoard.pageBackground),
      );
    }
    prevBoardRef.current = { id: activeBoard.id, bg: activeBoard.pageBackground };
  }, [activeBoard]);

  const handleToggleBackground = useCallback(() => {
    setBgPopoverOpen((prev) => {
      const next = !prev;
      if (next) setLibraryOpen(false);
      return next;
    });
  }, []);

  const handleToggleLibrary = useCallback(() => {
    setLibraryOpen((prev) => {
      const next = !prev;
      if (next) setBgPopoverOpen(false);
      return next;
    });
  }, []);

  const handleUpdatePageBackground = useCallback(
    (patch: UpdatePageBackgroundInput) => {
      void updatePageBackground(patch);
    },
    [updatePageBackground],
  );

  const handleUploadBackgroundImage = useCallback(
    async (file: File) => {
      await uploadBackgroundImage(file);
    },
    [uploadBackgroundImage],
  );

  const noteElements = useMemo(
    () => elements.filter((el): el is NoteBoardElement => el.kind === "note"),
    [elements],
  );

  const selectedPlacements = useMemo(() => {
    const idSet = new Set(selectedPlacementIds);
    return placements.filter((p) => idSet.has(p.id));
  }, [placements, selectedPlacementIds]);

  const selectedElementIds = useMemo(
    () => selectedItems.filter((item) => item.kind !== "placement").map((item) => item.id),
    [selectedItems],
  );

  const handleClearSelection = useCallback(() => {
    setEditingNoteId(null);
    setBgPopoverOpen(false);
    clearSelection();
  }, [clearSelection]);

  const handleCanvasToolPointerDown = useCallback(
    (tool: CanvasTool, worldPoint: Point) => {
      if (tool !== "note") return;
      void (async () => {
        const created = await createElement({
          kind: "note",
          payload: {
            x: Math.round(worldPoint.x - DEFAULT_NOTE_WIDTH / 2),
            y: Math.round(worldPoint.y - DEFAULT_NOTE_HEIGHT / 2),
            w: DEFAULT_NOTE_WIDTH,
            h: DEFAULT_NOTE_HEIGHT,
            rotation: 0,
            text: "",
            font: "hand",
            fontSizePt: 20,
            textColor: DARK_INK,
            bgColor: "#fef3c7",
          },
        });
        if (created) {
          selectOnly("note", created.id);
          setEditingNoteId(created.id);
          setActiveTool("select");
        }
      })();
    },
    [createElement, selectOnly],
  );

  const handlePreviewNote = useCallback(
    (id: string, payloadPatch: Partial<NotePayload>) => {
      patchElementLocal(id, { payload: payloadPatch });
    },
    [patchElementLocal],
  );

  const handleCommitNote = useCallback(
    async (id: string, payloadPatch: Partial<NotePayload>) => {
      await updateElement(id, { payload: payloadPatch });
    },
    [updateElement],
  );

  const handleRemovePlacements = useCallback(
    async (ids: string[]) => {
      clearSelection();
      await deletePlacements(ids);
    },
    [clearSelection, deletePlacements],
  );

  const handleRemoveElements = useCallback(
    async (ids: string[]) => {
      setEditingNoteId(null);
      clearSelection();
      await deleteElements(ids);
    },
    [clearSelection, deleteElements],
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
        if (selectedPlacementIds.length > 0 || selectedElementIds.length > 0) {
          e.preventDefault();
          if (selectedPlacementIds.length > 0) {
            void handleRemovePlacements(selectedPlacementIds);
          }
          if (selectedElementIds.length > 0) {
            void handleRemoveElements(selectedElementIds);
          }
        }
        return;
      }

      if (e.key === "Escape") {
        handleClearSelection();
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
  }, [
    handleClearSelection,
    handleRemoveElements,
    handleRemovePlacements,
    selectedElementIds,
    selectedPlacementIds,
  ]);

  return (
    <main className="scrapbook-shell" data-active-ink={activeInkColor}>
      <TopBar
        boards={boards}
        activeBoard={activeBoard}
        busy={busy}
        onSelectBoard={(id) => void handleSelectBoard(id)}
        onCreateBoard={handleCreateBoard}
        onRenameBoard={renameBoard}
        onDeleteBoard={handleDeleteBoard}
        backgroundOpen={bgPopoverOpen}
        onToggleBackground={handleToggleBackground}
        libraryOpen={libraryOpen}
        libraryCount={libraryCount}
        onToggleLibrary={handleToggleLibrary}
      />

      {bgPopoverOpen && activeBoard && (
        <BackgroundPopover
          api={api}
          pageBackground={pageBackground}
          refreshSignal={libraryRefreshSignal}
          onUpdateBackground={handleUpdatePageBackground}
          onUploadBackgroundImage={handleUploadBackgroundImage}
          onClose={() => setBgPopoverOpen(false)}
        />
      )}

      <ContextBar
        selectedItems={selectedItems}
        selectedPlacements={selectedPlacements}
        onBringForward={(ids) => void reorderPlacements(ids, "forward")}
        onSendBackward={(ids) => void reorderPlacements(ids, "backward")}
        onRemovePlacements={(ids) => void handleRemovePlacements(ids)}
        renderPlacementControls={(placement) => (
          <>
            <PlacementFrameControls
              placement={placement}
              editingCaption={editingCaptionPlacementId === placement.id}
              cropOpen={cropAdjustPlacementId === placement.id}
              onUpdatePlacement={(id, input) => void updatePlacement(id, input)}
              onStartEditCaption={handleStartEditCaption}
              onSetCropOpen={(open) => setCropAdjustPlacementId(open ? placement.id : null)}
            />
            {placement.libraryItem.type === "image" && placement.libraryItem.originalKey && (
              <button
                type="button"
                className="va-pill-btn"
                onClick={() =>
                  handleUpdatePageBackground({
                    mode: "image",
                    imageAssetKey: placement.libraryItem.originalKey!,
                  })
                }
              >
                Set as BG
              </button>
            )}
          </>
        )}
        renderElementControls={(items) => {
          if (items.length === 1 && items[0].kind === "note") {
            const note = noteElements.find((n) => n.id === items[0].id);
            if (!note) return null;
            return (
              <NoteContextControls
                note={note}
                pageBackground={pageBackground}
                onUpdateNote={(id, patch) => void handleCommitNote(id, patch)}
                onBringForward={(id) => void reorderElements([id], "forward")}
                onSendBackward={(id) => void reorderElements([id], "backward")}
                onPromoteNote={async (id) => {
                  await promoteNoteElement(id);
                }}
                onRemoveNote={(id) => void handleRemoveElements([id])}
              />
            );
          }

          if (items.length > 1) {
            return (
              <>
                <span className="va-context-title">{items.length} selected</span>
                <span className="va-divider" aria-hidden="true" />
                <button
                  type="button"
                  className="va-pill-btn danger"
                  onClick={() => {
                    if (selectedPlacementIds.length > 0) {
                      void handleRemovePlacements(selectedPlacementIds);
                    }
                    if (selectedElementIds.length > 0) {
                      void handleRemoveElements(selectedElementIds);
                    }
                  }}
                >
                  Remove
                </button>
              </>
            );
          }

          return null;
        }}
      />

      <LeftToolbar
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        enabledTools={ENABLED_TOOLS}
      />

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
        onClearSelection={handleClearSelection}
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
        onCanvasToolPointerDown={handleCanvasToolPointerDown}
        notesLayer={
          <NotesLayer
            notes={noteElements}
            camera={camera}
            viewportRef={viewportRef}
            activeTool={activeTool}
            editingNoteId={editingNoteId}
            isSelected={isSelected}
            onSelectOnly={selectOnly}
            onToggleSelect={toggleSelect}
            onStartEdit={setEditingNoteId}
            onStopEdit={() => setEditingNoteId(null)}
            onPreviewNote={handlePreviewNote}
            onCommitNote={handleCommitNote}
          />
        }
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
