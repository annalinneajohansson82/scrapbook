import { useEffect, useState, type KeyboardEvent } from "react";
import { PT_MAX, PT_MIN } from "../../../shared/tokens";

export interface PtStepperProps {
  value: number;
  onChange: (nextPt: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
}

function clampPt(raw: number, min: number, max: number): number {
  if (!Number.isFinite(raw)) return min;
  return Math.max(min, Math.min(max, Math.round(raw)));
}

export function PtStepper({
  value,
  onChange,
  min = PT_MIN,
  max = PT_MAX,
  step = 1,
  label = "Font size",
}: PtStepperProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  function commit(rawText: string) {
    const parsed = Number(rawText.trim());
    if (rawText.trim() === "" || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = clampPt(parsed, min, max);
    setDraft(String(clamped));
    if (clamped !== value) {
      onChange(clamped);
    }
  }

  function handleStep(delta: number) {
    const next = clampPt(value + delta, min, max);
    setDraft(String(next));
    if (next !== value) {
      onChange(next);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      commit(draft);
      e.currentTarget.blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDraft(String(value));
      e.currentTarget.blur();
    }
  }

  return (
    <div className="pt-stepper" role="group" aria-label={`${label} stepper`}>
      <button
        type="button"
        className="pt-stepper-btn"
        aria-label={`Decrease ${label.toLowerCase()}`}
        title={`Decrease ${label.toLowerCase()}`}
        disabled={value <= min}
        onClick={() => handleStep(-step)}
      >
        −
      </button>
      <input
        type="number"
        className="pt-stepper-input"
        aria-label={`${label} (pt)`}
        min={min}
        max={max}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => commit(draft)}
        onKeyDown={handleKeyDown}
      />
      <span className="pt-stepper-unit" aria-hidden="true">
        pt
      </span>
      <button
        type="button"
        className="pt-stepper-btn"
        aria-label={`Increase ${label.toLowerCase()}`}
        title={`Increase ${label.toLowerCase()}`}
        disabled={value >= max}
        onClick={() => handleStep(step)}
      >
        +
      </button>
    </div>
  );
}
