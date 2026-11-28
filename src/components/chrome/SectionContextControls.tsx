import type {
  SectionBorder,
  SectionLabelStyle,
  SectionPayload,
} from "../../../shared/schemas";
import { INK_COLORS } from "../../../shared/tokens";
import {
  SECTION_BORDER_OPTIONS,
  SECTION_LABEL_STYLE_OPTIONS,
  type SectionBoardElement,
} from "../canvas/SectionNode";
import { FontSelect, PtStepper } from "./TypographyControls";

export interface SectionContextControlsProps {
  section: SectionBoardElement;
  onUpdateSection: (id: string, payloadPatch: Partial<SectionPayload>) => void;
  onStartRename: (id: string) => void;
  onRemoveSection: (id: string) => void;
}

export function SectionContextControls({
  section,
  onUpdateSection,
  onStartRename,
  onRemoveSection,
}: SectionContextControlsProps) {
  const { payload } = section;

  return (
    <>
      <select
        className="va-font-select"
        aria-label="Section border style"
        title="Border style"
        value={payload.borderStyle}
        onChange={(e) =>
          onUpdateSection(section.id, { borderStyle: e.target.value as SectionBorder })
        }
      >
        {SECTION_BORDER_OPTIONS.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>

      <select
        className="va-font-select"
        aria-label="Section heading look"
        title="Heading look"
        value={payload.labelStyle}
        onChange={(e) =>
          onUpdateSection(section.id, { labelStyle: e.target.value as SectionLabelStyle })
        }
      >
        {SECTION_LABEL_STYLE_OPTIONS.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>

      <FontSelect
        ariaLabel="Section heading font"
        value={payload.labelFont}
        onChange={(labelFont) => onUpdateSection(section.id, { labelFont })}
      />

      <PtStepper
        ariaLabel="Heading font size in pt"
        value={payload.labelSizePt}
        onChange={(labelSizePt) => onUpdateSection(section.id, { labelSizePt })}
      />

      <span className="va-divider" aria-hidden="true" />

      <div className="va-swatch-group" role="group" aria-label="Section color">
        {INK_COLORS.map((color) => {
          const active = payload.borderColor.toLowerCase() === color.toLowerCase();
          return (
            <button
              key={color}
              type="button"
              className={`va-color-swatch${active ? " active" : ""}`}
              aria-label={`Section color ${color}`}
              aria-pressed={active}
              title={`Section color ${color}`}
              data-color={color}
              style={{ backgroundColor: color }}
              onClick={() =>
                onUpdateSection(section.id, { borderColor: color, labelColor: color })
              }
            />
          );
        })}
      </div>

      <span className="va-divider" aria-hidden="true" />

      <button
        type="button"
        className="va-pill-btn"
        onClick={() => onStartRename(section.id)}
      >
        Rename
      </button>

      <button
        type="button"
        className="va-pill-btn danger"
        onClick={() => onRemoveSection(section.id)}
      >
        Remove
      </button>
    </>
  );
}
