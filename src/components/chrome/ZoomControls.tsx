export interface ZoomControlsProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  drawerSideOpen?: boolean;
}

export function ZoomControls({
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  drawerSideOpen = false,
}: ZoomControlsProps) {
  const percent = Math.round(zoom * 100);

  return (
    <div
      className={`va-pill va-zoom-pill${drawerSideOpen ? " drawer-open" : ""}`}
      role="group"
      aria-label="Zoom controls"
    >
      <button
        type="button"
        className="va-pill-btn va-zoom-btn"
        aria-label="Zoom out"
        title="Zoom out"
        onClick={onZoomOut}
      >
        −
      </button>
      <button
        type="button"
        className="va-pill-btn va-zoom-readout"
        aria-label="Reset zoom"
        title="Reset zoom and center view"
        onClick={onResetZoom}
      >
        {percent}%
      </button>
      <button
        type="button"
        className="va-pill-btn va-zoom-btn"
        aria-label="Zoom in"
        title="Zoom in"
        onClick={onZoomIn}
      >
        +
      </button>
    </div>
  );
}
