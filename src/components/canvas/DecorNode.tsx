import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { BoardElement, DecorKind, DecorPayload } from "../../../shared/schemas";
import { getDecorDefinition } from "../../../shared/domain/doodlePaths";
import { INK_COLORS } from "../../../shared/tokens";
import type { CanvasTool } from "../chrome/LeftToolbar";
import type { SelectionEntityKind } from "../../state/useSelection";
import type { Camera } from "../../utils/coords";

export type DecorBoardElement = Extract<BoardElement, { kind: "decor" }>;

const MIN_DECOR_SIZE = 24;

export interface DecorGraphicProps {
  kind: DecorKind;
  color: string;
  className?: string;
}

export function DecorGraphic({ kind, color, className }: DecorGraphicProps) {
  const def = getDecorDefinition(kind);
  return (
    <svg
      viewBox={def.viewBox}
      preserveAspectRatio={def.preserveAspectRatio ?? "xMidYMid meet"}
      className={className ?? "decor-svg"}
      aria-hidden="true"
    >
      {def.shapes.map((shape, idx) =>
        shape.type === "circle" ? (
          <circle
            key={idx}
            cx={shape.cx}
            cy={shape.cy}
            r={shape.r}
            fill="none"
            stroke={color}
            strokeWidth={shape.strokeWidth}
            opacity={shape.opacity}
          />
        ) : (
          <path
            key={idx}
            d={shape.d}
            fill="none"
            stroke={color}
            strokeWidth={shape.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={shape.opacity}
            transform={shape.transform}
            strokeDasharray={shape.strokeDasharray}
          />
        ),
      )}
    </svg>
  );
}

export interface DecorNodeProps {
  decor: DecorBoardElement;
  selected: boolean;
  snapCount?: number;
  onPointerDownMove: (decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onPointerDownResize: (decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onPointerDownRotate: (decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
}

export function DecorNode({
  decor,
  selected,
  snapCount = 0,
  onPointerDownMove,
  onPointerDownResize,
  onPointerDownRotate,
}: DecorNodeProps) {
  const { payload } = decor;
  const def = getDecorDefinition(payload.kind);

  return (
    <div
      className={`decor-node${selected ? " selected" : ""}`}
      data-testid={`decor-${decor.id}`}
      data-decor-id={decor.id}
      data-element-id={decor.id}
      data-element-kind="decor"
      data-decor-kind={payload.kind}
      data-selected={selected ? "true" : "false"}
      data-snapped={snapCount > 0 ? "true" : "false"}
      data-snap-count={String(snapCount)}
      data-color={payload.color}
      data-x={String(Math.round(payload.x))}
      data-y={String(Math.round(payload.y))}
      data-w={String(Math.round(payload.w))}
      data-h={String(Math.round(payload.h))}
      data-rotation={String(Math.round(payload.rotation))}
      data-z={String(decor.z)}
      role="group"
      aria-label={`Decor: ${def.label}`}
      style={{
        left: `${payload.x}px`,
        top: `${payload.y}px`,
        width: `${payload.w}px`,
        height: `${payload.h}px`,
        transform: `rotate(${payload.rotation}deg)`,
        zIndex: decor.z,
      }}
      onPointerDown={(e) => onPointerDownMove(decor, e)}
    >
      <DecorGraphic kind={payload.kind} color={payload.color} />

      {selected && (
        <>
          <button
            type="button"
            className="handle-rotate"
            aria-label="Rotate decor"
            title="Drag to rotate"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPointerDownRotate(decor, e);
            }}
          />
          <button
            type="button"
            className="handle-resize"
            aria-label="Resize decor"
            title="Drag to resize"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPointerDownResize(decor, e);
            }}
          />
        </>
      )}
    </div>
  );
}

export interface DecorsLayerProps {
  decors: DecorBoardElement[];
  camera: Camera;
  viewportRef: RefObject<HTMLDivElement | null>;
  activeTool: CanvasTool;
  isSelected: (kind: SelectionEntityKind, id: string) => boolean;
  onSelectOnly: (kind: SelectionEntityKind, id: string) => void;
  onToggleSelect: (kind: SelectionEntityKind, id: string) => void;
  onPreviewDecor: (id: string, patch: Partial<DecorPayload>) => void;
  onCommitDecor: (id: string, patch: Partial<DecorPayload>) => Promise<void>;
  getSnapCount?: (id: string) => number;
  onCustomMoveStart?: (decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onCustomResizeStart?: (decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onCustomRotateStart?: (decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
}

export function DecorsLayer({
  decors,
  camera,
  viewportRef,
  activeTool,
  isSelected,
  onSelectOnly,
  onToggleSelect,
  onPreviewDecor,
  onCommitDecor,
  getSnapCount,
  onCustomMoveStart,
  onCustomResizeStart,
  onCustomRotateStart,
}: DecorsLayerProps) {
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  function getViewportRect(): DOMRect {
    return (
      viewportRef.current?.getBoundingClientRect() ??
      ({
        left: 0,
        top: 0,
        width: 1200,
        height: 800,
        right: 1200,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON() {},
      } as DOMRect)
    );
  }

  function handleMoveStart(decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    if (activeTool === "pan" || activeTool === "arrow" || activeTool === "pen") return;
    e.stopPropagation();

    if (e.shiftKey) {
      onToggleSelect("decor", decor.id);
      return;
    }

    onSelectOnly("decor", decor.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const originX = decor.payload.x;
    const originY = decor.payload.y;
    let nextX = originX;
    let nextY = originY;
    let moved = false;

    function onMove(ev: PointerEvent) {
      const dxWorld = (ev.clientX - startClientX) / cameraRef.current.zoom;
      const dyWorld = (ev.clientY - startClientY) / cameraRef.current.zoom;
      if (dxWorld === 0 && dyWorld === 0) return;
      moved = true;
      nextX = Math.round(originX + dxWorld);
      nextY = Math.round(originY + dyWorld);
      onPreviewDecor(decor.id, { x: nextX, y: nextY });
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (moved) {
        void onCommitDecor(decor.id, { x: nextX, y: nextY });
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleResizeStart(decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startW = decor.payload.w;
    const startH = decor.payload.h;
    let nextW = startW;
    let nextH = startH;
    let changed = false;

    function onMove(ev: PointerEvent) {
      const dxWorld = (ev.clientX - startClientX) / cameraRef.current.zoom;
      const dyWorld = (ev.clientY - startClientY) / cameraRef.current.zoom;
      nextW = Math.max(MIN_DECOR_SIZE, Math.round(startW + dxWorld));
      nextH = Math.max(MIN_DECOR_SIZE, Math.round(startH + dyWorld));
      changed = true;
      onPreviewDecor(decor.id, { w: nextW, h: nextH });
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (changed) {
        void onCommitDecor(decor.id, { w: nextW, h: nextH });
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleRotateStart(decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = getViewportRect();
    const centerWorldX = decor.payload.x + decor.payload.w / 2;
    const centerWorldY = decor.payload.y + decor.payload.h / 2;
    const centerClientX = rect.left + cameraRef.current.x + centerWorldX * cameraRef.current.zoom;
    const centerClientY = rect.top + cameraRef.current.y + centerWorldY * cameraRef.current.zoom;

    const startPointerAngle = Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX);
    const startRotation = decor.payload.rotation;
    let nextRotation = startRotation;
    let changed = false;

    function onMove(ev: PointerEvent) {
      const angle = Math.atan2(ev.clientY - centerClientY, ev.clientX - centerClientX);
      const deltaDeg = ((angle - startPointerAngle) * 180) / Math.PI;
      nextRotation = Math.round(startRotation + deltaDeg);
      changed = true;
      onPreviewDecor(decor.id, { rotation: nextRotation });
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (changed) {
        void onCommitDecor(decor.id, { rotation: nextRotation });
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  return (
    <>
      {decors.map((decor) => (
        <DecorNode
          key={decor.id}
          decor={decor}
          selected={isSelected("decor", decor.id)}
          snapCount={getSnapCount ? getSnapCount(decor.id) : 0}
          onPointerDownMove={onCustomMoveStart ?? handleMoveStart}
          onPointerDownResize={onCustomResizeStart ?? handleResizeStart}
          onPointerDownRotate={onCustomRotateStart ?? handleRotateStart}
        />
      ))}
    </>
  );
}

export interface DecorContextControlsProps {
  decor: DecorBoardElement;
  onUpdateDecor: (id: string, patch: Partial<DecorPayload>) => void;
  onBringForward: (id: string) => void;
  onSendBackward: (id: string) => void;
  onRemoveDecor: (id: string) => void;
}

export function DecorContextControls({
  decor,
  onUpdateDecor,
  onBringForward,
  onSendBackward,
  onRemoveDecor,
}: DecorContextControlsProps) {
  const { payload } = decor;
  const def = getDecorDefinition(payload.kind);

  return (
    <>
      <span className="va-context-title">{def.label}</span>

      <span className="va-divider" aria-hidden="true" />

      <div className="va-swatch-group" role="group" aria-label="Decor color">
        {INK_COLORS.map((color) => {
          const active = payload.color.toLowerCase() === color.toLowerCase();
          return (
            <button
              key={color}
              type="button"
              className={`va-color-swatch${active ? " active" : ""}`}
              aria-label={`Decor color ${color}`}
              aria-pressed={active}
              data-color={color}
              style={{ backgroundColor: color }}
              onClick={() => onUpdateDecor(decor.id, { color })}
            />
          );
        })}
      </div>

      <span className="va-divider" aria-hidden="true" />

      <button
        type="button"
        className="va-pill-btn"
        aria-label="Bring forward"
        title="Bring forward"
        onClick={() => onBringForward(decor.id)}
      >
        ↑
      </button>

      <button
        type="button"
        className="va-pill-btn"
        aria-label="Send back"
        title="Send back"
        onClick={() => onSendBackward(decor.id)}
      >
        ↓
      </button>

      <span className="va-divider" aria-hidden="true" />

      <button
        type="button"
        className="va-pill-btn danger"
        onClick={() => onRemoveDecor(decor.id)}
      >
        Remove
      </button>
    </>
  );
}
