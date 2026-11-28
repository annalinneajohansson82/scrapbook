import type {
  FontId,
  PhotoFrame,
  PlacementWithItem,
  UpdatePlacementInput,
} from "../../../shared/schemas";
import { FONT_LIST } from "../../../shared/tokens";
import { CropAdjuster, DEFAULT_CROP } from "./CropAdjuster";
import { PtStepper } from "./PtStepper";

const FRAME_OPTIONS: ReadonlyArray<{ value: PhotoFrame; label: string }> = [
  { value: "none", label: "Frame: None" },
  { value: "polaroid", label: "Frame: Polaroid" },
  { value: "taped", label: "Frame: Taped" },
  { value: "torn", label: "Frame: Torn" },
];

export interface PlacementFrameControlsProps {
  placement: PlacementWithItem;
  editingCaption: boolean;
  cropOpen: boolean;
  onUpdatePlacement: (id: string, input: UpdatePlacementInput) => void;
  onStartEditCaption: (placementId: string) => void;
  onSetCropOpen: (open: boolean) => void;
}

export function PlacementFrameControls({
  placement,
  editingCaption,
  cropOpen,
  onUpdatePlacement,
  onStartEditCaption,
  onSetCropOpen,
}: PlacementFrameControlsProps) {
  const isImage = placement.libraryItem.type === "image";
  const isPolaroid = isImage && placement.frame === "polaroid";
  const isCropped = placement.crop != null;

  function handleCropClick() {
    if (!placement.crop) {
      onUpdatePlacement(placement.id, { crop: DEFAULT_CROP });
      onSetCropOpen(true);
    } else {
      onSetCropOpen(!cropOpen);
    }
  }

  function handleUncrop() {
    onSetCropOpen(false);
    onUpdatePlacement(placement.id, { crop: null });
  }

  return (
    <div className="va-context-group">
      {isImage && (
        <select
          className="va-context-select"
          aria-label="Photo frame"
          value={placement.frame}
          onChange={(e) =>
            onUpdatePlacement(placement.id, { frame: e.target.value as PhotoFrame })
          }
        >
          {FRAME_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      )}

      {isPolaroid && (
        <>
          <select
            className="va-context-select"
            aria-label="Caption font"
            value={placement.captionFont}
            onChange={(e) =>
              onUpdatePlacement(placement.id, { captionFont: e.target.value as FontId })
            }
          >
            {FONT_LIST.map((font) => (
              <option key={font.id} value={font.id}>
                {font.label}
              </option>
            ))}
          </select>

          <PtStepper
            value={placement.captionSizePt}
            label="Caption size"
            onChange={(captionSizePt) => onUpdatePlacement(placement.id, { captionSizePt })}
          />
        </>
      )}

      {isImage && (
        <>
          <button
            type="button"
            className={`va-pill-btn${isCropped || cropOpen ? " active" : ""}`}
            aria-expanded={cropOpen}
            onClick={handleCropClick}
          >
            Crop
          </button>

          {isCropped && (
            <button type="button" className="va-pill-btn" onClick={handleUncrop}>
              Uncrop
            </button>
          )}
        </>
      )}

      <button
        type="button"
        className={`va-pill-btn${editingCaption ? " active" : ""}`}
        onClick={() => onStartEditCaption(placement.id)}
      >
        Caption
      </button>

      {isImage && cropOpen && placement.crop && (
        <CropAdjuster
          crop={placement.crop}
          onChange={(crop) => onUpdatePlacement(placement.id, { crop })}
          onUncrop={handleUncrop}
          onClose={() => onSetCropOpen(false)}
        />
      )}
    </div>
  );
}
