import type { ArrowBrushStyle, ArrowPayload, ArrowStyle, BrushStyle } from "../schemas";

export const SVG_WORLD_OFFSET = 4000;
export const SVG_WORLD_SIZE = 8000;

export interface ArrowStyleMeta {
  id: ArrowStyle;
  label: string;
  previewMainPath: string;
  previewHeadPath: string;
  previewGhostPath?: string;
  previewDashArray?: string;
}

export const ARROW_STYLE_CATALOG: readonly ArrowStyleMeta[] = [
  {
    id: "curved",
    label: "Curved Sketch",
    previewMainPath: "M12 34 Q58 10 106 24",
    previewHeadPath: "M93 13 L107 24 L92 32",
  },
  {
    id: "swoosh",
    label: "High Arc",
    previewMainPath: "M10 40 Q56 -4 108 26",
    previewGhostPath: "M12 42 Q58 0 106 28",
    previewHeadPath: "M96 13 L109 27 L92 33",
  },
  {
    id: "straight",
    label: "Straight Sketch",
    previewMainPath: "M12 24 Q60 21 106 24",
    previewHeadPath: "M93 14 L107 24 L93 34",
  },
  {
    id: "double",
    label: "Two-Way Arrow",
    previewMainPath: "M16 24 Q60 15 104 24",
    previewHeadPath: "M27 14 L14 24 L27 33 M93 14 L106 24 L93 33",
  },
  {
    id: "dashed",
    label: "Dashed Trail",
    previewMainPath: "M12 33 Q58 10 106 24",
    previewDashArray: "7 6",
    previewHeadPath: "M93 13 L107 24 L92 32",
  },
  {
    id: "loop",
    label: "Curly Loop",
    previewMainPath: "M10 26 C46 6 66 28 50 36 C36 42 32 22 52 16 C72 10 92 22 106 32",
    previewHeadPath: "M92 34 L107 33 L103 19",
  },
] as const;

export interface ArrowGeometry {
  mainPath: string;
  ghostPath: string;
  endHeadPath: string;
  startHeadPath: string;
  strokeWidth: number;
  ghostStrokeWidth: number;
  dashArray?: string;
}

export function computeArrowGeometry(
  arrow: Pick<ArrowPayload, "x1" | "y1" | "x2" | "y2" | "style" | "flip" | "brush">,
  offset: number = SVG_WORLD_OFFSET,
): ArrowGeometry {
  const X1 = arrow.x1 + offset;
  const Y1 = arrow.y1 + offset;
  const X2 = arrow.x2 + offset;
  const Y2 = arrow.y2 + offset;

  const dx = X2 - X1;
  const dy = Y2 - Y1;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const flip = arrow.flip;

  let mainPath: string;
  let ghostPath = "";
  let endTangentX: number;
  let endTangentY: number;
  let cx = (X1 + X2) / 2;
  let cy = (Y1 + Y2) / 2;

  if (arrow.style === "loop") {
    const mx = (X1 + X2) / 2;
    const my = (Y1 + Y2) / 2;
    const ux = dx / dist;
    const uy = dy / dist;
    const r = Math.min(28, Math.max(14, dist * 0.16));
    const p1x = mx + ux * r + nx * r * 1.4 * flip;
    const p1y = my + uy * r + ny * r * 1.4 * flip;
    const p2x = mx - ux * r + nx * r * 1.4 * flip;
    const p2y = my - uy * r + ny * r * 1.4 * flip;

    mainPath = `M${X1},${Y1} C${p1x},${p1y} ${p2x},${p2y} ${X2},${Y2}`;
    ghostPath = "";
    endTangentX = X2 - p2x;
    endTangentY = Y2 - p2y;
  } else {
    let bend: number;
    if (arrow.style === "straight") {
      bend = 4 * flip;
    } else if (arrow.style === "swoosh") {
      bend = Math.min(115, dist * 0.42) * flip;
    } else {
      bend = Math.min(54, dist * 0.2) * flip;
    }

    cx = (X1 + X2) / 2 + nx * bend;
    cy = (Y1 + Y2) / 2 + ny * bend;

    mainPath = `M${X1},${Y1} Q${cx},${cy} ${X2},${Y2}`;
    ghostPath =
      arrow.style === "dashed"
        ? ""
        : `M${X1 + 1},${Y1 - 1} Q${cx - 1.5},${cy + 1.5} ${X2 - 0.5},${Y2 + 0.5}`;
    endTangentX = X2 - cx;
    endTangentY = Y2 - cy;
  }

  const headLen = Math.min(18, Math.max(11, dist * 0.22));
  const angEnd = Math.atan2(endTangentY, endTangentX);
  const h1x = X2 - headLen * Math.cos(angEnd - 0.52);
  const h1y = Y2 - headLen * Math.sin(angEnd - 0.52);
  const h2x = X2 - headLen * Math.cos(angEnd + 0.46);
  const h2y = Y2 - headLen * Math.sin(angEnd + 0.46);
  const endHeadPath = `M${h1x},${h1y} Q${(X2 + h1x) / 2 + 1},${(Y2 + h1y) / 2 - 1} ${X2},${Y2} Q${(X2 + h2x) / 2 - 1},${(Y2 + h2y) / 2 + 1} ${h2x},${h2y}`;

  let startHeadPath = "";
  if (arrow.style === "double") {
    const angStart = Math.atan2(Y1 - cy, X1 - cx);
    const s1x = X1 - headLen * Math.cos(angStart - 0.52);
    const s1y = Y1 - headLen * Math.sin(angStart - 0.52);
    const s2x = X1 - headLen * Math.cos(angStart + 0.46);
    const s2y = Y1 - headLen * Math.sin(angStart + 0.46);
    startHeadPath = `M${s1x},${s1y} L${X1},${Y1} L${s2x},${s2y}`;
  }

  const strokeWidth = arrow.brush === "marker" ? 4.2 : 2.6;
  const ghostStrokeWidth = Number((strokeWidth * 0.46).toFixed(2));
  const dashArray = arrow.style === "dashed" ? "9 7" : undefined;

  return {
    mainPath,
    ghostPath,
    endHeadPath,
    startHeadPath,
    strokeWidth,
    ghostStrokeWidth,
    dashArray,
  };
}

export interface StrokeBrushPreset {
  id: BrushStyle;
  label: string;
  strokeWidth: number;
  opacity: number;
}

export const STROKE_BRUSH_PRESETS: Record<BrushStyle, StrokeBrushPreset> = {
  pen: { id: "pen", label: "Fine Pen", strokeWidth: 2.8, opacity: 0.9 },
  marker: { id: "marker", label: "Marker", strokeWidth: 6, opacity: 0.9 },
  highlighter: { id: "highlighter", label: "Highlighter", strokeWidth: 16, opacity: 0.34 },
};

export const ARROW_BRUSH_LABELS: Record<ArrowBrushStyle, string> = {
  pen: "Fine Pen",
  marker: "Marker",
};

export function buildStrokePath(
  points: ReadonlyArray<readonly [number, number]>,
  offset: number = SVG_WORLD_OFFSET,
): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const x = points[0][0] + offset;
    const y = points[0][1] + offset;
    return `M${x},${y} L${x + 0.1},${y + 0.1}`;
  }
  return points
    .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt[0] + offset},${pt[1] + offset}`)
    .join(" ");
}
