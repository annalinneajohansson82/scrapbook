import type { BrushStyle } from "../../../shared/schemas";
import { STROKE_BRUSH_PRESETS } from "../../../shared/domain/arrowGeometry";
import { INK_COLORS } from "../../../shared/tokens";

export interface PenPopoverProps {
  selectedBrush: BrushStyle;
  inkColor: string;
  onSelectBrush: (brush: BrushStyle) => void;
  onSelectColor: (color: string) => void;
  onClose: () => void;
}

const BRUSH_ORDER: readonly BrushStyle[] = ["pen", "marker", "highlighter"];

export function PenPopover({
  selectedBrush,
  inkColor,
  onSelectBrush,
  onSelectColor,
  onClose,
}: PenPopoverProps) {
  return (
    <div
      className="va-ink-pill"
      role="dialog"
      aria-label="Freehand Sketch"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="va-popover-header">
        <span className="va-popover-title">Freehand Sketch</span>
        <button
          type="button"
          className="va-popover-close"
          aria-label="Close pen controls"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <div className="va-popover-section">
        <div className="va-popover-section-label">Brush</div>
        <div className="va-brush-toggle" role="group" aria-label="Sketch brush">
          {BRUSH_ORDER.map((brushId) => {
            const preset = STROKE_BRUSH_PRESETS[brushId];
            const active = selectedBrush === brushId;
            return (
              <button
                key={brushId}
                type="button"
                className={`va-brush-btn${active ? " active" : ""}`}
                aria-pressed={active}
                onClick={() => onSelectBrush(brushId)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="va-popover-section">
        <div className="va-popover-section-label">Ink Color</div>
        <div className="va-swatch-row" role="group" aria-label="Pen ink color">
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
