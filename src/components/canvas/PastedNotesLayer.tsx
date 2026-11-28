import type { BoardElement } from "../../../shared/schemas";

export interface PastedNotesLayerProps {
  elements: BoardElement[];
}

export function PastedNotesLayer({ elements }: PastedNotesLayerProps) {
  const notes = elements.filter(
    (el): el is Extract<BoardElement, { kind: "note" }> => el.kind === "note",
  );

  if (notes.length === 0) return null;

  return (
    <>
      {notes.map((note) => {
        const { payload } = note;
        const isTransparent = payload.bgColor === "transparent";
        return (
          <div
            key={note.id}
            className={`canvas-pasted-note font-${payload.font}`}
            data-testid={`board-element-${note.id}`}
            data-element-id={note.id}
            data-element-kind="note"
            style={{
              left: `${payload.x}px`,
              top: `${payload.y}px`,
              width: `${payload.w}px`,
              height: `${payload.h}px`,
              transform: payload.rotation ? `rotate(${payload.rotation}deg)` : undefined,
              zIndex: note.z,
              fontSize: `${payload.fontSizePt}pt`,
              color: payload.textColor,
              backgroundColor: isTransparent ? "transparent" : payload.bgColor,
              boxShadow: isTransparent ? "none" : undefined,
            }}
          >
            {payload.text}
          </div>
        );
      })}
    </>
  );
}
