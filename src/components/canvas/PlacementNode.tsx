import type { CSSProperties, PointerEvent, ReactNode } from "react";
import type { PlacementWithItem } from "../../../shared/schemas";

export interface PlacementNodeProps {
  placement: PlacementWithItem;
  selected: boolean;
  onPointerDownMove: (placement: PlacementWithItem, e: PointerEvent<HTMLElement>) => void;
  onPointerDownResize: (placement: PlacementWithItem, e: PointerEvent<HTMLElement>) => void;
  onPointerDownRotate: (placement: PlacementWithItem, e: PointerEvent<HTMLElement>) => void;
  /** Extension hooks for Ticket 04 (Photo Frames, Polaroid Chin, Crop) */
  extraClassName?: string;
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
  extraClassName,
  renderFrameOverlay,
  renderFooter,
}: PlacementNodeProps) {
  const { libraryItem } = placement;
  const imageSrc = libraryItem.originalUrl ?? libraryItem.thumbUrl ?? null;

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
      data-selected={selected ? "true" : "false"}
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
      {renderFrameOverlay?.(placement)}

      <div className="canvas-node-inner">
        {libraryItem.type === "image" && imageSrc && (
          <div className="placement-media-wrap">
            <img
              className="placement-img"
              src={imageSrc}
              alt={libraryItem.title}
              draggable={false}
              style={cropStyle}
            />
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
