import { SESSIONS_BEFORE_LONG_BREAK, formatClock } from "./useTimer";
import { dragWindow } from "./window";

const LABELS = {
  focus: "TIME TO FOCUS",
  break: "TAKE A BREATHER",
  longBreak: "LONG BREAK",
};

function taskLabel(timer) {
  if (timer.activeTask) return timer.activeTask.title;
  return "No task selected — press ▶ on a task";
}

/** Full-width timer bar at the bottom of the main window. */
export function TimerBar({ timer, onMini }) {
  const { mode, seconds, running, started } = timer;
  return (
    <footer className={`timer-bar ${mode !== "focus" ? "on-break" : ""}`}>
      <div className="timer-info">
        <span className="session-label">{LABELS[mode]}</span>
        <span className="timer-task">{taskLabel(timer)}</span>
      </div>
      <span className="timer-clock">{formatClock(seconds)}</span>
      <div className="timer-controls">
        <button className="start" onClick={running ? timer.pause : timer.start}>
          {running ? "Pause" : started ? "Resume" : "Start"}
        </button>
        <button onClick={timer.reset}>Reset</button>
        {mode === "focus" ? (
          <button onClick={() => timer.switchMode("break")}>Break</button>
        ) : (
          <button onClick={() => timer.switchMode("focus")}>Skip</button>
        )}
        {timer.activeTask && <button onClick={timer.stop}>Stop</button>}
        <button
          className="icon-btn"
          aria-label="Mini mode"
          title="Collapse to floating timer"
          onClick={onMini}
        >
          ⤡
        </button>
      </div>
    </footer>
  );
}

/** The small always-on-top floating timer. */
export function MiniTimer({ timer, onExpand }) {
  const { mode, seconds, running, started, sessions } = timer;
  const status = running
    ? mode === "focus"
      ? `Session ${(sessions % SESSIONS_BEFORE_LONG_BREAK) + 1} of ${SESSIONS_BEFORE_LONG_BREAK}`
      : "Relax and recharge."
    : "Ready when you are.";

  return (
    <main className="panel mini" onMouseDown={dragWindow}>
      <header>
        FOCUS FLOAT
        <button
          className="gear"
          aria-label="Expand"
          title="Back to full window"
          onClick={onExpand}
        >
          ⤢
        </button>
      </header>

      <p className="mini-task" title={taskLabel(timer)}>
        {timer.activeTask ? timer.activeTask.title : "No task"}
      </p>

      <p className="session-label">{LABELS[mode]}</p>

      <h1>{formatClock(seconds)}</h1>

      <div className="controls">
        <button className="start" onClick={running ? timer.pause : timer.start}>
          {running ? "Pause" : started ? "Resume" : "Start"}
        </button>
        <button onClick={timer.reset}>Reset</button>
      </div>

      <p className="status">{status}</p>
    </main>
  );
}
