import { useState } from "react";
import {
  DEFAULT_MINUTES,
  MAX_MINUTES,
  MIN_MINUTES,
  clampMinutes,
} from "./useTimer";

const SETTINGS_FIELDS = [
  { key: "focus", label: "Focus" },
  { key: "break", label: "Break" },
  { key: "longBreak", label: "Long break" },
];

export default function Settings({ minutes, onSave, onCancel }) {
  const [draft, setDraft] = useState(minutes);

  function changeDraft(key, value) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  function save() {
    onSave({
      focus: clampMinutes(draft.focus),
      break: clampMinutes(draft.break),
      longBreak: clampMinutes(draft.longBreak),
    });
  }

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <main
        className="panel settings"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Settings"
      >
        <header>SETTINGS</header>

        <div className="fields">
          {SETTINGS_FIELDS.map(({ key, label }) => (
            <div className="field" key={key}>
              <label htmlFor={`min-${key}`}>{label}</label>
              <div className="stepper">
                <button
                  aria-label={`Decrease ${label}`}
                  onClick={() =>
                    changeDraft(key, clampMinutes(Number(draft[key]) - 1))
                  }
                >
                  −
                </button>
                <input
                  id={`min-${key}`}
                  type="number"
                  inputMode="numeric"
                  min={MIN_MINUTES}
                  max={MAX_MINUTES}
                  value={draft[key]}
                  onChange={(e) => changeDraft(key, e.target.value)}
                  onBlur={(e) => changeDraft(key, clampMinutes(e.target.value))}
                  onKeyDown={(e) => e.key === "Enter" && save()}
                />
                <button
                  aria-label={`Increase ${label}`}
                  onClick={() =>
                    changeDraft(key, clampMinutes(Number(draft[key]) + 1))
                  }
                >
                  +
                </button>
              </div>
              <span className="unit">min</span>
            </div>
          ))}
        </div>

        <button className="link" onClick={() => setDraft({ ...DEFAULT_MINUTES })}>
          Restore defaults
        </button>

        <div className="controls">
          <button className="start" onClick={save}>
            Save
          </button>
          <button onClick={onCancel}>Cancel</button>
        </div>
      </main>
    </div>
  );
}
