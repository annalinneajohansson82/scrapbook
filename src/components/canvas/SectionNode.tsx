import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type {
  BoardElement,
  SectionBorder,
  SectionLabelStyle,
  SectionPayload,
} from "../../../shared/schemas";
import type { CanvasTool } from "../chrome/LeftToolbar";
import type { SelectionEntityKind } from "../../state/useSelection";
import type { Camera, Rect } from "../../utils/coords";

export type SectionBoardElement = Extract<BoardElement, { kind: "section" }>;

export const MIN_SECTION_WIDTH = 120;
export const MIN_SECTION_HEIGHT = 80;
export const DEFAULT_SECTION_WIDTH = 360;
export const DEFAULT_SECTION_HEIGHT = 260;

export const SECTION_BORDER_OPTIONS: ReadonlyArray<{ id: SectionBorder; label: string }> = [
  { id: "sketch", label: "Hand-Drawn" },
  { id: "dashed", label: "Dashed" },
  { id: "dotted", label: "Dotted" },
  { id: "solid", label: "Solid" },
  { id: "double", label: "Double Frame" },
  { id: "corners", label: "Photo Corners" },
  { id: "none", label: "Borderless" },
];

export const SECTION_LABEL_STYLE_OPTIONS: ReadonlyArray<{
  id: SectionLabelStyle;
  label: string;
}> = [
  { id: "tape", label: "Masking Tape" },
  { id: "pill", label: "Soft Pill" },
  { id: "tab", label: "Folder Tab" },
  { id: "underline", label: "Underlined" },
  { id: "plain", label: "Plain Text" },
];

function computeSectionBorderCss(borderStyle: SectionBorder, borderColor: string): CSSProperties {
  switch (borderStyle) {
    case "dashed":
      return { border: `2px dashed ${borderColor}` };
    case "dotted":
      return { border: `2px dotted ${borderColor}` };
    case "solid":
      return { border: `2px solid ${borderColor}` };
    case "double":
      return { border: `4px double ${borderColor}` };
    case "sketch":
    case "corners":
    case "none":
    default:
      return { border: "none" };
  }
}

export interface SectionNodeProps {
  section: SectionBoardElement;
  selected: boolean;
  editing: boolean;
  snapCount?: number;
  onStartEdit: (id: string) => void;
  onCommitLabel: (id: string, label: string) => void;
  onCancelEdit: () => void;
  onPointerDownMove: (section: SectionBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onPointerDownResize: (section: SectionBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
}

export function SectionNode({
  section,
  selected,
  editing,
  snapCount = 0,
  onStartEdit,
  onCommitLabel,
  onCancelEdit,
  onPointerDownMove,
  onPointerDownResize,
}: SectionNodeProps) {
  const { payload } = section;
  const [draft, setDraft] = useState(payload.label);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (editing) {
      setDraft(payload.label);
      finishedRef.current = false;
      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (el) {
          el.focus();
          el.select();
        }
      });
    }
  }, [editing, payload.label]);

  function commitRename(rawValue: string) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const nextLabel = rawValue.trim() || "Section";
    if (nextLabel !== payload.label) {
      onCommitLabel(section.id, nextLabel);
    } else {
      onCancelEdit();
    }
  }

  function cancelRename() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setDraft(payload.label);
    onCancelEdit();
  }

  function handleInputKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      commitRename(draft);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelRename();
    }
  }

  const borderCss = computeSectionBorderCss(payload.borderStyle, payload.borderColor);

  return (
    <div
      className={`canvas-section border-${payload.borderStyle}${selected ? " selected" : ""}${
        editing ? " editing" : ""
      }`}
      data-testid={`section-${section.id}`}
      data-section-id={section.id}
      data-element-id={section.id}
      data-element-kind="section"
      data-selected={selected ? "true" : "false"}
      data-snapped={snapCount > 0 ? "true" : "false"}
      data-snap-count={String(snapCount)}
      data-border-style={payload.borderStyle}
      data-border-color={payload.borderColor}
      data-label-style={payload.labelStyle}
      data-label-font={payload.labelFont}
      data-label-size-pt={String(payload.labelSizePt)}
      data-label-color={payload.labelColor}
      data-x={Math.round(payload.x)}
      data-y={Math.round(payload.y)}
      data-w={Math.round(payload.w)}
      data-h={Math.round(payload.h)}
      data-z={section.z}
      role="region"
      aria-label={`Section: ${payload.label || "Section"}`}
      style={{
        left: `${payload.x}px`,
        top: `${payload.y}px`,
        width: `${payload.w}px`,
        height: `${payload.h}px`,
        zIndex: section.z,
        ...borderCss,
      }}
      onPointerDown={(e) => {
        if (editing) {
          e.stopPropagation();
          return;
        }
        onPointerDownMove(section, e);
      }}
    >
      {payload.borderStyle === "sketch" && (
        <svg
          className="canvas-section-svg-border"
          data-border-svg="sketch"
          viewBox="0 0 200 140"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M4,8 Q100,2 195,7 Q199,70 194,134 Q100,138 6,133 Q1,70 4,8 Z"
            fill="none"
            stroke={payload.borderColor}
            strokeWidth="2.2"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            opacity="0.82"
          />
          <path
            d="M7,5 Q102,9 197,5 Q194,72 197,136 Q98,132 3,136 Q6,68 7,5 Z"
            fill="none"
            stroke={payload.borderColor}
            strokeWidth="1.1"
            vectorEffect="non-scaling-stroke"
            opacity="0.42"
          />
        </svg>
      )}

      {payload.borderStyle === "corners" && (
        <svg
          className="canvas-section-svg-border"
          data-border-svg="corners"
          viewBox="0 0 200 140"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M4,24 L4,4 L24,4 M176,4 L196,4 L196,24 M196,116 L196,136 L176,136 M24,136 L4,136 L4,116"
            fill="none"
            stroke={payload.borderColor}
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.88"
          />
        </svg>
      )}

      <div
        className={`canvas-section-label label-${payload.labelStyle} font-${payload.labelFont}`}
        data-section-label="true"
        style={{
          fontSize: `${payload.labelSizePt}pt`,
          color: payload.labelColor,
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onStartEdit(section.id);
        }}
      >
        {editing ? (
          <input
            ref={inputRef}
            type="text"
            className="canvas-section-label-input"
            aria-label="Section heading"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => commitRename(draft)}
            onKeyDown={handleInputKeyDown}
            onPointerDown={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="canvas-section-label-text">{payload.label}</span>
        )}
      </div>

      {selected && !editing && (
        <button
          type="button"
          className="handle-resize"
          aria-label="Resize section"
          title="Drag to resize section"
          onPointerDown={(e) => {
            e.stopPropagation();
            onPointerDownResize(section, e);
          }}
        />
      )}
    </div>
  );
}

export interface SectionsLayerProps {
  sections: SectionBoardElement[];
  draftRect?: Rect | null;
  camera: Camera;
  activeTool: CanvasTool;
  editingSectionId: string | null;
  isSelected: (kind: SelectionEntityKind, id: string) => boolean;
  onSelectOnly: (kind: SelectionEntityKind, id: string) => void;
  onToggleSelect: (kind: SelectionEntityKind, id: string) => void;
  onStartEdit: (id: string) => void;
  onStopEdit: () => void;
  onPreviewSection: (id: string, payloadPatch: Partial<SectionPayload>) => void;
  onCommitSection: (id: string, payloadPatch: Partial<SectionPayload>) => Promise<void>;
  getSnapCount?: (id: string) => number;
  onCustomMoveStart?: (section: SectionBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onCustomResizeStart?: (section: SectionBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
}

export function SectionsLayer({
  sections,
  draftRect,
  camera,
  activeTool,
  editingSectionId,
  isSelected,
  onSelectOnly,
  onToggleSelect,
  onStartEdit,
  onStopEdit,
  onPreviewSection,
  onCommitSection,
  getSnapCount,
  onCustomMoveStart,
  onCustomResizeStart,
}: SectionsLayerProps) {
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  function handleMoveStart(section: SectionBoardElement, e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    if (activeTool === "pan") return;
    if (activeTool !== "select") {
      // Allow drawing tools (like note, section, arrow, pen) to start on top of a section
      return;
    }
    e.stopPropagation();

    if (e.shiftKey) {
      onToggleSelect("section", section.id);
      return;
    }

    onSelectOnly("section", section.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const originX = section.payload.x;
    const originY = section.payload.y;
    let nextX = originX;
    let nextY = originY;
    let moved = false;

    function onMove(ev: PointerEvent) {
      const dxWorld = (ev.clientX - startClientX) / cameraRef.current.zoom;
      const dyWorld = (ev.clientY - startClientY) / cameraRef.current.zoom;
      if (dxWorld === 0 && dyWorld === 0) return;
      moved = true;
      nextX = Math.round(originX + dxWorld);
      nextY = Math.round(originY + dyWorld);
      onPreviewSection(section.id, { x: nextX, y: nextY });
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (moved) {
        void onCommitSection(section.id, { x: nextX, y: nextY });
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleResizeStart(section: SectionBoardElement, e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    e.preventDefault();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startW = section.payload.w;
    const startH = section.payload.h;
    let nextW = startW;
    let nextH = startH;
    let changed = false;

    function onMove(ev: PointerEvent) {
      const dxWorld = (ev.clientX - startClientX) / cameraRef.current.zoom;
      const dyWorld = (ev.clientY - startClientY) / cameraRef.current.zoom;
      nextW = Math.max(MIN_SECTION_WIDTH, Math.round(startW + dxWorld));
      nextH = Math.max(MIN_SECTION_HEIGHT, Math.round(startH + dyWorld));
      changed = true;
      onPreviewSection(section.id, { w: nextW, h: nextH });
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (changed) {
        void onCommitSection(section.id, { w: nextW, h: nextH });
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  return (
    <div className="sections-layer">
      {sections.map((section) => (
        <SectionNode
          key={section.id}
          section={section}
          selected={isSelected("section", section.id)}
          editing={editingSectionId === section.id}
          snapCount={getSnapCount ? getSnapCount(section.id) : 0}
          onStartEdit={(id) => {
            onSelectOnly("section", id);
            onStartEdit(id);
          }}
          onCommitLabel={(id, label) => {
            onStopEdit();
            void onCommitSection(id, { label });
          }}
          onCancelEdit={onStopEdit}
          onPointerDownMove={onCustomMoveStart ?? handleMoveStart}
          onPointerDownResize={onCustomResizeStart ?? handleResizeStart}
        />
      ))}

      {draftRect && (
        <div
          className="canvas-section-draft"
          data-testid="section-draft"
          style={{
            left: `${draftRect.x}px`,
            top: `${draftRect.y}px`,
            width: `${draftRect.w}px`,
            height: `${draftRect.h}px`,
          }}
        />
      )}
    </div>
  );
}
