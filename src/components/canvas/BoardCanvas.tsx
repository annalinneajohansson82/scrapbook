import {
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  type WheelEvent as ReactWheelEvent,
} from "react";
import type {
  BoardElement,
  PageBackground,
  PlacementWithItem,
  UpdatePlacementInput,
} from "../../../shared/schemas";
import { getItemBounds } from "../../../shared/domain/snapGeometry";
import type { CanvasTool } from "../chrome/LeftToolbar";
import type { SelectionEntityKind, SelectionItem } from "../../state/useSelection";
import { WHEEL_ZOOM_IN, WHEEL_ZOOM_OUT } from "../../state/useCanvasCamera";
import {
  rectsIntersect,
  screenToWorld,
  type Camera,
  type Point,
  type Rect,
} from "../../utils/coords";
import { PaperBackdrop } from "./PaperBackdrop";
import { PlacementNode } from "./PlacementNode";

export interface BoardCanvasProps {
  viewportRef: RefObject<HTMLDivElement | null>;
  pageBackground: PageBackground;
  camera: Camera;
  activeTool: CanvasTool;
  placements: PlacementWithItem[];
  isSelected: (kind: SelectionEntityKind, id: string) => boolean;
  selectedPlacementIds: string[];
  onSelectOnly: (kind: SelectionEntityKind, id: string) => void;
  onToggleSelect: (kind: SelectionEntityKind, id: string) => void;
  onSelectMany: (items: SelectionItem[]) => void;
  onClearSelection: () => void;
  onPanBy: (dx: number, dy: number) => void;
  onZoomAtPoint: (
    factor: number,
    clientX: number,
    clientY: number,
    viewportRect: Pick<DOMRect, "left" | "top">,
  ) => void;
  onPreviewPlacements: (
    patches: Array<{ id: string; patch: Partial<PlacementWithItem> }>,
  ) => void;
  onCommitPlacements: (
    updates: Array<{ id: string; input: UpdatePlacementInput }>,
  ) => Promise<void>;
  onDropFiles?: (files: File[], worldPoint: Point) => void;
  emptyHint?: ReactNode;
  /** Invoked when pointer-down occurs on empty canvas while a creation tool (e.g. note, section) is active */
  onCanvasToolPointerDown?: (
    tool: CanvasTool,
    worldPoint: Point,
    e: ReactPointerEvent<HTMLDivElement>,
  ) => void;
  /** Extensible world-layer slots for Tickets 06–08 (Sections, Notes, Decors, Arrows & Strokes) */
  sectionsLayer?: ReactNode;
  notesLayer?: ReactNode;
  decorsLayer?: ReactNode;
  svgLayer?: ReactNode;
  snapOverlayLayer?: ReactNode;
  /** Optional board elements list so marquee selection includes sections, notes, decors, arrows, and strokes */
  elements?: BoardElement[];
  /** Optional snap-aware drag/resize/rotate overrides for Placements */
  onCustomPlacementMoveStart?: (
    placement: PlacementWithItem,
    e: ReactPointerEvent<HTMLElement>,
  ) => void;
  onCustomPlacementResizeStart?: (
    placement: PlacementWithItem,
    e: ReactPointerEvent<HTMLElement>,
  ) => void;
  onCustomPlacementRotateStart?: (
    placement: PlacementWithItem,
    e: ReactPointerEvent<HTMLElement>,
  ) => void;
  /** Optional custom PlacementNode renderer hook for Ticket 04 */
  renderPlacementNode?: (args: {
    placement: PlacementWithItem;
    selected: boolean;
    onPointerDownMove: (placement: PlacementWithItem, e: ReactPointerEvent<HTMLElement>) => void;
    onPointerDownResize: (placement: PlacementWithItem, e: ReactPointerEvent<HTMLElement>) => void;
    onPointerDownRotate: (placement: PlacementWithItem, e: ReactPointerEvent<HTMLElement>) => void;
  }) => ReactNode;
}

const MIN_PLACEMENT_SIZE = 48;

export function BoardCanvas({
  viewportRef,
  pageBackground,
  camera,
  activeTool,
  placements,
  isSelected,
  selectedPlacementIds,
  onSelectOnly,
  onToggleSelect,
  onSelectMany,
  onClearSelection,
  onPanBy,
  onZoomAtPoint,
  onPreviewPlacements,
  onCommitPlacements,
  onDropFiles,
  emptyHint,
  onCanvasToolPointerDown,
  sectionsLayer,
  notesLayer,
  decorsLayer,
  svgLayer,
  snapOverlayLayer,
  elements = [],
  onCustomPlacementMoveStart,
  onCustomPlacementResizeStart,
  onCustomPlacementRotateStart,
  renderPlacementNode,
}: BoardCanvasProps) {
  const [spacePressed, setSpacePressed] = useState(false);
  const [panning, setPanning] = useState(false);
  const [marqueeRect, setMarqueeRect] = useState<Rect | null>(null);
  const [fileDropActive, setFileDropActive] = useState(false);

  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const placementsRef = useRef(placements);
  placementsRef.current = placements;
  const elementsRef = useRef(elements);
  elementsRef.current = elements;

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.code === "Space" && !isEditableTarget(e.target)) {
        setSpacePressed(true);
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.code === "Space") {
        setSpacePressed(false);
      }
    }

    function onBlur() {
      setSpacePressed(false);
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  function getViewportRect(): DOMRect {
    return (
      viewportRef.current?.getBoundingClientRect() ??
      ({ left: 0, top: 0, width: 1200, height: 800, right: 1200, bottom: 800, x: 0, y: 0, toJSON() {} } as DOMRect)
    );
  }

  function handleWheel(e: ReactWheelEvent<HTMLDivElement>) {
    if (e.deltaY === 0) return;
    const factor = e.deltaY < 0 ? WHEEL_ZOOM_IN : WHEEL_ZOOM_OUT;
    onZoomAtPoint(factor, e.clientX, e.clientY, getViewportRect());
  }

  function hasTransferFiles(e: ReactDragEvent<HTMLDivElement>): boolean {
    const dt = e.dataTransfer;
    if (!dt) return false;
    if (dt.files && dt.files.length > 0) return true;
    return Array.from(dt.types ?? []).includes("Files");
  }

  function handleCanvasDragOver(e: ReactDragEvent<HTMLDivElement>) {
    if (!onDropFiles || !hasTransferFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!fileDropActive) {
      setFileDropActive(true);
    }
  }

  function handleCanvasDragLeave(e: ReactDragEvent<HTMLDivElement>) {
    if (!fileDropActive) return;
    const next = e.relatedTarget as Node | null;
    if (!next || !e.currentTarget.contains(next)) {
      setFileDropActive(false);
    }
  }

  function handleCanvasDrop(e: ReactDragEvent<HTMLDivElement>) {
    if (!onDropFiles) return;
    setFileDropActive(false);
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length === 0) return;
    e.preventDefault();
    const rect = getViewportRect();
    const clientX = Number.isFinite(e.clientX) ? e.clientX : rect.left + rect.width / 2;
    const clientY = Number.isFinite(e.clientY) ? e.clientY : rect.top + rect.height / 2;
    const worldPoint = screenToWorld(clientX, clientY, rect, cameraRef.current);
    onDropFiles(files, worldPoint);
  }

  function handleViewportPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    // Only respond to primary or middle button on empty canvas
    if (e.button !== 0 && e.button !== 1) return;

    const shouldPan = activeTool === "pan" || spacePressed || e.button === 1;

    if (shouldPan) {
      e.preventDefault();
      setPanning(true);
      let lastX = e.clientX;
      let lastY = e.clientY;

      function onMove(ev: PointerEvent) {
        const dx = ev.clientX - lastX;
        const dy = ev.clientY - lastY;
        lastX = ev.clientX;
        lastY = ev.clientY;
        if (dx !== 0 || dy !== 0) {
          onPanBy(dx, dy);
        }
      }

      function onUp() {
        setPanning(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      }

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      return;
    }

    if (activeTool !== "select" && e.button === 0 && onCanvasToolPointerDown) {
      const rect = getViewportRect();
      const worldPoint = screenToWorld(e.clientX, e.clientY, rect, cameraRef.current);
      onCanvasToolPointerDown(activeTool, worldPoint, e);
      return;
    }

    if (activeTool === "select" && e.button === 0) {
      if (!e.shiftKey) {
        onClearSelection();
      }
      const rect = getViewportRect();
      const startLocalX = e.clientX - rect.left;
      const startLocalY = e.clientY - rect.top;
      const startWorld = screenToWorld(e.clientX, e.clientY, rect, cameraRef.current);
      let moved = false;
      let finalWorldRect: Rect | null = null;

      function onMove(ev: PointerEvent) {
        const curLocalX = ev.clientX - rect.left;
        const curLocalY = ev.clientY - rect.top;
        if (!moved && Math.hypot(curLocalX - startLocalX, curLocalY - startLocalY) < 4) {
          return;
        }
        moved = true;
        setMarqueeRect({
          x: Math.min(startLocalX, curLocalX),
          y: Math.min(startLocalY, curLocalY),
          w: Math.abs(curLocalX - startLocalX),
          h: Math.abs(curLocalY - startLocalY),
        });

        const curWorld = screenToWorld(ev.clientX, ev.clientY, rect, cameraRef.current);
        finalWorldRect = {
          x: Math.min(startWorld.x, curWorld.x),
          y: Math.min(startWorld.y, curWorld.y),
          w: Math.abs(curWorld.x - startWorld.x),
          h: Math.abs(curWorld.y - startWorld.y),
        };
      }

      function onUp() {
        setMarqueeRect(null);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);

        if (moved && finalWorldRect) {
          const box = finalWorldRect;
          const hit: SelectionItem[] = placementsRef.current
            .filter((p) => rectsIntersect(box, { x: p.x, y: p.y, w: p.w, h: p.h }))
            .map((p) => ({ kind: "placement", id: p.id }));
          for (const el of elementsRef.current) {
            const bounds = getItemBounds(
              { kind: el.kind, id: el.id },
              placementsRef.current,
              elementsRef.current,
            );
            if (bounds && rectsIntersect(box, bounds)) {
              hit.push({ kind: el.kind, id: el.id });
            }
          }
          onSelectMany(hit);
        }
      }

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    }
  }

  function handlePlacementMoveStart(
    placement: PlacementWithItem,
    e: ReactPointerEvent<HTMLElement>,
  ) {
    if (e.button !== 0) return;
    if (activeTool === "pan" || activeTool === "arrow" || activeTool === "pen" || spacePressed) {
      return; // Let viewport pan or drawing tool handler pick it up
    }
    e.stopPropagation();

    const alreadySelected = isSelected("placement", placement.id);

    if (e.shiftKey) {
      onToggleSelect("placement", placement.id);
      return;
    }

    let movingIds: string[];
    if (alreadySelected && selectedPlacementIds.length > 1) {
      movingIds = selectedPlacementIds;
    } else {
      onSelectOnly("placement", placement.id);
      movingIds = [placement.id];
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origins = placementsRef.current
      .filter((p) => movingIds.includes(p.id))
      .map((p) => ({ id: p.id, x: p.x, y: p.y }));

    let latestPatches: Array<{ id: string; x: number; y: number }> | null = null;

    function onMove(ev: PointerEvent) {
      const dxWorld = (ev.clientX - startClientX) / cameraRef.current.zoom;
      const dyWorld = (ev.clientY - startClientY) / cameraRef.current.zoom;
      if (dxWorld === 0 && dyWorld === 0) return;

      latestPatches = origins.map((o) => ({
        id: o.id,
        x: Math.round(o.x + dxWorld),
        y: Math.round(o.y + dyWorld),
      }));

      onPreviewPlacements(
        latestPatches.map((p) => ({ id: p.id, patch: { x: p.x, y: p.y } })),
      );
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);

      if (latestPatches && latestPatches.length > 0) {
        void onCommitPlacements(
          latestPatches.map((p) => ({ id: p.id, input: { x: p.x, y: p.y } })),
        );
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handlePlacementResizeStart(
    placement: PlacementWithItem,
    e: ReactPointerEvent<HTMLElement>,
  ) {
    if (e.button !== 0) return;
    e.preventDefault();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startW = placement.w;
    const startH = placement.h;
    const ratio = startW / startH;
    let nextW = startW;
    let nextH = startH;
    let changed = false;

    function onMove(ev: PointerEvent) {
      const dxWorld = (ev.clientX - startClientX) / cameraRef.current.zoom;
      const dyWorld = (ev.clientY - startClientY) / cameraRef.current.zoom;
      nextW = Math.max(MIN_PLACEMENT_SIZE, Math.round(startW + dxWorld));
      if (ev.shiftKey) {
        nextH = Math.max(MIN_PLACEMENT_SIZE, Math.round(nextW / ratio));
      } else {
        nextH = Math.max(MIN_PLACEMENT_SIZE, Math.round(startH + dyWorld));
      }
      changed = true;
      onPreviewPlacements([{ id: placement.id, patch: { w: nextW, h: nextH } }]);
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);

      if (changed) {
        void onCommitPlacements([{ id: placement.id, input: { w: nextW, h: nextH } }]);
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handlePlacementRotateStart(
    placement: PlacementWithItem,
    e: ReactPointerEvent<HTMLElement>,
  ) {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = getViewportRect();
    const centerWorldX = placement.x + placement.w / 2;
    const centerWorldY = placement.y + placement.h / 2;
    const centerClientX = rect.left + cameraRef.current.x + centerWorldX * cameraRef.current.zoom;
    const centerClientY = rect.top + cameraRef.current.y + centerWorldY * cameraRef.current.zoom;

    const startPointerAngle = Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX);
    const startRotation = placement.rotation;
    let nextRotation = startRotation;
    let changed = false;

    function onMove(ev: PointerEvent) {
      const angle = Math.atan2(ev.clientY - centerClientY, ev.clientX - centerClientX);
      const deltaDeg = ((angle - startPointerAngle) * 180) / Math.PI;
      nextRotation = Math.round(startRotation + deltaDeg);
      changed = true;
      onPreviewPlacements([{ id: placement.id, patch: { rotation: nextRotation } }]);
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);

      if (changed) {
        void onCommitPlacements([{ id: placement.id, input: { rotation: nextRotation } }]);
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  const cursorModeClass = panning
    ? "cursor-grabbing"
    : activeTool === "pan" || spacePressed
      ? "cursor-grab"
      : activeTool !== "select"
        ? "cursor-crosshair"
        : "cursor-default";

  return (
    <PaperBackdrop
      pageBackground={pageBackground}
      viewportRef={viewportRef}
      viewportClassName={cursorModeClass}
      viewportProps={{
        onWheel: handleWheel,
        onPointerDown: handleViewportPointerDown,
        onDragOver: handleCanvasDragOver,
        onDragLeave: handleCanvasDragLeave,
        onDrop: handleCanvasDrop,
      }}
      worldStyle={{
        transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
        transformOrigin: "0 0",
      }}
      worldDataAttributes={{
        "data-camera-x": String(Math.round(camera.x)),
        "data-camera-y": String(Math.round(camera.y)),
        "data-camera-zoom": String(Number(camera.zoom.toFixed(3))),
      }}
      overlayChildren={
        <>
          {marqueeRect && (
            <div
              className="canvas-marquee"
              data-testid="canvas-marquee"
              style={{
                left: `${marqueeRect.x}px`,
                top: `${marqueeRect.y}px`,
                width: `${marqueeRect.w}px`,
                height: `${marqueeRect.h}px`,
              }}
            />
          )}
          {fileDropActive && (
            <div className="canvas-file-drop-overlay" data-testid="canvas-file-drop-overlay">
              <div className="canvas-file-drop-pill">
                Drop files to save to Library &amp; place on Board
              </div>
            </div>
          )}
          {emptyHint}
        </>
      }
    >
      {sectionsLayer}

      {placements.map((placement) => {
        const selected = isSelected("placement", placement.id);
        const moveHandler = onCustomPlacementMoveStart ?? handlePlacementMoveStart;
        const resizeHandler = onCustomPlacementResizeStart ?? handlePlacementResizeStart;
        const rotateHandler = onCustomPlacementRotateStart ?? handlePlacementRotateStart;
        if (renderPlacementNode) {
          return (
            <div key={placement.id} style={{ display: "contents" }}>
              {renderPlacementNode({
                placement,
                selected,
                onPointerDownMove: moveHandler,
                onPointerDownResize: resizeHandler,
                onPointerDownRotate: rotateHandler,
              })}
            </div>
          );
        }
        return (
          <PlacementNode
            key={placement.id}
            placement={placement}
            selected={selected}
            onPointerDownMove={moveHandler}
            onPointerDownResize={resizeHandler}
            onPointerDownRotate={rotateHandler}
          />
        );
      })}

      {notesLayer}
      {decorsLayer}
      {svgLayer}
      {snapOverlayLayer}
    </PaperBackdrop>
  );
}
