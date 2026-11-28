import type { Crop } from "../../../shared/schemas";

export const DEFAULT_CROP: Crop = { x: 0, y: 0, scale: 1.38 };

export interface CropAdjusterProps {
  crop: Crop;
  onChange: (nextCrop: Crop) => void;
  onUncrop: () => void;
  onClose: () => void;
}

export function CropAdjuster({ crop, onChange, onUncrop, onClose }: CropAdjusterProps) {
  return (
    <div
      className="va-crop-popover"
      role="dialog"
      aria-label="Adjust crop"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="va-crop-header">
        <span>Non-Destructive Crop</span>
        <button
          type="button"
          className="va-pill-btn"
          aria-label="Close crop adjuster"
          onClick={onClose}
        >
          Done
        </button>
      </div>

      <label className="va-crop-row">
        <span className="va-crop-row-label">
          <span>Zoom</span>
          <span>{crop.scale.toFixed(2)}×</span>
        </span>
        <input
          type="range"
          className="va-crop-slider"
          aria-label="Zoom"
          min={1}
          max={3}
          step={0.02}
          value={crop.scale}
          onChange={(e) =>
            onChange({
              ...crop,
              scale: Number(e.target.value),
            })
          }
        />
      </label>

      <label className="va-crop-row">
        <span className="va-crop-row-label">
          <span>Pan X</span>
          <span>{Math.round(crop.x)}%</span>
        </span>
        <input
          type="range"
          className="va-crop-slider"
          aria-label="Pan X"
          min={-40}
          max={40}
          step={1}
          value={crop.x}
          onChange={(e) =>
            onChange({
              ...crop,
              x: Number(e.target.value),
            })
          }
        />
      </label>

      <label className="va-crop-row">
        <span className="va-crop-row-label">
          <span>Pan Y</span>
          <span>{Math.round(crop.y)}%</span>
        </span>
        <input
          type="range"
          className="va-crop-slider"
          aria-label="Pan Y"
          min={-40}
          max={40}
          step={1}
          value={crop.y}
          onChange={(e) =>
            onChange({
              ...crop,
              y: Number(e.target.value),
            })
          }
        />
      </label>

      <div className="va-crop-actions">
        <button type="button" className="va-pill-btn" onClick={() => onChange(DEFAULT_CROP)}>
          Center
        </button>
        <button type="button" className="va-pill-btn danger" onClick={onUncrop}>
          Reset / Uncrop
        </button>
      </div>
    </div>
  );
}
