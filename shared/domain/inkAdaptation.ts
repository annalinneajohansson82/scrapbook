import type { PageBackground } from "../schemas";
import { DARK_INK, LIGHT_INK } from "../tokens";

export function isColorDark(hex: string): boolean {
  const cleaned = String(hex || "").replace("#", "");
  if (cleaned.length !== 6) return false;
  const r = Number.parseInt(cleaned.slice(0, 2), 16);
  const g = Number.parseInt(cleaned.slice(2, 4), 16);
  const b = Number.parseInt(cleaned.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return (r * 299 + g * 587 + b * 114) / 1000 < 145;
}

export function isBoardDark(bg: PageBackground | undefined): boolean {
  if (!bg) return false;
  if (bg.mode === "image" && Boolean(bg.imageAssetKey)) return true;
  return isColorDark(bg.color);
}

export function defaultInkForBoard(bg: PageBackground | undefined): string {
  return isBoardDark(bg) ? LIGHT_INK : DARK_INK;
}
