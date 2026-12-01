import { useState } from "react";
import DeleteButton from "./DeleteButton";

const MAX_ESTIMATE = 20;
const MAX_TOMATO_ICONS = 10;

export function formatDuration(totalSecs) {
  const mins = Math.round(totalSecs / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function clampEstimate(n) {
  return Math.min(MAX_ESTIMATE, Math.max(1, Math.round(Number(n)) || 1));
}

function EstimateStepper({ value, onChange }) {
  return (
    <div className="stepper estimate" title="Estimated pomodoros">
      <button
        type="button"
        aria-label="Fewer pomodoros"
        onClick={() => onChange(clampEstimate(value - 1))}
      >
        −
      </button>
      <span className="estimate-value">
        <span className="tomato filled" /> {value}
      </span>
      <button
        type="button"
        aria-label="More pomodoros"
        onClick={() => onChange(clampEstimate(value + 1))}
      >
        +
      </button>
    </div>
  );
}

function Tomatoes({ done, estimate }) {
  const total = Math.max(done, estimate);
  const label = `${done} of ${estimate} pomodoros`;
  if (total > MAX_TOMATO_ICONS) {
    return (
      <span className="tomatoes" title={label}>
        <span className="tomato filled" /> {done}/{estimate}
      </span>
    );
  }
  return (
    <span className="tomatoes" title={label} aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`tomato ${i < done ? "filled" : ""} ${
            i >= estimate ? "over" : ""
          }`}
        />
      ))}
    </span>
  );
}

function TaskRow({ task, active, running, onPlay, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [estimate, setEstimate] = useState(task.estimate);

  function beginEdit() {
    setTitle(task.title);
    setEstimate(task.estimate);
    setEditing(true);
  }

  async function save(e) {
    e?.preventDefault();
    if (!title.trim()) return;
    await onUpdate({ ...task, title: title.trim(), estimate });
    setEditing(false);
  }

  if (editing) {
    return (
      <li className="task editing">
        <form onSubmit={save} className="task-edit">
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
          />
          <EstimateStepper value={estimate} onChange={setEstimate} />
          <button type="submit" className="start" disabled={!title.trim()}>
            Save
          </button>
          <button type="button" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className={`task ${task.done ? "done" : ""} ${active ? "active" : ""}`}>
      <button
        className={`check ${task.done ? "checked" : ""}`}
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? "Mark as not done" : "Mark as done"}
        onClick={() => onUpdate({ ...task, done: !task.done })}
      >
        {task.done ? "✓" : ""}
      </button>
      <div className="task-main" onDoubleClick={beginEdit}>
        <span className="task-title">{task.title}</span>
        <Tomatoes done={task.completed_pomodoros} estimate={task.estimate} />
      </div>
      <span className="row-actions">
        <button
          className="icon-btn"
          aria-label={`Edit ${task.title}`}
          title="Edit"
          onClick={beginEdit}
        >
          ✎
        </button>
        <DeleteButton
          label={task.title}
          title="Delete task"
          onConfirm={() => onDelete(task.id)}
        />
      </span>
      {!task.done && (
        <button
          className={`play ${active && running ? "playing" : ""}`}
          aria-label={`Start pomodoro for ${task.title}`}
          title="Start pomodoro"
          onClick={() => onPlay(task)}
        >
          {active && running ? "●" : "▶"}
        </button>
      )}
    </li>
  );
}

export default function TaskList({
  project,
  tasks,
  stats,
  focusMinutes,
  activeTaskId,
  running,
  onCreate,
  onUpdate,
  onDelete,
  onPlay,
}) {
  const [title, setTitle] = useState("");
  const [estimate, setEstimate] = useState(1);
  const [showDone, setShowDone] = useState(false);

  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);

  async function add(e) {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreate(title.trim(), estimate);
    setTitle("");
    setEstimate(1);
  }

  const rowProps = (t) => ({
    task: t,
    active: t.id === activeTaskId,
    running,
    onPlay,
    onUpdate,
    onDelete,
  });

  return (
    <>
      {stats && (
        <div className="summary">
          <div className="summary-item">
            <strong>
              {formatDuration(stats.remaining_pomodoros * focusMinutes * 60)}
            </strong>
            <span>Estimated time</span>
          </div>
          <div className="summary-item">
            <strong>{stats.tasks_total - stats.tasks_done}</strong>
            <span>Tasks to complete</span>
          </div>
          <div className="summary-item">
            <strong>{formatDuration(stats.focus_secs)}</strong>
            <span>Elapsed time</span>
          </div>
          <div className="summary-item">
            <strong>{stats.tasks_done}</strong>
            <span>Completed tasks</span>
          </div>
        </div>
      )}

      <form className="add-task" onSubmit={add}>
        <span className="plus" style={{ color: project.color }}>
          +
        </span>
        <input
          placeholder={`Add a task to "${project.name}", press Enter to save`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <EstimateStepper value={estimate} onChange={setEstimate} />
      </form>

      {open.length === 0 && done.length === 0 && (
        <p className="empty">No tasks yet. Add one above.</p>
      )}

      <ul className="tasks">
        {open.map((t) => (
          <TaskRow key={t.id} {...rowProps(t)} />
        ))}
      </ul>

      {done.length > 0 && (
        <>
          <button className="link toggle-done" onClick={() => setShowDone((s) => !s)}>
            {showDone ? "Hide" : "Show"} completed tasks ({done.length})
          </button>
          {showDone && (
            <ul className="tasks">
              {done.map((t) => (
                <TaskRow key={t.id} {...rowProps(t)} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
