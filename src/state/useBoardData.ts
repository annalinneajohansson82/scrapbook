import { useCallback, useEffect, useState } from "react";
import { adaptBoardElementsForBg } from "../../shared/domain/inkAdaptation";
import { isArrowEndpointSnap } from "../../shared/domain/snapGeometry";
import type {
  Board,
  BoardElement,
  BoardItemKind,
  BoardSnap,
  CreateBoardElementInput,
  CreateBoardSnapInput,
  CreatePlacementInput,
  PageBackground,
  PlacementWithItem,
  UpdateBoardElementInput,
  UpdatePageBackgroundInput,
  UpdatePlacementInput,
} from "../../shared/schemas";
import type { ApiClient, BoardDetailResponse, UpdateBoardResponse } from "../api/client";

function extractBoard(response: UpdateBoardResponse): Board {
  const { elements: _elements, inkAdapted: _inkAdapted, ...board } = response;
  return board;
}

function mergePageBackgroundLocal(
  existing: PageBackground,
  patch: UpdatePageBackgroundInput,
): PageBackground {
  const next: PageBackground = {
    ...existing,
    ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
    ...(patch.color !== undefined ? { color: patch.color } : {}),
    ...(patch.fit !== undefined ? { fit: patch.fit } : {}),
    ...(patch.dim !== undefined ? { dim: patch.dim } : {}),
    ...(patch.pattern !== undefined ? { pattern: patch.pattern } : {}),
  };
  if (patch.imageAssetKey === null) {
    delete next.imageAssetKey;
  } else if (patch.imageAssetKey !== undefined) {
    next.imageAssetKey = patch.imageAssetKey;
  }
  return next;
}

const ACTIVE_BOARD_STORAGE_KEY = "scrapbook.activeBoardId";
const DEFAULT_BOARD_NAME = "My First Spread";

function readSavedBoardId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_BOARD_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveActiveBoardId(boardId: string | null): void {
  try {
    if (boardId) {
      window.localStorage.setItem(ACTIVE_BOARD_STORAGE_KEY, boardId);
    } else {
      window.localStorage.removeItem(ACTIVE_BOARD_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function useBoardData(api: ApiClient) {
  const [boards, setBoards] = useState<Board[]>([]);
  const [activeDetail, setActiveDetail] = useState<BoardDetailResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [libraryRefreshSignal, setLibraryRefreshSignal] = useState(0);

  const bumpLibraryRefresh = useCallback(() => {
    setLibraryRefreshSignal((n) => n + 1);
  }, []);

  const loadBoardDetail = useCallback(
    async (boardId: string) => {
      const detail = await api.getBoard(boardId);
      setActiveDetail(detail);
      setBoards((prev) =>
        prev.map((b) =>
          b.id === detail.board.id
            ? { ...b, placementCount: detail.placements.length, name: detail.board.name }
            : b,
        ),
      );
      saveActiveBoardId(detail.board.id);
      return detail;
    },
    [api],
  );

  const reloadActiveBoard = useCallback(async () => {
    const id = activeDetail?.board.id;
    if (!id) return;
    try {
      await loadBoardDetail(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh board");
    }
  }, [activeDetail?.board.id, loadBoardDetail]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setBusy(true);
      setError(null);
      try {
        let list = await api.listBoards();
        if (list.length === 0) {
          const created = await api.createBoard({ name: DEFAULT_BOARD_NAME });
          list = [created];
        }
        if (cancelled) return;

        setBoards(list);

        const savedId = readSavedBoardId();
        const initial = list.find((b) => b.id === savedId) ?? list[0];
        const detail = await api.getBoard(initial.id);
        if (cancelled) return;

        setActiveDetail(detail);
        saveActiveBoardId(detail.board.id);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load boards");
        }
      } finally {
        if (!cancelled) {
          setBusy(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [api]);

  const selectBoard = useCallback(
    async (boardId: string) => {
      if (!boardId || boardId === activeDetail?.board.id) return;
      setBusy(true);
      setError(null);
      try {
        await loadBoardDetail(boardId);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to switch board");
      } finally {
        setBusy(false);
      }
    },
    [activeDetail?.board.id, loadBoardDetail],
  );

  const createBoard = useCallback(
    async (name: string) => {
      setBusy(true);
      setError(null);
      try {
        const created = await api.createBoard({ name });
        setBoards((prev) => [...prev, created]);
        await loadBoardDetail(created.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to create board");
      } finally {
        setBusy(false);
      }
    },
    [api, loadBoardDetail],
  );

  const renameBoard = useCallback(
    async (boardId: string, name: string) => {
      setBusy(true);
      setError(null);
      try {
        const response = await api.updateBoard(boardId, { name });
        const updated = extractBoard(response);
        setBoards((prev) => prev.map((b) => (b.id === boardId ? updated : b)));
        setActiveDetail((prev) =>
          prev && prev.board.id === boardId ? { ...prev, board: updated } : prev,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to rename board");
      } finally {
        setBusy(false);
      }
    },
    [api],
  );

  const updatePageBackground = useCallback(
    async (patch: UpdatePageBackgroundInput) => {
      const boardId = activeDetail?.board.id;
      if (!boardId || !activeDetail) return null;

      const prevBg = activeDetail.board.pageBackground;
      const optimisticBg = mergePageBackgroundLocal(prevBg, patch);

      // Optimistic local update including Default Ink Adaptation on elements
      setActiveDetail((prev) => {
        if (!prev || prev.board.id !== boardId) return prev;
        const adapted = adaptBoardElementsForBg(prev.elements, prev.board.pageBackground, optimisticBg);
        return {
          ...prev,
          board: { ...prev.board, pageBackground: optimisticBg },
          elements: adapted.elements,
        };
      });
      setBoards((prev) =>
        prev.map((b) => (b.id === boardId ? { ...b, pageBackground: optimisticBg } : b)),
      );

      setError(null);
      try {
        const response = await api.updateBoard(boardId, { pageBackground: patch });
        const updatedBoard = extractBoard(response);
        setBoards((prev) => prev.map((b) => (b.id === boardId ? updatedBoard : b)));
        setActiveDetail((prev) => {
          if (!prev || prev.board.id !== boardId) return prev;
          return {
            ...prev,
            board: updatedBoard,
            elements: response.elements ?? prev.elements,
          };
        });
        return {
          board: updatedBoard,
          elements: response.elements,
          inkAdapted: Boolean(response.inkAdapted),
          prevBg,
        };
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update page background");
        await reloadActiveBoard();
        return null;
      }
    },
    [activeDetail, api, reloadActiveBoard],
  );

  const uploadBackgroundImage = useCallback(
    async (file: File) => {
      const boardId = activeDetail?.board.id;
      if (!boardId || !activeDetail) return null;
      const prevBg = activeDetail.board.pageBackground;
      setError(null);
      try {
        const response = await api.uploadBoardBackgroundImage(boardId, file);
        setBoards((prev) => prev.map((b) => (b.id === boardId ? response.board : b)));
        setActiveDetail((prev) => {
          if (!prev || prev.board.id !== boardId) return prev;
          return {
            ...prev,
            board: response.board,
            elements: response.elements,
          };
        });
        return { ...response, prevBg };
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to upload background image");
        return null;
      }
    },
    [activeDetail, api],
  );

  const deleteBoard = useCallback(
    async (boardId: string) => {
      if (boards.length <= 1) return;
      setBusy(true);
      setError(null);
      try {
        const idx = boards.findIndex((b) => b.id === boardId);
        await api.deleteBoard(boardId);
        const remaining = boards.filter((b) => b.id !== boardId);

        if (remaining.length === 0) {
          const fallback = await api.createBoard({ name: DEFAULT_BOARD_NAME });
          setBoards([fallback]);
          await loadBoardDetail(fallback.id);
          bumpLibraryRefresh();
          return;
        }

        setBoards(remaining);
        const nextBoard = remaining[Math.min(idx, remaining.length - 1)] ?? remaining[0];
        await loadBoardDetail(nextBoard.id);
        bumpLibraryRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete board");
      } finally {
        setBusy(false);
      }
    },
    [api, boards, bumpLibraryRefresh, loadBoardDetail],
  );

  const createPlacement = useCallback(
    async (input: Partial<CreatePlacementInput> & { libraryItemId: string }) => {
      const boardId = activeDetail?.board.id;
      if (!boardId) return null;
      setError(null);
      try {
        const created = await api.createPlacement(boardId, input);
        setActiveDetail((prev) => {
          if (!prev || prev.board.id !== boardId) return prev;
          const nextPlacements = [...prev.placements, created];
          return {
            ...prev,
            board: { ...prev.board, placementCount: nextPlacements.length },
            placements: nextPlacements,
          };
        });
        setBoards((prev) =>
          prev.map((b) =>
            b.id === boardId ? { ...b, placementCount: (b.placementCount ?? 0) + 1 } : b,
          ),
        );
        bumpLibraryRefresh();
        return created;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to place item on board");
        return null;
      }
    },
    [activeDetail?.board.id, api, bumpLibraryRefresh],
  );

  const patchPlacementLocal = useCallback(
    (id: string, patch: Partial<PlacementWithItem>) => {
      setActiveDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          placements: prev.placements.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        };
      });
    },
    [],
  );

  const patchPlacementsLocalBatch = useCallback(
    (patches: Array<{ id: string; patch: Partial<PlacementWithItem> }>) => {
      const byId = new Map(patches.map((entry) => [entry.id, entry.patch]));
      setActiveDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          placements: prev.placements.map((p) => {
            const patch = byId.get(p.id);
            return patch ? { ...p, ...patch } : p;
          }),
        };
      });
    },
    [],
  );

  const updatePlacement = useCallback(
    async (id: string, input: UpdatePlacementInput) => {
      patchPlacementLocal(id, input as Partial<PlacementWithItem>);
      setError(null);
      try {
        const updated = await api.updatePlacement(id, input);
        setActiveDetail((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            placements: prev.placements.map((p) => (p.id === id ? updated : p)),
          };
        });
        return updated;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update placement");
        await reloadActiveBoard();
        return null;
      }
    },
    [api, patchPlacementLocal, reloadActiveBoard],
  );

  const updatePlacementsBatch = useCallback(
    async (updates: Array<{ id: string; input: UpdatePlacementInput }>) => {
      if (updates.length === 0) return;
      patchPlacementsLocalBatch(
        updates.map((u) => ({ id: u.id, patch: u.input as Partial<PlacementWithItem> })),
      );
      setError(null);
      try {
        const results = await Promise.all(
          updates.map((u) => api.updatePlacement(u.id, u.input)),
        );
        const byId = new Map(results.map((r) => [r.id, r]));
        setActiveDetail((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            placements: prev.placements.map((p) => byId.get(p.id) ?? p),
          };
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update placements");
        await reloadActiveBoard();
      }
    },
    [api, patchPlacementsLocalBatch, reloadActiveBoard],
  );

  const deletePlacements = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const boardId = activeDetail?.board.id;
      setActiveDetail((prev) => {
        if (!prev) return prev;
        const remaining = prev.placements.filter((p) => !idSet.has(p.id));
        const remainingSnaps = (prev.snaps ?? []).filter(
          (s) =>
            !(s.sourceKind === "placement" && idSet.has(s.sourceId)) &&
            !(s.targetKind === "placement" && idSet.has(s.targetId)),
        );
        return {
          ...prev,
          board: { ...prev.board, placementCount: remaining.length },
          placements: remaining,
          snaps: remainingSnaps,
        };
      });
      if (boardId) {
        setBoards((prev) =>
          prev.map((b) =>
            b.id === boardId
              ? { ...b, placementCount: Math.max(0, (b.placementCount ?? 0) - ids.length) }
              : b,
          ),
        );
      }
      setError(null);
      try {
        await Promise.all(ids.map((id) => api.deletePlacement(id)));
        bumpLibraryRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to remove placement");
        await reloadActiveBoard();
      }
    },
    [activeDetail?.board.id, api, bumpLibraryRefresh, reloadActiveBoard],
  );

  const reorderPlacements = useCallback(
    async (ids: string[], direction: "forward" | "backward") => {
      if (!activeDetail || ids.length === 0) return;
      const allZ = [
        ...activeDetail.placements.map((p) => p.z),
        ...activeDetail.elements.map((e) => e.z),
      ];
      const maxZ = allZ.length > 0 ? Math.max(...allZ) : 0;
      const minZ = allZ.length > 0 ? Math.min(...allZ) : 1;

      const selectedPlacements = activeDetail.placements
        .filter((p) => ids.includes(p.id))
        .sort((a, b) => a.z - b.z);

      const updates =
        direction === "forward"
          ? selectedPlacements.map((p, idx) => ({ id: p.id, input: { z: maxZ + 1 + idx } }))
          : selectedPlacements.map((p, idx) => ({
              id: p.id,
              input: { z: minZ - selectedPlacements.length + idx },
            }));

      await updatePlacementsBatch(updates);
    },
    [activeDetail, updatePlacementsBatch],
  );

  const appendPlacementsLocal = useCallback((created: PlacementWithItem[]) => {
    if (created.length === 0) return;
    const targetBoardId = created[0].boardId;
    setActiveDetail((prev) => {
      if (!prev || prev.board.id !== targetBoardId) return prev;
      const existingIds = new Set(prev.placements.map((p) => p.id));
      const added = created.filter((p) => !existingIds.has(p.id));
      if (added.length === 0) return prev;
      const nextPlacements = [...prev.placements, ...added];
      return {
        ...prev,
        board: { ...prev.board, placementCount: nextPlacements.length },
        placements: nextPlacements,
      };
    });
    setBoards((prev) =>
      prev.map((b) =>
        b.id === targetBoardId
          ? { ...b, placementCount: (b.placementCount ?? 0) + created.length }
          : b,
      ),
    );
  }, []);

  const createElement = useCallback(
    async (input: CreateBoardElementInput) => {
      const boardId = activeDetail?.board.id;
      if (!boardId) return null;
      setError(null);
      try {
        const created = await api.createElement(boardId, input);
        setActiveDetail((prev) => {
          if (!prev || prev.board.id !== boardId) return prev;
          return {
            ...prev,
            elements: [...prev.elements, created],
          };
        });
        return created;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to create board element");
        return null;
      }
    },
    [activeDetail?.board.id, api],
  );

  const patchElementLocal = useCallback(
    (id: string, patch: { z?: number; payload?: Record<string, unknown> }) => {
      setActiveDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          elements: prev.elements.map((el) => {
            if (el.id !== id) return el;
            return {
              ...el,
              ...(patch.z !== undefined ? { z: patch.z } : {}),
              ...(patch.payload ? { payload: { ...el.payload, ...patch.payload } } : {}),
            } as BoardElement;
          }),
        };
      });
    },
    [],
  );

  const patchElementsLocalBatch = useCallback(
    (patches: Array<{ id: string; patch: { z?: number; payload?: Record<string, unknown> } }>) => {
      const byId = new Map(patches.map((entry) => [entry.id, entry.patch]));
      setActiveDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          elements: prev.elements.map((el) => {
            const patch = byId.get(el.id);
            if (!patch) return el;
            return {
              ...el,
              ...(patch.z !== undefined ? { z: patch.z } : {}),
              ...(patch.payload ? { payload: { ...el.payload, ...patch.payload } } : {}),
            } as BoardElement;
          }),
        };
      });
    },
    [],
  );

  const updateElement = useCallback(
    async (id: string, input: UpdateBoardElementInput) => {
      patchElementLocal(id, input);
      setError(null);
      try {
        const updated = await api.updateElement(id, input);
        setActiveDetail((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            elements: prev.elements.map((el) => (el.id === id ? updated : el)),
          };
        });
        return updated;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update board element");
        await reloadActiveBoard();
        return null;
      }
    },
    [api, patchElementLocal, reloadActiveBoard],
  );

  const updateElementsBatch = useCallback(
    async (updates: Array<{ id: string; input: UpdateBoardElementInput }>) => {
      if (updates.length === 0) return;
      patchElementsLocalBatch(updates.map((u) => ({ id: u.id, patch: u.input })));
      setError(null);
      try {
        const results = await Promise.all(
          updates.map((u) => api.updateElement(u.id, u.input)),
        );
        const byId = new Map(results.map((r) => [r.id, r]));
        setActiveDetail((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            elements: prev.elements.map((el) => byId.get(el.id) ?? el),
          };
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update board elements");
        await reloadActiveBoard();
      }
    },
    [api, patchElementsLocalBatch, reloadActiveBoard],
  );

  const deleteElements = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      setActiveDetail((prev) => {
        if (!prev) return prev;
        const remainingSnaps = (prev.snaps ?? []).filter(
          (s) =>
            !(s.sourceKind !== "placement" && idSet.has(s.sourceId)) &&
            !(s.targetKind !== "placement" && idSet.has(s.targetId)),
        );
        return {
          ...prev,
          elements: prev.elements.filter((el) => !idSet.has(el.id)),
          snaps: remainingSnaps,
        };
      });
      setError(null);
      try {
        await Promise.all(ids.map((id) => api.deleteElement(id)));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to remove board element");
        await reloadActiveBoard();
      }
    },
    [api, reloadActiveBoard],
  );

  const reorderElements = useCallback(
    async (ids: string[], direction: "forward" | "backward") => {
      if (!activeDetail || ids.length === 0) return;
      const allZ = [
        ...activeDetail.placements.map((p) => p.z),
        ...activeDetail.elements.map((e) => e.z),
      ];
      const maxZ = allZ.length > 0 ? Math.max(...allZ) : 0;
      const minZ = allZ.length > 0 ? Math.min(...allZ) : 1;

      const selectedElements = activeDetail.elements
        .filter((el) => ids.includes(el.id))
        .sort((a, b) => a.z - b.z);

      const updates =
        direction === "forward"
          ? selectedElements.map((el, idx) => ({ id: el.id, input: { z: maxZ + 1 + idx } }))
          : selectedElements.map((el, idx) => ({
              id: el.id,
              input: { z: minZ - selectedElements.length + idx },
            }));

      await updateElementsBatch(updates);
    },
    [activeDetail, updateElementsBatch],
  );

  const promoteNoteElement = useCallback(
    async (id: string, options?: { title?: string; tags?: string[] }) => {
      setError(null);
      try {
        const result = await api.promoteNoteElement(id, options);
        bumpLibraryRefresh();
        return result.item;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save note to Library");
        return null;
      }
    },
    [api, bumpLibraryRefresh],
  );

  const patchBoardItemsLocal = useCallback(
    (
      placementPatches: Array<{ id: string; patch: Partial<PlacementWithItem> }>,
      elementPatches: Array<{ id: string; patch: { z?: number; payload?: Record<string, unknown> } }>,
    ) => {
      if (placementPatches.length === 0 && elementPatches.length === 0) return;
      const pMap = new Map(placementPatches.map((entry) => [entry.id, entry.patch]));
      const eMap = new Map(elementPatches.map((entry) => [entry.id, entry.patch]));

      setActiveDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          placements:
            pMap.size === 0
              ? prev.placements
              : prev.placements.map((p) => {
                  const patch = pMap.get(p.id);
                  return patch ? { ...p, ...patch } : p;
                }),
          elements:
            eMap.size === 0
              ? prev.elements
              : prev.elements.map((el) => {
                  const patch = eMap.get(el.id);
                  if (!patch) return el;
                  return {
                    ...el,
                    ...(patch.z !== undefined ? { z: patch.z } : {}),
                    ...(patch.payload ? { payload: { ...el.payload, ...patch.payload } } : {}),
                  } as BoardElement;
                }),
        };
      });
    },
    [],
  );

  const commitBoardItemsBatch = useCallback(
    async (
      placementUpdates: Array<{ id: string; input: UpdatePlacementInput }>,
      elementUpdates: Array<{ id: string; input: UpdateBoardElementInput }>,
    ) => {
      if (placementUpdates.length === 0 && elementUpdates.length === 0) return;
      patchBoardItemsLocal(
        placementUpdates.map((u) => ({ id: u.id, patch: u.input as Partial<PlacementWithItem> })),
        elementUpdates.map((u) => ({ id: u.id, patch: u.input })),
      );
      setError(null);
      try {
        const [pResults, eResults] = await Promise.all([
          Promise.all(placementUpdates.map((u) => api.updatePlacement(u.id, u.input))),
          Promise.all(elementUpdates.map((u) => api.updateElement(u.id, u.input))),
        ]);
        const pById = new Map(pResults.map((r) => [r.id, r]));
        const eById = new Map(eResults.map((r) => [r.id, r]));
        setActiveDetail((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            placements:
              pById.size === 0
                ? prev.placements
                : prev.placements.map((p) => pById.get(p.id) ?? p),
            elements:
              eById.size === 0
                ? prev.elements
                : prev.elements.map((el) => eById.get(el.id) ?? el),
          };
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update board items");
        await reloadActiveBoard();
      }
    },
    [api, patchBoardItemsLocal, reloadActiveBoard],
  );

  const createSnap = useCallback(
    async (input: CreateBoardSnapInput): Promise<BoardSnap | null> => {
      const boardId = activeDetail?.board.id;
      if (!boardId) return null;
      setError(null);
      try {
        const created = await api.createSnap(boardId, input);
        setActiveDetail((prev) => {
          if (!prev || prev.board.id !== boardId) return prev;
          const isArrowEnd = isArrowEndpointSnap(created);
          const filtered = (prev.snaps ?? []).filter((s) => {
            if (isArrowEnd) {
              return !(
                s.sourceKind === "arrow" &&
                s.sourceId === created.sourceId &&
                s.sourceAnchor === created.sourceAnchor
              );
            }
            if (isArrowEndpointSnap(s)) return true;
            const samePair =
              (s.sourceKind === created.sourceKind &&
                s.sourceId === created.sourceId &&
                s.targetKind === created.targetKind &&
                s.targetId === created.targetId) ||
              (s.sourceKind === created.targetKind &&
                s.sourceId === created.targetId &&
                s.targetKind === created.sourceKind &&
                s.targetId === created.sourceId);
            return !samePair;
          });
          return {
            ...prev,
            snaps: [...filtered, created],
          };
        });
        return created;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to snap items");
        return null;
      }
    },
    [activeDetail?.board.id, api],
  );

  const deleteSnap = useCallback(
    async (id: string) => {
      setActiveDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          snaps: (prev.snaps ?? []).filter((s) => s.id !== id),
        };
      });
      setError(null);
      try {
        await api.deleteSnap(id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to unsnap items");
        await reloadActiveBoard();
      }
    },
    [api, reloadActiveBoard],
  );

  const deleteSnapsByIds = useCallback(
    async (ids: string[]) => {
      const unique = Array.from(new Set(ids));
      if (unique.length === 0) return;
      const idSet = new Set(unique);
      setActiveDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          snaps: (prev.snaps ?? []).filter((s) => !idSet.has(s.id)),
        };
      });
      setError(null);
      try {
        await Promise.all(unique.map((id) => api.deleteSnap(id)));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to unsnap items");
        await reloadActiveBoard();
      }
    },
    [api, reloadActiveBoard],
  );

  const deleteSnapsForItem = useCallback(
    async (kind: BoardItemKind, itemId: string) => {
      const boardId = activeDetail?.board.id;
      if (!boardId) return;
      setActiveDetail((prev) => {
        if (!prev || prev.board.id !== boardId) return prev;
        return {
          ...prev,
          snaps: (prev.snaps ?? []).filter(
            (s) =>
              !(s.sourceKind === kind && s.sourceId === itemId) &&
              !(s.targetKind === kind && s.targetId === itemId),
          ),
        };
      });
      setError(null);
      try {
        await api.deleteSnapsForItem(boardId, kind, itemId);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to unsnap item");
        await reloadActiveBoard();
      }
    },
    [activeDetail?.board.id, api, reloadActiveBoard],
  );

  return {
    boards,
    activeDetail,
    setActiveDetail,
    busy,
    error,
    setError,
    libraryRefreshSignal,
    bumpLibraryRefresh,
    selectBoard,
    createBoard,
    renameBoard,
    updatePageBackground,
    uploadBackgroundImage,
    deleteBoard,
    reloadActiveBoard,
    createPlacement,
    appendPlacementsLocal,
    patchPlacementLocal,
    patchPlacementsLocalBatch,
    updatePlacement,
    updatePlacementsBatch,
    deletePlacements,
    reorderPlacements,
    createElement,
    patchElementLocal,
    patchElementsLocalBatch,
    updateElement,
    updateElementsBatch,
    deleteElements,
    reorderElements,
    promoteNoteElement,
    patchBoardItemsLocal,
    commitBoardItemsBatch,
    createSnap,
    deleteSnap,
    deleteSnapsByIds,
    deleteSnapsForItem,
  };
}
