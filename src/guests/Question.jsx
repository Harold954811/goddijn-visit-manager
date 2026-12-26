import { useEffect, useId, useRef, useState } from "react";

// A question over the page. Nothing changes until the "yes" button is pressed;
// Escape, the other button and a click outside all mean no. While the answer is
// being carried out it cannot be dismissed, and a failure stays on screen.
export default function Question({ title, yes, no, danger, canConfirm = true, onYes, onClose, children }) {
  const ref = useRef(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onYes();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="g-question"
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onClose(); }}
    >
      <div className="g-question-body">
        <h2 id={titleId}>{title}</h2>
        {children}
        {error && <p className="g-problem" role="alert">{error}</p>}
        <div className="g-answers">
          <button type="button" className={`g-button ${danger ? "danger" : ""}`} disabled={!canConfirm || busy} onClick={confirm}>
            {busy ? "One moment…" : yes}
          </button>
          <button type="button" className="g-button quiet" autoFocus disabled={busy} onClick={onClose}>{no}</button>
        </div>
      </div>
    </dialog>
  );
}

export function Switch({ label, hint, on, onChange }) {
  const id = useId();
  return (
    <div className="g-switch-row">
      <div>
        <span id={id} className="g-strong">{label}</span>
        {hint && <span className="g-soft">{hint}</span>}
      </div>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={id} className="g-switch" onClick={() => onChange(!on)}><span /></button>
    </div>
  );
}
