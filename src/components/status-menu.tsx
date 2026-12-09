"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";

/**
 * Badge de estado que se puede cambiar con un clic.
 * `onChange` es una server action que recibe el estado nuevo.
 */
export function StatusMenu<S extends string>({
  value,
  options,
  labels,
  tones,
  onChange,
  label = "Cambiar estado",
}: {
  value: S;
  options: readonly S[];
  labels: Record<S, string>;
  tones: Record<S, string>;
  onChange: (status: S) => Promise<void>;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  // Posición fija en pantalla: así el menú no queda cortado dentro de tablas con scroll.
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [pending, start] = useTransition();
  // Muestra el estado nuevo al instante; si la acción falla vuelve solo al valor real.
  const [optimistic, setOptimistic] = useOptimistic(value);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const close = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function choose(s: S) {
    setOpen(false);
    if (s === optimistic) return;
    start(async () => {
      setOptimistic(s);
      try {
        await onChange(s);
      } catch {
        alert("No se pudo cambiar el estado. Probá de nuevo.");
      }
    });
  }

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${labels[optimistic]}`}
        ref={buttonRef}
        onClick={() => {
          const r = buttonRef.current?.getBoundingClientRect();
          if (r) setPos({ top: r.bottom + 4, left: Math.min(r.left, window.innerWidth - 168) });
          setOpen((o) => !o);
        }}
        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset transition hover:brightness-95 ${tones[optimistic]} ${pending ? "opacity-60" : ""}`}
      >
        {labels[optimistic]}
        <svg viewBox="0 0 12 12" aria-hidden className="h-3 w-3 opacity-70">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && pos && (
        <ul role="menu" style={{ top: pos.top, left: pos.left }} className="fixed z-50 min-w-40 rounded-lg border border-line bg-surface p-1 shadow-card">
          {options.map((s) => (
            <li key={s}>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={s === optimistic}
                onClick={() => choose(s)}
                className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-sm text-ink hover:bg-ice"
              >
                <span className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ring-1 ring-inset ${tones[s]}`} />
                  {labels[s]}
                </span>
                {s === optimistic && <span className="text-brand-strong">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
