// Browser-only stand-in for the Rust commands, used when the UI runs outside
// Tauri (plain `npm run dev`). Mirrors the behavior of src-tauri/src/db.rs.
const KEY = "focus-float:mock-db";

function load() {
  try {
    const db = JSON.parse(localStorage.getItem(KEY));
    if (db && db.projects) return db;
  } catch {
    // fall through
  }
  return { nextId: 1, projects: [], tasks: [], pomodoros: [] };
}

function save(db) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // ignore
  }
}

function need(row, what) {
  if (!row) throw `${what} not found`;
  return row;
}

function clean(s) {
  const t = String(s ?? "").trim();
  if (!t) throw "Name cannot be empty";
  return t;
}

function withCompleted(db, t) {
  return {
    ...t,
    completed_pomodoros: db.pomodoros.filter((m) => m.task_id === t.id).length,
  };
}

const handlers = {
  list_projects(db) {
    return db.projects.map((p) => {
      const tasks = db.tasks.filter((t) => t.project_id === p.id);
      return {
        ...p,
        task_count: tasks.length,
        done_count: tasks.filter((t) => t.done).length,
        pomodoro_count: db.pomodoros.filter((m) => m.project_id === p.id)
          .length,
      };
    });
  },
  create_project(db, { name, color }) {
    const id = db.nextId++;
    db.projects.push({ id, name: clean(name), color, created_at: Date.now() });
    return id;
  },
  update_project(db, { id, name, color }) {
    const p = need(db.projects.find((p) => p.id === id), "Project");
    p.name = clean(name);
    p.color = color;
    return null;
  },
  delete_project(db, { id }) {
    need(db.projects.find((p) => p.id === id), "Project");
    db.projects = db.projects.filter((p) => p.id !== id);
    db.tasks = db.tasks.filter((t) => t.project_id !== id);
    db.pomodoros = db.pomodoros.filter((m) => m.project_id !== id);
    return null;
  },
  list_tasks(db, { projectId }) {
    return db.tasks
      .filter((t) => t.project_id === projectId)
      .map((t) => withCompleted(db, t));
  },
  create_task(db, { projectId, title, estimate }) {
    const id = db.nextId++;
    db.tasks.push({
      id,
      project_id: projectId,
      title: clean(title),
      estimate: Math.max(1, estimate),
      done: false,
      created_at: Date.now(),
      completed_at: null,
    });
    return id;
  },
  update_task(db, { id, title, estimate, done }) {
    const t = need(db.tasks.find((t) => t.id === id), "Task");
    t.completed_at = done ? (t.done ? t.completed_at : Date.now()) : null;
    t.title = clean(title);
    t.estimate = Math.max(1, estimate);
    t.done = done;
    return null;
  },
  delete_task(db, { id }) {
    need(db.tasks.find((t) => t.id === id), "Task");
    db.tasks = db.tasks.filter((t) => t.id !== id);
    db.pomodoros = db.pomodoros.filter((m) => m.task_id !== id);
    return null;
  },
  record_pomodoro(db, { taskId, startedAt, durationSecs }) {
    const t = need(db.tasks.find((t) => t.id === taskId), "Task");
    const id = db.nextId++;
    db.pomodoros.push({
      id,
      task_id: t.id,
      project_id: t.project_id,
      started_at: startedAt,
      duration_secs: durationSecs,
    });
    return id;
  },
  project_stats(db, { projectId, dayStarts }) {
    const poms = db.pomodoros.filter((m) => m.project_id === projectId);
    const tasks = handlers.list_tasks(db, { projectId });
    return {
      total_pomodoros: poms.length,
      focus_secs: poms.reduce((s, m) => s + m.duration_secs, 0),
      tasks_total: tasks.length,
      tasks_done: tasks.filter((t) => t.done).length,
      remaining_pomodoros: tasks
        .filter((t) => !t.done)
        .reduce((s, t) => s + Math.max(0, t.estimate - t.completed_pomodoros), 0),
      daily: dayStarts.map((start, i) => {
        const end = dayStarts[i + 1] ?? Infinity;
        return poms.filter((m) => m.started_at >= start && m.started_at < end)
          .length;
      }),
    };
  },
};

export async function mockInvoke(cmd, args = {}) {
  const db = load();
  const result = handlers[cmd](db, args);
  save(db);
  return result;
}
