import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Chevron from "./Chevron.jsx";

/**
 * Choose one from a list, drawn like the rest of the app instead of by the
 * browser. Options are { value, name, note, label }: name and note are shown
 * in the list, label (or else name) in the closed field.
 */
export default function Picker({ options, value, onChange, placeholder, ...rest }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const field = useRef(null);
  const list = useRef(null);
  const typed = useRef({ text: "", when: 0 });
  const chosen = options.findIndex((o) => o.value === value);
  const text = (o) => o.label || o.name;

  function show() {
    setAt(Math.max(chosen, 0));
    setOpen(true);
    field.current.focus(); // Safari does not focus a button when it is clicked
  }
  function pick(option) {
    setOpen(false);
    if (option) onChange(option.value);
  }

  // Fixed to the window, so a dialog does not cut the list off. It goes to the
  // side with room: under the field, or above it near the bottom of the window.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const box = field.current.getBoundingClientRect();
      const el = list.current;
      const under = window.innerHeight - box.bottom - 16;
      const above = box.top - 16;
      const up = under < Math.min(el.scrollHeight + 2, 240) && above > under;
      Object.assign(el.style, {
        left: `${box.left}px`, width: `${box.width}px`, maxHeight: `${Math.min(up ? above : under, 480)}px`,
        top: up ? "auto" : `${box.bottom + 4}px`, bottom: up ? `${window.innerHeight - box.top + 4}px` : "auto",
      });
    };
    const away = (e) => { if (!field.current.contains(e.target) && !list.current.contains(e.target)) setOpen(false); };
    const moved = (e) => { if (e.target !== list.current) place(); };
    place();
    window.addEventListener("resize", place);
    document.addEventListener("scroll", moved, true);
    document.addEventListener("pointerdown", away, true);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", moved, true);
      document.removeEventListener("pointerdown", away, true);
    };
  }, [open]);

  useEffect(() => { if (open) list.current.children[at]?.scrollIntoView({ block: "nearest" }); }, [open, at]);

  function onKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const last = options.length - 1;
    const steps = { ArrowDown: Math.min(at + 1, last), ArrowUp: Math.max(at - 1, 0), Home: 0, End: last };
    const letter = e.key.length === 1 && (e.key !== " " || (typed.current.text && Date.now() - typed.current.when < 700));
    if (letter) {
      // Typing the first letters goes to that option, as in any other list.
      const now = Date.now();
      const soFar = (now - typed.current.when < 700 ? typed.current.text : "") + e.key.toLowerCase();
      typed.current = { text: soFar, when: now };
      const found = options.findIndex((o) => [o.name, ...o.name.split(/\s+/)].some((w) => w.toLowerCase().startsWith(soFar)));
      if (!open) show();
      if (found >= 0) setAt(found);
    } else if (!open && ["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) show();
    else if (open && e.key in steps) setAt(steps[e.key]);
    else if (open && (e.key === "Enter" || e.key === " ")) pick(options[at]);
    else if (open && e.key === "Escape") { e.stopPropagation(); setOpen(false); }
    else return;
    e.preventDefault();
  }

  return (
    <span className="g-picker">
      <button
        type="button" ref={field} className="g-picker-field" role="combobox" aria-haspopup="listbox" aria-expanded={open}
        aria-controls={open ? listId : undefined} aria-activedescendant={open ? `${listId}-${at}` : undefined}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown} onBlur={() => setOpen(false)} {...rest}
      >
        <span className={chosen < 0 ? "g-picker-text none" : "g-picker-text"}>{chosen < 0 ? placeholder : text(options[chosen])}</span>
        <Chevron />
      </button>
      {open && (
        // Without preventDefault the field would lose focus, and a label around it would open the list again.
        <span className="g-options" role="listbox" id={listId} ref={list} aria-labelledby={rest["aria-labelledby"]} onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.preventDefault()}>
          {options.map((o, i) => (
            <span key={o.value} id={`${listId}-${i}`} role="option" aria-selected={i === chosen} className={i === at ? "at" : undefined} onMouseMove={() => i !== at && setAt(i)} onClick={() => pick(o)}>
              <span className="g-option-name">{o.name}</span>
              {o.note && <span className="g-soft">{o.note}</span>}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
