import { useEffect, useState } from "react";

/**
 * ✕ button that asks "Delete?" inline before calling `onConfirm`.
 * (window.confirm is a no-op in Tauri's macOS webview, so we can't use it.)
 */
export default function DeleteButton({ label, title = "Delete", onConfirm }) {
  const [asking, setAsking] = useState(false);

  // Give up on the question if the user wanders off.
  useEffect(() => {
    if (!asking) return;
    const id = setTimeout(() => setAsking(false), 4000);
    return () => clearTimeout(id);
  }, [asking]);

  if (asking) {
    return (
      <span className="confirm-delete">
        <span>{title}?</span>
        <button
          className="confirm-yes"
          aria-label={`Confirm delete ${label}`}
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          Yes
        </button>
        <button className="confirm-no" onClick={() => setAsking(false)}>
          No
        </button>
      </span>
    );
  }

  return (
    <button
      className="icon-btn danger"
      aria-label={`Delete ${label}`}
      title={title}
      onClick={() => setAsking(true)}
    >
      ✕
    </button>
  );
}
