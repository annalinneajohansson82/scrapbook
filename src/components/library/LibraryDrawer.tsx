import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import type { LibraryItem, TagSummary, UpdateLibraryItemInput } from "../../../shared/schemas";
import type { ApiClient } from "../../api/client";
import { LibraryCard } from "./LibraryCard";

export interface LibraryDrawerProps {
  api: ApiClient;
  open: boolean;
  onClose: () => void;
  drawerRef?: Ref<HTMLElement>;
  headerActions?: ReactNode;
  onQuickAdd?: (item: LibraryItem) => void;
  onDragStartItem?: (item: LibraryItem, e: PointerEvent<HTMLElement>) => void;
  refreshSignal?: number;
  onCountChange?: (total: number) => void;
  onLibraryMutated?: () => void;
  onExpandedChange?: (expanded: boolean) => void;
}

const ACCEPTED_FILE_TYPES =
  "image/*,video/mp4,video/webm,video/quicktime,.txt,.md,text/plain,text/markdown";

export function LibraryDrawer({
  api,
  open,
  onClose,
  drawerRef,
  headerActions,
  onQuickAdd,
  onDragStartItem,
  refreshSignal = 0,
  onCountChange,
  onLibraryMutated,
  onExpandedChange,
}: LibraryDrawerProps) {
  const [expanded, setExpanded] = useState(false);
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);

  const fetchLibrary = useCallback(
    async (options?: { cursor?: string | null; append?: boolean }) => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.listLibrary({
          q: searchQuery.trim() || undefined,
          tag: activeTag ?? undefined,
          cursor: options?.cursor ?? undefined,
        });
        setItems((prev) => (options?.append ? [...prev, ...res.items] : res.items));
        setTags(res.tags);
        setTotal(res.total);
        setNextCursor(res.nextCursor);
        if (!searchQuery.trim() && !activeTag) {
          onCountChange?.(res.total);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load library");
      } finally {
        setLoading(false);
      }
    },
    [api, searchQuery, activeTag, onCountChange],
  );

  useEffect(() => {
    void fetchLibrary();
  }, [fetchLibrary, refreshSignal]);

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setUploading(true);
      setError(null);
      try {
        await api.uploadLibraryFiles(files);
        await fetchLibrary();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to upload files");
      } finally {
        setUploading(false);
      }
    },
    [api, fetchLibrary],
  );

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (files && files.length > 0) {
      void handleUploadFiles(files);
    }
    e.target.value = "";
  }

  function handleDragEnter(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    dragDepthRef.current += 1;
    setDragOver(true);
  }

  function handleDragOver(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    if (!dragOver) setDragOver(true);
  }

  function handleDragLeave(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragOver(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragOver(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      void handleUploadFiles(files);
    }
  }

  const handleUpdateItem = useCallback(
    async (id: string, input: UpdateLibraryItemInput) => {
      await api.updateLibraryItem(id, input);
      await fetchLibrary();
      onLibraryMutated?.();
    },
    [api, fetchLibrary, onLibraryMutated],
  );

  const handleDeleteItem = useCallback(
    async (id: string) => {
      await api.deleteLibraryItem(id);
      await fetchLibrary();
      onLibraryMutated?.();
    },
    [api, fetchLibrary, onLibraryMutated],
  );

  function toggleExpanded() {
    const next = !expanded;
    setExpanded(next);
    onExpandedChange?.(next);
  }

  return (
    <aside
      ref={drawerRef}
      className={`va-drawer${open ? " open" : ""}${expanded ? " expanded" : ""}`}
      aria-label="Library"
      aria-hidden={!open}
      data-open={open ? "true" : "false"}
      data-layout={expanded ? "fullscreen" : "drawer"}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="va-drawer-header">
        <div className="va-drawer-title-row">
          <div className="va-drawer-title-group">
            <h2 className="va-drawer-title">Library</h2>
            <span className="va-drawer-count">{total}</span>
          </div>

          <div className="va-drawer-actions">
            {headerActions}

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_FILE_TYPES}
              aria-label="Upload files"
              className="sr-only"
              onChange={handleFileInputChange}
            />
            <button
              type="button"
              className="va-pill-btn primary"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? "Uploading…" : "+ Upload"}
            </button>

            <button
              type="button"
              className="va-pill-btn"
              onClick={toggleExpanded}
            >
              {expanded ? "Split Drawer" : "Full Screen"}
            </button>

            <button
              type="button"
              className="va-pill-btn"
              aria-label="Close library"
              onClick={onClose}
            >
              ✕
            </button>
          </div>
        </div>

        <div className="va-drawer-search-row">
          <input
            type="search"
            className="va-drawer-search"
            aria-label="Search library"
            placeholder="Search title, tags, notes…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="va-tag-chips" role="group" aria-label="Filter by tag">
          <button
            type="button"
            className={`va-tag-chip${activeTag === null ? " active" : ""}`}
            aria-pressed={activeTag === null}
            onClick={() => setActiveTag(null)}
          >
            All
          </button>
          {tags.map((tag) => {
            const isActive =
              activeTag !== null && activeTag.toLowerCase() === tag.name.toLowerCase();
            return (
              <button
                key={tag.name}
                type="button"
                className={`va-tag-chip${isActive ? " active" : ""}`}
                aria-pressed={isActive}
                onClick={() => setActiveTag(isActive ? null : tag.name)}
              >
                #{tag.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="va-drawer-body">
        {dragOver && (
          <div className="va-drawer-drop-overlay">
            Drop images, GIFs, videos, or .txt/.md notes to save to Library
          </div>
        )}

        {error && (
          <div role="alert" className="va-drawer-error">
            {error}
          </div>
        )}

        {items.length === 0 && !loading ? (
          <div className="va-drawer-empty">
            {searchQuery.trim() || activeTag
              ? "No matching Library Items found."
              : "Drop images, GIFs, short videos, or .txt/.md notes here — or click + Upload."}
          </div>
        ) : (
          <div className="va-masonry" data-testid="library-masonry">
            {items.map((item) => (
              <LibraryCard
                key={item.id}
                item={item}
                onUpdate={handleUpdateItem}
                onDelete={handleDeleteItem}
                onSelectTag={(tag) => setActiveTag(tag)}
                onQuickAdd={onQuickAdd}
                onDragStartItem={onDragStartItem}
              />
            ))}
          </div>
        )}

        {nextCursor && (
          <div className="va-drawer-load-more">
            <button
              type="button"
              className="va-pill-btn"
              onClick={() => void fetchLibrary({ cursor: nextCursor, append: true })}
              disabled={loading}
            >
              {loading ? "Loading…" : "Load more"}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
