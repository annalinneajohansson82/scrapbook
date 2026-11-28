import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { LibraryItem } from "../../shared/schemas";
import { screenToWorld, type Camera, type Point } from "../utils/coords";

export interface ActiveDragState {
  item: LibraryItem;
  clientX: number;
  clientY: number;
}

export interface UsePointerDragOptions {
  viewportRef: RefObject<HTMLDivElement | null>;
  drawerRef: RefObject<HTMLElement | null>;
  camera: Camera;
  onDropLibraryItem: (item: LibraryItem, worldPoint: Point) => void | Promise<void>;
}

function isInsideRect(x: number, y: number, rect: DOMRect | undefined): boolean {
  if (!rect || rect.width <= 0 || rect.height <= 0) return false;
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

const DRAG_THRESHOLD_PX = 4;

export function usePointerDragToCanvas({
  viewportRef,
  drawerRef,
  camera,
  onDropLibraryItem,
}: UsePointerDragOptions) {
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const onDropRef = useRef(onDropLibraryItem);
  onDropRef.current = onDropLibraryItem;

  const startLibraryItemDrag = useCallback(
    (item: LibraryItem, e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("button, a, input, textarea, select")
      ) {
        return;
      }

      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;

      function onMove(ev: PointerEvent) {
        if (!dragging) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD_PX) {
            return;
          }
          dragging = true;
        }
        setDragState({
          item,
          clientX: ev.clientX,
          clientY: ev.clientY,
        });
      }

      function onUp(ev: PointerEvent) {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);

        setDragState(null);

        if (!dragging) return;

        const drawerRect = drawerRef.current?.getBoundingClientRect();
        if (isInsideRect(ev.clientX, ev.clientY, drawerRect)) {
          return;
        }

        const viewportRect = viewportRef.current?.getBoundingClientRect();
        if (!viewportRect) return;

        // If viewport has real layout bounds, ensure drop landed inside viewport
        if (
          viewportRect.width > 0 &&
          viewportRect.height > 0 &&
          !isInsideRect(ev.clientX, ev.clientY, viewportRect)
        ) {
          return;
        }

        const worldPoint = screenToWorld(ev.clientX, ev.clientY, viewportRect, cameraRef.current);
        void onDropRef.current(item, worldPoint);
      }

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [drawerRef, viewportRef],
  );

  return {
    dragState,
    startLibraryItemDrag,
  };
}
