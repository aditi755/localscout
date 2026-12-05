"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon } from "./explore/icons";

export type PickOption = { value: string; label: string; hint?: string; art?: ReactNode };

const POPOVER_MAX = 320;

/**
 * An inline dropdown that sits inside a sentence ("I want to open a [café] in [Pune]").
 * Opens a soft card of choices; works with arrow keys, Enter and Escape.
 */
export function Picker({ label, placeholder, options, value, onChange, shown, loading = false }: {
  label: string;
  placeholder: string;
  options: PickOption[];
  value: string | null;
  onChange: (value: string) => void;
  /** Text on the button once chosen, if it should differ from the option label. */
  shown?: string;
  loading?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [shift, setShift] = useState(0);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const chosen = options.find((o) => o.value === value);

  const show = () => {
    // Keep the card on screen when the button sits near the right edge of a phone.
    const left = wrap.current?.getBoundingClientRect().left ?? 0;
    const width = Math.min(POPOVER_MAX, window.innerWidth - 24);
    setShift(Math.max(12 - left, Math.min(0, window.innerWidth - 12 - (left + width))));
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const pick = (o: PickOption) => {
    onChange(o.value);
    close();
  };

  useEffect(() => {
    if (!open) return;
    list.current?.focus();
    const away = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);

  const onListKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    const moves: Record<string, () => void> = {
      ArrowDown: () => setActive((a) => Math.min(a + 1, last)),
      ArrowUp: () => setActive((a) => Math.max(a - 1, 0)),
      Home: () => setActive(0),
      End: () => setActive(last),
      Enter: () => options[active] && pick(options[active]),
      " ": () => options[active] && pick(options[active]),
      Escape: () => close(),
    };
    if (e.key === "Tab") { setOpen(false); return; }
    if (moves[e.key]) { e.preventDefault(); moves[e.key](); }
  };

  return (
    <span ref={wrap} className="relative inline-block align-middle">
      <button ref={button} type="button" aria-haspopup="listbox" aria-expanded={open}
        aria-label={`${label}: ${chosen?.label ?? "not chosen yet"}`}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(); } }}
        className={`inline-flex min-h-11 items-center gap-2 rounded-2xl py-1 pr-3 text-left leading-tight transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage ${chosen
          ? "bg-sage-wash pl-1.5 font-bold text-sage-deep hover:bg-[#dde8df]"
          : "border border-dashed border-sage bg-card pl-3 font-semibold text-ink-soft hover:bg-sage-wash/60"}`}>
        {chosen?.art}
        <span>{chosen ? (shown ?? chosen.label) : placeholder}</span>
        <svg viewBox="0 0 12 8" className={`h-2 w-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <ul ref={list} role="listbox" tabIndex={-1} aria-label={label}
          aria-activedescendant={options.length ? `${id}-${active}` : undefined}
          onKeyDown={onListKey}
          style={{ left: shift, width: `min(${POPOVER_MAX}px, calc(100vw - 24px))` }}
          className="absolute top-full z-30 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-line bg-card p-1.5 text-base leading-normal shadow-[0_14px_40px_rgb(61_58_53/0.12)] outline-none">
          {loading && <li className="px-3 py-2 text-sm text-ink-soft">Loading…</li>}
          {options.map((o, i) => {
            const selected = o.value === value;
            return (
              <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={selected}
                onPointerEnter={() => setActive(i)} onClick={() => pick(o)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 transition-colors ${i === active ? "bg-cream" : ""}`}>
                {o.art}
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block font-semibold text-ink">{o.label}</span>
                  {o.hint && <span className="text-xs text-ink-soft">{o.hint}</span>}
                </span>
                {selected && <Icon name="check" className="h-4 w-4 shrink-0 text-sage-deep" />}
              </li>
            );
          })}
        </ul>
      )}
    </span>
  );
}
