import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon.jsx';

// Mira's own dropdown (WAI-ARIA select-only combobox pattern), replacing the native system menu.
// options: [{ value, label, hint?, disabled? }]
export default function Select({ label, value, options, onChange, placeholder = 'Choose…' }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef(null);
  const button = useRef(null);
  const list = useRef(null);
  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex];

  const enabled = (i) => i >= 0 && i < options.length && !options[i].disabled;
  const step = (from, dir) => {
    for (let i = from + dir; i >= 0 && i < options.length; i += dir) if (enabled(i)) return i;
    return from;
  };
  const first = () => step(-1, 1);
  const last = () => step(options.length, -1);

  const openList = () => {
    setActive(enabled(selectedIndex) ? selectedIndex : first());
    setOpen(true);
  };
  const close = (focusButton = true) => {
    setOpen(false);
    if (focusButton) button.current?.focus();
  };
  const choose = (i) => {
    if (!enabled(i)) return;
    onChange(options[i].value);
    close();
  };

  useEffect(() => {
    if (!open) return;
    list.current?.focus();
    const outside = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useEffect(() => {
    if (open && active >= 0) list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const onButtonKey = (e) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      openList();
    }
  };
  const onListKey = (e) => {
    const keys = {
      ArrowDown: () => setActive((i) => step(i, 1)),
      ArrowUp: () => setActive((i) => step(i, -1)),
      Home: () => setActive(first()),
      End: () => setActive(last()),
      PageDown: () => setActive((i) => { let n = i; for (let k = 0; k < 8; k++) n = step(n, 1); return n; }),
      PageUp: () => setActive((i) => { let n = i; for (let k = 0; k < 8; k++) n = step(n, -1); return n; }),
      Enter: () => choose(active),
      ' ': () => choose(active),
      Escape: () => close(),
    };
    if (e.key === 'Tab') return close(false);
    if (!keys[e.key]) return;
    e.preventDefault();
    keys[e.key]();
  };

  return (
    <div className={`select ${open ? 'open' : ''}`} ref={root}>
      <span className="select-label" id={`${id}-label`}>{label}</span>
      <button
        type="button"
        ref={button}
        id={`${id}-button`}
        className="select-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-labelledby={`${id}-label ${id}-button`}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onButtonKey}
      >
        <span className={selected ? '' : 'select-placeholder'}>{selected ? selected.label : placeholder}</span>
        <Icon name="chevron" size={16} className="select-chevron" />
      </button>
      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          className="select-list"
          role="listbox"
          tabIndex={-1}
          aria-labelledby={`${id}-label`}
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          onKeyDown={onListKey}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-opt-${i}`}
              data-i={i}
              role="option"
              aria-selected={o.value === value}
              aria-disabled={o.disabled || undefined}
              className={`select-option ${i === active ? 'active' : ''}`}
              onPointerEnter={() => enabled(i) && setActive(i)}
              onClick={() => choose(i)}
            >
              <span>{o.label}</span>
              {o.hint && <small>{o.hint}</small>}
              {o.value === value && <Icon name="check" size={16} className="select-check" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
