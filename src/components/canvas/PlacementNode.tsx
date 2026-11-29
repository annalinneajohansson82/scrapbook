import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { PlacementWithItem } from "../../../shared/schemas";

export interface PlacementNodeProps {
  placement: PlacementWithItem;
  selected: boolean;
  onPointerDownMove: (placement: PlacementWithItem, e: PointerEvent<HTMLElement>) => void;
  onPointerDownResize: (placement: PlacementWithItem, e: PointerEvent<HTMLElement>) => void;
  onPointerDownRotate: (placement: PlacementWithItem, e: PointerEvent<HTMLElement>) => void;
  /** Inline board-local caption editing hooks (Ticket 04) */
  editingCaption?: boolean;
  onStartEditCaption?: (placement: PlacementWithItem) => void;
  onCommitCaption?: (placementId: string, boardNote: string) => void;
  onCancelEditCaption?: () => void;
  /** Extension hooks for Photo Frames, Polaroid Chin, Crop */
  extraClassName?: string;
  snapCount?: number;
  renderFrameOverlay?: (placement: PlacementWithItem) => ReactNode;
  renderFooter?: (placement: PlacementWithItem) => ReactNode;
}

function formatHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function PlacementNode({
  placement,
  selected,
  onPointerDownMove,
  onPointerDownResize,
  onPointerDownRotate,
  editingCaption = false,
  onStartEditCaption,
  onCommitCaption,
  onCancelEditCaption,
  extraClassName,
  snapCount = 0,
  renderFrameOverlay,
  renderFooter,
}: PlacementNodeProps) {
  const { libraryItem } = placement;
  const isImage = libraryItem.type === "image";
  const isPolaroid = isImage && placement.frame === "polaroid";
  const isTaped = isImage && placement.frame === "taped";
  const imageSrc = libraryItem.originalUrl ?? libraryItem.thumbUrl ?? null;

  const [captionDraft, setCaptionDraft] = useState(placement.boardNote);
  const captionInputRef = useRef<HTMLInputElement | null>(null);
  const skipNextBlurRef = useRef(false);

  useEffect(() => {
    if (editingCaption) {
      setCaptionDraft(placement.boardNote);
      skipNextBlurRef.current = false;
      captionInputRef.current?.focus();
    }
  }, [editingCaption, placement.boardNote]);

  function finishCaptionEdit(commit: boolean) {
    if (commit) {
      onCommitCaption?.(placement.id, captionDraft);
    } else {
      setCaptionDraft(placement.boardNote);
      onCancelEditCaption?.();
    }
  }

  function handleCaptionKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      skipNextBlurRef.current = true;
      finishCaptionEdit(true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      skipNextBlurRef.current = true;
      finishCaptionEdit(false);
    }
  }

  function handleCaptionBlur() {
    if (skipNextBlurRef.current) {
      skipNextBlurRef.current = false;
      return;
    }
    finishCaptionEdit(true);
  }

  const cropStyle: CSSProperties | undefined = placement.crop
    ? {
        transform: `translate(${placement.crop.x}%, ${placement.crop.y}%) scale(${placement.crop.scale})`,
        transformOrigin: "center center",
      }
    : undefined;

  return (
    <div
      className={`canvas-node placement-type-${libraryItem.type} frame-${placement.frame}${
        selected ? " selected" : ""
      }${extraClassName ? ` ${extraClassName}` : ""}`}
      data-testid={`placement-${placement.id}`}
      data-placement-id={placement.id}
      data-library-item-id={placement.libraryItemId}
      data-item-type={libraryItem.type}
      data-frame={placement.frame}
      data-cropped={placement.crop ? "true" : "false"}
      data-selected={selected ? "true" : "false"}
      data-snapped={snapCount > 0 ? "true" : "false"}
      data-snap-count={String(snapCount)}
      data-x={Math.round(placement.x)}
      data-y={Math.round(placement.y)}
      data-w={Math.round(placement.w)}
      data-h={Math.round(placement.h)}
      data-rotation={Math.round(placement.rotation)}
      data-z={placement.z}
      role="group"
      aria-label={`Placement: ${libraryItem.title}`}
      style={{
        left: `${placement.x}px`,
        top: `${placement.y}px`,
        width: `${placement.w}px`,
        height: `${placement.h}px`,
        transform: `rotate(${placement.rotation}deg)`,
        zIndex: placement.z,
      }}
      onPointerDown={(e) => onPointerDownMove(placement, e)}
    >
      {isTaped && (
        <>
          <div
            className="frame-tape-strip frame-tape-left"
            data-testid="frame-tape-strip"
            aria-hidden="true"
          />
          <div
            className="frame-tape-strip frame-tape-right"
            data-testid="frame-tape-strip"
            aria-hidden="true"
          />
        </>
      )}
      {renderFrameOverlay?.(placement)}

      <div className="canvas-node-inner">
        {isImage && imageSrc && (
          <div
            className={`placement-media-wrap${isPolaroid ? " polaroid-photo" : ""}`}
            data-testid={isPolaroid ? "polaroid-photo" : "placement-photo"}
          >
            <img
              className="placement-img"
              src={imageSrc}
              alt={libraryItem.title}
              draggable={false}
              style={cropStyle}
            />
          </div>
        )}

        {isPolaroid && (
          <div
            className={`polaroid-chin font-${placement.captionFont}`}
            data-testid="polaroid-chin"
            data-caption-font={placement.captionFont}
            data-caption-size-pt={placement.captionSizePt}
            style={{ fontSize: `${placement.captionSizePt}pt` }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onStartEditCaption?.(placement);
            }}
          >
            {editingCaption ? (
              <input
                ref={captionInputRef}
                type="text"
                className="polaroid-caption-input"
                aria-label="Placement caption"
                placeholder="Write a caption…"
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                onKeyDown={handleCaptionKeyDown}
                onBlur={handleCaptionBlur}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              />
            ) : placement.boardNote ? (
              <span className="polaroid-caption-text">{placement.boardNote}</span>
            ) : (
              <span className="polaroid-placeholder">double-click to write…</span>
            )}
          </div>
        )}

        {libraryItem.type === "video" && libraryItem.originalUrl && (
          <div className="placement-video-wrap">
            <video
              className="placement-video"
              src={libraryItem.originalUrl}
              controls
              playsInline
              preload="metadata"
              onPointerDown={(e) => e.stopPropagation()}
            />
            <div className="placement-video-bar" title={libraryItem.title}>
              {libraryItem.title}
            </div>
          </div>
        )}

        {libraryItem.type === "bookmark" && (
          <div className="placement-bookmark">
            {imageSrc ? (
              <div className="placement-bookmark-thumb">
                <img
                  className="placement-img"
                  src={imageSrc}
                  alt={libraryItem.title}
                  draggable={false}
                  style={cropStyle}
                />
              </div>
            ) : (
              <div className="placement-bookmark-hero">
                <span className="placement-bookmark-icon" aria-hidden="true">
                  ↗
                </span>
              </div>
            )}
            <div className="placement-bookmark-info">
              <div className="placement-bookmark-title">{libraryItem.title}</div>
              {libraryItem.sourceUrl && (
                <a
                  className="placement-bookmark-link"
                  href={libraryItem.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {formatHostname(libraryItem.sourceUrl)}
                </a>
              )}
            </div>
          </div>
        )}

        {libraryItem.type === "note" && (
          <div className="placement-note-card">
            <div className="placement-note-title">{libraryItem.title}</div>
            <div className="placement-note-content">{libraryItem.content ?? ""}</div>
          </div>
        )}

        {renderFooter?.(placement)}
      </div>

      {!isPolaroid && (editingCaption || placement.boardNote.trim().length > 0) && (
        <div
          className="placement-caption-strip"
          data-testid="placement-caption"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => {
            if (!editingCaption) {
              e.stopPropagation();
              onStartEditCaption?.(placement);
            }
          }}
        >
          {editingCaption ? (
            <input
              ref={captionInputRef}
              type="text"
              className="placement-caption-input"
              aria-label="Placement caption"
              placeholder="Add board caption…"
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              onKeyDown={handleCaptionKeyDown}
              onBlur={handleCaptionBlur}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            />
          ) : (
            <div className="placement-caption-pill">{placement.boardNote}</div>
          )}
        </div>
      )}

      {selected && (
        <>
          <button
            type="button"
            className="handle-rotate"
            aria-label={`Rotate ${libraryItem.title}`}
            title="Drag to rotate"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPointerDownRotate(placement, e);
            }}
          />
          <button
            type="button"
            className="handle-resize"
            aria-label={`Resize ${libraryItem.title}`}
            title="Drag to resize"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPointerDownResize(placement, e);
            }}
          />
        </>
      )}
    </div>
  );
}
