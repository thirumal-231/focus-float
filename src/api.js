import { invoke } from "@tauri-apps/api/core";
import { mockInvoke } from "./mockApi";

export const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

// Inside Tauri every call goes to the Rust/SQLite backend. In a plain browser
// (e.g. `npm run dev` without Tauri) a localStorage mock keeps the UI usable.
const call = isTauri ? invoke : mockInvoke;

export const api = {
  listProjects: () => call("list_projects"),
  createProject: (name, color) => call("create_project", { name, color }),
  updateProject: (id, name, color) =>
    call("update_project", { id, name, color }),
  deleteProject: (id) => call("delete_project", { id }),

  listTasks: (projectId) => call("list_tasks", { projectId }),
  createTask: (projectId, title, estimate) =>
    call("create_task", { projectId, title, estimate }),
  updateTask: (task) =>
    call("update_task", {
      id: task.id,
      title: task.title,
      estimate: task.estimate,
      done: task.done,
    }),
  deleteTask: (id) => call("delete_task", { id }),

  recordPomodoro: (taskId, startedAt, durationSecs) =>
    call("record_pomodoro", { taskId, startedAt, durationSecs }),

  projectStats: (projectId, dayStarts) =>
    call("project_stats", { projectId, dayStarts }),
};

/** Local-midnight timestamps (ms) for the last `days` days, oldest first. */
export function lastDayStarts(days = 7) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const starts = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    starts.push(d.getTime());
  }
  return starts;
}
