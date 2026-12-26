import { useId, useState } from "react";

/** A name, with the people who came before offered as you type. */
export default function NameField({ value, people, onChange, onPick, ...rest }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const typed = value.trim().toLowerCase();
  const found = open && typed.length > 1
    ? people.filter((p) => p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(typed)) || p.name.toLowerCase().startsWith(typed)).slice(0, 5)
    : [];
  const pick = (p) => { onPick(p); setOpen(false); setAt(-1); };

  function onKeyDown(e) {
    if (!found.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setAt((at + (e.key === "ArrowDown" ? 1 : found.length + (at < 0 ? 0 : -1))) % found.length);
    } else if (e.key === "Enter" && found[at]) {
      e.preventDefault();
      pick(found[at]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <span className="g-namefield">
      <input
        value={value} maxLength={200} autoComplete="off" role="combobox" aria-autocomplete="list"
        aria-expanded={found.length > 0} aria-controls={listId} aria-activedescendant={found[at] ? `${listId}-${at}` : undefined}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setAt(-1); }}
        onBlur={() => setOpen(false)} onKeyDown={onKeyDown} {...rest}
      />
      {found.length > 0 && (
        <span className="g-found" role="listbox" id={listId}>
          {found.map((p, i) => (
            <span key={p.email} id={`${listId}-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); pick(p); }}>
              <span className="g-strong">{p.name}</span><span className="g-soft">{p.email}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
