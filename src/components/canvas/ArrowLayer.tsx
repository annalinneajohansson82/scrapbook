import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import type { ArrowPayload, ArrowStyle, BoardElement } from "../../../shared/schemas";
import {
  ARROW_STYLE_CATALOG,
  SVG_WORLD_OFFSET,
  SVG_WORLD_SIZE,
  computeArrowGeometry,
} from "../../../shared/domain/arrowGeometry";
import { INK_COLORS } from "../../../shared/tokens";
import type { CanvasTool } from "../chrome/LeftToolbar";
import type { SelectionEntityKind } from "../../state/useSelection";
import type { Camera } from "../../utils/coords";

export type ArrowBoardElement = Extract<BoardElement, { kind: "arrow" }>;

export interface ArrowSnapInfo {
  snapCount: number;
  startTarget?: string;
  endTarget?: string;
}

export interface ArrowLayerProps {
  arrows: ArrowBoardElement[];
  draftArrow: ArrowPayload | null;
  camera: Camera;
  activeTool: CanvasTool;
  isSelected: (kind: SelectionEntityKind, id: string) => boolean;
  onSelectOnly: (kind: SelectionEntityKind, id: string) => void;
  onToggleSelect: (kind: SelectionEntityKind, id: string) => void;
  onPreviewArrow: (id: string, patch: Partial<ArrowPayload>) => void;
  onCommitArrow: (id: string, patch: Partial<ArrowPayload>) => Promise<void>;
  getArrowSnapInfo?: (id: string) => ArrowSnapInfo;
  onCustomBodyPointerDown?: (
    arrow: ArrowBoardElement,
    e: ReactPointerEvent<SVGPathElement>,
  ) => void;
  onCustomEndpointPointerDown?: (
    arrow: ArrowBoardElement,
    endpoint: "start" | "end",
    e: ReactPointerEvent<HTMLButtonElement>,
  ) => void;
}

function ArrowSvgGroup({
  id,
  payload,
  selected,
  isDraft,
  interactive,
  snapInfo,
  onPointerDownHit,
}: {
  id?: string;
  payload: ArrowPayload;
  selected: boolean;
  isDraft?: boolean;
  interactive: boolean;
  snapInfo?: ArrowSnapInfo;
  onPointerDownHit?: (e: ReactPointerEvent<SVGPathElement>) => void;
}) {
  const geom = computeArrowGeometry(payload, SVG_WORLD_OFFSET);
  const snapCount = snapInfo?.snapCount ?? 0;

  return (
    <g
      data-testid={id ? `arrow-${id}` : "arrow-draft"}
      data-arrow-id={id}
      data-element-id={id}
      data-element-kind={isDraft ? undefined : "arrow"}
      data-selected={selected ? "true" : "false"}
      data-snapped={isDraft ? undefined : snapCount > 0 ? "true" : "false"}
      data-snap-count={isDraft ? undefined : String(snapCount)}
      data-start-snapped={snapInfo?.startTarget}
      data-end-snapped={snapInfo?.endTarget}
      data-style={payload.style}
      data-flip={String(payload.flip)}
      data-brush={payload.brush}
      data-color={payload.color}
      data-x1={String(Math.round(payload.x1))}
      data-y1={String(Math.round(payload.y1))}
      data-x2={String(Math.round(payload.x2))}
      data-y2={String(Math.round(payload.y2))}
    >
      {selected && (
        <path
          d={geom.mainPath}
          fill="none"
          stroke="#6366f1"
          strokeWidth={geom.strokeWidth + 7}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.28}
          pointerEvents="none"
        />
      )}

      {geom.ghostPath && (
        <path
          d={geom.ghostPath}
          fill="none"
          stroke={payload.color}
          strokeWidth={geom.ghostStrokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.52}
          pointerEvents="none"
        />
      )}

      <path
        d={geom.mainPath}
        fill="none"
        stroke={payload.color}
        strokeWidth={geom.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={geom.dashArray}
        pointerEvents="none"
      />

      <path
        d={geom.endHeadPath}
        fill="none"
        stroke={payload.color}
        strokeWidth={geom.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        pointerEvents="none"
      />

      {geom.startHeadPath && (
        <path
          d={geom.startHeadPath}
          fill="none"
          stroke={payload.color}
          strokeWidth={geom.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}

      {!isDraft && (
        <path
          d={geom.mainPath}
          fill="none"
          stroke="transparent"
          strokeWidth={22}
          strokeLinecap="round"
          strokeLinejoin="round"
          data-arrow-hit={id}
          className={interactive ? "interactive-svg" : undefined}
          onPointerDown={interactive ? onPointerDownHit : undefined}
        />
      )}
    </g>
  );
}

export function ArrowLayer({
  arrows,
  draftArrow,
  camera,
  activeTool,
  isSelected,
  onSelectOnly,
  onToggleSelect,
  onPreviewArrow,
  onCommitArrow,
  getArrowSnapInfo,
  onCustomBodyPointerDown,
  onCustomEndpointPointerDown,
}: ArrowLayerProps) {
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const canInteract = activeTool === "select";

  function handleBodyPointerDown(
    arrow: ArrowBoardElement,
    e: ReactPointerEvent<SVGPathElement>,
  ) {
    if (e.button !== 0 || !canInteract) return;
    e.stopPropagation();

    if (e.shiftKey) {
      onToggleSelect("arrow", arrow.id);
      return;
    }

    onSelectOnly("arrow", arrow.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const orig = {
      x1: arrow.payload.x1,
      y1: arrow.payload.y1,
      x2: arrow.payload.x2,
      y2: arrow.payload.y2,
    };
    let next = { ...orig };
    let moved = false;

    function onMove(ev: PointerEvent) {
      const dxWorld = (ev.clientX - startClientX) / cameraRef.current.zoom;
      const dyWorld = (ev.clientY - startClientY) / cameraRef.current.zoom;
      if (dxWorld === 0 && dyWorld === 0) return;
      moved = true;
      next = {
        x1: Math.round(orig.x1 + dxWorld),
        y1: Math.round(orig.y1 + dyWorld),
        x2: Math.round(orig.x2 + dxWorld),
        y2: Math.round(orig.y2 + dyWorld),
      };
      onPreviewArrow(arrow.id, next);
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (moved) {
        void onCommitArrow(arrow.id, next);
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleEndpointPointerDown(
    arrow: ArrowBoardElement,
    endpoint: "start" | "end",
    e: ReactPointerEvent<HTMLButtonElement>,
  ) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = endpoint === "start" ? arrow.payload.x1 : arrow.payload.x2;
    const origY = endpoint === "start" ? arrow.payload.y1 : arrow.payload.y2;
    let nextX = origX;
    let nextY = origY;
    let moved = false;

    function onMove(ev: PointerEvent) {
      const dxWorld = (ev.clientX - startClientX) / cameraRef.current.zoom;
      const dyWorld = (ev.clientY - startClientY) / cameraRef.current.zoom;
      if (dxWorld === 0 && dyWorld === 0) return;
      moved = true;
      nextX = Math.round(origX + dxWorld);
      nextY = Math.round(origY + dyWorld);
      onPreviewArrow(
        arrow.id,
        endpoint === "start" ? { x1: nextX, y1: nextY } : { x2: nextX, y2: nextY },
      );
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (moved) {
        void onCommitArrow(
          arrow.id,
          endpoint === "start" ? { x1: nextX, y1: nextY } : { x2: nextX, y2: nextY },
        );
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  const selectedArrows = arrows.filter((a) => isSelected("arrow", a.id));

  return (
    <>
      <svg
        className="canvas-svg-layer canvas-arrows-svg"
        width={SVG_WORLD_SIZE}
        height={SVG_WORLD_SIZE}
        viewBox={`0 0 ${SVG_WORLD_SIZE} ${SVG_WORLD_SIZE}`}
        style={{
          left: `${-SVG_WORLD_OFFSET}px`,
          top: `${-SVG_WORLD_OFFSET}px`,
        }}
        data-testid="arrows-svg-layer"
      >
        {arrows.map((arrow) => (
          <ArrowSvgGroup
            key={arrow.id}
            id={arrow.id}
            payload={arrow.payload}
            selected={isSelected("arrow", arrow.id)}
            interactive={canInteract}
            snapInfo={getArrowSnapInfo ? getArrowSnapInfo(arrow.id) : undefined}
            onPointerDownHit={(e) =>
              (onCustomBodyPointerDown ?? handleBodyPointerDown)(arrow, e)
            }
          />
        ))}
        {draftArrow && (
          <ArrowSvgGroup payload={draftArrow} selected={false} isDraft interactive={false} />
        )}
      </svg>

      {selectedArrows.length === 1 && (
        <>
          <button
            type="button"
            className="arrow-endpoint-handle"
            aria-label="Arrow start handle"
            title="Drag start point"
            style={{
              left: `${selectedArrows[0].payload.x1}px`,
              top: `${selectedArrows[0].payload.y1}px`,
            }}
            onPointerDown={(e) =>
              (onCustomEndpointPointerDown ?? handleEndpointPointerDown)(
                selectedArrows[0],
                "start",
                e,
              )
            }
          />
          <button
            type="button"
            className="arrow-endpoint-handle"
            aria-label="Arrow end handle"
            title="Drag end point"
            style={{
              left: `${selectedArrows[0].payload.x2}px`,
              top: `${selectedArrows[0].payload.y2}px`,
            }}
            onPointerDown={(e) =>
              (onCustomEndpointPointerDown ?? handleEndpointPointerDown)(
                selectedArrows[0],
                "end",
                e,
              )
            }
          />
        </>
      )}
    </>
  );
}

export interface ArrowContextControlsProps {
  arrow: ArrowBoardElement;
  onUpdateArrow: (id: string, patch: Partial<ArrowPayload>) => void;
  onRemoveArrow: (id: string) => void;
}

export function ArrowContextControls({
  arrow,
  onUpdateArrow,
  onRemoveArrow,
}: ArrowContextControlsProps) {
  const { payload } = arrow;

  return (
    <>
      <select
        className="va-font-select"
        aria-label="Arrow style"
        value={payload.style}
        onChange={(e) => onUpdateArrow(arrow.id, { style: e.target.value as ArrowStyle })}
      >
        {ARROW_STYLE_CATALOG.map((style) => (
          <option key={style.id} value={style.id}>
            {style.label}
          </option>
        ))}
      </select>

      <button
        type="button"
        className="va-pill-btn"
        title="Flip arrow curve"
        onClick={() => onUpdateArrow(arrow.id, { flip: payload.flip === 1 ? -1 : 1 })}
      >
        ⇄ Flip
      </button>

      <span className="va-divider" aria-hidden="true" />

      <div className="va-inline-toggle" role="group" aria-label="Arrow brush">
        <button
          type="button"
          className={`va-pill-btn${payload.brush === "pen" ? " primary" : ""}`}
          aria-pressed={payload.brush === "pen"}
          onClick={() => onUpdateArrow(arrow.id, { brush: "pen" })}
        >
          Fine Pen
        </button>
        <button
          type="button"
          className={`va-pill-btn${payload.brush === "marker" ? " primary" : ""}`}
          aria-pressed={payload.brush === "marker"}
          onClick={() => onUpdateArrow(arrow.id, { brush: "marker" })}
        >
          Marker
        </button>
      </div>

      <span className="va-divider" aria-hidden="true" />

      <div className="va-swatch-group" role="group" aria-label="Arrow ink color">
        {INK_COLORS.map((color) => {
          const active = payload.color.toLowerCase() === color.toLowerCase();
          return (
            <button
              key={color}
              type="button"
              className={`va-color-swatch${active ? " active" : ""}`}
              aria-label={`Arrow color ${color}`}
              aria-pressed={active}
              data-color={color}
              style={{ backgroundColor: color }}
              onClick={() => onUpdateArrow(arrow.id, { color })}
            />
          );
        })}
      </div>

      <span className="va-divider" aria-hidden="true" />

      <button
        type="button"
        className="va-pill-btn danger"
        onClick={() => onRemoveArrow(arrow.id)}
      >
        Remove
      </button>
    </>
  );
}
