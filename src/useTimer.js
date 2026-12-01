import { useEffect, useRef, useState } from "react";

// Durations are stored in minutes; the timer works in seconds.
export const DEFAULT_MINUTES = {
  focus: 25,
  break: 5,
  longBreak: 15,
};

export const MIN_MINUTES = 1;
export const MAX_MINUTES = 120;
const STORAGE_KEY = "focus-float:durations";
export const SESSIONS_BEFORE_LONG_BREAK = 4;

export function clampMinutes(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return MIN_MINUTES;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, n));
}

function loadMinutes() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved === "object") {
      return {
        focus: clampMinutes(saved.focus ?? DEFAULT_MINUTES.focus),
        break: clampMinutes(saved.break ?? DEFAULT_MINUTES.break),
        longBreak: clampMinutes(saved.longBreak ?? DEFAULT_MINUTES.longBreak),
      };
    }
  } catch {
    // Ignore unreadable storage and fall back to defaults.
  }
  return { ...DEFAULT_MINUTES };
}

function saveMinutes(minutes) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(minutes));
  } catch {
    // Storage unavailable: the settings still apply for this run.
  }
}

function toSeconds(minutes) {
  return {
    focus: minutes.focus * 60,
    break: minutes.break * 60,
    longBreak: minutes.longBreak * 60,
  };
}

const sounds = {
  focusEnd: new Audio("/sounds/focus-end.mp3"),
  breakEnd: new Audio("/sounds/break-end.mp3"),
};

function playSound(name) {
  const audio = sounds[name];
  audio.currentTime = 0;
  audio.volume = 1;
  audio.play().catch(console.error);
}

export function formatClock(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

/**
 * Pomodoro timer. `onFocusComplete(task, durationSecs)` runs whenever a focus
 * phase reaches zero, with the task that was being worked on (or null).
 */
export function useTimer({ onFocusComplete } = {}) {
  const [minutes, setMinutesState] = useState(loadMinutes);
  const durations = toSeconds(minutes);
  const [mode, setMode] = useState("focus");
  const [seconds, setSeconds] = useState(() => durations.focus);
  const [running, setRunning] = useState(false);
  const [deadline, setDeadline] = useState(null);
  const [sessions, setSessions] = useState(0);
  const [activeTask, setActiveTask] = useState(null);

  const onCompleteRef = useRef(onFocusComplete);
  onCompleteRef.current = onFocusComplete;

  useEffect(() => {
    if (!running || deadline === null) return;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);

      if (remaining > 0) return;

      // Timer finished: play sound, then start the next phase automatically
      let nextMode;
      if (mode === "focus") {
        playSound("focusEnd");
        onCompleteRef.current?.(activeTask, durations.focus);
        const count = sessions + 1;
        setSessions(count);
        nextMode =
          count % SESSIONS_BEFORE_LONG_BREAK === 0 ? "longBreak" : "break";
      } else {
        playSound("breakEnd");
        nextMode = "focus";
      }

      setMode(nextMode);
      setSeconds(durations[nextMode]);
      setDeadline(Date.now() + durations[nextMode] * 1000);
    };

    tick();
    const intervalId = setInterval(tick, 250);

    return () => clearInterval(intervalId);
    // durations is derived from minutes, so minutes is the dependency.
  }, [running, deadline, mode, sessions, minutes, activeTask]);

  function start() {
    if (seconds === 0) return;
    setDeadline(Date.now() + seconds * 1000);
    setRunning(true);
  }

  function pause() {
    if (deadline !== null) {
      setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    }
    setRunning(false);
    setDeadline(null);
  }

  function reset() {
    setRunning(false);
    setDeadline(null);
    setSeconds(durations[mode]);
  }

  function switchMode(nextMode) {
    setRunning(false);
    setDeadline(null);
    setMode(nextMode);
    setSeconds(durations[nextMode]);
  }

  /** Begin a fresh focus session on `task`. */
  function startTask(task) {
    setActiveTask(task);
    setMode("focus");
    setSeconds(durations.focus);
    setDeadline(Date.now() + durations.focus * 1000);
    setRunning(true);
  }

  /** Stop the timer and let go of the current task. */
  function stop() {
    setActiveTask(null);
    switchMode("focus");
  }

  function setMinutes(next) {
    // If the current phase hasn't been started yet, show the new length now.
    // A running or paused countdown keeps going; new lengths apply next phase.
    const untouched = !running && seconds === durations[mode];
    setMinutesState(next);
    saveMinutes(next);
    if (untouched) setSeconds(next[mode] * 60);
  }

  const started = running || seconds !== durations[mode];

  return {
    minutes,
    setMinutes,
    durations,
    mode,
    seconds,
    running,
    started,
    sessions,
    activeTask,
    setActiveTask,
    start,
    pause,
    reset,
    switchMode,
    startTask,
    stop,
  };
}
