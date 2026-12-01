import { useState } from "react";
import DeleteButton from "./DeleteButton";

export const PROJECT_COLORS = [
  "#e76f51",
  "#f4a261",
  "#e9c46a",
  "#2a9d8f",
  "#4d9de0",
  "#9b5de5",
  "#f15bb5",
  "#8d99ae",
];

function ProjectForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState(initial?.color ?? PROJECT_COLORS[0]);

  function submit(e) {
    e.preventDefault();
    if (name.trim()) onSubmit(name.trim(), color);
  }

  return (
    <form className="project-form" onSubmit={submit}>
      <input
        autoFocus
        placeholder="Project name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
      />
      <div className="swatches" role="radiogroup" aria-label="Project colour">
        {PROJECT_COLORS.map((c) => (
          <button
            type="button"
            key={c}
            role="radio"
            aria-checked={c === color}
            aria-label={`Colour ${c}`}
            className={`swatch ${c === color ? "selected" : ""}`}
            style={{ background: c }}
            onClick={() => setColor(c)}
          />
        ))}
      </div>
      <div className="form-actions">
        <button type="submit" className="start" disabled={!name.trim()}>
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function Sidebar({
  projects,
  selectedId,
  onSelect,
  onCreate,
  onUpdate,
  onDelete,
  onOpenSettings,
}) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <span className="brand">FOCUS FLOAT</span>
        <button
          className="icon-btn"
          aria-label="Settings"
          title="Adjust focus and break times"
          onClick={onOpenSettings}
        >
          ⚙
        </button>
      </div>

      <div className="section-label">PROJECTS</div>

      <ul className="project-list">
        {projects.map((p) =>
          editingId === p.id ? (
            <li key={p.id}>
              <ProjectForm
                initial={p}
                submitLabel="Save"
                onSubmit={async (name, color) => {
                  await onUpdate(p.id, name, color);
                  setEditingId(null);
                }}
                onCancel={() => setEditingId(null)}
              />
            </li>
          ) : (
            <li
              key={p.id}
              className={`project-item ${p.id === selectedId ? "active" : ""}`}
            >
              <button className="project-select" onClick={() => onSelect(p.id)}>
                <span className="dot" style={{ background: p.color }} />
                <span className="project-name">{p.name}</span>
                <span className="count" title="Open tasks">
                  {p.task_count - p.done_count || ""}
                </span>
              </button>
              <span className="row-actions">
                <button
                  className="icon-btn"
                  aria-label={`Edit ${p.name}`}
                  title="Rename / colour"
                  onClick={() => setEditingId(p.id)}
                >
                  ✎
                </button>
                <DeleteButton
                  label={p.name}
                  title="Delete project"
                  onConfirm={() => onDelete(p.id)}
                />
              </span>
            </li>
          ),
        )}
      </ul>

      {adding ? (
        <ProjectForm
          submitLabel="Add"
          onSubmit={async (name, color) => {
            await onCreate(name, color);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <button className="add-project" onClick={() => setAdding(true)}>
          + Add project
        </button>
      )}
    </aside>
  );
}
