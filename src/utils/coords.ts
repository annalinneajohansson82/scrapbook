import type { LibraryItemType } from "../../shared/schemas";
import { ZOOM_MAX, ZOOM_MIN } from "../../shared/tokens";

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const DEFAULT_CAMERA: Camera = { x: 0, y: 0, zoom: 1 };

export function clampZoom(zoom: number): number {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Number(zoom.toFixed(4))));
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  viewportRect: Pick<DOMRect, "left" | "top">,
  camera: Camera,
): Point {
  return {
    x: (clientX - viewportRect.left - camera.x) / camera.zoom,
    y: (clientY - viewportRect.top - camera.y) / camera.zoom,
  };
}

export function worldToScreen(
  worldX: number,
  worldY: number,
  viewportRect: Pick<DOMRect, "left" | "top">,
  camera: Camera,
): Point {
  return {
    x: viewportRect.left + camera.x + worldX * camera.zoom,
    y: viewportRect.top + camera.y + worldY * camera.zoom,
  };
}

export function zoomCameraAtPoint(
  camera: Camera,
  nextZoomRaw: number,
  clientX: number,
  clientY: number,
  viewportRect: Pick<DOMRect, "left" | "top">,
): Camera {
  const nextZoom = clampZoom(nextZoomRaw);
  const localX = clientX - viewportRect.left;
  const localY = clientY - viewportRect.top;
  const worldX = (localX - camera.x) / camera.zoom;
  const worldY = (localY - camera.y) / camera.zoom;

  return {
    x: localX - worldX * nextZoom,
    y: localY - worldY * nextZoom,
    zoom: nextZoom,
  };
}

export function getViewportCenterWorld(
  viewportRect: Pick<DOMRect, "left" | "top" | "width" | "height">,
  camera: Camera,
  rightInsetPx = 0,
): Point {
  const width = viewportRect.width > 0 ? viewportRect.width : 1200;
  const height = viewportRect.height > 0 ? viewportRect.height : 800;
  const usableWidth = Math.max(200, width - rightInsetPx);
  const centerClientX = viewportRect.left + usableWidth / 2;
  const centerClientY = viewportRect.top + height / 2;
  return screenToWorld(centerClientX, centerClientY, viewportRect, camera);
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return !(
    a.x + a.w < b.x ||
    b.x + b.w < a.x ||
    a.y + a.h < b.y ||
    b.y + b.h < a.y
  );
}

export function computeDefaultCardSize(item: {
  type: LibraryItemType;
  width?: number | null;
  height?: number | null;
}): { w: number; h: number } {
  if (item.type === "note") return { w: 240, h: 180 };
  if (item.type === "bookmark") return { w: 260, h: 200 };
  if (item.type === "video") return { w: 280, h: 190 };
  if (item.width && item.height && item.width > 0 && item.height > 0) {
    const targetW = 240;
    const scaledH = Math.round((targetW * item.height) / item.width);
    return { w: targetW, h: Math.max(120, Math.min(360, scaledH)) };
  }
  return { w: 240, h: 240 };
}

export function computePastedNoteSize(
  text: string,
  fontSizePt = 18,
): { w: number; h: number } {
  const MIN_W = 220;
  const MAX_W = 440;
  const MIN_H = 130;
  const MAX_H = 520;

  const trimmed = text.trim();
  if (!trimmed) return { w: MIN_W, h: MIN_H };

  const lines = trimmed.split(/\r?\n/);
  const longestLine = lines.reduce((max, line) => Math.max(max, line.length), 0);

  const fontPx = fontSizePt * (96 / 72);
  const lineHeight = fontPx * 1.28;
  const avgCharW = fontPx * 0.48;

  let w: number;
  if (trimmed.length <= 80 && longestLine <= 40) {
    w = Math.max(MIN_W, Math.min(260, Math.ceil(longestLine * avgCharW + 44)));
  } else if (trimmed.length <= 220) {
    w = 320;
  } else {
    w = Math.min(MAX_W, Math.max(360, Math.ceil(Math.min(longestLine, 60) * avgCharW + 44)));
  }

  const charsPerLine = Math.max(16, Math.floor((w - 36) / avgCharW));
  let totalLines = 0;
  for (const line of lines) {
    totalLines += Math.max(1, Math.ceil(line.length / charsPerLine));
  }

  const h = Math.max(MIN_H, Math.min(MAX_H, Math.ceil(totalLines * lineHeight + 40)));
  return { w, h };
}
