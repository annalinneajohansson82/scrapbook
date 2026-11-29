import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type { DecorKind } from "../../../shared/schemas";
import { DOODLE_CATALOG, LINE_CATALOG, type DecorTab } from "../../../shared/domain/doodlePaths";
import { isColorDark } from "../../../shared/domain/inkAdaptation";
import { INK_COLORS } from "../../../shared/tokens";
import { DecorGraphic } from "../canvas/DecorNode";
import { screenToWorld, type Camera, type Point } from "../../utils/coords";

export interface DecorDragPreview {
  kind: DecorKind;
  color: string;
  clientX: number;
  clientY: number;
}

export interface DoodlesPopoverProps {
  inkColor: string;
  camera: Camera;
  viewportRef: RefObject<HTMLDivElement | null>;
  onSelectColor: (color: string) => void;
  onPlaceDecorAt: (kind: DecorKind, worldPoint: Point) => void;
  onQuickPlaceDecor: (kind: DecorKind) => void;
  onDragPreviewChange: (preview: DecorDragPreview | null) => void;
  onClose: () => void;
}

const DRAG_THRESHOLD_PX = 4;

function isInsideRect(x: number, y: number, rect: DOMRect | undefined): boolean {
  if (!rect || rect.width <= 0 || rect.height <= 0) return false;
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

export function DoodlesPopover({
  inkColor,
  camera,
  viewportRef,
  onSelectColor,
  onPlaceDecorAt,
  onQuickPlaceDecor,
  onDragPreviewChange,
  onClose,
}: DoodlesPopoverProps) {
  const [activeTab, setActiveTab] = useState<DecorTab>("doodles");
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const suppressNextClickRef = useRef(false);

  const wellClass = isColorDark(inkColor) ? "on-light" : "on-dark";
  const items = activeTab === "doodles" ? DOODLE_CATALOG : LINE_CATALOG;

  function handleCardPointerDown(kind: DecorKind, e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    let dragging = false;

    function onMove(ev: PointerEvent) {
      if (!dragging) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD_PX) {
          return;
        }
        dragging = true;
        suppressNextClickRef.current = true;
      }
      onDragPreviewChange({
        kind,
        color: inkColor,
        clientX: ev.clientX,
        clientY: ev.clientY,
      });
    }

    function onUp(ev: PointerEvent) {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);

      onDragPreviewChange(null);

      if (!dragging) return;

      const popoverRect = popoverRef.current?.getBoundingClientRect();
      if (isInsideRect(ev.clientX, ev.clientY, popoverRect)) {
        return;
      }

      const viewportRect = viewportRef.current?.getBoundingClientRect();
      if (!viewportRect) return;
      if (
        viewportRect.width > 0 &&
        viewportRect.height > 0 &&
        !isInsideRect(ev.clientX, ev.clientY, viewportRect)
      ) {
        return;
      }

      const worldPoint = screenToWorld(ev.clientX, ev.clientY, viewportRect, cameraRef.current);
      onPlaceDecorAt(kind, worldPoint);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleCardClick(kind: DecorKind) {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    onQuickPlaceDecor(kind);
  }

  return (
    <div
      ref={popoverRef}
      className="va-decor-popover"
      role="dialog"
      aria-label="Doodles & Lines"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="va-popover-header">
        <span className="va-popover-title">Doodles &amp; Lines</span>
        <button
          type="button"
          className="va-popover-close"
          aria-label="Close doodles picker"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <div className="va-popover-tabs" role="tablist" aria-label="Decor categories">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "doodles"}
          className={`va-popover-tab${activeTab === "doodles" ? " active" : ""}`}
          onClick={() => setActiveTab("doodles")}
        >
          Doodles
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "lines"}
          className={`va-popover-tab${activeTab === "lines" ? " active" : ""}`}
          onClick={() => setActiveTab("lines")}
        >
          Lines &amp; Dividers
        </button>
      </div>

      <div className="va-popover-hint">Drag onto the board or click to place</div>

      <div
        className="va-preview-grid"
        role="tabpanel"
        aria-label={activeTab === "doodles" ? "Doodles" : "Lines & Dividers"}
      >
        {items.map((item) => (
          <button
            key={item.kind}
            type="button"
            className="va-preview-card"
            aria-label={item.label}
            data-decor-kind={item.kind}
            onPointerDown={(e) => handleCardPointerDown(item.kind, e)}
            onClick={() => handleCardClick(item.kind)}
          >
            <div className={`preview-well ${wellClass}`}>
              <DecorGraphic kind={item.kind} color={inkColor} className="va-preview-svg" />
            </div>
            <span className="va-preview-label">{item.label}</span>
          </button>
        ))}
      </div>

      <div className="va-popover-section">
        <div className="va-popover-section-label">Ink Color</div>
        <div className="va-swatch-row" role="group" aria-label="Decor ink color">
          {INK_COLORS.map((color) => {
            const active = inkColor.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={color}
                type="button"
                className={`va-color-swatch${active ? " active" : ""}`}
                aria-label={`Ink color ${color}`}
                aria-pressed={active}
                data-color={color}
                style={{ backgroundColor: color }}
                onClick={() => onSelectColor(color)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
