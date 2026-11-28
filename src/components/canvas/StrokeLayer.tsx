import type { BoardElement, StrokePayload } from "../../../shared/schemas";
import {
  STROKE_BRUSH_PRESETS,
  SVG_WORLD_OFFSET,
  SVG_WORLD_SIZE,
  buildStrokePath,
} from "../../../shared/domain/arrowGeometry";

export type StrokeBoardElement = Extract<BoardElement, { kind: "stroke" }>;

export interface StrokeLayerProps {
  strokes: StrokeBoardElement[];
  draftStroke: StrokePayload | null;
}

export function StrokeLayer({ strokes, draftStroke }: StrokeLayerProps) {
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
        return (
          <path
            key={stroke.id}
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
            data-brush={stroke.payload.brush}
            data-color={stroke.payload.color}
            pointerEvents="none"
          />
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
