import { useCallback, useState } from "react";
import {
  DEFAULT_CAMERA,
  clampZoom,
  zoomCameraAtPoint,
  type Camera,
} from "../utils/coords";

export const ZOOM_STEP_IN = 1.15;
export const ZOOM_STEP_OUT = 1 / 1.15;
export const WHEEL_ZOOM_IN = 1.08;
export const WHEEL_ZOOM_OUT = 0.92;

export function useCanvasCamera() {
  const [camera, setCamera] = useState<Camera>(DEFAULT_CAMERA);

  const zoomAtPoint = useCallback(
    (
      factor: number,
      clientX: number,
      clientY: number,
      viewportRect: Pick<DOMRect, "left" | "top">,
    ) => {
      setCamera((prev) =>
        zoomCameraAtPoint(prev, prev.zoom * factor, clientX, clientY, viewportRect),
      );
    },
    [],
  );

  const zoomIn = useCallback((viewportRect?: Pick<DOMRect, "left" | "top" | "width" | "height">) => {
    setCamera((prev) => {
      const nextZoom = clampZoom(prev.zoom * ZOOM_STEP_IN);
      if (!viewportRect || viewportRect.width <= 0 || viewportRect.height <= 0) {
        return { ...prev, zoom: nextZoom };
      }
      return zoomCameraAtPoint(
        prev,
        nextZoom,
        viewportRect.left + viewportRect.width / 2,
        viewportRect.top + viewportRect.height / 2,
        viewportRect,
      );
    });
  }, []);

  const zoomOut = useCallback(
    (viewportRect?: Pick<DOMRect, "left" | "top" | "width" | "height">) => {
      setCamera((prev) => {
        const nextZoom = clampZoom(prev.zoom * ZOOM_STEP_OUT);
        if (!viewportRect || viewportRect.width <= 0 || viewportRect.height <= 0) {
          return { ...prev, zoom: nextZoom };
        }
        return zoomCameraAtPoint(
          prev,
          nextZoom,
          viewportRect.left + viewportRect.width / 2,
          viewportRect.top + viewportRect.height / 2,
          viewportRect,
        );
      });
    },
    [],
  );

  const resetCamera = useCallback(() => {
    setCamera(DEFAULT_CAMERA);
  }, []);

  const panBy = useCallback((dx: number, dy: number) => {
    setCamera((prev) => ({
      ...prev,
      x: prev.x + dx,
      y: prev.y + dy,
    }));
  }, []);

  return {
    camera,
    setCamera,
    zoomIn,
    zoomOut,
    resetCamera,
    zoomAtPoint,
    panBy,
  };
}
