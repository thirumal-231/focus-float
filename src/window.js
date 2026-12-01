import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { isTauri } from "./api";

const MINI = new LogicalSize(320, 320);
const MAIN_MIN = new LogicalSize(720, 480);
let mainSize = new LogicalSize(960, 640);

/** Shrink to the small always-on-top floating timer. */
export async function enterMini() {
  if (!isTauri) return;
  const w = getCurrentWindow();
  try {
    const scale = await w.scaleFactor();
    mainSize = (await w.innerSize()).toLogical(scale);
  } catch {
    // keep the last known size
  }
  await w.setMinSize(null);
  await w.setResizable(false);
  await w.setDecorations(false);
  await w.setShadow(false);
  await w.setSize(MINI);
  await w.setAlwaysOnTop(true);
}

/**
 * Mouse-down handler that lets the user drag the frameless mini window by
 * any part of it that isn't a button.
 */
export function dragWindow(e) {
  if (!isTauri || e.button !== 0 || e.target.closest("button, input")) return;
  e.preventDefault();
  getCurrentWindow().startDragging().catch(console.error);
}

/** Restore the full window. */
export async function exitMini() {
  if (!isTauri) return;
  const w = getCurrentWindow();
  await w.setAlwaysOnTop(false);
  await w.setDecorations(true);
  await w.setShadow(true);
  await w.setResizable(true);
  await w.setSize(mainSize);
  await w.setMinSize(MAIN_MIN);
}
