import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  ITEM_SNAP_THRESHOLD,
  POINT_SNAP_THRESHOLD,
  applyBoardPatches,
  buildManualSnap,
  computeMoveUpdates,
  computeTransformFollowUpdates,
  findItemSnapCandidate,
  findPointSnapCandidate,
  getItemBounds,
  getItemLabel,
  getRigidSnapCluster,
  getSnapsForItem,
  isArrowEndpointSnap,
  itemKey,
  sameItem,
  type BoardItemRef,
  type BoardTransformPatches,
  type ItemSnapCandidate,
  type PointSnapCandidate,
  type WorldPoint,
} from "../../shared/domain/snapGeometry";
import type {
  BoardElement,
  BoardItemKind,
  BoardSnap,
  CreateBoardSnapInput,
  PlacementWithItem,
  UpdateBoardElementInput,
  UpdatePlacementInput,
} from "../../shared/schemas";
import type { ArrowBoardElement, ArrowSnapInfo } from "../components/canvas/ArrowLayer";
import type { DecorBoardElement } from "../components/canvas/DecorNode";
import type { NoteBoardElement } from "../components/canvas/NoteNode";
import {
  MIN_SECTION_HEIGHT,
  MIN_SECTION_WIDTH,
  type SectionBoardElement,
} from "../components/canvas/SectionNode";
import type { ActiveSnapPreview } from "../components/canvas/SnapOverlayLayer";
import type { CanvasTool } from "../components/chrome/LeftToolbar";
import type { Camera } from "../utils/coords";
import type { SelectionEntityKind, SelectionItem } from "./useSelection";

const MIN_PLACEMENT_SIZE = 48;
const MIN_NOTE_WIDTH = 80;
const MIN_NOTE_HEIGHT = 48;
const MIN_DECOR_SIZE = 24;

export interface UseBoardSnappingOptions {
  placements: PlacementWithItem[];
  elements: BoardElement[];
  snaps: BoardSnap[];
  camera: Camera;
  activeTool: CanvasTool;
  viewportRef: RefObject<HTMLDivElement | null>;
  selectedItems: SelectionItem[];
  isSelected: (kind: SelectionEntityKind, id: string) => boolean;
  selectOnly: (kind: SelectionEntityKind, id: string) => void;
  toggleSelect: (kind: SelectionEntityKind, id: string) => void;
  patchBoardItemsLocal: (
    placementPatches: Array<{ id: string; patch: Partial<PlacementWithItem> }>,
    elementPatches: Array<{ id: string; patch: { z?: number; payload?: Record<string, unknown> } }>,
  ) => void;
  commitBoardItemsBatch: (
    placementUpdates: Array<{ id: string; input: UpdatePlacementInput }>,
    elementUpdates: Array<{ id: string; input: UpdateBoardElementInput }>,
  ) => Promise<void>;
  createSnap: (input: CreateBoardSnapInput) => Promise<BoardSnap | null>;
  deleteSnap: (id: string) => Promise<void>;
  deleteSnapsByIds: (ids: string[]) => Promise<void>;
  deleteSnapsForItem: (kind: BoardItemKind, itemId: string) => Promise<void>;
  showToast: (message: string) => void;
}

function toLocalPatches(patches: BoardTransformPatches) {
  return {
    placementPatches: patches.placementPatches,
    elementPatches: patches.elementPatches.map((e) => ({ id: e.id, patch: { payload: e.patch } })),
  };
}

function toCommitUpdates(patches: BoardTransformPatches) {
  return {
    placementUpdates: patches.placementPatches.map((p) => ({
      id: p.id,
      input: p.patch as UpdatePlacementInput,
    })),
    elementUpdates: patches.elementPatches.map((e) => ({
      id: e.id,
      input: { payload: e.patch } as UpdateBoardElementInput,
    })),
  };
}

export function useBoardSnapping({
  placements,
  elements,
  snaps,
  camera,
  activeTool,
  viewportRef,
  selectedItems,
  isSelected,
  selectOnly,
  toggleSelect,
  patchBoardItemsLocal,
  commitBoardItemsBatch,
  createSnap,
  deleteSnap,
  deleteSnapsByIds,
  deleteSnapsForItem,
  showToast,
}: UseBoardSnappingOptions) {
  const [snapPreview, setSnapPreview] = useState<ActiveSnapPreview | null>(null);
  const [snapPickSource, setSnapPickSource] = useState<BoardItemRef | null>(null);

  const placementsRef = useRef(placements);
  placementsRef.current = placements;
  const elementsRef = useRef(elements);
  elementsRef.current = elements;
  const snapsRef = useRef(snaps);
  snapsRef.current = snaps;
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const selectedItemsRef = useRef(selectedItems);
  selectedItemsRef.current = selectedItems;
  const snapPickSourceRef = useRef(snapPickSource);
  snapPickSourceRef.current = snapPickSource;
  const spacePressedRef = useRef(false);

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.code === "Space" && !isEditableTarget(e.target)) {
        spacePressedRef.current = true;
      }
      if (e.key === "Escape" && snapPickSourceRef.current) {
        setSnapPickSource(null);
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.code === "Space") {
        spacePressedRef.current = false;
      }
    }

    function onBlur() {
      spacePressedRef.current = false;
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // Cancel pick mode if selection changes away from the pick source
  useEffect(() => {
    if (!snapPickSource) return;
    const stillSelected =
      selectedItems.length === 1 && sameItem(selectedItems[0], snapPickSource);
    if (!stillSelected) {
      setSnapPickSource(null);
    }
  }, [selectedItems, snapPickSource]);

  const getViewportRect = useCallback((): DOMRect => {
    return (
      viewportRef.current?.getBoundingClientRect() ??
      ({
        left: 0,
        top: 0,
        width: 1200,
        height: 800,
        right: 1200,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON() {},
      } as DOMRect)
    );
  }, [viewportRef]);

  const getSnapCount = useCallback(
    (kind: BoardItemKind, id: string): number => {
      return getSnapsForItem({ kind, id }, snaps).length;
    },
    [snaps],
  );

  const getArrowSnapInfo = useCallback(
    (id: string): ArrowSnapInfo => {
      const related = getSnapsForItem({ kind: "arrow", id }, snaps);
      const startSnap = related.find(
        (s) => s.sourceKind === "arrow" && s.sourceId === id && s.sourceAnchor === "start",
      );
      const endSnap = related.find(
        (s) => s.sourceKind === "arrow" && s.sourceId === id && s.sourceAnchor === "end",
      );
      return {
        snapCount: related.length,
        startTarget: startSnap ? `${startSnap.targetKind}:${startSnap.targetId}` : undefined,
        endTarget: endSnap ? `${endSnap.targetKind}:${endSnap.targetId}` : undefined,
      };
    },
    [snaps],
  );

  const snapTwoItems = useCallback(
    async (sourceRef: BoardItemRef, targetRef: BoardItemRef) => {
      const manual = buildManualSnap(
        sourceRef,
        targetRef,
        placementsRef.current,
        elementsRef.current,
        snapsRef.current,
      );
      if (!manual) return;

      if (manual.arrowEndpointPatch) {
        const { id, patch } = manual.arrowEndpointPatch;
        const basePatches: BoardTransformPatches = {
          placementPatches: [],
          elementPatches: [{ id, patch: patch as Record<string, unknown> }],
        };
        const updated = applyBoardPatches(
          placementsRef.current,
          elementsRef.current,
          basePatches,
        );
        const follow = computeTransformFollowUpdates(
          { kind: "arrow", id },
          updated.placements,
          updated.elements,
          snapsRef.current,
        );
        const merged: BoardTransformPatches = {
          placementPatches: [...basePatches.placementPatches, ...follow.placementPatches],
          elementPatches: [...basePatches.elementPatches, ...follow.elementPatches],
        };
        const { placementUpdates, elementUpdates } = toCommitUpdates(merged);
        await commitBoardItemsBatch(placementUpdates, elementUpdates);
      }

      const created = await createSnap(manual.snapInput);
      if (created) {
        const srcLabel = getItemLabel(sourceRef, placementsRef.current, elementsRef.current);
        const tgtLabel = getItemLabel(targetRef, placementsRef.current, elementsRef.current);
        showToast(`Snapped ${srcLabel} to ${tgtLabel}`);
      }
    },
    [commitBoardItemsBatch, createSnap, showToast],
  );

  const handleSnapSelected = useCallback(async () => {
    const items = selectedItemsRef.current;
    if (items.length < 2) return;

    // Choose a sensible primary host: prefer sections, then placements, then notes, then non-arrows
    const rank = (kind: BoardItemKind): number => {
      if (kind === "section") return 0;
      if (kind === "placement") return 1;
      if (kind === "note") return 2;
      if (kind === "decor") return 3;
      if (kind === "stroke") return 4;
      return 5; // arrow prefers to be the connector source!
    };

    const sorted = [...items].sort((a, b) => rank(a.kind) - rank(b.kind));
    const target = sorted[0];
    const sources = sorted.slice(1);

    for (const src of sources) {
      await snapTwoItems(src, target);
    }
  }, [snapTwoItems]);

  const handleUnsnapSelected = useCallback(async () => {
    const items = selectedItemsRef.current;
    if (items.length === 0) return;

    if (items.length === 1) {
      await deleteSnapsForItem(items[0].kind, items[0].id);
      showToast("Unsnapped");
      return;
    }

    const keySet = new Set(items.map((i) => itemKey(i)));
    const internalIds = snapsRef.current
      .filter(
        (s) =>
          keySet.has(itemKey({ kind: s.sourceKind, id: s.sourceId })) &&
          keySet.has(itemKey({ kind: s.targetKind, id: s.targetId })),
      )
      .map((s) => s.id);

    if (internalIds.length > 0) {
      await deleteSnapsByIds(internalIds);
    } else {
      const allIds = snapsRef.current
        .filter(
          (s) =>
            keySet.has(itemKey({ kind: s.sourceKind, id: s.sourceId })) ||
            keySet.has(itemKey({ kind: s.targetKind, id: s.targetId })),
        )
        .map((s) => s.id);
      await deleteSnapsByIds(allIds);
    }
    showToast("Unsnapped");
  }, [deleteSnapsByIds, deleteSnapsForItem, showToast]);

  const handleUnsnapSingle = useCallback(
    async (snapId: string) => {
      await deleteSnap(snapId);
      showToast("Unsnapped");
    },
    [deleteSnap, showToast],
  );

  const findPointSnap = useCallback(
    (
      worldPoint: WorldPoint,
      excludeKeys: ReadonlySet<string>,
      bypassSnap: boolean,
    ): PointSnapCandidate | null => {
      if (bypassSnap) return null;
      const threshold = Math.min(32, Math.max(12, POINT_SNAP_THRESHOLD / cameraRef.current.zoom));
      return findPointSnapCandidate(
        worldPoint,
        excludeKeys,
        placementsRef.current,
        elementsRef.current,
        threshold,
      );
    },
    [],
  );

  const startItemMove = useCallback(
    (ref: BoardItemRef, e: ReactPointerEvent<HTMLElement | SVGElement>) => {
      if (e.button !== 0) return;
      if (activeTool === "pan" || spacePressedRef.current) return;
      if (ref.kind === "section" && activeTool !== "select") {
        // Allow drawing/creation tools to start on top of a section
        return;
      }
      if (
        ref.kind !== "section" &&
        (activeTool === "arrow" || activeTool === "pen")
      ) {
        // Allow arrow and pen tools to start on top of items
        return;
      }
      if ((ref.kind === "arrow" || ref.kind === "stroke") && activeTool !== "select") {
        return;
      }

      e.stopPropagation();

      // If user clicked "Snap to..." and is picking a target item
      if (snapPickSourceRef.current) {
        const pickSource = snapPickSourceRef.current;
        setSnapPickSource(null);
        if (!sameItem(pickSource, ref)) {
          void snapTwoItems(pickSource, ref);
        }
        return;
      }

      if (e.shiftKey) {
        toggleSelect(ref.kind, ref.id);
        return;
      }

      const alreadySelected = isSelected(ref.kind, ref.id);
      let seedRefs: BoardItemRef[];
      if (alreadySelected && selectedItemsRef.current.length > 1) {
        seedRefs = [...selectedItemsRef.current];
      } else {
        selectOnly(ref.kind, ref.id);
        seedRefs = [ref];
      }

      const originPlacements = placementsRef.current;
      const originElements = elementsRef.current;
      const originSnaps = snapsRef.current;

      const altTearOff = e.altKey;
      const movingRefs = altTearOff ? seedRefs : getRigidSnapCluster(seedRefs, originSnaps);
      const movingKeySet = new Set(movingRefs.map(itemKey));

      // Determine snaps that should be detached if user actually drags:
      // 1. Alt-drag tears off any snaps involving the dragged seed item(s).
      // 2. Dragging an arrow's body detaches its endpoint snaps whose targets aren't moving with it.
      const detachSnapIds: string[] = [];
      if (altTearOff) {
        for (const s of originSnaps) {
          const srcMoving = movingKeySet.has(itemKey({ kind: s.sourceKind, id: s.sourceId }));
          const tgtMoving = movingKeySet.has(itemKey({ kind: s.targetKind, id: s.targetId }));
          if (srcMoving !== tgtMoving) {
            detachSnapIds.push(s.id);
          }
        }
      } else {
        for (const s of originSnaps) {
          if (!isArrowEndpointSnap(s)) continue;
          const arrowMoving = movingKeySet.has(itemKey({ kind: s.sourceKind, id: s.sourceId }));
          const targetMoving = movingKeySet.has(itemKey({ kind: s.targetKind, id: s.targetId }));
          if (arrowMoving && !targetMoving) {
            detachSnapIds.push(s.id);
          }
        }
      }

      const detachSet = new Set(detachSnapIds);
      const effectiveSnaps = originSnaps.filter((s) => !detachSet.has(s.id));

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const originPrimaryBounds = getItemBounds(ref, originPlacements, originElements);

      let latestPatches: BoardTransformPatches | null = null;
      let pendingCandidate: ItemSnapCandidate | null = null;
      let moved = false;

      function onMove(ev: PointerEvent) {
        const zoom = cameraRef.current.zoom;
        const rawDx = (ev.clientX - startClientX) / zoom;
        const rawDy = (ev.clientY - startClientY) / zoom;
        if (rawDx === 0 && rawDy === 0) return;
        moved = true;

        let dx = rawDx;
        let dy = rawDy;
        pendingCandidate = null;

        if (!ev.altKey && !altTearOff && ref.kind !== "arrow" && originPrimaryBounds) {
          const candidateBounds = {
            ...originPrimaryBounds,
            x: originPrimaryBounds.x + rawDx,
            y: originPrimaryBounds.y + rawDy,
          };
          const threshold = Math.min(14, Math.max(6, ITEM_SNAP_THRESHOLD / zoom));
          const found = findItemSnapCandidate(
            candidateBounds,
            movingKeySet,
            originPlacements,
            originElements,
            threshold,
          );
          if (found) {
            dx = rawDx + found.dx;
            dy = rawDy + found.dy;
            pendingCandidate = found;
            setSnapPreview({
              targetKind: found.targetKind,
              targetId: found.targetId,
              targetAnchor: found.targetAnchor,
              targetLabel: found.targetLabel,
              point: found.snapPoint,
              targetBounds: found.targetBounds,
            });
          } else {
            setSnapPreview(null);
          }
        } else {
          setSnapPreview(null);
        }

        latestPatches = computeMoveUpdates(
          movingRefs,
          dx,
          dy,
          originPlacements,
          originElements,
          effectiveSnaps,
        );
        const local = toLocalPatches(latestPatches);
        patchBoardItemsLocal(local.placementPatches, local.elementPatches);
      }

      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        setSnapPreview(null);

        if (!moved || !latestPatches) return;

        const { placementUpdates, elementUpdates } = toCommitUpdates(latestPatches);
        const snapToCreate = pendingCandidate;
        const toDetach = detachSnapIds;

        void (async () => {
          await commitBoardItemsBatch(placementUpdates, elementUpdates);
          if (toDetach.length > 0) {
            await deleteSnapsByIds(toDetach);
            if (altTearOff) {
              showToast("Unsnapped");
            }
          }
          if (snapToCreate) {
            const created = await createSnap({
              sourceKind: ref.kind,
              sourceId: ref.id,
              sourceAnchor: snapToCreate.sourceAnchor,
              targetKind: snapToCreate.targetKind,
              targetId: snapToCreate.targetId,
              targetAnchor: snapToCreate.targetAnchor,
              targetRx: snapToCreate.targetRx,
              targetRy: snapToCreate.targetRy,
              offsetX: snapToCreate.offsetX,
              offsetY: snapToCreate.offsetY,
            });
            if (created) {
              showToast(`Snapped to ${snapToCreate.targetLabel}`);
            }
          }
        })();
      }

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [
      activeTool,
      commitBoardItemsBatch,
      createSnap,
      deleteSnapsByIds,
      isSelected,
      patchBoardItemsLocal,
      selectOnly,
      showToast,
      snapTwoItems,
      toggleSelect,
    ],
  );

  const startRectResize = useCallback(
    (
      ref: { kind: "placement" | "section" | "note" | "decor"; id: string },
      startW: number,
      startH: number,
      minW: number,
      minH: number,
      preserveAspectOnShift: boolean,
      e: ReactPointerEvent<HTMLElement>,
    ) => {
      if (e.button !== 0) return;
      e.preventDefault();

      const originPlacements = placementsRef.current;
      const originElements = elementsRef.current;
      const originSnaps = snapsRef.current;
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const ratio = startW / startH;

      let latestPatches: BoardTransformPatches | null = null;
      let changed = false;

      function onMove(ev: PointerEvent) {
        const zoom = cameraRef.current.zoom;
        const dxWorld = (ev.clientX - startClientX) / zoom;
        const dyWorld = (ev.clientY - startClientY) / zoom;
        const nextW = Math.max(minW, Math.round(startW + dxWorld));
        const nextH =
          preserveAspectOnShift && ev.shiftKey
            ? Math.max(minH, Math.round(nextW / ratio))
            : Math.max(minH, Math.round(startH + dyWorld));
        changed = true;

        const basePatches: BoardTransformPatches =
          ref.kind === "placement"
            ? { placementPatches: [{ id: ref.id, patch: { w: nextW, h: nextH } }], elementPatches: [] }
            : { placementPatches: [], elementPatches: [{ id: ref.id, patch: { w: nextW, h: nextH } }] };

        const updated = applyBoardPatches(originPlacements, originElements, basePatches);
        const follow = computeTransformFollowUpdates(
          ref,
          updated.placements,
          updated.elements,
          originSnaps,
        );

        latestPatches = {
          placementPatches: [...basePatches.placementPatches, ...follow.placementPatches],
          elementPatches: [...basePatches.elementPatches, ...follow.elementPatches],
        };
        const local = toLocalPatches(latestPatches);
        patchBoardItemsLocal(local.placementPatches, local.elementPatches);
      }

      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        if (changed && latestPatches) {
          const { placementUpdates, elementUpdates } = toCommitUpdates(latestPatches);
          void commitBoardItemsBatch(placementUpdates, elementUpdates);
        }
      }

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [commitBoardItemsBatch, patchBoardItemsLocal],
  );

  const startRectRotate = useCallback(
    (
      ref: { kind: "placement" | "note" | "decor"; id: string },
      box: { x: number; y: number; w: number; h: number; rotation: number },
      e: ReactPointerEvent<HTMLElement>,
    ) => {
      if (e.button !== 0) return;
      e.preventDefault();

      const originPlacements = placementsRef.current;
      const originElements = elementsRef.current;
      const originSnaps = snapsRef.current;
      const rect = getViewportRect();
      const centerWorldX = box.x + box.w / 2;
      const centerWorldY = box.y + box.h / 2;
      const centerClientX = rect.left + cameraRef.current.x + centerWorldX * cameraRef.current.zoom;
      const centerClientY = rect.top + cameraRef.current.y + centerWorldY * cameraRef.current.zoom;

      const startPointerAngle = Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX);
      const startRotation = box.rotation;

      let latestPatches: BoardTransformPatches | null = null;
      let changed = false;

      function onMove(ev: PointerEvent) {
        const angle = Math.atan2(ev.clientY - centerClientY, ev.clientX - centerClientX);
        const deltaDeg = ((angle - startPointerAngle) * 180) / Math.PI;
        const nextRotation = Math.round(startRotation + deltaDeg);
        changed = true;

        const basePatches: BoardTransformPatches =
          ref.kind === "placement"
            ? {
                placementPatches: [{ id: ref.id, patch: { rotation: nextRotation } }],
                elementPatches: [],
              }
            : {
                placementPatches: [],
                elementPatches: [{ id: ref.id, patch: { rotation: nextRotation } }],
              };

        const updated = applyBoardPatches(originPlacements, originElements, basePatches);
        const follow = computeTransformFollowUpdates(
          ref,
          updated.placements,
          updated.elements,
          originSnaps,
        );

        latestPatches = {
          placementPatches: [...basePatches.placementPatches, ...follow.placementPatches],
          elementPatches: [...basePatches.elementPatches, ...follow.elementPatches],
        };
        const local = toLocalPatches(latestPatches);
        patchBoardItemsLocal(local.placementPatches, local.elementPatches);
      }

      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        if (changed && latestPatches) {
          const { placementUpdates, elementUpdates } = toCommitUpdates(latestPatches);
          void commitBoardItemsBatch(placementUpdates, elementUpdates);
        }
      }

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [commitBoardItemsBatch, getViewportRect, patchBoardItemsLocal],
  );

  const startArrowEndpointDrag = useCallback(
    (
      arrow: ArrowBoardElement,
      endpoint: "start" | "end",
      e: ReactPointerEvent<HTMLButtonElement>,
    ) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const originPlacements = placementsRef.current;
      const originElements = elementsRef.current;
      const originSnaps = snapsRef.current;
      const existingEndpointSnap = originSnaps.find(
        (s) =>
          s.sourceKind === "arrow" && s.sourceId === arrow.id && s.sourceAnchor === endpoint,
      );

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const origX = endpoint === "start" ? arrow.payload.x1 : arrow.payload.x2;
      const origY = endpoint === "start" ? arrow.payload.y1 : arrow.payload.y2;
      const excludeKeys = new Set<string>([itemKey({ kind: "arrow", id: arrow.id })]);

      let latestPatches: BoardTransformPatches | null = null;
      let pendingSnap: PointSnapCandidate | null = null;
      let moved = false;

      function onMove(ev: PointerEvent) {
        const zoom = cameraRef.current.zoom;
        const dxWorld = (ev.clientX - startClientX) / zoom;
        const dyWorld = (ev.clientY - startClientY) / zoom;
        if (dxWorld === 0 && dyWorld === 0) return;
        moved = true;

        const rawX = Math.round(origX + dxWorld);
        const rawY = Math.round(origY + dyWorld);

        let nextX = rawX;
        let nextY = rawY;
        pendingSnap = null;

        if (!ev.altKey) {
          const threshold = Math.min(32, Math.max(12, POINT_SNAP_THRESHOLD / zoom));
          const candidate = findPointSnapCandidate(
            { x: rawX, y: rawY },
            excludeKeys,
            originPlacements,
            originElements,
            threshold,
          );
          if (candidate) {
            nextX = candidate.point.x;
            nextY = candidate.point.y;
            pendingSnap = candidate;
            setSnapPreview({
              targetKind: candidate.targetKind,
              targetId: candidate.targetId,
              targetAnchor: candidate.targetAnchor,
              targetLabel: candidate.targetLabel,
              point: candidate.point,
              targetBounds: candidate.targetBounds,
            });
          } else {
            setSnapPreview(null);
          }
        } else {
          setSnapPreview(null);
        }

        const endpointPatch =
          endpoint === "start" ? { x1: nextX, y1: nextY } : { x2: nextX, y2: nextY };
        const basePatches: BoardTransformPatches = {
          placementPatches: [],
          elementPatches: [{ id: arrow.id, patch: endpointPatch }],
        };
        const updated = applyBoardPatches(originPlacements, originElements, basePatches);
        const follow = computeTransformFollowUpdates(
          { kind: "arrow", id: arrow.id },
          updated.placements,
          updated.elements,
          originSnaps,
        );

        latestPatches = {
          placementPatches: follow.placementPatches,
          elementPatches: [...basePatches.elementPatches, ...follow.elementPatches],
        };
        const local = toLocalPatches(latestPatches);
        patchBoardItemsLocal(local.placementPatches, local.elementPatches);
      }

      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        setSnapPreview(null);

        if (!moved || !latestPatches) return;

        const { placementUpdates, elementUpdates } = toCommitUpdates(latestPatches);
        const finalSnap = pendingSnap;

        void (async () => {
          await commitBoardItemsBatch(placementUpdates, elementUpdates);
          if (finalSnap) {
            const created = await createSnap({
              sourceKind: "arrow",
              sourceId: arrow.id,
              sourceAnchor: endpoint,
              targetKind: finalSnap.targetKind,
              targetId: finalSnap.targetId,
              targetAnchor: finalSnap.targetAnchor,
              targetRx: finalSnap.targetRx,
              targetRy: finalSnap.targetRy,
              offsetX: 0,
              offsetY: 0,
            });
            if (created) {
              showToast(`Snapped arrow to ${finalSnap.targetLabel}`);
            }
          } else if (existingEndpointSnap) {
            await deleteSnap(existingEndpointSnap.id);
            showToast("Unsnapped arrow endpoint");
          }
        })();
      }

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [commitBoardItemsBatch, createSnap, deleteSnap, patchBoardItemsLocal, showToast],
  );

  // Convenience wrappers matching each canvas layer's callback signature
  const handlePlacementMoveStart = useCallback(
    (placement: PlacementWithItem, e: ReactPointerEvent<HTMLElement>) => {
      startItemMove({ kind: "placement", id: placement.id }, e);
    },
    [startItemMove],
  );

  const handlePlacementResizeStart = useCallback(
    (placement: PlacementWithItem, e: ReactPointerEvent<HTMLElement>) => {
      startRectResize(
        { kind: "placement", id: placement.id },
        placement.w,
        placement.h,
        MIN_PLACEMENT_SIZE,
        MIN_PLACEMENT_SIZE,
        true,
        e,
      );
    },
    [startRectResize],
  );

  const handlePlacementRotateStart = useCallback(
    (placement: PlacementWithItem, e: ReactPointerEvent<HTMLElement>) => {
      startRectRotate(
        { kind: "placement", id: placement.id },
        {
          x: placement.x,
          y: placement.y,
          w: placement.w,
          h: placement.h,
          rotation: placement.rotation,
        },
        e,
      );
    },
    [startRectRotate],
  );

  const handleSectionMoveStart = useCallback(
    (section: SectionBoardElement, e: ReactPointerEvent<HTMLElement>) => {
      startItemMove({ kind: "section", id: section.id }, e);
    },
    [startItemMove],
  );

  const handleSectionResizeStart = useCallback(
    (section: SectionBoardElement, e: ReactPointerEvent<HTMLElement>) => {
      startRectResize(
        { kind: "section", id: section.id },
        section.payload.w,
        section.payload.h,
        MIN_SECTION_WIDTH,
        MIN_SECTION_HEIGHT,
        false,
        e,
      );
    },
    [startRectResize],
  );

  const handleNoteMoveStart = useCallback(
    (note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) => {
      startItemMove({ kind: "note", id: note.id }, e);
    },
    [startItemMove],
  );

  const handleNoteResizeStart = useCallback(
    (note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) => {
      startRectResize(
        { kind: "note", id: note.id },
        note.payload.w,
        note.payload.h,
        MIN_NOTE_WIDTH,
        MIN_NOTE_HEIGHT,
        false,
        e,
      );
    },
    [startRectResize],
  );

  const handleNoteRotateStart = useCallback(
    (note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) => {
      startRectRotate({ kind: "note", id: note.id }, note.payload, e);
    },
    [startRectRotate],
  );

  const handleDecorMoveStart = useCallback(
    (decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) => {
      startItemMove({ kind: "decor", id: decor.id }, e);
    },
    [startItemMove],
  );

  const handleDecorResizeStart = useCallback(
    (decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) => {
      startRectResize(
        { kind: "decor", id: decor.id },
        decor.payload.w,
        decor.payload.h,
        MIN_DECOR_SIZE,
        MIN_DECOR_SIZE,
        false,
        e,
      );
    },
    [startRectResize],
  );

  const handleDecorRotateStart = useCallback(
    (decor: DecorBoardElement, e: ReactPointerEvent<HTMLElement>) => {
      startRectRotate({ kind: "decor", id: decor.id }, decor.payload, e);
    },
    [startRectRotate],
  );

  const handleArrowBodyMoveStart = useCallback(
    (arrow: ArrowBoardElement, e: ReactPointerEvent<SVGPathElement>) => {
      startItemMove({ kind: "arrow", id: arrow.id }, e);
    },
    [startItemMove],
  );

  const handleStrokeMoveStart = useCallback(
    (stroke: Extract<BoardElement, { kind: "stroke" }>, e: ReactPointerEvent<SVGPathElement>) => {
      startItemMove({ kind: "stroke", id: stroke.id }, e);
    },
    [startItemMove],
  );

  return {
    snapPreview,
    setSnapPreview,
    snapPickSource,
    setSnapPickSource,
    getSnapCount,
    getArrowSnapInfo,
    findPointSnap,
    snapTwoItems,
    handleSnapSelected,
    handleUnsnapSelected,
    handleUnsnapSingle,
    handlePlacementMoveStart,
    handlePlacementResizeStart,
    handlePlacementRotateStart,
    handleSectionMoveStart,
    handleSectionResizeStart,
    handleNoteMoveStart,
    handleNoteResizeStart,
    handleNoteRotateStart,
    handleDecorMoveStart,
    handleDecorResizeStart,
    handleDecorRotateStart,
    handleArrowBodyMoveStart,
    handleArrowEndpointDrag: startArrowEndpointDrag,
    handleStrokeMoveStart,
  };
}
