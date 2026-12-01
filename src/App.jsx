import { useCallback, useEffect, useState } from "react";
import "./App.css";
import { api, lastDayStarts } from "./api";
import { useTimer } from "./useTimer";
import { enterMini, exitMini, initMainWindow } from "./window";
import Settings from "./Settings";
import Sidebar from "./Sidebar";
import TaskList from "./TaskList";
import StatsView from "./StatsView";
import { MiniTimer, TimerBar } from "./TimerBar";

const SELECTED_KEY = "focus-float:selected-project";

function loadSelected() {
  try {
    return Number(localStorage.getItem(SELECTED_KEY)) || null;
  } catch {
    return null;
  }
}

export default function App() {
  const [projects, setProjects] = useState([]);
  const [selectedId, setSelectedId] = useState(loadSelected);
  const [tasks, setTasks] = useState([]);
  const [stats, setStats] = useState(null);
  const [view, setView] = useState("tasks");
  const [mini, setMini] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [error, setError] = useState(null);
  const dayStarts = lastDayStarts(7);

  const refresh = useCallback(async () => {
    try {
      const ps = await api.listProjects();
      setProjects(ps);
      const id = ps.some((p) => p.id === selectedId)
        ? selectedId
        : (ps[0]?.id ?? null);
      if (id !== selectedId) setSelectedId(id);
      if (id == null) {
        setTasks([]);
        setStats(null);
        return;
      }
      const [ts, st] = await Promise.all([
        api.listTasks(id),
        api.projectStats(id, lastDayStarts(7)),
      ]);
      setTasks(ts);
      setStats(st);
    } catch (e) {
      setError(String(e));
    }
  }, [selectedId]);

  const timer = useTimer({
    onFocusComplete: async (task, secs) => {
      if (!task) return;
      try {
        await api.recordPomodoro(task.id, Date.now() - secs * 1000, secs);
      } catch (e) {
        setError(`Could not save pomodoro: ${e}`);
      }
      refresh();
    },
  });

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    initMainWindow().catch((e) => setError(`Window error: ${e}`));
  }, []);

  useEffect(() => {
    try {
      if (selectedId != null) localStorage.setItem(SELECTED_KEY, selectedId);
    } catch {
      // ignore
    }
  }, [selectedId]);

  // Keep the timer's task in sync with edits made in the list.
  const { activeTask, setActiveTask } = timer;
  useEffect(() => {
    if (!activeTask) return;
    const fresh = tasks.find((t) => t.id === activeTask.id);
    if (fresh && (fresh.title !== activeTask.title || fresh.done !== activeTask.done)) {
      setActiveTask(fresh);
    }
  }, [tasks, activeTask, setActiveTask]);

  useEffect(() => {
    document.documentElement.classList.toggle("mini-mode", mini);
  }, [mini]);

  async function run(action) {
    try {
      await action();
      setError(null);
    } catch (e) {
      setError(String(e));
    }
    await refresh();
  }

  async function toggleMini(next) {
    setMini(next);
    try {
      await (next ? enterMini() : exitMini());
    } catch (e) {
      setError(`Window error: ${e}`);
    }
  }

  const selected = projects.find((p) => p.id === selectedId) ?? null;

  if (mini) {
    return <MiniTimer timer={timer} onExpand={() => toggleMini(false)} />;
  }

  return (
    <div className="app">
      <Sidebar
        projects={projects}
        selectedId={selectedId}
        onSelect={(id) => {
          setSelectedId(id);
          setView("tasks");
        }}
        onCreate={(name, color) =>
          run(async () => {
            const id = await api.createProject(name, color);
            setSelectedId(id);
          })
        }
        onUpdate={(id, name, color) => run(() => api.updateProject(id, name, color))}
        onDelete={(id) =>
          run(async () => {
            await api.deleteProject(id);
            if (timer.activeTask?.project_id === id) timer.stop();
          })
        }
        onOpenSettings={() => setShowSettings(true)}
      />

      <section className="content">
        {selected ? (
          <>
            <div className="content-head">
              <h2>
                <span className="dot" style={{ background: selected.color }} />
                {selected.name}
              </h2>
              <div className="tabs" role="tablist">
                <button
                  role="tab"
                  aria-selected={view === "tasks"}
                  className={view === "tasks" ? "active" : ""}
                  onClick={() => setView("tasks")}
                >
                  Tasks
                </button>
                <button
                  role="tab"
                  aria-selected={view === "stats"}
                  className={view === "stats" ? "active" : ""}
                  onClick={() => setView("stats")}
                >
                  Stats
                </button>
              </div>
            </div>

            {error && (
              <p className="error" role="alert">
                {error}
                <button className="icon-btn" onClick={() => setError(null)}>
                  ✕
                </button>
              </p>
            )}

            <div className="content-body">
              {view === "tasks" ? (
                <TaskList
                  project={selected}
                  tasks={tasks}
                  stats={stats}
                  focusMinutes={timer.minutes.focus}
                  activeTaskId={timer.activeTask?.id}
                  running={timer.running}
                  onCreate={(title, estimate) =>
                    run(() => api.createTask(selected.id, title, estimate))
                  }
                  onUpdate={(task) =>
                    run(async () => {
                      await api.updateTask(task);
                      // Finishing the task you're timing ends its session.
                      if (task.done && timer.activeTask?.id === task.id) timer.stop();
                    })
                  }
                  onDelete={(id) =>
                    run(async () => {
                      await api.deleteTask(id);
                      if (timer.activeTask?.id === id) timer.stop();
                    })
                  }
                  onPlay={(task) => {
                    if (timer.activeTask?.id === task.id && timer.mode === "focus") {
                      timer.running ? timer.pause() : timer.start();
                    } else {
                      timer.startTask(task);
                    }
                  }}
                />
              ) : (
                <StatsView
                  project={selected}
                  tasks={tasks}
                  stats={stats}
                  dayStarts={dayStarts}
                  focusMinutes={timer.minutes.focus}
                />
              )}
            </div>
          </>
        ) : (
          <div className="empty-state">
            <h2>Welcome to Focus Float</h2>
            <p>Create a project in the sidebar to start adding tasks.</p>
            {error && <p className="error">{error}</p>}
          </div>
        )}

        <TimerBar timer={timer} onMini={() => toggleMini(true)} />
      </section>

      {showSettings && (
        <Settings
          minutes={timer.minutes}
          onSave={(next) => {
            timer.setMinutes(next);
            setShowSettings(false);
          }}
          onCancel={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
