import type { ReactNode } from "react";
import type { PlacementWithItem } from "../../../shared/schemas";
import type { SelectionItem } from "../../state/useSelection";

export interface ContextBarProps {
  selectedItems: SelectionItem[];
  selectedPlacements: PlacementWithItem[];
  onBringForward: (ids: string[]) => void;
  onSendBackward: (ids: string[]) => void;
  onRemovePlacements: (ids: string[]) => void;
  /** Extension slot for Ticket 04 (frames/crop/caption) and Ticket 05 (Set as BG) */
  renderPlacementControls?: (placement: PlacementWithItem) => ReactNode;
  /** Extension slot for Tickets 06–08 (Note, Section, Arrow, Decor context controls) */
  renderElementControls?: (selectedItems: SelectionItem[]) => ReactNode;
  /** Snap / Unsnap controls shown for any selection */
  snapControls?: ReactNode;
}

export function ContextBar({
  selectedItems,
  selectedPlacements,
  onBringForward,
  onSendBackward,
  onRemovePlacements,
  renderPlacementControls,
  renderElementControls,
  snapControls,
}: ContextBarProps) {
  if (selectedItems.length === 0) return null;

  const onlyPlacements = selectedPlacements.length === selectedItems.length;

  if (!onlyPlacements) {
    const custom = renderElementControls?.(selectedItems);
    if (!custom && !snapControls) return null;
    return (
      <div className="va-pill va-context-bar" role="toolbar" aria-label="Selection actions">
        {snapControls}
        {custom}
      </div>
    );
  }

  const singlePlacement = selectedPlacements.length === 1 ? selectedPlacements[0] : null;
  const placementIds = selectedPlacements.map((p) => p.id);

  return (
    <div className="va-pill va-context-bar" role="toolbar" aria-label="Selection actions">
      {snapControls}

      <span className="va-context-title">
        {singlePlacement
          ? singlePlacement.libraryItem.title
          : `${selectedPlacements.length} selected`}
      </span>

      {singlePlacement && renderPlacementControls && (
        <>
          <span className="va-divider" aria-hidden="true" />
          {renderPlacementControls(singlePlacement)}
        </>
      )}

      <span className="va-divider" aria-hidden="true" />

      <button
        type="button"
        className="va-pill-btn"
        aria-label="Bring forward"
        title="Bring forward"
        onClick={() => onBringForward(placementIds)}
      >
        ↑
      </button>

      <button
        type="button"
        className="va-pill-btn"
        aria-label="Send back"
        title="Send back"
        onClick={() => onSendBackward(placementIds)}
      >
        ↓
      </button>

      <button
        type="button"
        className="va-pill-btn danger"
        onClick={() => onRemovePlacements(placementIds)}
      >
        Remove
      </button>
    </div>
  );
}
