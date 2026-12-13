"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";

export type KanbanCard<S extends string> = {
  id: number;
  status: S;
  /** Contenido de la tarjeta (se arma en el servidor). */
  content: ReactNode;
};

export type KanbanColumn<S extends string> = {
  status: S;
  label: string;
  /** Color del puntito del encabezado (cualquier color CSS). */
  dot: string;
  /** Texto extra del encabezado, por ejemplo los totales de la columna. */
  summary?: ReactNode;
};

/**
 * Tablero tipo Trello / Plane: una columna por estado y tarjetas que se arrastran de una a otra.
 * `onMove` es una server action; el cambio se ve al instante y vuelve atrás si la acción falla.
 */
export function KanbanBoard<S extends string>({
  columns,
  cards,
  onMove,
  itemLabel,
  addHref,
  emptyHint = "Sin tarjetas",
  className = "",
}: {
  columns: KanbanColumn<S>[];
  cards: KanbanCard<S>[];
  onMove: (id: number, status: S) => Promise<void>;
  itemLabel: string;
  addHref?: string;
  emptyHint?: string;
  className?: string;
}) {
  const [optimistic, move] = useOptimistic(cards, (all, m: { id: number; status: S }) =>
    all.map((c) => (c.id === m.id ? { ...c, status: m.status } : c)),
  );
  const [, start] = useTransition();
  const [dragId, setDragId] = useState<number | null>(null);
  const [overCol, setOverCol] = useState<S | null>(null);

  function drop(status: S) {
    const id = dragId;
    setDragId(null);
    setOverCol(null);
    if (id === null) return;
    const card = optimistic.find((c) => c.id === id);
    if (!card || card.status === status) return;
    start(async () => {
      move({ id, status });
      try {
        await onMove(id, status);
      } catch {
        alert("No se pudo mover la tarjeta. Probá de nuevo.");
      }
    });
  }

  return (
    <div className={`-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:px-0 ${className}`}>
      {columns.map((col) => {
        const items = optimistic.filter((c) => c.status === col.status);
        const isOver = overCol === col.status && dragId !== null;
        return (
          <section
            key={col.status}
            aria-label={col.label}
            onDragOver={(e) => {
              if (dragId === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (overCol !== col.status) setOverCol(col.status);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverCol((c) => (c === col.status ? null : c));
            }}
            onDrop={(e) => {
              e.preventDefault();
              drop(col.status);
            }}
            className={`flex max-h-[calc(100vh-13rem)] min-h-64 w-72 shrink-0 snap-start flex-col rounded-card border p-2 transition-colors md:w-auto md:min-w-44 md:flex-1 ${
              isOver ? "border-brand bg-brand/10" : "border-line bg-ice/30"
            }`}
          >
            <header className="flex items-center gap-2 px-2 pb-2 pt-1">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: col.dot }} />
              <h2 className="truncate text-sm font-semibold text-ink">{col.label}</h2>
              <span className="text-xs tabular-nums text-muted">{items.length}</span>
              {addHref && (
                <a href={addHref} aria-label={`Nuevo ${itemLabel}`} title={`Nuevo ${itemLabel}`} className="ml-auto rounded-md px-1.5 text-lg leading-none text-muted hover:bg-ice hover:text-ink">
                  +
                </a>
              )}
            </header>
            {col.summary && <div className="px-2 pb-2 text-[11px] tabular-nums text-muted">{col.summary}</div>}
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-0.5 pb-1">
              {items.map((c) => (
                <li
                  key={c.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(c.id));
                    setDragId(c.id);
                  }}
                  onDragEnd={() => {
                    setDragId(null);
                    setOverCol(null);
                  }}
                  className={`cursor-grab rounded-xl border border-line bg-surface p-2.5 shadow-card transition hover:border-line-strong active:cursor-grabbing ${
                    dragId === c.id ? "opacity-40" : ""
                  }`}
                >
                  {c.content}
                </li>
              ))}
              {items.length === 0 && (
                <li className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-xs text-faint">{isOver ? "Soltá acá" : emptyHint}</li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Pastilla con borde, como las propiedades de las tarjetas de Plane. */
export function Pill({ children, tone = "", title }: { children: ReactNode; tone?: string; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${tone || "border-line text-muted"}`}
    >
      {children}
    </span>
  );
}

/**
 * Ensancha la página para el tablero: ocupa casi todo el ancho disponible (hasta 112rem)
 * en vez de quedar en la columna angosta del resto de la app, así se ven todas las columnas sin scroll.
 */
export function WideBoardPage({ wide, children }: { wide: boolean; children: ReactNode }) {
  if (!wide) return <>{children}</>;
  return <div className="md:relative md:left-1/2 md:w-[min(calc(100vw-20.5rem),112rem)] md:-translate-x-1/2">{children}</div>;
}
