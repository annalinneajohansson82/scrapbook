import { useCallback, useMemo, useState } from "react";

export type SelectionEntityKind =
  | "placement"
  | "note"
  | "section"
  | "arrow"
  | "decor"
  | "stroke";

export interface SelectionItem {
  kind: SelectionEntityKind;
  id: string;
}

export function selectionKey(item: SelectionItem): string {
  return `${item.kind}:${item.id}`;
}

export function useSelection() {
  const [selectedItems, setSelectedItems] = useState<SelectionItem[]>([]);

  const selectedKeySet = useMemo(
    () => new Set(selectedItems.map(selectionKey)),
    [selectedItems],
  );

  const isSelected = useCallback(
    (kind: SelectionEntityKind, id: string) => selectedKeySet.has(`${kind}:${id}`),
    [selectedKeySet],
  );

  const selectOnly = useCallback((kind: SelectionEntityKind, id: string) => {
    setSelectedItems([{ kind, id }]);
  }, []);

  const toggleSelect = useCallback((kind: SelectionEntityKind, id: string) => {
    setSelectedItems((prev) => {
      const exists = prev.some((item) => item.kind === kind && item.id === id);
      if (exists) {
        return prev.filter((item) => !(item.kind === kind && item.id === id));
      }
      return [...prev, { kind, id }];
    });
  }, []);

  const selectMany = useCallback((items: SelectionItem[]) => {
    const seen = new Set<string>();
    const deduped: SelectionItem[] = [];
    for (const item of items) {
      const key = selectionKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(item);
    }
    setSelectedItems(deduped);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedItems([]);
  }, []);

  const selectedPlacementIds = useMemo(
    () => selectedItems.filter((i) => i.kind === "placement").map((i) => i.id),
    [selectedItems],
  );

  const primarySelection = selectedItems.length === 1 ? selectedItems[0] : null;

  return {
    selectedItems,
    selectedPlacementIds,
    primarySelection,
    isSelected,
    selectOnly,
    toggleSelect,
    selectMany,
    clearSelection,
  };
}
