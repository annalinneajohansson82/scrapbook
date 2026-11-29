import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type { BoardElement, NotePayload, PageBackground } from "../../../shared/schemas";
import { defaultInkForBoard, isColorDark } from "../../../shared/domain/inkAdaptation";
import { DARK_INK, INK_COLORS, LIGHT_INK, PAPER_COLORS } from "../../../shared/tokens";
import type { CanvasTool } from "../chrome/LeftToolbar";
import { FontSelect, PtStepper } from "../chrome/TypographyControls";
import type { SelectionEntityKind } from "../../state/useSelection";
import type { Camera } from "../../utils/coords";

export type NoteBoardElement = Extract<BoardElement, { kind: "note" }>;

const MIN_NOTE_WIDTH = 80;
const MIN_NOTE_HEIGHT = 48;

export interface NoteNodeProps {
  note: NoteBoardElement;
  selected: boolean;
  editing: boolean;
  snapCount?: number;
  onStartEdit: (id: string) => void;
  onCommitText: (id: string, text: string) => void;
  onCancelEdit: () => void;
  onPointerDownMove: (note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onPointerDownResize: (note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onPointerDownRotate: (note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
}

export function NoteNode({
  note,
  selected,
  editing,
  snapCount = 0,
  onStartEdit,
  onCommitText,
  onCancelEdit,
  onPointerDownMove,
  onPointerDownResize,
  onPointerDownRotate,
}: NoteNodeProps) {
  const { payload } = note;
  const isTransparent = payload.bgColor === "transparent";
  const [draft, setDraft] = useState(payload.text);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const committedRef = useRef(false);

  useEffect(() => {
    if (editing) {
      setDraft(payload.text);
      committedRef.current = false;
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          const len = el.value.length;
          el.setSelectionRange(len, len);
        }
      });
    }
  }, [editing, payload.text]);

  function finishEdit(nextText: string) {
    if (committedRef.current) return;
    committedRef.current = true;
    if (nextText !== payload.text) {
      onCommitText(note.id, nextText);
    } else {
      onCancelEdit();
    }
  }

  function handleEditorKeyDown(e: ReactKeyboardEvent<HTMLTextAreaElement>) {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      finishEdit(draft);
    } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      finishEdit(draft);
    }
  }

  return (
    <div
      className={`note-node${isTransparent ? " note-transparent" : ""}${
        selected ? " selected" : ""
      }${editing ? " editing" : ""}`}
      data-testid={`note-${note.id}`}
      data-note-id={note.id}
      data-element-id={note.id}
      data-element-kind="note"
      data-selected={selected ? "true" : "false"}
      data-snapped={snapCount > 0 ? "true" : "false"}
      data-snap-count={String(snapCount)}
      data-transparent={isTransparent ? "true" : "false"}
      data-font={payload.font}
      data-font-size-pt={String(payload.fontSizePt)}
      data-text-color={payload.textColor}
      data-bg-color={payload.bgColor}
      data-x={Math.round(payload.x)}
      data-y={Math.round(payload.y)}
      data-w={Math.round(payload.w)}
      data-h={Math.round(payload.h)}
      data-rotation={Math.round(payload.rotation)}
      data-z={note.z}
      role="group"
      aria-label={payload.text ? `Note: ${payload.text.slice(0, 40)}` : "Board Note"}
      style={{
        left: `${payload.x}px`,
        top: `${payload.y}px`,
        width: `${payload.w}px`,
        height: `${payload.h}px`,
        transform: `rotate(${payload.rotation}deg)`,
        zIndex: note.z,
      }}
      onPointerDown={(e) => {
        if (editing) {
          e.stopPropagation();
          return;
        }
        onPointerDownMove(note, e);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onStartEdit(note.id);
      }}
    >
      <div
        className={`note-card font-${payload.font}`}
        style={{
          backgroundColor: isTransparent ? "transparent" : payload.bgColor,
          color: payload.textColor,
          fontSize: `${payload.fontSizePt}pt`,
        }}
      >
        {editing ? (
          <textarea
            ref={textareaRef}
            className="note-editor"
            aria-label="Edit note text"
            value={draft}
            placeholder="Write a note…"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => finishEdit(draft)}
            onKeyDown={handleEditorKeyDown}
            onPointerDown={(e) => e.stopPropagation()}
          />
        ) : (
          <div className="note-body">
            {payload.text ? (
              payload.text
            ) : (
              <span className="note-placeholder">Double-click to write…</span>
            )}
          </div>
        )}
      </div>

      {selected && !editing && (
        <>
          <button
            type="button"
            className="handle-rotate"
            aria-label="Rotate note"
            title="Drag to rotate"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPointerDownRotate(note, e);
            }}
          />
          <button
            type="button"
            className="handle-resize"
            aria-label="Resize note"
            title="Drag to resize"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPointerDownResize(note, e);
            }}
          />
        </>
      )}
    </div>
  );
}

export interface NotesLayerProps {
  notes: NoteBoardElement[];
  camera: Camera;
  viewportRef: RefObject<HTMLDivElement | null>;
  activeTool: CanvasTool;
  editingNoteId: string | null;
  isSelected: (kind: SelectionEntityKind, id: string) => boolean;
  onSelectOnly: (kind: SelectionEntityKind, id: string) => void;
  onToggleSelect: (kind: SelectionEntityKind, id: string) => void;
  onStartEdit: (id: string) => void;
  onStopEdit: () => void;
  onPreviewNote: (id: string, payloadPatch: Partial<NotePayload>) => void;
  onCommitNote: (id: string, payloadPatch: Partial<NotePayload>) => Promise<void>;
  getSnapCount?: (id: string) => number;
  onCustomMoveStart?: (note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onCustomResizeStart?: (note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
  onCustomRotateStart?: (note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) => void;
}

export function NotesLayer({
  notes,
  camera,
  viewportRef,
  activeTool,
  editingNoteId,
  isSelected,
  onSelectOnly,
  onToggleSelect,
  onStartEdit,
  onStopEdit,
  onPreviewNote,
  onCommitNote,
  getSnapCount,
  onCustomMoveStart,
  onCustomResizeStart,
  onCustomRotateStart,
}: NotesLayerProps) {
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  function getViewportRect(): DOMRect {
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
  }

  function handleMoveStart(note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    if (activeTool === "pan") return;
    e.stopPropagation();

    if (e.shiftKey) {
      onToggleSelect("note", note.id);
      return;
    }

    onSelectOnly("note", note.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const originX = note.payload.x;
    const originY = note.payload.y;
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
      onPreviewNote(note.id, { x: nextX, y: nextY });
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (moved) {
        void onCommitNote(note.id, { x: nextX, y: nextY });
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleResizeStart(note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startW = note.payload.w;
    const startH = note.payload.h;
    let nextW = startW;
    let nextH = startH;
    let changed = false;

    function onMove(ev: PointerEvent) {
      const dxWorld = (ev.clientX - startClientX) / cameraRef.current.zoom;
      const dyWorld = (ev.clientY - startClientY) / cameraRef.current.zoom;
      nextW = Math.max(MIN_NOTE_WIDTH, Math.round(startW + dxWorld));
      nextH = Math.max(MIN_NOTE_HEIGHT, Math.round(startH + dyWorld));
      changed = true;
      onPreviewNote(note.id, { w: nextW, h: nextH });
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (changed) {
        void onCommitNote(note.id, { w: nextW, h: nextH });
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleRotateStart(note: NoteBoardElement, e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = getViewportRect();
    const centerWorldX = note.payload.x + note.payload.w / 2;
    const centerWorldY = note.payload.y + note.payload.h / 2;
    const centerClientX = rect.left + cameraRef.current.x + centerWorldX * cameraRef.current.zoom;
    const centerClientY = rect.top + cameraRef.current.y + centerWorldY * cameraRef.current.zoom;

    const startPointerAngle = Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX);
    const startRotation = note.payload.rotation;
    let nextRotation = startRotation;
    let changed = false;

    function onMove(ev: PointerEvent) {
      const angle = Math.atan2(ev.clientY - centerClientY, ev.clientX - centerClientX);
      const deltaDeg = ((angle - startPointerAngle) * 180) / Math.PI;
      nextRotation = Math.round(startRotation + deltaDeg);
      changed = true;
      onPreviewNote(note.id, { rotation: nextRotation });
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (changed) {
        void onCommitNote(note.id, { rotation: nextRotation });
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  return (
    <>
      {notes.map((note) => (
        <NoteNode
          key={note.id}
          note={note}
          selected={isSelected("note", note.id)}
          editing={editingNoteId === note.id}
          snapCount={getSnapCount ? getSnapCount(note.id) : 0}
          onStartEdit={(id) => {
            onSelectOnly("note", id);
            onStartEdit(id);
          }}
          onCommitText={(id, text) => {
            onStopEdit();
            void onCommitNote(id, { text });
          }}
          onCancelEdit={onStopEdit}
          onPointerDownMove={onCustomMoveStart ?? handleMoveStart}
          onPointerDownResize={onCustomResizeStart ?? handleResizeStart}
          onPointerDownRotate={onCustomRotateStart ?? handleRotateStart}
        />
      ))}
    </>
  );
}

function isDefaultInk(color: string): boolean {
  const lower = color.toLowerCase();
  return lower === DARK_INK.toLowerCase() || lower === LIGHT_INK.toLowerCase();
}

export interface NoteContextControlsProps {
  note: NoteBoardElement;
  pageBackground: PageBackground;
  onUpdateNote: (id: string, payloadPatch: Partial<NotePayload>) => void;
  onBringForward: (id: string) => void;
  onSendBackward: (id: string) => void;
  onPromoteNote: (id: string) => Promise<void>;
  onRemoveNote: (id: string) => void;
}

export function NoteContextControls({
  note,
  pageBackground,
  onUpdateNote,
  onBringForward,
  onSendBackward,
  onPromoteNote,
  onRemoveNote,
}: NoteContextControlsProps) {
  const { payload } = note;
  const [savingToLibrary, setSavingToLibrary] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setSavedNotice(false);
  }, [note.id]);

  function handleSelectPaperColor(bgColor: string) {
    const patch: Partial<NotePayload> = { bgColor };
    if (isDefaultInk(payload.textColor)) {
      if (bgColor === "transparent") {
        patch.textColor = defaultInkForBoard(pageBackground);
      } else {
        patch.textColor = isColorDark(bgColor) ? LIGHT_INK : DARK_INK;
      }
    }
    onUpdateNote(note.id, patch);
  }

  async function handlePromoteClick() {
    if (savingToLibrary) return;
    setSavingToLibrary(true);
    try {
      await onPromoteNote(note.id);
      setSavedNotice(true);
    } finally {
      setSavingToLibrary(false);
    }
  }

  return (
    <>
      <FontSelect
        ariaLabel="Note font"
        value={payload.font}
        onChange={(font) => onUpdateNote(note.id, { font })}
      />

      <PtStepper
        ariaLabel="Font size in pt"
        value={payload.fontSizePt}
        onChange={(fontSizePt) => onUpdateNote(note.id, { fontSizePt })}
      />

      <span className="va-divider" aria-hidden="true" />

      <div className="va-swatch-group" role="group" aria-label="Text color">
        <span className="va-swatch-label" aria-hidden="true">
          A
        </span>
        {INK_COLORS.map((color) => {
          const active = payload.textColor.toLowerCase() === color.toLowerCase();
          return (
            <button
              key={color}
              type="button"
              className={`va-color-swatch${active ? " active" : ""}`}
              aria-label={`Text color ${color}`}
              aria-pressed={active}
              title={`Text color ${color}`}
              data-color={color}
              style={{ backgroundColor: color }}
              onClick={() => onUpdateNote(note.id, { textColor: color })}
            />
          );
        })}
      </div>

      <span className="va-divider" aria-hidden="true" />

      <div className="va-swatch-group" role="group" aria-label="Paper background">
        <span className="va-swatch-label" aria-hidden="true">
          BG
        </span>
        {PAPER_COLORS.map((color) => {
          const isTransparent = color === "transparent";
          const active = payload.bgColor.toLowerCase() === color.toLowerCase();
          return (
            <button
              key={color}
              type="button"
              className={`va-color-swatch${isTransparent ? " va-swatch-transparent" : ""}${
                active ? " active" : ""
              }`}
              aria-label={isTransparent ? "Transparent background" : `Paper color ${color}`}
              aria-pressed={active}
              title={isTransparent ? "Transparent (frameless on page)" : `Paper ${color}`}
              data-color={color}
              style={isTransparent ? undefined : { backgroundColor: color }}
              onClick={() => handleSelectPaperColor(color)}
            />
          );
        })}
      </div>

      <span className="va-divider" aria-hidden="true" />

      <button
        type="button"
        className="va-pill-btn"
        aria-label="Bring forward"
        title="Bring forward"
        onClick={() => onBringForward(note.id)}
      >
        ↑
      </button>

      <button
        type="button"
        className="va-pill-btn"
        aria-label="Send back"
        title="Send back"
        onClick={() => onSendBackward(note.id)}
      >
        ↓
      </button>

      <span className="va-divider" aria-hidden="true" />

      <button
        type="button"
        className="va-pill-btn"
        disabled={savingToLibrary}
        onClick={() => void handlePromoteClick()}
      >
        {savedNotice ? "Saved to Library ✓" : "Save to Library"}
      </button>

      <button
        type="button"
        className="va-pill-btn danger"
        onClick={() => onRemoveNote(note.id)}
      >
        Remove
      </button>
    </>
  );
}
