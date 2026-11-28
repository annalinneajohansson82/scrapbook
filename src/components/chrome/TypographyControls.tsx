import { useEffect, useState } from "react";
import type { FontId } from "../../../shared/schemas";
import { FONT_LIST, PT_MAX, PT_MIN } from "../../../shared/tokens";

export function clampPt(value: number, min = PT_MIN, max = PT_MAX): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export interface FontSelectProps {
  value: FontId;
  onChange: (font: FontId) => void;
  ariaLabel?: string;
}

export function FontSelect({ value, onChange, ariaLabel = "Font" }: FontSelectProps) {
  return (
    <select
      className="va-font-select"
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value as FontId)}
    >
      {FONT_LIST.map((font) => (
        <option key={font.id} value={font.id}>
          {font.label}
        </option>
      ))}
    </select>
  );
}

export interface PtStepperProps {
  value: number;
  onChange: (nextPt: number) => void;
  min?: number;
  max?: number;
  step?: number;
  ariaLabel?: string;
}

export function PtStepper({
  value,
  onChange,
  min = PT_MIN,
  max = PT_MAX,
  step = 1,
  ariaLabel = "Font size in pt",
}: PtStepperProps) {
  const [draft, setDraft] = useState(String(Math.round(value)));

  useEffect(() => {
    setDraft(String(Math.round(value)));
  }, [value]);

  function commit(raw: string) {
    const parsed = Number.parseFloat(raw);
    if (Number.isNaN(parsed)) {
      setDraft(String(Math.round(value)));
      return;
    }
    const clamped = clampPt(parsed, min, max);
    setDraft(String(clamped));
    if (clamped !== value) {
      onChange(clamped);
    }
  }

  return (
    <div className="pt-stepper" role="group" aria-label="Font size controls">
      <button
        type="button"
        className="pt-stepper-btn"
        aria-label="Decrease font size"
        title="Decrease font size"
        disabled={value <= min}
        onClick={() => onChange(clampPt(value - step, min, max))}
      >
        −
      </button>

      <div className="pt-stepper-input-wrap">
        <input
          type="number"
          className="pt-stepper-input"
          aria-label={ariaLabel}
          min={min}
          max={max}
          value={draft}
          onChange={(e) => {
            const nextRaw = e.target.value;
            setDraft(nextRaw);
            const parsed = Number.parseFloat(nextRaw);
            if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
              onChange(Math.round(parsed));
            }
          }}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              commit(draft);
            }
          }}
        />
        <span className="pt-stepper-unit" aria-hidden="true">
          pt
        </span>
      </div>

      <button
        type="button"
        className="pt-stepper-btn"
        aria-label="Increase font size"
        title="Increase font size"
        disabled={value >= max}
        onClick={() => onChange(clampPt(value + step, min, max))}
      >
        +
      </button>
    </div>
  );
}
