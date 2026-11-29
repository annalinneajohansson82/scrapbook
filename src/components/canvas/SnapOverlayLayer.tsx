import { SVG_WORLD_OFFSET, SVG_WORLD_SIZE } from "../../../shared/domain/arrowGeometry";
import {
  getItemAnchorPoint,
  getItemLabel,
  isArrowEndpointSnap,
  itemKey,
  type ItemBounds,
  type WorldPoint,
} from "../../../shared/domain/snapGeometry";
import type {
  BoardElement,
  BoardItemKind,
  BoardSnap,
  PlacementWithItem,
  SnapAnchor,
} from "../../../shared/schemas";
import type { SelectionItem } from "../../state/useSelection";

export interface ActiveSnapPreview {
  targetKind: BoardItemKind;
  targetId: string;
  targetAnchor: SnapAnchor;
  targetLabel: string;
  point: WorldPoint;
  targetBounds: ItemBounds;
}

export interface SnapOverlayLayerProps {
  preview: ActiveSnapPreview | null;
  snaps: BoardSnap[];
  selectedItems: SelectionItem[];
  placements: PlacementWithItem[];
  elements: BoardElement[];
  onUnsnap: (snapId: string) => void;
}

export function SnapOverlayLayer({
  preview,
  snaps,
  selectedItems,
  placements,
  elements,
  onUnsnap,
}: SnapOverlayLayerProps) {
  const selectedKeySet = new Set(selectedItems.map((item) => itemKey(item)));

  // Collect snaps connected to any selected item
  const activeSnaps =
    selectedKeySet.size === 0
      ? []
      : snaps.filter(
          (s) =>
            selectedKeySet.has(itemKey({ kind: s.sourceKind, id: s.sourceId })) ||
            selectedKeySet.has(itemKey({ kind: s.targetKind, id: s.targetId })),
        );

  const badgeEntries = activeSnaps
    .map((snap) => {
      const sourceRef = { kind: snap.sourceKind, id: snap.sourceId };
      const targetRef = { kind: snap.targetKind, id: snap.targetId };
      const targetPt = getItemAnchorPoint(
        targetRef,
        snap.targetAnchor,
        snap.targetRx,
        snap.targetRy,
        placements,
        elements,
      );
      const sourcePt = getItemAnchorPoint(
        sourceRef,
        snap.sourceAnchor,
        0.5,
        0.5,
        placements,
        elements,
      );
      if (!targetPt) return null;

      const sourceSelected = selectedKeySet.has(itemKey(sourceRef));
      const otherRef = sourceSelected ? targetRef : sourceRef;
      const otherLabel = getItemLabel(otherRef, placements, elements);
      const pinPt = sourcePt && !isArrowEndpointSnap(snap)
        ? { x: (sourcePt.x + targetPt.x) / 2, y: (sourcePt.y + targetPt.y) / 2 }
        : targetPt;

      const showTether =
        Boolean(sourcePt) &&
        !isArrowEndpointSnap(snap) &&
        Math.hypot((sourcePt?.x ?? 0) - targetPt.x, (sourcePt?.y ?? 0) - targetPt.y) > 4;

      return {
        snap,
        targetPt,
        sourcePt,
        pinPt,
        otherLabel,
        showTether,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (!preview && badgeEntries.length === 0) {
    return null;
  }

  return (
    <div className="snap-overlay-layer" data-testid="snap-overlay-layer">
      {badgeEntries.some((e) => e.showTether) && (
        <svg
          className="canvas-svg-layer snap-tether-svg"
          width={SVG_WORLD_SIZE}
          height={SVG_WORLD_SIZE}
          viewBox={`0 0 ${SVG_WORLD_SIZE} ${SVG_WORLD_SIZE}`}
          style={{
            left: `${-SVG_WORLD_OFFSET}px`,
            top: `${-SVG_WORLD_OFFSET}px`,
          }}
        >
          {badgeEntries.map(
            (entry) =>
              entry.showTether &&
              entry.sourcePt && (
                <line
                  key={`tether-${entry.snap.id}`}
                  x1={entry.sourcePt.x + SVG_WORLD_OFFSET}
                  y1={entry.sourcePt.y + SVG_WORLD_OFFSET}
                  x2={entry.targetPt.x + SVG_WORLD_OFFSET}
                  y2={entry.targetPt.y + SVG_WORLD_OFFSET}
                  stroke="#10b981"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  opacity={0.75}
                />
              ),
          )}
        </svg>
      )}

      {preview && (
        <>
          <div
            className="snap-target-highlight"
            data-testid="snap-target-highlight"
            data-target-kind={preview.targetKind}
            data-target-id={preview.targetId}
            style={{
              left: `${preview.targetBounds.x}px`,
              top: `${preview.targetBounds.y}px`,
              width: `${Math.max(8, preview.targetBounds.w)}px`,
              height: `${Math.max(8, preview.targetBounds.h)}px`,
              transform: preview.targetBounds.rotation
                ? `rotate(${preview.targetBounds.rotation}deg)`
                : undefined,
            }}
          />
          <div
            className="snap-anchor-dot"
            data-testid="snap-anchor-dot"
            style={{
              left: `${preview.point.x}px`,
              top: `${preview.point.y}px`,
            }}
          />
          <div
            className="snap-preview-pill"
            data-testid="snap-preview-label"
            style={{
              left: `${preview.point.x}px`,
              top: `${preview.point.y - 22}px`,
            }}
          >
            Snap to {preview.targetLabel}
          </div>
        </>
      )}

      {badgeEntries.map(({ snap, pinPt, otherLabel }) => (
        <button
          key={snap.id}
          type="button"
          className="snap-pin-btn"
          data-testid={`snap-pin-${snap.id}`}
          data-snap-id={snap.id}
          aria-label={`Unsnap from ${otherLabel}`}
          title={`Snapped to ${otherLabel} — click to unsnap`}
          style={{
            left: `${Math.round(pinPt.x)}px`,
            top: `${Math.round(pinPt.y)}px`,
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onUnsnap(snap.id);
          }}
        >
          ⛓
        </button>
      ))}
    </div>
  );
}
