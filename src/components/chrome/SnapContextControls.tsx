import { getItemLabel, getSnapsForItem, itemKey } from "../../../shared/domain/snapGeometry";
import type { BoardElement, BoardSnap, PlacementWithItem } from "../../../shared/schemas";
import type { SelectionItem } from "../../state/useSelection";

export interface SnapContextControlsProps {
  selectedItems: SelectionItem[];
  snaps: BoardSnap[];
  placements: PlacementWithItem[];
  elements: BoardElement[];
  snapPickActive: boolean;
  onStartSnapPick: () => void;
  onCancelSnapPick: () => void;
  onSnapSelected: () => void;
  onUnsnapSelected: () => void;
}

export function SnapContextControls({
  selectedItems,
  snaps,
  placements,
  elements,
  snapPickActive,
  onStartSnapPick,
  onCancelSnapPick,
  onSnapSelected,
  onUnsnapSelected,
}: SnapContextControlsProps) {
  if (selectedItems.length === 0) return null;

  const relatedSnapIds = new Set<string>();
  const partnerLabels: string[] = [];

  for (const item of selectedItems) {
    const itemSnaps = getSnapsForItem(item, snaps);
    for (const s of itemSnaps) {
      if (relatedSnapIds.has(s.id)) continue;
      relatedSnapIds.add(s.id);
      if (selectedItems.length === 1) {
        const otherRef =
          s.sourceKind === item.kind && s.sourceId === item.id
            ? { kind: s.targetKind, id: s.targetId }
            : { kind: s.sourceKind, id: s.sourceId };
        partnerLabels.push(getItemLabel(otherRef, placements, elements));
      }
    }
  }

  const snapCount = relatedSnapIds.size;

  if (selectedItems.length === 1) {
    const totalBoardItems = placements.length + elements.length;
    const canSnapToAnother = totalBoardItems > 1;

    return (
      <>
        {snapPickActive ? (
          <button
            type="button"
            className="va-pill-btn primary"
            onClick={onCancelSnapPick}
            title="Cancel snap target selection"
          >
            Cancel snap
          </button>
        ) : (
          <button
            type="button"
            className="va-pill-btn primary"
            disabled={!canSnapToAnother}
            onClick={onStartSnapPick}
            title="Click another item on the board to snap together"
          >
            ⛓ Snap to…
          </button>
        )}

        {snapCount > 0 && (
          <button
            type="button"
            className="va-pill-btn snap-active-btn"
            onClick={onUnsnapSelected}
            title={
              partnerLabels.length > 0
                ? `Snapped to ${partnerLabels.join(", ")} — click to unsnap`
                : "Unsnap item"
            }
          >
            Unsnap{snapCount > 1 ? ` (${snapCount})` : ""}
          </button>
        )}
        <span className="va-divider" aria-hidden="true" />
      </>
    );
  }

  // Multi-selection (2+ items): allow snapping them together or unsnapping
  const selectedKeySet = new Set(selectedItems.map((item) => itemKey(item)));
  const internalSnapCount = snaps.filter(
    (s) =>
      selectedKeySet.has(itemKey({ kind: s.sourceKind, id: s.sourceId })) &&
      selectedKeySet.has(itemKey({ kind: s.targetKind, id: s.targetId })),
  ).length;

  return (
    <>
      <button
        type="button"
        className="va-pill-btn primary"
        onClick={onSnapSelected}
        title="Snap selected items together"
      >
        ⛓ Snap
      </button>

      {(snapCount > 0 || internalSnapCount > 0) && (
        <button
          type="button"
          className="va-pill-btn snap-active-btn"
          onClick={onUnsnapSelected}
          title="Unsnap selected items"
        >
          Unsnap
        </button>
      )}
      <span className="va-divider" aria-hidden="true" />
    </>
  );
}
