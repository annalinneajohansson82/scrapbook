import type { ReactNode } from "react";

export type CanvasTool = "select" | "pan" | "section" | "note" | "arrow" | "pen" | "decor";

export interface LeftToolbarToolSlot {
  id: CanvasTool;
  icon: string;
  label: string;
  title: string;
  dividerBefore?: boolean;
}

const TOOL_SLOTS: LeftToolbarToolSlot[] = [
  { id: "select", icon: "↖", label: "Select", title: "Select & Move (V)" },
  { id: "pan", icon: "✋", label: "Pan", title: "Pan Canvas (H / Space)" },
  { id: "section", icon: "▢", label: "Section", title: "Labeled Section" },
  { id: "note", icon: "📝", label: "Note", title: "Board Note" },
  { id: "arrow", icon: "↗", label: "Arrow", title: "Hand-Drawn Arrow" },
  { id: "pen", icon: "✎", label: "Pen", title: "Freehand Sketch" },
  { id: "decor", icon: "✦", label: "Doodles & Lines", title: "Doodles & Lines", dividerBefore: true },
];

export interface LeftToolbarProps {
  activeTool: CanvasTool;
  onSelectTool: (tool: CanvasTool) => void;
  /** Tools currently wired and interactive; others remain visible as disabled slots until their tickets wire them. */
  enabledTools?: CanvasTool[];
  /** Optional popover rendered beside the left toolbar (e.g. Arrow picker, Ink pill, Doodles & Lines). */
  popoverSlot?: ReactNode;
}

const DEFAULT_ENABLED_TOOLS: CanvasTool[] = ["select", "pan"];

export function LeftToolbar({
  activeTool,
  onSelectTool,
  enabledTools = DEFAULT_ENABLED_TOOLS,
  popoverSlot,
}: LeftToolbarProps) {
  const enabledSet = new Set(enabledTools);

  return (
    <nav className="va-left-tools" aria-label="Canvas tools">
      {TOOL_SLOTS.map((slot) => {
        const isEnabled = enabledSet.has(slot.id);
        const isActive = activeTool === slot.id;

        return (
          <div key={slot.id} className="va-tool-slot">
            {slot.dividerBefore && <div className="va-tool-sep" aria-hidden="true" />}
            <button
              type="button"
              className={`va-tool-btn${isActive ? " active" : ""}`}
              aria-label={slot.label}
              aria-pressed={isActive}
              title={isEnabled ? slot.title : `${slot.title} (coming soon)`}
              disabled={!isEnabled}
              onClick={() => isEnabled && onSelectTool(slot.id)}
            >
              <span aria-hidden="true">{slot.icon}</span>
            </button>
          </div>
        );
      })}
      {popoverSlot}
    </nav>
  );
}
