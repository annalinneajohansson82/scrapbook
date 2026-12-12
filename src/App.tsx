import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { getDecorDefinition } from "../shared/domain/doodlePaths";
import { getItemLabel } from "../shared/domain/snapGeometry";
import {
  adaptInkColorForBg,
  defaultInkForBoard,
  isBoardDark,
  syncDefaultInkToBoard,
} from "../shared/domain/inkAdaptation";
import type {
  ArrowBrushStyle,
  ArrowPayload,
  ArrowStyle,
  BrushStyle,
  DecorKind,
  DecorPayload,
  LibraryItem,
  NotePayload,
  PageBackground,
  SectionPayload,
  StrokePayload,
  UpdatePageBackgroundInput,
} from "../shared/schemas";
import { DARK_INK, DEFAULT_PAGE_BACKGROUND, LIGHT_INK } from "../shared/tokens";
import { defaultApiClient, type ApiClient, type CaptureResponse } from "./api/client";
import {
  ArrowContextControls,
  ArrowLayer,
  type ArrowBoardElement,
} from "./components/canvas/ArrowLayer";
import { BoardCanvas } from "./components/canvas/BoardCanvas";
import {
  DecorContextControls,
  DecorGraphic,
  DecorsLayer,
  type DecorBoardElement,
} from "./components/canvas/DecorNode";
import { PlacementFrameControls } from "./components/canvas/PlacementFrameControls";
import { PlacementNode } from "./components/canvas/PlacementNode";
import {
  NoteContextControls,
  NotesLayer,
  type NoteBoardElement,
} from "./components/canvas/NoteNode";
import {
  DEFAULT_SECTION_HEIGHT,
  DEFAULT_SECTION_WIDTH,
  MIN_SECTION_HEIGHT,
  MIN_SECTION_WIDTH,
  SectionsLayer,
  type SectionBoardElement,
} from "./components/canvas/SectionNode";
import {
  StrokeContextControls,
  StrokeLayer,
  type StrokeBoardElement,
} from "./components/canvas/StrokeLayer";
import { SnapOverlayLayer } from "./components/canvas/SnapOverlayLayer";
import { ArrowPopover } from "./components/chrome/ArrowPopover";
import { BackgroundPopover } from "./components/chrome/BackgroundPopover";
import { ContextBar } from "./components/chrome/ContextBar";
import { DoodlesPopover, type DecorDragPreview } from "./components/chrome/DoodlesPopover";
import { LeftToolbar, type CanvasTool } from "./components/chrome/LeftToolbar";
import { PenPopover } from "./components/chrome/PenPopover";
import { SectionContextControls } from "./components/chrome/SectionContextControls";
import { SnapContextControls } from "./components/chrome/SnapContextControls";
import { TopBar } from "./components/chrome/TopBar";
import { ZoomControls } from "./components/chrome/ZoomControls";
import { LibraryDrawer } from "./components/library/LibraryDrawer";
import { BookmarkletModal } from "./components/modals/BookmarkletModal";
import { QuickCaptureModal } from "./components/modals/QuickCaptureModal";
import { SettingsModal } from "./components/modals/SettingsModal";
import { useBoardData } from "./state/useBoardData";
import { useBoardSnapping } from "./state/useBoardSnapping";
import { useCanvasCamera } from "./state/useCanvasCamera";
import { useGlobalPaste } from "./state/useGlobalPaste";
import { usePointerDragToCanvas } from "./state/pointerDrag";
import { useSelection } from "./state/useSelection";
import {
  computeDefaultCardSize,
  computePastedNoteSize,
  getViewportCenterWorld,
  screenToWorld,
  type Point,
  type Rect,
} from "./utils/coords";
import "./styles/tokens.css";
import "./styles/background.css";
import "./styles/canvas.css";
import "./styles/frames.css";
import "./styles/library.css";
import "./styles/modals.css";
import "./styles/notes.css";
import "./styles/sections.css";
import "./styles/drawing.css";
import "./styles/snaps.css";

const ENABLED_TOOLS: CanvasTool[] = ["select", "pan", "section", "note", "arrow", "pen", "decor"];
const DEFAULT_NOTE_WIDTH = 220;
const DEFAULT_NOTE_HEIGHT = 130;
const SECTION_DRAG_THRESHOLD = 24;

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
    updatePageBackground,
    uploadBackgroundImage,
    deleteBoard,
    reloadActiveBoard,
    createPlacement,
    appendPlacementsLocal,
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
    patchBoardItemsLocal,
    commitBoardItemsBatch,
    createSnap,
    deleteSnap,
    deleteSnapsByIds,
    deleteSnapsForItem,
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
  const [arrowStyle, setArrowStyle] = useState<ArrowStyle>("curved");
  const [arrowBrush, setArrowBrush] = useState<ArrowBrushStyle>("pen");
  const [draftArrow, setDraftArrow] = useState<ArrowPayload | null>(null);
  const [penBrush, setPenBrush] = useState<BrushStyle>("pen");
  const [draftStroke, setDraftStroke] = useState<StrokePayload | null>(null);
  const [decorDragPreview, setDecorDragPreview] = useState<DecorDragPreview | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionDraftRect, setSectionDraftRect] = useState<Rect | null>(null);
  const [bgPopoverOpen, setBgPopoverOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryExpanded, setLibraryExpanded] = useState(false);
  const [libraryCount, setLibraryCount] = useState(0);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [bookmarkletOpen, setBookmarkletOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [syncingInbox, setSyncingInbox] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [editingCaptionPlacementId, setEditingCaptionPlacementId] = useState<string | null>(null);
  const [cropAdjustPlacementId, setCropAdjustPlacementId] = useState<string | null>(null);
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
  const lastCanvasPointerRef = useRef<{ x: number; y: number } | null>(null);
  const pasteCascadeRef = useRef(0);

  useEffect(() => {
    function handlePointerMove(e: PointerEvent) {
      const viewport = viewportRef.current;
      if (!viewport) {
        lastCanvasPointerRef.current = null;
        return;
      }

      const rect = viewport.getBoundingClientRect();
      let insideViewport = false;
      if (rect.width > 0 && rect.height > 0) {
        insideViewport =
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom;
        if (insideViewport && drawerRef.current) {
          const drawerRect = drawerRef.current.getBoundingClientRect();
          if (
            drawerRect.width > 0 &&
            drawerRect.height > 0 &&
            e.clientX >= drawerRect.left &&
            e.clientX <= drawerRect.right &&
            e.clientY >= drawerRect.top &&
            e.clientY <= drawerRect.bottom
          ) {
            insideViewport = false;
          }
        }
      } else {
        insideViewport = e.target instanceof Node && viewport.contains(e.target);
      }

      if (!insideViewport) {
        lastCanvasPointerRef.current = null;
        return;
      }

      const prev = lastCanvasPointerRef.current;
      if (!prev || Math.hypot(e.clientX - prev.x, e.clientY - prev.y) > 4) {
        pasteCascadeRef.current = 0;
      }
      lastCanvasPointerRef.current = { x: e.clientX, y: e.clientY };
    }

    function handlePointerClear() {
      lastCanvasPointerRef.current = null;
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("blur", handlePointerClear);
    document.documentElement.addEventListener("mouseleave", handlePointerClear);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("blur", handlePointerClear);
      document.documentElement.removeEventListener("mouseleave", handlePointerClear);
    };
  }, []);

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
      setEditingSectionId(null);
      clearSelection();
      await selectBoard(boardId);
    },
    [clearSelection, selectBoard],
  );

  const handleCreateBoard = useCallback(
    async (name: string) => {
      setEditingNoteId(null);
      setEditingSectionId(null);
      clearSelection();
      await createBoard(name);
    },
    [clearSelection, createBoard],
  );

  const handleDeleteBoard = useCallback(
    async (boardId: string) => {
      setEditingNoteId(null);
      setEditingSectionId(null);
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
  const snaps = activeDetail?.snaps ?? [];
  const activeInkColor = customInkColor ?? defaultInkForBoard(pageBackground);

  const {
    snapPreview,
    setSnapPreview,
    snapPickSource,
    setSnapPickSource,
    getSnapCount,
    getArrowSnapInfo,
    findPointSnap,
    handleSnapSelected,
    handleUnsnapSelected,
    handleUnsnapSingle,
    handlePlacementMoveStart,
    handlePlacementResizeStart,
    handlePlacementRotateStart,
    handleSectionMoveStart,
    handleSectionResizeStart,
    handleNoteMoveStart,
    handleNoteResizeStart,
    handleNoteRotateStart,
    handleDecorMoveStart,
    handleDecorResizeStart,
    handleDecorRotateStart,
    handleArrowBodyMoveStart,
    handleArrowEndpointDrag,
    handleStrokeMoveStart,
  } = useBoardSnapping({
    placements,
    elements,
    snaps,
    camera,
    activeTool,
    viewportRef,
    selectedItems,
    isSelected,
    selectOnly,
    toggleSelect,
    patchBoardItemsLocal,
    commitBoardItemsBatch,
    createSnap,
    deleteSnap,
    deleteSnapsByIds,
    deleteSnapsForItem,
    showToast,
  });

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

  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const getPasteAnchorWorld = useCallback((): Point => {
    const offset = (pasteCascadeRef.current % 6) * 24;
    pasteCascadeRef.current += 1;

    const pointer = lastCanvasPointerRef.current;
    if (pointer) {
      const rect = viewportRef.current?.getBoundingClientRect() ?? {
        left: 0,
        top: 0,
        width: 1200,
        height: 800,
      };
      const world = screenToWorld(pointer.x, pointer.y, rect, cameraRef.current);
      return { x: world.x + offset, y: world.y + offset };
    }

    const center = getViewportCenter();
    return { x: center.x + offset, y: center.y + offset };
  }, [getViewportCenter]);

  const handlePasteImageFiles = useCallback(
    async (files: File[]) => {
      if (!activeBoard || files.length === 0) return;
      setError(null);
      try {
        const anchor = getPasteAnchorWorld();
        const res = await api.uploadLibraryFiles(files, {
          boardId: activeBoard.id,
          x: Math.round(anchor.x - 120),
          y: Math.round(anchor.y - 120),
        });
        if (res.placements && res.placements.length > 0) {
          appendPlacementsLocal(res.placements);
          selectOnly("placement", res.placements[0].id);
        }
        bumpLibraryRefresh();
        showToast(
          res.items.length === 1
            ? `Pasted "${res.item.title}" to Library & Board`
            : `Pasted ${res.items.length} images to Library & Board`,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to paste image");
      }
    },
    [
      activeBoard,
      api,
      appendPlacementsLocal,
      bumpLibraryRefresh,
      getPasteAnchorWorld,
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
        const anchor = getPasteAnchorWorld();
        const result = await api.capture({
          url,
          boardId: activeBoard.id,
          x: Math.round(anchor.x - 120),
          y: Math.round(anchor.y - 100),
        });
        handleCaptured(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to capture pasted URL");
      }
    },
    [activeBoard, api, getPasteAnchorWorld, handleCaptured, setError],
  );

  const handlePasteText = useCallback(
    async (text: string) => {
      if (!activeBoard) return;
      const anchor = getPasteAnchorWorld();
      const dark = isBoardDark(pageBackground);
      const size = computePastedNoteSize(text, 18);
      const created = await createElement({
        kind: "note",
        payload: {
          x: Math.round(anchor.x - size.w / 2),
          y: Math.round(anchor.y - size.h / 2),
          w: size.w,
          h: size.h,
          rotation: 0,
          text,
          font: "hand",
          fontSizePt: 18,
          textColor: dark ? LIGHT_INK : DARK_INK,
          bgColor: dark ? "#1e2028" : "#fef3c7",
        },
      });
      if (created) {
        selectOnly("note", created.id);
        showToast("Pasted note onto Board");
      }
    },
    [activeBoard, createElement, getPasteAnchorWorld, pageBackground, selectOnly, showToast],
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

  const handleSyncInbox = useCallback(async () => {
    setSyncingInbox(true);
    setError(null);
    try {
      const result = await api.syncInbox();
      bumpLibraryRefresh();
      const parts: string[] = [];
      if (result.imported.length > 0) {
        parts.push(
          `imported ${result.imported.length} ${result.imported.length === 1 ? "item" : "items"}`,
        );
      }
      if (result.skipped.length > 0) {
        parts.push(`skipped ${result.skipped.length}`);
      }
      if (result.errors.length > 0) {
        parts.push(
          `${result.errors.length} ${result.errors.length === 1 ? "error" : "errors"}`,
        );
      }
      if (parts.length === 0) {
        showToast("Inbox sync: nothing new to import");
      } else {
        showToast(`Inbox sync: ${parts.join(", ")}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sync inbox");
    } finally {
      setSyncingInbox(false);
    }
  }, [api, bumpLibraryRefresh, setError, showToast]);

  useGlobalPaste({
    disabled: captureOpen || bookmarkletOpen || settingsOpen,
    onPasteImageFiles: handlePasteImageFiles,
    onPasteUrl: handlePasteUrl,
    onPasteText: handlePasteText,
  });

  const noteElements = useMemo(
    () => elements.filter((el): el is NoteBoardElement => el.kind === "note"),
    [elements],
  );

  const sectionElements = useMemo(
    () => elements.filter((el): el is SectionBoardElement => el.kind === "section"),
    [elements],
  );

  const arrowElements = useMemo(
    () => elements.filter((el): el is ArrowBoardElement => el.kind === "arrow"),
    [elements],
  );

  const decorElements = useMemo(
    () => elements.filter((el): el is DecorBoardElement => el.kind === "decor"),
    [elements],
  );

  const strokeElements = useMemo(
    () => elements.filter((el): el is StrokeBoardElement => el.kind === "stroke"),
    [elements],
  );

  const handleSelectTool = useCallback((tool: CanvasTool) => {
    setActiveTool((prev) => (tool === "decor" && prev === "decor" ? "select" : tool));
  }, []);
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
    setEditingSectionId(null);
    setSnapPickSource(null);
    setBgPopoverOpen(false);
    clearSelection();
  }, [clearSelection, setSnapPickSource]);

  const handleCanvasToolPointerDown = useCallback(
    (tool: CanvasTool, worldPoint: Point, e: ReactPointerEvent<HTMLDivElement>) => {
      if (tool === "note") {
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
        return;
      }

      if (tool === "section") {
        const rect =
          viewportRef.current?.getBoundingClientRect() ??
          ({ left: 0, top: 0, width: 1200, height: 800 } as Pick<DOMRect, "left" | "top">);
        const startWorld = worldPoint;
        const currentCamera = cameraRef.current;
        const ink = defaultInkForBoard(pageBackground);
        let latestRect: Rect = { x: startWorld.x, y: startWorld.y, w: 0, h: 0 };

        function onMove(ev: PointerEvent) {
          const curWorld = screenToWorld(ev.clientX, ev.clientY, rect, currentCamera);
          latestRect = {
            x: Math.min(startWorld.x, curWorld.x),
            y: Math.min(startWorld.y, curWorld.y),
            w: Math.abs(curWorld.x - startWorld.x),
            h: Math.abs(curWorld.y - startWorld.y),
          };
          setSectionDraftRect(latestRect);
        }

        function onUp() {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          setSectionDraftRect(null);

          const dragged =
            latestRect.w >= SECTION_DRAG_THRESHOLD || latestRect.h >= SECTION_DRAG_THRESHOLD;
          const payload: SectionPayload = {
            x: dragged
              ? Math.round(latestRect.x)
              : Math.round(startWorld.x - DEFAULT_SECTION_WIDTH / 2),
            y: dragged
              ? Math.round(latestRect.y)
              : Math.round(startWorld.y - DEFAULT_SECTION_HEIGHT / 2),
            w: dragged
              ? Math.max(MIN_SECTION_WIDTH, Math.round(latestRect.w))
              : DEFAULT_SECTION_WIDTH,
            h: dragged
              ? Math.max(MIN_SECTION_HEIGHT, Math.round(latestRect.h))
              : DEFAULT_SECTION_HEIGHT,
            label: "Section",
            borderStyle: "sketch",
            borderColor: ink,
            labelStyle: "tape",
            labelFont: "hand",
            labelSizePt: 16,
            labelColor: ink,
          };

          void (async () => {
            const created = await createElement({ kind: "section", payload });
            if (created) {
              selectOnly("section", created.id);
              setActiveTool("select");
            }
          })();
        }

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        return;
      }

      if (tool === "arrow") {
        e.preventDefault();
        const rect = viewportRef.current?.getBoundingClientRect() ?? {
          left: 0,
          top: 0,
          width: 1200,
          height: 800,
        };
        const emptyExclude = new Set<string>();
        const startSnap = findPointSnap(worldPoint, emptyExclude, e.altKey);
        const x1 = startSnap ? startSnap.point.x : Math.round(worldPoint.x);
        const y1 = startSnap ? startSnap.point.y : Math.round(worldPoint.y);
        let latest: ArrowPayload = {
          x1,
          y1,
          x2: x1,
          y2: y1,
          style: arrowStyle,
          flip: 1,
          color: activeInkColor,
          brush: arrowBrush,
        };
        let endSnap = startSnap;
        if (startSnap) {
          setSnapPreview({
            targetKind: startSnap.targetKind,
            targetId: startSnap.targetId,
            targetAnchor: startSnap.targetAnchor,
            targetLabel: startSnap.targetLabel,
            point: startSnap.point,
            targetBounds: startSnap.targetBounds,
          });
        }
        setDraftArrow(latest);

        function onMove(ev: PointerEvent) {
          const endWorld = screenToWorld(ev.clientX, ev.clientY, rect, cameraRef.current);
          endSnap = findPointSnap(endWorld, emptyExclude, ev.altKey);
          const nextX2 = endSnap ? endSnap.point.x : Math.round(endWorld.x);
          const nextY2 = endSnap ? endSnap.point.y : Math.round(endWorld.y);
          latest = {
            ...latest,
            x2: nextX2,
            y2: nextY2,
          };
          setDraftArrow(latest);
          if (endSnap) {
            setSnapPreview({
              targetKind: endSnap.targetKind,
              targetId: endSnap.targetId,
              targetAnchor: endSnap.targetAnchor,
              targetLabel: endSnap.targetLabel,
              point: endSnap.point,
              targetBounds: endSnap.targetBounds,
            });
          } else {
            setSnapPreview(null);
          }
        }

        function onUp(ev: PointerEvent) {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          const endWorld = screenToWorld(ev.clientX, ev.clientY, rect, cameraRef.current);
          const finalEndSnap = findPointSnap(endWorld, emptyExclude, ev.altKey);
          const finalPayload: ArrowPayload = {
            ...latest,
            x2: finalEndSnap ? finalEndSnap.point.x : Math.round(endWorld.x),
            y2: finalEndSnap ? finalEndSnap.point.y : Math.round(endWorld.y),
          };
          setDraftArrow(null);
          setSnapPreview(null);

          if (Math.hypot(finalPayload.x2 - finalPayload.x1, finalPayload.y2 - finalPayload.y1) < 8) {
            return;
          }

          void (async () => {
            const created = await createElement({
              kind: "arrow",
              payload: finalPayload,
            });
            if (created) {
              if (startSnap) {
                await createSnap({
                  sourceKind: "arrow",
                  sourceId: created.id,
                  sourceAnchor: "start",
                  targetKind: startSnap.targetKind,
                  targetId: startSnap.targetId,
                  targetAnchor: startSnap.targetAnchor,
                  targetRx: startSnap.targetRx,
                  targetRy: startSnap.targetRy,
                  offsetX: 0,
                  offsetY: 0,
                });
              }
              if (finalEndSnap) {
                await createSnap({
                  sourceKind: "arrow",
                  sourceId: created.id,
                  sourceAnchor: "end",
                  targetKind: finalEndSnap.targetKind,
                  targetId: finalEndSnap.targetId,
                  targetAnchor: finalEndSnap.targetAnchor,
                  targetRx: finalEndSnap.targetRx,
                  targetRy: finalEndSnap.targetRy,
                  offsetX: 0,
                  offsetY: 0,
                });
              }
              selectOnly("arrow", created.id);
              setActiveTool("select");
            }
          })();
        }

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        return;
      }

      if (tool === "pen") {
        e.preventDefault();
        const rect = viewportRef.current?.getBoundingClientRect() ?? {
          left: 0,
          top: 0,
          width: 1200,
          height: 800,
        };
        const firstPoint: [number, number] = [Math.round(worldPoint.x), Math.round(worldPoint.y)];
        const points: [number, number][] = [firstPoint];
        const strokeColor = activeInkColor;
        const strokeBrush = penBrush;
        setDraftStroke({ points: [...points], color: strokeColor, brush: strokeBrush });

        function appendPoint(clientX: number, clientY: number) {
          const pt = screenToWorld(clientX, clientY, rect, cameraRef.current);
          const nextPt: [number, number] = [Math.round(pt.x), Math.round(pt.y)];
          const prev = points[points.length - 1];
          if (Math.hypot(nextPt[0] - prev[0], nextPt[1] - prev[1]) >= 2) {
            points.push(nextPt);
          }
        }

        function onMove(ev: PointerEvent) {
          appendPoint(ev.clientX, ev.clientY);
          setDraftStroke({ points: [...points], color: strokeColor, brush: strokeBrush });
        }

        function onUp(ev: PointerEvent) {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          appendPoint(ev.clientX, ev.clientY);
          setDraftStroke(null);

          if (points.length < 2) {
            return;
          }

          void createElement({
            kind: "stroke",
            payload: {
              points: [...points],
              color: strokeColor,
              brush: strokeBrush,
            },
          });
        }

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      }
    },
    [
      activeInkColor,
      arrowBrush,
      arrowStyle,
      createElement,
      createSnap,
      findPointSnap,
      pageBackground,
      penBrush,
      selectOnly,
      setSnapPreview,
    ],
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

  const handlePreviewSection = useCallback(
    (id: string, payloadPatch: Partial<SectionPayload>) => {
      patchElementLocal(id, { payload: payloadPatch });
    },
    [patchElementLocal],
  );

  const handleCommitSection = useCallback(
    async (id: string, payloadPatch: Partial<SectionPayload>) => {
      await updateElement(id, { payload: payloadPatch });
    },
    [updateElement],
  );

  const handlePreviewArrow = useCallback(
    (id: string, payloadPatch: Partial<ArrowPayload>) => {
      patchElementLocal(id, { payload: payloadPatch });
    },
    [patchElementLocal],
  );

  const handleCommitArrow = useCallback(
    async (id: string, payloadPatch: Partial<ArrowPayload>) => {
      await updateElement(id, { payload: payloadPatch });
    },
    [updateElement],
  );

  const handlePreviewDecor = useCallback(
    (id: string, payloadPatch: Partial<DecorPayload>) => {
      patchElementLocal(id, { payload: payloadPatch });
    },
    [patchElementLocal],
  );

  const handleCommitDecor = useCallback(
    async (id: string, payloadPatch: Partial<DecorPayload>) => {
      await updateElement(id, { payload: payloadPatch });
    },
    [updateElement],
  );

  const handleCommitStroke = useCallback(
    async (id: string, payloadPatch: Partial<StrokePayload>) => {
      await updateElement(id, { payload: payloadPatch });
    },
    [updateElement],
  );

  const handlePlaceDecorAt = useCallback(
    async (kind: DecorKind, worldPoint: Point) => {
      const def = getDecorDefinition(kind);
      const [w, h] = def.defaultSize;
      const created = await createElement({
        kind: "decor",
        payload: {
          kind,
          x: Math.round(worldPoint.x - w / 2),
          y: Math.round(worldPoint.y - h / 2),
          w,
          h,
          rotation: 0,
          color: activeInkColor,
        },
      });
      if (created) {
        selectOnly("decor", created.id);
        setActiveTool("select");
      }
    },
    [activeInkColor, createElement, selectOnly],
  );

  const handleQuickPlaceDecor = useCallback(
    async (kind: DecorKind) => {
      const center = getViewportCenter();
      const offset = (quickAddCascadeRef.current % 6) * 20;
      quickAddCascadeRef.current += 1;
      await handlePlaceDecorAt(kind, { x: center.x + offset, y: center.y + offset });
    },
    [getViewportCenter, handlePlaceDecorAt],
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
      setEditingSectionId(null);
      clearSelection();
      await deleteElements(ids);
    },
    [clearSelection, deleteElements],
  );

  const selectedPlacementIdsRef = useRef(selectedPlacementIds);
  selectedPlacementIdsRef.current = selectedPlacementIds;
  const selectedElementIdsRef = useRef(selectedElementIds);
  selectedElementIdsRef.current = selectedElementIds;
  const snapPickSourceRef = useRef(snapPickSource);
  snapPickSourceRef.current = snapPickSource;

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        const pIds = selectedPlacementIdsRef.current;
        const eIds = selectedElementIdsRef.current;
        if (pIds.length > 0 || eIds.length > 0) {
          e.preventDefault();
          if (pIds.length > 0) {
            void handleRemovePlacements(pIds);
          }
          if (eIds.length > 0) {
            void handleRemoveElements(eIds);
          }
        }
        return;
      }

      if (e.key === "Escape") {
        if (snapPickSourceRef.current) {
          setSnapPickSource(null);
          return;
        }
        handleClearSelection();
        setActiveTool("select");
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
  }, [handleClearSelection, handleRemoveElements, handleRemovePlacements, setSnapPickSource]);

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
        rightSlot={
          <>
            <button
              type="button"
              className="va-pill-btn"
              onClick={() => {
                setBgPopoverOpen(false);
                setBookmarkletOpen(false);
                setSettingsOpen(false);
                setCaptureOpen(true);
              }}
            >
              + Capture
            </button>
            <button
              type="button"
              className="va-pill-btn"
              onClick={() => {
                setBgPopoverOpen(false);
                setCaptureOpen(false);
                setSettingsOpen(false);
                setBookmarkletOpen(true);
              }}
            >
              Bookmarklet
            </button>
            <button
              type="button"
              className="va-pill-btn"
              onClick={() => {
                setBgPopoverOpen(false);
                setCaptureOpen(false);
                setBookmarkletOpen(false);
                setSettingsOpen(true);
              }}
            >
              Settings
            </button>
          </>
        }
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
        snapControls={
          <SnapContextControls
            selectedItems={selectedItems}
            snaps={snaps}
            placements={placements}
            elements={elements}
            snapPickActive={snapPickSource !== null}
            onStartSnapPick={() => {
              if (selectedItems.length === 1) {
                setSnapPickSource(selectedItems[0]);
              }
            }}
            onCancelSnapPick={() => setSnapPickSource(null)}
            onSnapSelected={() => void handleSnapSelected()}
            onUnsnapSelected={() => void handleUnsnapSelected()}
          />
        }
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

          if (items.length === 1 && items[0].kind === "section") {
            const section = sectionElements.find((s) => s.id === items[0].id);
            if (!section) return null;
            return (
              <SectionContextControls
                section={section}
                onUpdateSection={(id, patch) => void handleCommitSection(id, patch)}
                onStartRename={(id) => setEditingSectionId(id)}
                onRemoveSection={(id) => void handleRemoveElements([id])}
              />
            );
          }

          if (items.length === 1 && items[0].kind === "arrow") {
            const arrow = arrowElements.find((a) => a.id === items[0].id);
            if (!arrow) return null;
            return (
              <ArrowContextControls
                arrow={arrow}
                onUpdateArrow={(id, patch) => void handleCommitArrow(id, patch)}
                onRemoveArrow={(id) => void handleRemoveElements([id])}
              />
            );
          }

          if (items.length === 1 && items[0].kind === "decor") {
            const decor = decorElements.find((d) => d.id === items[0].id);
            if (!decor) return null;
            return (
              <DecorContextControls
                decor={decor}
                onUpdateDecor={(id, patch) => void handleCommitDecor(id, patch)}
                onBringForward={(id) => void reorderElements([id], "forward")}
                onSendBackward={(id) => void reorderElements([id], "backward")}
                onRemoveDecor={(id) => void handleRemoveElements([id])}
              />
            );
          }

          if (items.length === 1 && items[0].kind === "stroke") {
            const stroke = strokeElements.find((s) => s.id === items[0].id);
            if (!stroke) return null;
            return (
              <StrokeContextControls
                stroke={stroke}
                onUpdateStroke={(id, patch) => void handleCommitStroke(id, patch)}
                onRemoveStroke={(id) => void handleRemoveElements([id])}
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
        onSelectTool={handleSelectTool}
        enabledTools={ENABLED_TOOLS}
        popoverSlot={
          activeTool === "arrow" ? (
            <ArrowPopover
              selectedStyle={arrowStyle}
              selectedBrush={arrowBrush}
              inkColor={activeInkColor}
              onSelectStyle={setArrowStyle}
              onSelectBrush={setArrowBrush}
              onSelectColor={setCustomInkColor}
              onClose={() => setActiveTool("select")}
            />
          ) : activeTool === "pen" ? (
            <PenPopover
              selectedBrush={penBrush}
              inkColor={activeInkColor}
              onSelectBrush={setPenBrush}
              onSelectColor={setCustomInkColor}
              onClose={() => setActiveTool("select")}
            />
          ) : activeTool === "decor" ? (
            <DoodlesPopover
              inkColor={activeInkColor}
              camera={camera}
              viewportRef={viewportRef}
              onSelectColor={setCustomInkColor}
              onPlaceDecorAt={(kind, worldPoint) => void handlePlaceDecorAt(kind, worldPoint)}
              onQuickPlaceDecor={(kind) => void handleQuickPlaceDecor(kind)}
              onDragPreviewChange={setDecorDragPreview}
              onClose={() => setActiveTool("select")}
            />
          ) : null
        }
      />

      {snapPickSource && (
        <div className="snap-pick-banner" role="status" data-testid="snap-pick-banner">
          <span>
            Click any other item to snap{" "}
            <strong>{getItemLabel(snapPickSource, placements, elements)}</strong> to it
          </span>
          <button
            type="button"
            className="va-pill-btn"
            onClick={() => setSnapPickSource(null)}
          >
            Cancel
          </button>
        </div>
      )}

      <BoardCanvas
        viewportRef={viewportRef}
        pageBackground={pageBackground}
        camera={camera}
        activeTool={activeTool}
        placements={placements}
        elements={elements}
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
        onCustomPlacementMoveStart={handlePlacementMoveStart}
        onCustomPlacementResizeStart={handlePlacementResizeStart}
        onCustomPlacementRotateStart={handlePlacementRotateStart}
        onDropFiles={(files, worldPoint) => void handleDropFilesOnCanvas(files, worldPoint)}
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
            snapCount={getSnapCount("placement", placement.id)}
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
        sectionsLayer={
          <SectionsLayer
            sections={sectionElements}
            draftRect={sectionDraftRect}
            camera={camera}
            activeTool={activeTool}
            editingSectionId={editingSectionId}
            isSelected={isSelected}
            onSelectOnly={selectOnly}
            onToggleSelect={toggleSelect}
            onStartEdit={setEditingSectionId}
            onStopEdit={() => setEditingSectionId(null)}
            onPreviewSection={handlePreviewSection}
            onCommitSection={handleCommitSection}
            getSnapCount={(id) => getSnapCount("section", id)}
            onCustomMoveStart={handleSectionMoveStart}
            onCustomResizeStart={handleSectionResizeStart}
          />
        }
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
            getSnapCount={(id) => getSnapCount("note", id)}
            onCustomMoveStart={handleNoteMoveStart}
            onCustomResizeStart={handleNoteResizeStart}
            onCustomRotateStart={handleNoteRotateStart}
          />
        }
        decorsLayer={
          <DecorsLayer
            decors={decorElements}
            camera={camera}
            viewportRef={viewportRef}
            activeTool={activeTool}
            isSelected={isSelected}
            onSelectOnly={selectOnly}
            onToggleSelect={toggleSelect}
            onPreviewDecor={handlePreviewDecor}
            onCommitDecor={handleCommitDecor}
            getSnapCount={(id) => getSnapCount("decor", id)}
            onCustomMoveStart={handleDecorMoveStart}
            onCustomResizeStart={handleDecorResizeStart}
            onCustomRotateStart={handleDecorRotateStart}
          />
        }
        svgLayer={
          <>
            <StrokeLayer
              strokes={strokeElements}
              draftStroke={draftStroke}
              activeTool={activeTool}
              isSelected={isSelected}
              onPointerDownMove={handleStrokeMoveStart}
              getSnapCount={(id) => getSnapCount("stroke", id)}
            />
            <ArrowLayer
              arrows={arrowElements}
              draftArrow={draftArrow}
              camera={camera}
              activeTool={activeTool}
              isSelected={isSelected}
              onSelectOnly={selectOnly}
              onToggleSelect={toggleSelect}
              onPreviewArrow={handlePreviewArrow}
              onCommitArrow={handleCommitArrow}
              getArrowSnapInfo={getArrowSnapInfo}
              onCustomBodyPointerDown={handleArrowBodyMoveStart}
              onCustomEndpointPointerDown={handleArrowEndpointDrag}
            />
          </>
        }
        snapOverlayLayer={
          <SnapOverlayLayer
            preview={snapPreview}
            snaps={snaps}
            selectedItems={selectedItems}
            placements={placements}
            elements={elements}
            onUnsnap={(snapId) => void handleUnsnapSingle(snapId)}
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
        headerActions={
          <button
            type="button"
            className="va-pill-btn"
            onClick={() => void handleSyncInbox()}
            disabled={syncingInbox}
          >
            {syncingInbox ? "Syncing…" : "Sync"}
          </button>
        }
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

      {decorDragPreview && (
        <div
          className="va-decor-drag-ghost"
          data-testid="decor-drag-ghost"
          style={{
            left: `${decorDragPreview.clientX}px`,
            top: `${decorDragPreview.clientY}px`,
          }}
        >
          <div
            style={{
              width: `${Math.min(84, getDecorDefinition(decorDragPreview.kind).defaultSize[0])}px`,
              height: `${Math.min(64, getDecorDefinition(decorDragPreview.kind).defaultSize[1])}px`,
            }}
          >
            <DecorGraphic kind={decorDragPreview.kind} color={decorDragPreview.color} />
          </div>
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

      <SettingsModal
        open={settingsOpen}
        api={api}
        onClose={() => setSettingsOpen(false)}
        onSaved={(settings) => {
          showToast(
            settings.inboxFolderPath
              ? `Inbox folder saved`
              : `Inbox folder cleared`,
          );
        }}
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
