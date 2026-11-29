import type { ArrowBrushStyle, ArrowStyle } from "../../../shared/schemas";
import { ARROW_STYLE_CATALOG } from "../../../shared/domain/arrowGeometry";
import { isColorDark } from "../../../shared/domain/inkAdaptation";
import { INK_COLORS } from "../../../shared/tokens";

export interface ArrowPopoverProps {
  selectedStyle: ArrowStyle;
  selectedBrush: ArrowBrushStyle;
  inkColor: string;
  onSelectStyle: (style: ArrowStyle) => void;
  onSelectBrush: (brush: ArrowBrushStyle) => void;
  onSelectColor: (color: string) => void;
  onClose: () => void;
}

export function ArrowPopover({
  selectedStyle,
  selectedBrush,
  inkColor,
  onSelectStyle,
  onSelectBrush,
  onSelectColor,
  onClose,
}: ArrowPopoverProps) {
  const wellClass = isColorDark(inkColor) ? "on-light" : "on-dark";
  const previewStrokeWidth = selectedBrush === "marker" ? 3.8 : 2.8;

  return (
    <div
      className="va-decor-popover va-arrow-popover"
      role="dialog"
      aria-label="Hand-Drawn Arrows"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="va-popover-header">
        <span className="va-popover-title">Hand-Drawn Arrows</span>
        <button
          type="button"
          className="va-popover-close"
          aria-label="Close arrow picker"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <div className="va-popover-hint">Pick a style, then drag on the board to draw</div>

      <div className="va-preview-grid" role="group" aria-label="Arrow styles">
        {ARROW_STYLE_CATALOG.map((item) => {
          const active = selectedStyle === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`va-preview-card${active ? " active" : ""}`}
              aria-label={item.label}
              aria-pressed={active}
              data-arrow-style={item.id}
              onClick={() => onSelectStyle(item.id)}
            >
              <div className={`preview-well ${wellClass}`}>
                <svg
                  viewBox="0 0 120 46"
                  width="100%"
                  height="30"
                  aria-hidden="true"
                  className="va-preview-svg"
                >
                  {item.previewGhostPath && (
                    <path
                      d={item.previewGhostPath}
                      fill="none"
                      stroke={inkColor}
                      strokeWidth={1.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={0.55}
                    />
                  )}
                  <path
                    d={item.previewMainPath}
                    fill="none"
                    stroke={inkColor}
                    strokeWidth={previewStrokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={item.previewDashArray}
                  />
                  <path
                    d={item.previewHeadPath}
                    fill="none"
                    stroke={inkColor}
                    strokeWidth={previewStrokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <span className="va-preview-label">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="va-popover-section">
        <div className="va-popover-section-label">Brush</div>
        <div className="va-brush-toggle" role="group" aria-label="Arrow brush">
          <button
            type="button"
            className={`va-brush-btn${selectedBrush === "pen" ? " active" : ""}`}
            aria-pressed={selectedBrush === "pen"}
            onClick={() => onSelectBrush("pen")}
          >
            Fine Pen
          </button>
          <button
            type="button"
            className={`va-brush-btn${selectedBrush === "marker" ? " active" : ""}`}
            aria-pressed={selectedBrush === "marker"}
            onClick={() => onSelectBrush("marker")}
          >
            Marker
          </button>
        </div>
      </div>

      <div className="va-popover-section">
        <div className="va-popover-section-label">Ink Color</div>
        <div className="va-swatch-row" role="group" aria-label="Arrow ink color">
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
