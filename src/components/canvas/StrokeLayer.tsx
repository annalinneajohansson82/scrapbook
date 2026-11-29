import type { PointerEvent as ReactPointerEvent } from "react";
import type { BoardElement, BrushStyle, StrokePayload } from "../../../shared/schemas";
import {
  STROKE_BRUSH_PRESETS,
  SVG_WORLD_OFFSET,
  SVG_WORLD_SIZE,
  buildStrokePath,
} from "../../../shared/domain/arrowGeometry";
import { INK_COLORS } from "../../../shared/tokens";
import type { CanvasTool } from "../chrome/LeftToolbar";
import type { SelectionEntityKind } from "../../state/useSelection";

export type StrokeBoardElement = Extract<BoardElement, { kind: "stroke" }>;

export interface StrokeLayerProps {
  strokes: StrokeBoardElement[];
  draftStroke: StrokePayload | null;
  activeTool?: CanvasTool;
  isSelected?: (kind: SelectionEntityKind, id: string) => boolean;
  onPointerDownMove?: (stroke: StrokeBoardElement, e: ReactPointerEvent<SVGPathElement>) => void;
  getSnapCount?: (id: string) => number;
}

export function StrokeLayer({
  strokes,
  draftStroke,
  activeTool = "select",
  isSelected,
  onPointerDownMove,
  getSnapCount,
}: StrokeLayerProps) {
  const canInteract = activeTool === "select" && Boolean(onPointerDownMove);

  return (
    <svg
      className="canvas-svg-layer canvas-strokes-svg"
      width={SVG_WORLD_SIZE}
      height={SVG_WORLD_SIZE}
      viewBox={`0 0 ${SVG_WORLD_SIZE} ${SVG_WORLD_SIZE}`}
      style={{
        left: `${-SVG_WORLD_OFFSET}px`,
        top: `${-SVG_WORLD_OFFSET}px`,
      }}
      data-testid="strokes-svg-layer"
    >
      {strokes.map((stroke) => {
        const preset = STROKE_BRUSH_PRESETS[stroke.payload.brush];
        const d = buildStrokePath(stroke.payload.points, SVG_WORLD_OFFSET);
        const selected = isSelected ? isSelected("stroke", stroke.id) : false;
        const snapCount = getSnapCount ? getSnapCount(stroke.id) : 0;

        return (
          <g key={stroke.id} data-stroke-group={stroke.id}>
            {selected && (
              <path
                d={d}
                fill="none"
                stroke="#6366f1"
                strokeWidth={preset.strokeWidth + 8}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.28}
                pointerEvents="none"
              />
            )}
            <path
              d={d}
              fill="none"
              stroke={stroke.payload.color}
              strokeWidth={preset.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={preset.opacity}
              data-testid={`stroke-${stroke.id}`}
              data-stroke-id={stroke.id}
              data-element-id={stroke.id}
              data-element-kind="stroke"
              data-selected={selected ? "true" : "false"}
              data-snapped={snapCount > 0 ? "true" : "false"}
              data-snap-count={String(snapCount)}
              data-brush={stroke.payload.brush}
              data-color={stroke.payload.color}
              pointerEvents="none"
            />
            {canInteract && (
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={Math.max(18, preset.strokeWidth + 10)}
                strokeLinecap="round"
                strokeLinejoin="round"
                data-stroke-hit={stroke.id}
                className="interactive-svg"
                onPointerDown={(e) => onPointerDownMove?.(stroke, e)}
              />
            )}
          </g>
        );
      })}

      {draftStroke && draftStroke.points.length > 0 && (
        <path
          d={buildStrokePath(draftStroke.points, SVG_WORLD_OFFSET)}
          fill="none"
          stroke={draftStroke.color}
          strokeWidth={STROKE_BRUSH_PRESETS[draftStroke.brush].strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={STROKE_BRUSH_PRESETS[draftStroke.brush].opacity}
          data-testid="stroke-draft"
          data-brush={draftStroke.brush}
          data-color={draftStroke.color}
          pointerEvents="none"
        />
      )}
    </svg>
  );
}

export interface StrokeContextControlsProps {
  stroke: StrokeBoardElement;
  onUpdateStroke: (id: string, patch: Partial<StrokePayload>) => void;
  onRemoveStroke: (id: string) => void;
}

export function StrokeContextControls({
  stroke,
  onUpdateStroke,
  onRemoveStroke,
}: StrokeContextControlsProps) {
  const { payload } = stroke;
  const brushes: BrushStyle[] = ["pen", "marker", "highlighter"];

  return (
    <>
      <span className="va-context-title">Sketch</span>

      <span className="va-divider" aria-hidden="true" />

      <div className="va-inline-toggle" role="group" aria-label="Sketch brush">
        {brushes.map((b) => (
          <button
            key={b}
            type="button"
            className={`va-pill-btn${payload.brush === b ? " primary" : ""}`}
            aria-pressed={payload.brush === b}
            onClick={() => onUpdateStroke(stroke.id, { brush: b })}
          >
            {STROKE_BRUSH_PRESETS[b].label}
          </button>
        ))}
      </div>

      <span className="va-divider" aria-hidden="true" />

      <div className="va-swatch-group" role="group" aria-label="Sketch ink color">
        {INK_COLORS.map((color) => {
          const active = payload.color.toLowerCase() === color.toLowerCase();
          return (
            <button
              key={color}
              type="button"
              className={`va-color-swatch${active ? " active" : ""}`}
              aria-label={`Sketch color ${color}`}
              aria-pressed={active}
              data-color={color}
              style={{ backgroundColor: color }}
              onClick={() => onUpdateStroke(stroke.id, { color })}
            />
          );
        })}
      </div>

      <span className="va-divider" aria-hidden="true" />

      <button
        type="button"
        className="va-pill-btn danger"
        onClick={() => onRemoveStroke(stroke.id)}
      >
        Remove
      </button>
    </>
  );
}
