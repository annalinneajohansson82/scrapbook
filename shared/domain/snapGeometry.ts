import { getDecorDefinition } from "./doodlePaths";
import type {
  ArrowPayload,
  BoardElement,
  BoardItemKind,
  BoardSnap,
  CreateBoardSnapInput,
  PlacementWithItem,
  SnapAnchor,
} from "../schemas";

export interface BoardItemRef {
  kind: BoardItemKind;
  id: string;
}

export interface WorldPoint {
  x: number;
  y: number;
}

export interface ItemBounds {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

export const POINT_SNAP_THRESHOLD = 18;
export const ITEM_SNAP_THRESHOLD = 9;
const ALIGN_SNAP_TOLERANCE = 12;

export const RECT_ANCHOR_COORDS: Record<
  Exclude<SnapAnchor, "start" | "end" | "mid" | "custom">,
  readonly [number, number]
> = {
  "top-left": [0, 0],
  top: [0.5, 0],
  "top-right": [1, 0],
  right: [1, 0.5],
  "bottom-right": [1, 1],
  bottom: [0.5, 1],
  "bottom-left": [0, 1],
  left: [0, 0.5],
  center: [0.5, 0.5],
};

const PERIMETER_ANCHORS: ReadonlyArray<
  Exclude<SnapAnchor, "start" | "end" | "mid" | "custom" | "center">
> = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-right",
  "bottom-left",
];

const CORNER_ANCHORS: ReadonlyArray<"top-left" | "top-right" | "bottom-right" | "bottom-left"> = [
  "top-left",
  "top-right",
  "bottom-right",
  "bottom-left",
];

export function itemKey(ref: BoardItemRef): string {
  return `${ref.kind}:${ref.id}`;
}

export function sameItem(a: BoardItemRef, b: BoardItemRef): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export function isArrowEndpointSnap(snap: Pick<BoardSnap, "sourceKind" | "sourceAnchor">): boolean {
  return (
    snap.sourceKind === "arrow" &&
    (snap.sourceAnchor === "start" || snap.sourceAnchor === "end")
  );
}

export function getSnapsForItem(ref: BoardItemRef, snaps: readonly BoardSnap[]): BoardSnap[] {
  return snaps.filter(
    (s) =>
      (s.sourceKind === ref.kind && s.sourceId === ref.id) ||
      (s.targetKind === ref.kind && s.targetId === ref.id),
  );
}

export function getArrowCurvePoint(
  arrow: Pick<ArrowPayload, "x1" | "y1" | "x2" | "y2" | "style" | "flip">,
  t: number,
): WorldPoint {
  const { x1, y1, x2, y2, style, flip } = arrow;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;

  if (style === "loop") {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const ux = dx / dist;
    const uy = dy / dist;
    const r = Math.min(28, Math.max(14, dist * 0.16));
    const p1x = mx + ux * r + nx * r * 1.4 * flip;
    const p1y = my + uy * r + ny * r * 1.4 * flip;
    const p2x = mx - ux * r + nx * r * 1.4 * flip;
    const p2y = my - uy * r + ny * r * 1.4 * flip;

    const mt = 1 - t;
    const x =
      mt * mt * mt * x1 +
      3 * mt * mt * t * p1x +
      3 * mt * t * t * p2x +
      t * t * t * x2;
    const y =
      mt * mt * mt * y1 +
      3 * mt * mt * t * p1y +
      3 * mt * t * t * p2y +
      t * t * t * y2;
    return { x, y };
  }

  let bend: number;
  if (style === "straight") {
    bend = 4 * flip;
  } else if (style === "swoosh") {
    bend = Math.min(115, dist * 0.42) * flip;
  } else {
    bend = Math.min(54, dist * 0.2) * flip;
  }

  const cx = (x1 + x2) / 2 + nx * bend;
  const cy = (y1 + y2) / 2 + ny * bend;
  const mt = 1 - t;
  return {
    x: mt * mt * x1 + 2 * mt * t * cx + t * t * x2,
    y: mt * mt * y1 + 2 * mt * t * cy + t * t * y2,
  };
}

export function getStrokeBounds(points: ReadonlyArray<readonly [number, number]>): ItemBounds {
  if (points.length === 0) {
    return { x: 0, y: 0, w: 1, h: 1, rotation: 0 };
  }
  let minX = points[0][0];
  let maxX = points[0][0];
  let minY = points[0][1];
  let maxY = points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    const [px, py] = points[i];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  return {
    x: minX,
    y: minY,
    w: Math.max(1, maxX - minX),
    h: Math.max(1, maxY - minY),
    rotation: 0,
  };
}

export function getArrowBounds(arrow: ArrowPayload): ItemBounds {
  const mid = getArrowCurvePoint(arrow, 0.5);
  const minX = Math.min(arrow.x1, arrow.x2, mid.x);
  const maxX = Math.max(arrow.x1, arrow.x2, mid.x);
  const minY = Math.min(arrow.y1, arrow.y2, mid.y);
  const maxY = Math.max(arrow.y1, arrow.y2, mid.y);
  return {
    x: minX,
    y: minY,
    w: Math.max(1, maxX - minX),
    h: Math.max(1, maxY - minY),
    rotation: 0,
  };
}

export function getItemBounds(
  ref: BoardItemRef,
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
): ItemBounds | null {
  if (ref.kind === "placement") {
    const p = placements.find((item) => item.id === ref.id);
    if (!p) return null;
    return { x: p.x, y: p.y, w: p.w, h: p.h, rotation: p.rotation };
  }

  const el = elements.find((item) => item.id === ref.id && item.kind === ref.kind);
  if (!el) return null;

  switch (el.kind) {
    case "section":
      return { x: el.payload.x, y: el.payload.y, w: el.payload.w, h: el.payload.h, rotation: 0 };
    case "note":
    case "decor":
      return {
        x: el.payload.x,
        y: el.payload.y,
        w: el.payload.w,
        h: el.payload.h,
        rotation: el.payload.rotation,
      };
    case "arrow":
      return getArrowBounds(el.payload);
    case "stroke":
      return getStrokeBounds(el.payload.points);
  }
}

export function getItemLabel(
  ref: BoardItemRef,
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
): string {
  if (ref.kind === "placement") {
    const p = placements.find((item) => item.id === ref.id);
    return p ? p.libraryItem.title : "Item";
  }

  const el = elements.find((item) => item.id === ref.id && item.kind === ref.kind);
  if (!el) return ref.kind;

  switch (el.kind) {
    case "section":
      return el.payload.label.trim() || "Section";
    case "note": {
      const trimmed = el.payload.text.trim();
      return trimmed ? `Note "${trimmed.slice(0, 18)}"` : "Note";
    }
    case "decor":
      return getDecorDefinition(el.payload.kind).label;
    case "arrow":
      return "Arrow";
    case "stroke":
      return "Sketch";
  }
}

export function resolveRectPoint(bounds: ItemBounds, rx: number, ry: number): WorldPoint {
  const cx = bounds.x + bounds.w / 2;
  const cy = bounds.y + bounds.h / 2;
  const lx = (rx - 0.5) * bounds.w;
  const ly = (ry - 0.5) * bounds.h;
  if (!bounds.rotation) {
    return { x: cx + lx, y: cy + ly };
  }
  const rad = (bounds.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: cx + lx * cos - ly * sin,
    y: cy + lx * sin + ly * cos,
  };
}

export function getItemAnchorPoint(
  ref: BoardItemRef,
  anchor: SnapAnchor,
  rx: number,
  ry: number,
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
): WorldPoint | null {
  if (ref.kind === "arrow") {
    const el = elements.find((e) => e.id === ref.id && e.kind === "arrow");
    if (!el || el.kind !== "arrow") return null;
    if (anchor === "start") return { x: el.payload.x1, y: el.payload.y1 };
    if (anchor === "end") return { x: el.payload.x2, y: el.payload.y2 };
    if (anchor === "mid") return getArrowCurvePoint(el.payload, 0.5);
    if (anchor === "center") {
      return {
        x: (el.payload.x1 + el.payload.x2) / 2,
        y: (el.payload.y1 + el.payload.y2) / 2,
      };
    }
    const bounds = getArrowBounds(el.payload);
    if (anchor !== "custom" && anchor in RECT_ANCHOR_COORDS) {
      const [arx, ary] = RECT_ANCHOR_COORDS[anchor as keyof typeof RECT_ANCHOR_COORDS];
      return resolveRectPoint(bounds, arx, ary);
    }
    return resolveRectPoint(bounds, rx, ry);
  }

  if (ref.kind === "stroke") {
    const el = elements.find((e) => e.id === ref.id && e.kind === "stroke");
    if (!el || el.kind !== "stroke" || el.payload.points.length === 0) return null;
    const pts = el.payload.points;
    if (anchor === "start") return { x: pts[0][0], y: pts[0][1] };
    if (anchor === "end") return { x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] };
    if (anchor === "mid") {
      const midPt = pts[Math.floor(pts.length / 2)];
      return { x: midPt[0], y: midPt[1] };
    }
    const bounds = getStrokeBounds(pts);
    if (anchor !== "custom" && anchor in RECT_ANCHOR_COORDS) {
      const [arx, ary] = RECT_ANCHOR_COORDS[anchor as keyof typeof RECT_ANCHOR_COORDS];
      return resolveRectPoint(bounds, arx, ary);
    }
    return resolveRectPoint(bounds, rx, ry);
  }

  const bounds = getItemBounds(ref, placements, elements);
  if (!bounds) return null;

  if (anchor !== "custom" && anchor in RECT_ANCHOR_COORDS) {
    const [arx, ary] = RECT_ANCHOR_COORDS[anchor as keyof typeof RECT_ANCHOR_COORDS];
    return resolveRectPoint(bounds, arx, ary);
  }
  return resolveRectPoint(bounds, rx, ry);
}

function listAllItemRefs(
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
): BoardItemRef[] {
  const refs: BoardItemRef[] = placements.map((p) => ({ kind: "placement", id: p.id }));
  for (const el of elements) {
    refs.push({ kind: el.kind, id: el.id });
  }
  return refs;
}

function closestPointOnSegment(
  p: WorldPoint,
  a: WorldPoint,
  b: WorldPoint,
): { point: WorldPoint; distance: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) {
    return { point: a, distance: Math.hypot(p.x - a.x, p.y - a.y) };
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq));
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  return { point: { x: cx, y: cy }, distance: Math.hypot(p.x - cx, p.y - cy) };
}

function closestPointOnRectPerimeter(
  point: WorldPoint,
  bounds: ItemBounds,
): { point: WorldPoint; rx: number; ry: number; distance: number } {
  const cx = bounds.x + bounds.w / 2;
  const cy = bounds.y + bounds.h / 2;
  const rad = (-bounds.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - cx;
  const dy = point.y - cy;
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;

  const hw = bounds.w / 2;
  const hh = bounds.h / 2;
  const clampedX = Math.max(-hw, Math.min(hw, lx));
  const clampedY = Math.max(-hh, Math.min(hh, ly));

  let edgeX = clampedX;
  let edgeY = clampedY;

  // If point is inside the rect, project to the nearest edge
  if (Math.abs(lx) < hw && Math.abs(ly) < hh) {
    const distLeft = lx + hw;
    const distRight = hw - lx;
    const distTop = ly + hh;
    const distBottom = hh - ly;
    const minDist = Math.min(distLeft, distRight, distTop, distBottom);
    if (minDist === distLeft) edgeX = -hw;
    else if (minDist === distRight) edgeX = hw;
    else if (minDist === distTop) edgeY = -hh;
    else edgeY = hh;
  }

  const rx = bounds.w > 0 ? Math.max(0, Math.min(1, (edgeX + hw) / bounds.w)) : 0.5;
  const ry = bounds.h > 0 ? Math.max(0, Math.min(1, (edgeY + hh) / bounds.h)) : 0.5;
  const worldPt = resolveRectPoint(bounds, rx, ry);
  return {
    point: worldPt,
    rx: Number(rx.toFixed(4)),
    ry: Number(ry.toFixed(4)),
    distance: Math.hypot(point.x - worldPt.x, point.y - worldPt.y),
  };
}

export interface PointSnapCandidate {
  targetKind: BoardItemKind;
  targetId: string;
  targetAnchor: SnapAnchor;
  targetRx: number;
  targetRy: number;
  point: WorldPoint;
  targetBounds: ItemBounds;
  targetLabel: string;
  distance: number;
}

export function findPointSnapCandidate(
  point: WorldPoint,
  excludeKeys: ReadonlySet<string>,
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
  threshold: number = POINT_SNAP_THRESHOLD,
): PointSnapCandidate | null {
  let best: (PointSnapCandidate & { score: number }) | null = null;

  for (const ref of listAllItemRefs(placements, elements)) {
    if (excludeKeys.has(itemKey(ref))) continue;

    const bounds = getItemBounds(ref, placements, elements);
    if (!bounds) continue;

    if (ref.kind === "arrow") {
      const candidates: Array<{ anchor: SnapAnchor; rx: number; ry: number }> = [
        { anchor: "start", rx: 0, ry: 0 },
        { anchor: "mid", rx: 0.5, ry: 0.5 },
        { anchor: "end", rx: 1, ry: 1 },
      ];
      for (const c of candidates) {
        const pt = getItemAnchorPoint(ref, c.anchor, c.rx, c.ry, placements, elements);
        if (!pt) continue;
        const dist = Math.hypot(point.x - pt.x, point.y - pt.y);
        if (dist <= threshold) {
          const score = dist - 2;
          if (!best || score < best.score) {
            best = {
              targetKind: ref.kind,
              targetId: ref.id,
              targetAnchor: c.anchor,
              targetRx: c.rx,
              targetRy: c.ry,
              point: { x: Math.round(pt.x), y: Math.round(pt.y) },
              targetBounds: bounds,
              targetLabel: getItemLabel(ref, placements, elements),
              distance: dist,
              score,
            };
          }
        }
      }
      continue;
    }

    if (ref.kind === "stroke") {
      const el = elements.find((e) => e.id === ref.id && e.kind === "stroke");
      if (!el || el.kind !== "stroke" || el.payload.points.length === 0) continue;
      const pts = el.payload.points;

      const specialAnchors: Array<{ anchor: SnapAnchor; pt: WorldPoint; rx: number; ry: number }> = [
        { anchor: "start", pt: { x: pts[0][0], y: pts[0][1] }, rx: 0, ry: 0 },
        {
          anchor: "end",
          pt: { x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] },
          rx: 1,
          ry: 1,
        },
      ];
      for (const s of specialAnchors) {
        const dist = Math.hypot(point.x - s.pt.x, point.y - s.pt.y);
        if (dist <= threshold) {
          const score = dist - 3;
          if (!best || score < best.score) {
            best = {
              targetKind: ref.kind,
              targetId: ref.id,
              targetAnchor: s.anchor,
              targetRx: s.rx,
              targetRy: s.ry,
              point: { x: Math.round(s.pt.x), y: Math.round(s.pt.y) },
              targetBounds: bounds,
              targetLabel: getItemLabel(ref, placements, elements),
              distance: dist,
              score,
            };
          }
        }
      }

      for (let i = 0; i < pts.length - 1; i += 1) {
        const seg = closestPointOnSegment(
          point,
          { x: pts[i][0], y: pts[i][1] },
          { x: pts[i + 1][0], y: pts[i + 1][1] },
        );
        if (seg.distance <= threshold) {
          const rx = Math.max(0, Math.min(1, (seg.point.x - bounds.x) / bounds.w));
          const ry = Math.max(0, Math.min(1, (seg.point.y - bounds.y) / bounds.h));
          const score = seg.distance;
          if (!best || score < best.score) {
            best = {
              targetKind: ref.kind,
              targetId: ref.id,
              targetAnchor: "custom",
              targetRx: Number(rx.toFixed(4)),
              targetRy: Number(ry.toFixed(4)),
              point: { x: Math.round(seg.point.x), y: Math.round(seg.point.y) },
              targetBounds: bounds,
              targetLabel: getItemLabel(ref, placements, elements),
              distance: seg.distance,
              score,
            };
          }
        }
      }
      continue;
    }

    // Rectangular items (placement, section, note, decor)
    for (const anchor of PERIMETER_ANCHORS) {
      const [rx, ry] = RECT_ANCHOR_COORDS[anchor];
      const pt = resolveRectPoint(bounds, rx, ry);
      const dist = Math.hypot(point.x - pt.x, point.y - pt.y);
      if (dist <= threshold) {
        // Prefer named cardinal/corner anchors slightly over arbitrary edge points
        const score = dist - 4;
        if (!best || score < best.score) {
          best = {
            targetKind: ref.kind,
            targetId: ref.id,
            targetAnchor: anchor,
            targetRx: rx,
            targetRy: ry,
            point: { x: Math.round(pt.x), y: Math.round(pt.y) },
            targetBounds: bounds,
            targetLabel: getItemLabel(ref, placements, elements),
            distance: dist,
            score,
          };
        }
      }
    }

    const perim = closestPointOnRectPerimeter(point, bounds);
    if (perim.distance <= threshold) {
      const score = perim.distance;
      if (!best || score < best.score) {
        best = {
          targetKind: ref.kind,
          targetId: ref.id,
          targetAnchor: "custom",
          targetRx: perim.rx,
          targetRy: perim.ry,
          point: { x: Math.round(perim.point.x), y: Math.round(perim.point.y) },
          targetBounds: bounds,
          targetLabel: getItemLabel(ref, placements, elements),
          distance: perim.distance,
          score,
        };
      }
    }
  }

  if (!best) return null;
  const { score: _score, ...result } = best;
  return result;
}

export interface ItemSnapCandidate {
  sourceAnchor: SnapAnchor;
  targetKind: BoardItemKind;
  targetId: string;
  targetAnchor: SnapAnchor;
  targetRx: number;
  targetRy: number;
  offsetX: number;
  offsetY: number;
  dx: number;
  dy: number;
  snapPoint: WorldPoint;
  targetBounds: ItemBounds;
  targetLabel: string;
  distance: number;
}

export function findItemSnapCandidate(
  candidateBounds: ItemBounds,
  excludeKeys: ReadonlySet<string>,
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
  threshold: number = ITEM_SNAP_THRESHOLD,
): ItemSnapCandidate | null {
  let best: (ItemSnapCandidate & { score: number }) | null = null;

  const sLeft = candidateBounds.x;
  const sRight = candidateBounds.x + candidateBounds.w;
  const sTop = candidateBounds.y;
  const sBottom = candidateBounds.y + candidateBounds.h;
  const sCx = candidateBounds.x + candidateBounds.w / 2;
  const sCy = candidateBounds.y + candidateBounds.h / 2;

  for (const ref of listAllItemRefs(placements, elements)) {
    if (excludeKeys.has(itemKey(ref))) continue;

    const tBounds = getItemBounds(ref, placements, elements);
    if (!tBounds) continue;

    if (ref.kind === "arrow") {
      const arrowAnchors: Array<{ anchor: SnapAnchor; rx: number; ry: number }> = [
        { anchor: "start", rx: 0, ry: 0 },
        { anchor: "mid", rx: 0.5, ry: 0.5 },
        { anchor: "end", rx: 1, ry: 1 },
      ];
      const sourceChecks: Array<{ anchor: SnapAnchor; pt: WorldPoint }> = [
        { anchor: "center", pt: { x: sCx, y: sCy } },
        { anchor: "top", pt: { x: sCx, y: sTop } },
        { anchor: "bottom", pt: { x: sCx, y: sBottom } },
        { anchor: "left", pt: { x: sLeft, y: sCy } },
        { anchor: "right", pt: { x: sRight, y: sCy } },
      ];
      for (const a of arrowAnchors) {
        const tPt = getItemAnchorPoint(ref, a.anchor, a.rx, a.ry, placements, elements);
        if (!tPt) continue;
        for (const sc of sourceChecks) {
          const dist = Math.hypot(tPt.x - sc.pt.x, tPt.y - sc.pt.y);
          if (dist <= threshold) {
            if (!best || dist < best.score) {
              best = {
                sourceAnchor: sc.anchor,
                targetKind: ref.kind,
                targetId: ref.id,
                targetAnchor: a.anchor,
                targetRx: a.rx,
                targetRy: a.ry,
                offsetX: 0,
                offsetY: 0,
                dx: Math.round(tPt.x - sc.pt.x),
                dy: Math.round(tPt.y - sc.pt.y),
                snapPoint: { x: Math.round(tPt.x), y: Math.round(tPt.y) },
                targetBounds: tBounds,
                targetLabel: getItemLabel(ref, placements, elements),
                distance: dist,
                score: dist,
              };
            }
          }
        }
      }
      continue;
    }

    const tLeft = tBounds.x;
    const tRight = tBounds.x + tBounds.w;
    const tTop = tBounds.y;
    const tBottom = tBounds.y + tBounds.h;
    const tCx = tBounds.x + tBounds.w / 2;
    const tCy = tBounds.y + tBounds.h / 2;

    const hOverlap = sRight >= tLeft - threshold && sLeft <= tRight + threshold;
    const vOverlap = sBottom >= tTop - threshold && sTop <= tBottom + threshold;

    // 1. Source TOP -> Target BOTTOM (e.g. a line snapped underneath an image)
    if (hOverlap) {
      const gap = Math.abs(sTop - tBottom);
      if (gap <= threshold) {
        let dx = 0;
        let sourceAnchor: SnapAnchor = "top";
        let targetAnchor: SnapAnchor = "custom";
        let targetRx = Math.max(0, Math.min(1, (sCx - tLeft) / tBounds.w));
        if (Math.abs(sCx - tCx) <= ALIGN_SNAP_TOLERANCE) {
          dx = Math.round(tCx - sCx);
          targetAnchor = "bottom";
          targetRx = 0.5;
        } else if (Math.abs(sLeft - tLeft) <= ALIGN_SNAP_TOLERANCE) {
          dx = Math.round(tLeft - sLeft);
          sourceAnchor = "top-left";
          targetAnchor = "bottom-left";
          targetRx = 0;
        } else if (Math.abs(sRight - tRight) <= ALIGN_SNAP_TOLERANCE) {
          dx = Math.round(tRight - sRight);
          sourceAnchor = "top-right";
          targetAnchor = "bottom-right";
          targetRx = 1;
        }
        const dy = Math.round(tBottom - sTop);
        const snapPt = resolveRectPoint(tBounds, targetRx, 1);
        const score = gap + (targetAnchor === "custom" ? 1 : 0);
        if (!best || score < best.score) {
          best = {
            sourceAnchor,
            targetKind: ref.kind,
            targetId: ref.id,
            targetAnchor,
            targetRx: Number(targetRx.toFixed(4)),
            targetRy: 1,
            offsetX: 0,
            offsetY: 0,
            dx,
            dy,
            snapPoint: { x: Math.round(snapPt.x), y: Math.round(snapPt.y) },
            targetBounds: tBounds,
            targetLabel: getItemLabel(ref, placements, elements),
            distance: gap,
            score,
          };
        }
      }

      // 2. Source BOTTOM -> Target TOP (e.g. a note/title snapped above an image)
      const gapTop = Math.abs(sBottom - tTop);
      if (gapTop <= threshold) {
        let dx = 0;
        let sourceAnchor: SnapAnchor = "bottom";
        let targetAnchor: SnapAnchor = "custom";
        let targetRx = Math.max(0, Math.min(1, (sCx - tLeft) / tBounds.w));
        if (Math.abs(sCx - tCx) <= ALIGN_SNAP_TOLERANCE) {
          dx = Math.round(tCx - sCx);
          targetAnchor = "top";
          targetRx = 0.5;
        } else if (Math.abs(sLeft - tLeft) <= ALIGN_SNAP_TOLERANCE) {
          dx = Math.round(tLeft - sLeft);
          sourceAnchor = "bottom-left";
          targetAnchor = "top-left";
          targetRx = 0;
        } else if (Math.abs(sRight - tRight) <= ALIGN_SNAP_TOLERANCE) {
          dx = Math.round(tRight - sRight);
          sourceAnchor = "bottom-right";
          targetAnchor = "top-right";
          targetRx = 1;
        }
        const dy = Math.round(tTop - sBottom);
        const snapPt = resolveRectPoint(tBounds, targetRx, 0);
        const score = gapTop + (targetAnchor === "custom" ? 1 : 0);
        if (!best || score < best.score) {
          best = {
            sourceAnchor,
            targetKind: ref.kind,
            targetId: ref.id,
            targetAnchor,
            targetRx: Number(targetRx.toFixed(4)),
            targetRy: 0,
            offsetX: 0,
            offsetY: 0,
            dx,
            dy,
            snapPoint: { x: Math.round(snapPt.x), y: Math.round(snapPt.y) },
            targetBounds: tBounds,
            targetLabel: getItemLabel(ref, placements, elements),
            distance: gapTop,
            score,
          };
        }
      }
    }

    // 3. Source LEFT -> Target RIGHT & 4. Source RIGHT -> Target LEFT
    if (vOverlap) {
      const gapRight = Math.abs(sLeft - tRight);
      if (gapRight <= threshold) {
        let dy = 0;
        let sourceAnchor: SnapAnchor = "left";
        let targetAnchor: SnapAnchor = "custom";
        let targetRy = Math.max(0, Math.min(1, (sCy - tTop) / tBounds.h));
        if (Math.abs(sCy - tCy) <= ALIGN_SNAP_TOLERANCE) {
          dy = Math.round(tCy - sCy);
          targetAnchor = "right";
          targetRy = 0.5;
        } else if (Math.abs(sTop - tTop) <= ALIGN_SNAP_TOLERANCE) {
          dy = Math.round(tTop - sTop);
          sourceAnchor = "top-left";
          targetAnchor = "top-right";
          targetRy = 0;
        } else if (Math.abs(sBottom - tBottom) <= ALIGN_SNAP_TOLERANCE) {
          dy = Math.round(tBottom - sBottom);
          sourceAnchor = "bottom-left";
          targetAnchor = "bottom-right";
          targetRy = 1;
        }
        const dx = Math.round(tRight - sLeft);
        const snapPt = resolveRectPoint(tBounds, 1, targetRy);
        const score = gapRight + (targetAnchor === "custom" ? 1 : 0);
        if (!best || score < best.score) {
          best = {
            sourceAnchor,
            targetKind: ref.kind,
            targetId: ref.id,
            targetAnchor,
            targetRx: 1,
            targetRy: Number(targetRy.toFixed(4)),
            offsetX: 0,
            offsetY: 0,
            dx,
            dy,
            snapPoint: { x: Math.round(snapPt.x), y: Math.round(snapPt.y) },
            targetBounds: tBounds,
            targetLabel: getItemLabel(ref, placements, elements),
            distance: gapRight,
            score,
          };
        }
      }

      const gapLeft = Math.abs(sRight - tLeft);
      if (gapLeft <= threshold) {
        let dy = 0;
        let sourceAnchor: SnapAnchor = "right";
        let targetAnchor: SnapAnchor = "custom";
        let targetRy = Math.max(0, Math.min(1, (sCy - tTop) / tBounds.h));
        if (Math.abs(sCy - tCy) <= ALIGN_SNAP_TOLERANCE) {
          dy = Math.round(tCy - sCy);
          targetAnchor = "left";
          targetRy = 0.5;
        } else if (Math.abs(sTop - tTop) <= ALIGN_SNAP_TOLERANCE) {
          dy = Math.round(tTop - sTop);
          sourceAnchor = "top-right";
          targetAnchor = "top-left";
          targetRy = 0;
        } else if (Math.abs(sBottom - tBottom) <= ALIGN_SNAP_TOLERANCE) {
          dy = Math.round(tBottom - sBottom);
          sourceAnchor = "bottom-right";
          targetAnchor = "bottom-left";
          targetRy = 1;
        }
        const dx = Math.round(tLeft - sRight);
        const snapPt = resolveRectPoint(tBounds, 0, targetRy);
        const score = gapLeft + (targetAnchor === "custom" ? 1 : 0);
        if (!best || score < best.score) {
          best = {
            sourceAnchor,
            targetKind: ref.kind,
            targetId: ref.id,
            targetAnchor,
            targetRx: 0,
            targetRy: Number(targetRy.toFixed(4)),
            offsetX: 0,
            offsetY: 0,
            dx,
            dy,
            snapPoint: { x: Math.round(snapPt.x), y: Math.round(snapPt.y) },
            targetBounds: tBounds,
            targetLabel: getItemLabel(ref, placements, elements),
            distance: gapLeft,
            score,
          };
        }
      }
    }

    // 5. Center-to-corner pin (e.g. snapping a sparkle/heart doodle onto a photo corner)
    for (const corner of CORNER_ANCHORS) {
      const [rx, ry] = RECT_ANCHOR_COORDS[corner];
      const pt = resolveRectPoint(tBounds, rx, ry);
      const dist = Math.hypot(pt.x - sCx, pt.y - sCy);
      if (dist <= threshold) {
        const score = dist + 0.5;
        if (!best || score < best.score) {
          best = {
            sourceAnchor: "center",
            targetKind: ref.kind,
            targetId: ref.id,
            targetAnchor: corner,
            targetRx: rx,
            targetRy: ry,
            offsetX: 0,
            offsetY: 0,
            dx: Math.round(pt.x - sCx),
            dy: Math.round(pt.y - sCy),
            snapPoint: { x: Math.round(pt.x), y: Math.round(pt.y) },
            targetBounds: tBounds,
            targetLabel: getItemLabel(ref, placements, elements),
            distance: dist,
            score,
          };
        }
      }
    }
  }

  if (!best) return null;
  const { score: _score, ...result } = best;
  return result;
}

export function getRigidSnapCluster(
  seedRefs: readonly BoardItemRef[],
  snaps: readonly BoardSnap[],
): BoardItemRef[] {
  const visited = new Map<string, BoardItemRef>();
  const queue: BoardItemRef[] = [];

  for (const ref of seedRefs) {
    const key = itemKey(ref);
    if (!visited.has(key)) {
      visited.set(key, ref);
      queue.push(ref);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const snap of snaps) {
      if (isArrowEndpointSnap(snap)) continue;
      if (snap.sourceKind === current.kind && snap.sourceId === current.id) {
        const next: BoardItemRef = { kind: snap.targetKind, id: snap.targetId };
        const nextKey = itemKey(next);
        if (!visited.has(nextKey)) {
          visited.set(nextKey, next);
          queue.push(next);
        }
      } else if (snap.targetKind === current.kind && snap.targetId === current.id) {
        const next: BoardItemRef = { kind: snap.sourceKind, id: snap.sourceId };
        const nextKey = itemKey(next);
        if (!visited.has(nextKey)) {
          visited.set(nextKey, next);
          queue.push(next);
        }
      }
    }
  }

  return Array.from(visited.values());
}

export interface BoardTransformPatches {
  placementPatches: Array<{ id: string; patch: Partial<PlacementWithItem> }>;
  elementPatches: Array<{ id: string; patch: Record<string, unknown> }>;
}

function translateElementPayload(
  el: BoardElement,
  dx: number,
  dy: number,
): Record<string, unknown> {
  switch (el.kind) {
    case "note":
    case "section":
    case "decor":
      return {
        x: Math.round(el.payload.x + dx),
        y: Math.round(el.payload.y + dy),
      };
    case "arrow":
      return {
        x1: Math.round(el.payload.x1 + dx),
        y1: Math.round(el.payload.y1 + dy),
        x2: Math.round(el.payload.x2 + dx),
        y2: Math.round(el.payload.y2 + dy),
      };
    case "stroke":
      return {
        points: el.payload.points.map(([px, py]) => [Math.round(px + dx), Math.round(py + dy)]),
      };
  }
}

export function applyBoardPatches(
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
  patches: BoardTransformPatches,
): { placements: PlacementWithItem[]; elements: BoardElement[] } {
  const pMap = new Map(patches.placementPatches.map((p) => [p.id, p.patch]));
  const eMap = new Map(patches.elementPatches.map((e) => [e.id, e.patch]));

  return {
    placements: placements.map((p) => {
      const patch = pMap.get(p.id);
      return patch ? { ...p, ...patch } : p;
    }),
    elements: elements.map((el) => {
      const patch = eMap.get(el.id);
      return patch ? ({ ...el, payload: { ...el.payload, ...patch } } as BoardElement) : el;
    }),
  };
}

/**
 * Given a set of items translating by (dx, dy), computes all placement & element patches
 * including elastic arrow-endpoint following and chained followers.
 */
export function computeMoveUpdates(
  movingRefs: readonly BoardItemRef[],
  dx: number,
  dy: number,
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
  snaps: readonly BoardSnap[],
): BoardTransformPatches {
  const placementPatchMap = new Map<string, Partial<PlacementWithItem>>();
  const elementPatchMap = new Map<string, Record<string, unknown>>();
  const movedKeys = new Set<string>();

  for (const ref of movingRefs) {
    movedKeys.add(itemKey(ref));
    if (ref.kind === "placement") {
      const p = placements.find((item) => item.id === ref.id);
      if (p) {
        placementPatchMap.set(p.id, {
          x: Math.round(p.x + dx),
          y: Math.round(p.y + dy),
        });
      }
    } else {
      const el = elements.find((item) => item.id === ref.id && item.kind === ref.kind);
      if (el) {
        elementPatchMap.set(el.id, translateElementPayload(el, dx, dy));
      }
    }
  }

  // Apply initial move to a virtual board state, then propagate elastic arrow endpoints
  let virtualState = applyBoardPatches(placements, elements, {
    placementPatches: Array.from(placementPatchMap.entries()).map(([id, patch]) => ({ id, patch })),
    elementPatches: Array.from(elementPatchMap.entries()).map(([id, patch]) => ({ id, patch })),
  });

  // Up to 3 passes to settle chained arrow -> arrow or arrow -> decor dependencies cleanly
  for (let pass = 0; pass < 3; pass += 1) {
    let anyChanged = false;

    for (const snap of snaps) {
      const targetKey = itemKey({ kind: snap.targetKind, id: snap.targetId });
      if (!movedKeys.has(targetKey)) continue;

      if (isArrowEndpointSnap(snap)) {
        const arrowEl = virtualState.elements.find(
          (e) => e.id === snap.sourceId && e.kind === "arrow",
        );
        if (!arrowEl || arrowEl.kind !== "arrow") continue;

        const targetPt = getItemAnchorPoint(
          { kind: snap.targetKind, id: snap.targetId },
          snap.targetAnchor,
          snap.targetRx,
          snap.targetRy,
          virtualState.placements,
          virtualState.elements,
        );
        if (!targetPt) continue;

        const desiredX = Math.round(targetPt.x + snap.offsetX);
        const desiredY = Math.round(targetPt.y + snap.offsetY);
        const existingPatch = elementPatchMap.get(arrowEl.id) ?? {};

        if (snap.sourceAnchor === "start") {
          if (arrowEl.payload.x1 !== desiredX || arrowEl.payload.y1 !== desiredY) {
            elementPatchMap.set(arrowEl.id, { ...existingPatch, x1: desiredX, y1: desiredY });
            movedKeys.add(itemKey({ kind: "arrow", id: arrowEl.id }));
            anyChanged = true;
          }
        } else if (snap.sourceAnchor === "end") {
          if (arrowEl.payload.x2 !== desiredX || arrowEl.payload.y2 !== desiredY) {
            elementPatchMap.set(arrowEl.id, { ...existingPatch, x2: desiredX, y2: desiredY });
            movedKeys.add(itemKey({ kind: "arrow", id: arrowEl.id }));
            anyChanged = true;
          }
        }
      } else {
        // Non-arrow item snapped to a target that just moved (e.g. decor snapped to an arrow midpoint)
        const sourceRef: BoardItemRef = { kind: snap.sourceKind, id: snap.sourceId };
        const sourceKey = itemKey(sourceRef);
        if (movedKeys.has(sourceKey)) continue;

        const targetPt = getItemAnchorPoint(
          { kind: snap.targetKind, id: snap.targetId },
          snap.targetAnchor,
          snap.targetRx,
          snap.targetRy,
          virtualState.placements,
          virtualState.elements,
        );
        const sourcePt = getItemAnchorPoint(
          sourceRef,
          snap.sourceAnchor,
          0.5,
          0.5,
          virtualState.placements,
          virtualState.elements,
        );
        if (!targetPt || !sourcePt) continue;

        const shiftX = Math.round(targetPt.x + snap.offsetX - sourcePt.x);
        const shiftY = Math.round(targetPt.y + snap.offsetY - sourcePt.y);
        if (shiftX === 0 && shiftY === 0) continue;

        if (sourceRef.kind === "placement") {
          const p = virtualState.placements.find((item) => item.id === sourceRef.id);
          if (p) {
            placementPatchMap.set(p.id, { x: Math.round(p.x + shiftX), y: Math.round(p.y + shiftY) });
            movedKeys.add(sourceKey);
            anyChanged = true;
          }
        } else {
          const el = virtualState.elements.find(
            (item) => item.id === sourceRef.id && item.kind === sourceRef.kind,
          );
          if (el) {
            const existingPatch = elementPatchMap.get(el.id) ?? {};
            elementPatchMap.set(el.id, {
              ...existingPatch,
              ...translateElementPayload(el, shiftX, shiftY),
            });
            movedKeys.add(sourceKey);
            anyChanged = true;
          }
        }
      }
    }

    if (!anyChanged) break;

    virtualState = applyBoardPatches(placements, elements, {
      placementPatches: Array.from(placementPatchMap.entries()).map(([id, patch]) => ({
        id,
        patch,
      })),
      elementPatches: Array.from(elementPatchMap.entries()).map(([id, patch]) => ({ id, patch })),
    });
  }

  return {
    placementPatches: Array.from(placementPatchMap.entries()).map(([id, patch]) => ({ id, patch })),
    elementPatches: Array.from(elementPatchMap.entries()).map(([id, patch]) => ({ id, patch })),
  };
}

/**
 * Given a single item that was just resized, rotated, or had an endpoint dragged,
 * computes follow updates for every item snapped to it (transitively, cycle-safe).
 */
export function computeTransformFollowUpdates(
  transformedRef: BoardItemRef,
  updatedPlacements: readonly PlacementWithItem[],
  updatedElements: readonly BoardElement[],
  snaps: readonly BoardSnap[],
): BoardTransformPatches {
  const placementPatchMap = new Map<string, Partial<PlacementWithItem>>();
  const elementPatchMap = new Map<string, Record<string, unknown>>();

  let virtualPlacements = [...updatedPlacements];
  let virtualElements = [...updatedElements];

  const changedKeys = new Set<string>([itemKey(transformedRef)]);
  const lockedKeys = new Set<string>([itemKey(transformedRef)]);

  for (let pass = 0; pass < 4; pass += 1) {
    let anyChanged = false;

    for (const snap of snaps) {
      const targetKey = itemKey({ kind: snap.targetKind, id: snap.targetId });
      if (!changedKeys.has(targetKey)) continue;

      const sourceRef: BoardItemRef = { kind: snap.sourceKind, id: snap.sourceId };
      const sourceKey = itemKey(sourceRef);
      if (lockedKeys.has(sourceKey)) continue;

      const targetPt = getItemAnchorPoint(
        { kind: snap.targetKind, id: snap.targetId },
        snap.targetAnchor,
        snap.targetRx,
        snap.targetRy,
        virtualPlacements,
        virtualElements,
      );
      if (!targetPt) continue;

      if (isArrowEndpointSnap(snap)) {
        const arrowEl = virtualElements.find((e) => e.id === snap.sourceId && e.kind === "arrow");
        if (!arrowEl || arrowEl.kind !== "arrow") continue;

        const desiredX = Math.round(targetPt.x + snap.offsetX);
        const desiredY = Math.round(targetPt.y + snap.offsetY);
        const existingPatch = elementPatchMap.get(arrowEl.id) ?? {};

        if (snap.sourceAnchor === "start") {
          if (arrowEl.payload.x1 !== desiredX || arrowEl.payload.y1 !== desiredY) {
            const nextPatch = { ...existingPatch, x1: desiredX, y1: desiredY };
            elementPatchMap.set(arrowEl.id, nextPatch);
            changedKeys.add(sourceKey);
            anyChanged = true;
          }
        } else if (snap.sourceAnchor === "end") {
          if (arrowEl.payload.x2 !== desiredX || arrowEl.payload.y2 !== desiredY) {
            const nextPatch = { ...existingPatch, x2: desiredX, y2: desiredY };
            elementPatchMap.set(arrowEl.id, nextPatch);
            changedKeys.add(sourceKey);
            anyChanged = true;
          }
        }
      } else {
        const sourcePt = getItemAnchorPoint(
          sourceRef,
          snap.sourceAnchor,
          0.5,
          0.5,
          virtualPlacements,
          virtualElements,
        );
        if (!sourcePt) continue;

        const shiftX = Math.round(targetPt.x + snap.offsetX - sourcePt.x);
        const shiftY = Math.round(targetPt.y + snap.offsetY - sourcePt.y);
        if (shiftX === 0 && shiftY === 0) continue;

        if (sourceRef.kind === "placement") {
          const p = virtualPlacements.find((item) => item.id === sourceRef.id);
          if (p) {
            placementPatchMap.set(p.id, {
              x: Math.round(p.x + shiftX),
              y: Math.round(p.y + shiftY),
            });
            changedKeys.add(sourceKey);
            lockedKeys.add(sourceKey);
            anyChanged = true;
          }
        } else {
          const el = virtualElements.find(
            (item) => item.id === sourceRef.id && item.kind === sourceRef.kind,
          );
          if (el) {
            const existingPatch = elementPatchMap.get(el.id) ?? {};
            elementPatchMap.set(el.id, {
              ...existingPatch,
              ...translateElementPayload(el, shiftX, shiftY),
            });
            changedKeys.add(sourceKey);
            lockedKeys.add(sourceKey);
            anyChanged = true;
          }
        }
      }
    }

    if (!anyChanged) break;

    const applied = applyBoardPatches(updatedPlacements, updatedElements, {
      placementPatches: Array.from(placementPatchMap.entries()).map(([id, patch]) => ({
        id,
        patch,
      })),
      elementPatches: Array.from(elementPatchMap.entries()).map(([id, patch]) => ({ id, patch })),
    });
    virtualPlacements = applied.placements;
    virtualElements = applied.elements;
  }

  return {
    placementPatches: Array.from(placementPatchMap.entries()).map(([id, patch]) => ({ id, patch })),
    elementPatches: Array.from(elementPatchMap.entries()).map(([id, patch]) => ({ id, patch })),
  };
}

export interface ManualSnapResult {
  snapInput: CreateBoardSnapInput;
  arrowEndpointPatch?: { id: string; patch: Partial<ArrowPayload> };
}

function findClosestTargetAnchor(
  fromPoint: WorldPoint,
  targetRef: BoardItemRef,
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
): { anchor: SnapAnchor; rx: number; ry: number; point: WorldPoint } {
  if (targetRef.kind === "arrow") {
    const candidates: Array<{ anchor: SnapAnchor; rx: number; ry: number }> = [
      { anchor: "start", rx: 0, ry: 0 },
      { anchor: "mid", rx: 0.5, ry: 0.5 },
      { anchor: "end", rx: 1, ry: 1 },
    ];
    let best = {
      anchor: "mid" as SnapAnchor,
      rx: 0.5,
      ry: 0.5,
      point: fromPoint,
      dist: Infinity,
    };
    for (const c of candidates) {
      const pt = getItemAnchorPoint(targetRef, c.anchor, c.rx, c.ry, placements, elements);
      if (!pt) continue;
      const d = Math.hypot(pt.x - fromPoint.x, pt.y - fromPoint.y);
      if (d < best.dist) {
        best = { anchor: c.anchor, rx: c.rx, ry: c.ry, point: pt, dist: d };
      }
    }
    return best;
  }

  if (targetRef.kind === "stroke") {
    const candidates: Array<{ anchor: SnapAnchor; rx: number; ry: number }> = [
      { anchor: "start", rx: 0, ry: 0 },
      { anchor: "mid", rx: 0.5, ry: 0.5 },
      { anchor: "end", rx: 1, ry: 1 },
      { anchor: "center", rx: 0.5, ry: 0.5 },
    ];
    let best = {
      anchor: "center" as SnapAnchor,
      rx: 0.5,
      ry: 0.5,
      point: fromPoint,
      dist: Infinity,
    };
    for (const c of candidates) {
      const pt = getItemAnchorPoint(targetRef, c.anchor, c.rx, c.ry, placements, elements);
      if (!pt) continue;
      const d = Math.hypot(pt.x - fromPoint.x, pt.y - fromPoint.y);
      if (d < best.dist) {
        best = { anchor: c.anchor, rx: c.rx, ry: c.ry, point: pt, dist: d };
      }
    }
    return best;
  }

  const bounds = getItemBounds(targetRef, placements, elements);
  if (!bounds) {
    return { anchor: "center", rx: 0.5, ry: 0.5, point: fromPoint };
  }

  let best = {
    anchor: "center" as SnapAnchor,
    rx: 0.5,
    ry: 0.5,
    point: resolveRectPoint(bounds, 0.5, 0.5),
    dist: Infinity,
  };
  for (const anchor of PERIMETER_ANCHORS) {
    const [rx, ry] = RECT_ANCHOR_COORDS[anchor];
    const pt = resolveRectPoint(bounds, rx, ry);
    const d = Math.hypot(pt.x - fromPoint.x, pt.y - fromPoint.y);
    if (d < best.dist) {
      best = { anchor, rx, ry, point: pt, dist: d };
    }
  }
  return best;
}

/**
 * Builds an explicit snap between two board items (used by ContextBar "Snap" and "Snap to...").
 * - If source is an arrow, snaps its closest free endpoint directly onto target's nearest anchor.
 * - Otherwise preserves current relative position via (offsetX, offsetY) anchored to the nearest edge.
 */
export function buildManualSnap(
  sourceRef: BoardItemRef,
  targetRef: BoardItemRef,
  placements: readonly PlacementWithItem[],
  elements: readonly BoardElement[],
  existingSnaps: readonly BoardSnap[],
): ManualSnapResult | null {
  if (sameItem(sourceRef, targetRef)) return null;

  if (sourceRef.kind === "arrow") {
    const arrowEl = elements.find((e) => e.id === sourceRef.id && e.kind === "arrow");
    if (!arrowEl || arrowEl.kind !== "arrow") return null;

    const startPt = { x: arrowEl.payload.x1, y: arrowEl.payload.y1 };
    const endPt = { x: arrowEl.payload.x2, y: arrowEl.payload.y2 };
    const startTarget = findClosestTargetAnchor(startPt, targetRef, placements, elements);
    const endTarget = findClosestTargetAnchor(endPt, targetRef, placements, elements);

    const startDist = Math.hypot(startTarget.point.x - startPt.x, startTarget.point.y - startPt.y);
    const endDist = Math.hypot(endTarget.point.x - endPt.x, endTarget.point.y - endPt.y);

    const startAlreadySnapped = existingSnaps.some(
      (s) => s.sourceKind === "arrow" && s.sourceId === arrowEl.id && s.sourceAnchor === "start",
    );
    const endAlreadySnapped = existingSnaps.some(
      (s) => s.sourceKind === "arrow" && s.sourceId === arrowEl.id && s.sourceAnchor === "end",
    );

    let useStart: boolean;
    if (startAlreadySnapped && !endAlreadySnapped) {
      useStart = false;
    } else if (!startAlreadySnapped && endAlreadySnapped) {
      useStart = true;
    } else {
      useStart = startDist <= endDist;
    }

    const chosen = useStart ? startTarget : endTarget;
    const roundedPt = { x: Math.round(chosen.point.x), y: Math.round(chosen.point.y) };

    return {
      snapInput: {
        sourceKind: "arrow",
        sourceId: arrowEl.id,
        sourceAnchor: useStart ? "start" : "end",
        targetKind: targetRef.kind,
        targetId: targetRef.id,
        targetAnchor: chosen.anchor,
        targetRx: chosen.rx,
        targetRy: chosen.ry,
        offsetX: 0,
        offsetY: 0,
      },
      arrowEndpointPatch: {
        id: arrowEl.id,
        patch: useStart
          ? { x1: roundedPt.x, y1: roundedPt.y }
          : { x2: roundedPt.x, y2: roundedPt.y },
      },
    };
  }

  const srcBounds = getItemBounds(sourceRef, placements, elements);
  const tgtBounds = getItemBounds(targetRef, placements, elements);
  if (!srcBounds || !tgtBounds) return null;

  const srcCenter = resolveRectPoint(srcBounds, 0.5, 0.5);
  const tgtCenter = resolveRectPoint(tgtBounds, 0.5, 0.5);

  if (targetRef.kind === "arrow") {
    const closest = findClosestTargetAnchor(srcCenter, targetRef, placements, elements);
    return {
      snapInput: {
        sourceKind: sourceRef.kind,
        sourceId: sourceRef.id,
        sourceAnchor: "center",
        targetKind: targetRef.kind,
        targetId: targetRef.id,
        targetAnchor: closest.anchor,
        targetRx: closest.rx,
        targetRy: closest.ry,
        offsetX: Math.round(srcCenter.x - closest.point.x),
        offsetY: Math.round(srcCenter.y - closest.point.y),
      },
    };
  }

  // Pick facing cardinal anchor pair based on relative vector so resizing target tracks the closest edge,
  // while preserving exact current coordinates via offsetX/offsetY.
  const dx = srcCenter.x - tgtCenter.x;
  const dy = srcCenter.y - tgtCenter.y;
  let sourceAnchor: SnapAnchor = "center";
  let targetAnchor: SnapAnchor = "center";
  let targetRx = 0.5;
  let targetRy = 0.5;

  const insideTarget =
    srcCenter.x >= tgtBounds.x &&
    srcCenter.x <= tgtBounds.x + tgtBounds.w &&
    srcCenter.y >= tgtBounds.y &&
    srcCenter.y <= tgtBounds.y + tgtBounds.h;

  if (!insideTarget) {
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx >= 0) {
        sourceAnchor = "left";
        targetAnchor = "right";
        targetRx = 1;
        targetRy = 0.5;
      } else {
        sourceAnchor = "right";
        targetAnchor = "left";
        targetRx = 0;
        targetRy = 0.5;
      }
    } else if (dy >= 0) {
      sourceAnchor = "top";
      targetAnchor = "bottom";
      targetRx = 0.5;
      targetRy = 1;
    } else {
      sourceAnchor = "bottom";
      targetAnchor = "top";
      targetRx = 0.5;
      targetRy = 0;
    }
  }

  const srcPt = getItemAnchorPoint(sourceRef, sourceAnchor, 0.5, 0.5, placements, elements);
  const tgtPt = getItemAnchorPoint(targetRef, targetAnchor, targetRx, targetRy, placements, elements);
  if (!srcPt || !tgtPt) return null;

  return {
    snapInput: {
      sourceKind: sourceRef.kind,
      sourceId: sourceRef.id,
      sourceAnchor,
      targetKind: targetRef.kind,
      targetId: targetRef.id,
      targetAnchor,
      targetRx,
      targetRy,
      offsetX: Math.round(srcPt.x - tgtPt.x),
      offsetY: Math.round(srcPt.y - tgtPt.y),
    },
  };
}
