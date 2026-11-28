import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type {
  LibraryItem,
  PageBackground,
  PaperPattern,
  UpdatePageBackgroundInput,
} from "../../../shared/schemas";
import { PAGE_BG_DARK_SWATCHES, PAGE_BG_LIGHT_SWATCHES } from "../../../shared/tokens";
import type { ApiClient } from "../../api/client";

const PATTERN_OPTIONS: ReadonlyArray<{ value: PaperPattern; label: string }> = [
  { value: "dot", label: "Dot" },
  { value: "lined", label: "Lined" },
  { value: "graph", label: "Graph" },
  { value: "none", label: "None" },
];

export interface BackgroundPopoverProps {
  api: ApiClient;
  pageBackground: PageBackground;
  refreshSignal?: number;
  onUpdateBackground: (patch: UpdatePageBackgroundInput) => void;
  onUploadBackgroundImage: (file: File) => Promise<void>;
  onClose: () => void;
}

export function BackgroundPopover({
  api,
  pageBackground,
  refreshSignal = 0,
  onUpdateBackground,
  onUploadBackgroundImage,
  onClose,
}: BackgroundPopoverProps) {
  const [libraryImages, setLibraryImages] = useState<LibraryItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const hasImage = pageBackground.mode === "image" && Boolean(pageBackground.imageAssetKey);

  useEffect(() => {
    let cancelled = false;
    async function loadLibraryImages() {
      try {
        const res = await api.listLibrary({ limit: 50 });
        if (cancelled) return;
        setLibraryImages(res.items.filter((item) => item.type === "image" && Boolean(item.originalKey)));
      } catch {
        // Keep empty picker gracefully if library fetch fails
      }
    }
    void loadLibraryImages();
    return () => {
      cancelled = true;
    };
  }, [api, refreshSignal]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      await onUploadBackgroundImage(file);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      ref={popoverRef}
      className="va-bg-popover"
      role="dialog"
      aria-label="Page background"
      data-testid="background-popover"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="va-bg-header">
        <h2 className="va-bg-title">Page Background</h2>
        <button
          type="button"
          className="va-bg-close"
          aria-label="Close background popover"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <div className="va-bg-section">
        <span className="va-bg-section-label">Light Paper</span>
        <div className="va-bg-swatches-row" role="group" aria-label="Light paper swatches">
          {PAGE_BG_LIGHT_SWATCHES.map((hex) => {
            const active =
              pageBackground.mode === "color" &&
              pageBackground.color.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                className={`va-bg-swatch${active ? " active" : ""}`}
                aria-label={`Light swatch ${hex}`}
                aria-pressed={active}
                title={hex}
                data-swatch-color={hex}
                style={{ backgroundColor: hex }}
                onClick={() => onUpdateBackground({ mode: "color", color: hex })}
              />
            );
          })}
        </div>
      </div>

      <div className="va-bg-section">
        <span className="va-bg-section-label">Dark Paper &amp; Custom</span>
        <div className="va-bg-swatches-row" role="group" aria-label="Dark paper swatches">
          {PAGE_BG_DARK_SWATCHES.map((hex) => {
            const active =
              pageBackground.mode === "color" &&
              pageBackground.color.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                className={`va-bg-swatch${active ? " active" : ""}`}
                aria-label={`Dark swatch ${hex}`}
                aria-pressed={active}
                title={hex}
                data-swatch-color={hex}
                style={{ backgroundColor: hex }}
                onClick={() => onUpdateBackground({ mode: "color", color: hex })}
              />
            );
          })}

          <label className="va-bg-custom-color-label" title="Custom page color">
            <span aria-hidden="true">+</span>
            <input
              type="color"
              className="va-bg-custom-color-input"
              aria-label="Custom page color"
              value={pageBackground.color}
              onChange={(e) =>
                onUpdateBackground({ mode: "color", color: e.target.value })
              }
            />
          </label>
        </div>
      </div>

      <div className="va-bg-section">
        <span className="va-bg-section-label">Paper Pattern</span>
        <div className="va-bg-seg-group" role="group" aria-label="Paper pattern">
          {PATTERN_OPTIONS.map((opt) => {
            const active = pageBackground.pattern === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`va-bg-seg-btn${active ? " active" : ""}`}
                aria-pressed={active}
                onClick={() => onUpdateBackground({ pattern: opt.value })}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="va-bg-section">
        <span className="va-bg-section-label">Background Image</span>

        <div className="va-bg-upload-row">
          <button
            type="button"
            className="va-bg-upload-btn"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? "Uploading…" : "Upload local image"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="va-bg-file-input"
            aria-label="Upload background image"
            onChange={(e) => void handleFileChange(e)}
          />
        </div>

        {libraryImages.length > 0 ? (
          <div className="va-bg-library-grid" role="group" aria-label="Pick from Library">
            {libraryImages.map((item) => {
              const key = item.originalKey!;
              const active =
                pageBackground.mode === "image" && pageBackground.imageAssetKey === key;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`va-bg-library-thumb${active ? " active" : ""}`}
                  aria-label={`Use ${item.title} as background`}
                  aria-pressed={active}
                  title={item.title}
                  onClick={() =>
                    onUpdateBackground({
                      mode: "image",
                      imageAssetKey: key,
                    })
                  }
                >
                  <img
                    src={item.thumbUrl ?? item.originalUrl ?? `/api/v1/media/${key}`}
                    alt={item.title}
                    draggable={false}
                  />
                </button>
              );
            })}
          </div>
        ) : (
          <p className="va-bg-empty-hint">Upload images to pick from your Library.</p>
        )}

        {hasImage && (
          <>
            <div className="va-bg-seg-group cols-2" role="group" aria-label="Image fit">
              <button
                type="button"
                className={`va-bg-seg-btn${pageBackground.fit === "cover" ? " active" : ""}`}
                aria-pressed={pageBackground.fit === "cover"}
                onClick={() => onUpdateBackground({ fit: "cover" })}
              >
                Cover
              </button>
              <button
                type="button"
                className={`va-bg-seg-btn${pageBackground.fit === "tile" ? " active" : ""}`}
                aria-pressed={pageBackground.fit === "tile"}
                onClick={() => onUpdateBackground({ fit: "tile" })}
              >
                Tile
              </button>
            </div>

            <label className="va-bg-slider-row">
              <span className="va-bg-slider-header">
                <span>Dim overlay</span>
                <span>{Math.round((pageBackground.dim ?? 0.45) * 100)}%</span>
              </span>
              <input
                type="range"
                className="va-bg-slider"
                aria-label="Dim overlay"
                min={0}
                max={0.85}
                step={0.05}
                value={pageBackground.dim ?? 0.45}
                onChange={(e) =>
                  onUpdateBackground({ dim: Number(e.target.value) })
                }
              />
            </label>

            <button
              type="button"
              className="va-bg-remove-btn"
              onClick={() =>
                onUpdateBackground({
                  mode: "color",
                  imageAssetKey: null,
                })
              }
            >
              Remove background image
            </button>
          </>
        )}
      </div>
    </div>
  );
}
