import type { BoardElement, PageBackground } from "../schemas";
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

export function isDefaultInkColor(color: string): boolean {
  const lower = String(color || "").toLowerCase();
  return lower === DARK_INK.toLowerCase() || lower === LIGHT_INK.toLowerCase();
}

export function swapDefaultInk(color: string, fromInk: string, toInk: string): string {
  return String(color || "").toLowerCase() === fromInk.toLowerCase() ? toInk : color;
}

export function adaptInkColorForBg(
  color: string,
  prevBg: PageBackground | undefined,
  nextBg: PageBackground | undefined,
): string {
  const wasDark = isBoardDark(prevBg);
  const nowDark = isBoardDark(nextBg);
  if (wasDark === nowDark) return color;
  const fromInk = wasDark ? LIGHT_INK : DARK_INK;
  const toInk = nowDark ? LIGHT_INK : DARK_INK;
  return swapDefaultInk(color, fromInk, toInk);
}

export function syncDefaultInkToBoard(
  inkColor: string,
  bg: PageBackground | undefined,
): string {
  if (!isDefaultInkColor(inkColor)) return inkColor;
  return defaultInkForBoard(bg);
}

export function adaptElementForBg(
  element: BoardElement,
  prevBg: PageBackground | undefined,
  nextBg: PageBackground | undefined,
): { element: BoardElement; changed: boolean } {
  const wasDark = isBoardDark(prevBg);
  const nowDark = isBoardDark(nextBg);
  if (wasDark === nowDark) {
    return { element, changed: false };
  }

  const fromInk = wasDark ? LIGHT_INK : DARK_INK;
  const toInk = nowDark ? LIGHT_INK : DARK_INK;

  switch (element.kind) {
    case "decor": {
      const nextColor = swapDefaultInk(element.payload.color, fromInk, toInk);
      if (nextColor === element.payload.color) return { element, changed: false };
      return {
        element: { ...element, payload: { ...element.payload, color: nextColor } },
        changed: true,
      };
    }
    case "arrow": {
      const nextColor = swapDefaultInk(element.payload.color, fromInk, toInk);
      if (nextColor === element.payload.color) return { element, changed: false };
      return {
        element: { ...element, payload: { ...element.payload, color: nextColor } },
        changed: true,
      };
    }
    case "stroke": {
      const nextColor = swapDefaultInk(element.payload.color, fromInk, toInk);
      if (nextColor === element.payload.color) return { element, changed: false };
      return {
        element: { ...element, payload: { ...element.payload, color: nextColor } },
        changed: true,
      };
    }
    case "section": {
      const nextBorderColor = swapDefaultInk(element.payload.borderColor, fromInk, toInk);
      const nextLabelColor = swapDefaultInk(element.payload.labelColor, fromInk, toInk);
      if (
        nextBorderColor === element.payload.borderColor &&
        nextLabelColor === element.payload.labelColor
      ) {
        return { element, changed: false };
      }
      return {
        element: {
          ...element,
          payload: {
            ...element.payload,
            borderColor: nextBorderColor,
            labelColor: nextLabelColor,
          },
        },
        changed: true,
      };
    }
    case "note": {
      if (element.payload.bgColor.toLowerCase() !== "transparent") {
        return { element, changed: false };
      }
      const nextTextColor = swapDefaultInk(element.payload.textColor, fromInk, toInk);
      if (nextTextColor === element.payload.textColor) return { element, changed: false };
      return {
        element: {
          ...element,
          payload: {
            ...element.payload,
            textColor: nextTextColor,
          },
        },
        changed: true,
      };
    }
  }
}

export function adaptBoardElementsForBg(
  elements: BoardElement[],
  prevBg: PageBackground | undefined,
  nextBg: PageBackground | undefined,
): { elements: BoardElement[]; changedElements: BoardElement[] } {
  const wasDark = isBoardDark(prevBg);
  const nowDark = isBoardDark(nextBg);
  if (wasDark === nowDark) {
    return { elements, changedElements: [] };
  }

  const nextElements: BoardElement[] = [];
  const changedElements: BoardElement[] = [];

  for (const el of elements) {
    const { element, changed } = adaptElementForBg(el, prevBg, nextBg);
    nextElements.push(element);
    if (changed) {
      changedElements.push(element);
    }
  }

  return { elements: nextElements, changedElements };
}
