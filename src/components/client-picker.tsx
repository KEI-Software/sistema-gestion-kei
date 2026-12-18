"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Avatar as BaseAvatar, colorFor } from "./avatar";
import { inputClass } from "./ui";

type ClientOption = { id: number; name: string; kind?: "cliente" | "lead" };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Elegir un cliente buscándolo, o crear uno nuevo ahí mismo.
 * Envía clientId (existente) o newClientName + newClientContact/Email/Phone (nuevo).
 */
export function ClientPicker({ clients, defaultClientId }: { clients: ClientOption[]; defaultClientId?: number }) {
  const [selectedId, setSelectedId] = useState<number | null>(clients.some((c) => c.id === defaultClientId) ? defaultClientId! : null);
  const [creating, setCreating] = useState<string | null>(null); // nombre del cliente nuevo
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const selected = clients.find((c) => c.id === selectedId);
  const q = norm(query);
  const matches = useMemo(() => (q ? clients.filter((c) => norm(c.name).includes(q)) : clients).slice(0, 8), [clients, q]);
  const exact = clients.some((c) => norm(c.name) === q);
  const canCreate = q.length > 0 && !exact;
  const optionCount = matches.length + (canCreate ? 1 : 0);

  // Cerrar la lista al hacer clic afuera.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function pick(id: number) {
    setSelectedId(id);
    setCreating(null);
    setQuery("");
    setOpen(false);
  }

  function startCreate(name: string) {
    setCreating(name.trim());
    setSelectedId(null);
    setQuery("");
    setOpen(false);
  }

  function reset() {
    setSelectedId(null);
    setCreating(null);
    setOpen(true);
    setActive(0);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, optionCount - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      // Enter elige la opción marcada en vez de enviar el formulario.
      if (open && optionCount > 0) {
        e.preventDefault();
        if (active < matches.length) pick(matches[active].id);
        else startCreate(query);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  // Cliente existente elegido.
  if (selected) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-brand/40 bg-ice px-3 py-2">
        <input type="hidden" name="clientId" value={selected.id} />
        <span className="flex min-w-0 items-center gap-2.5">
          <Avatar name={selected.name} />
          <span className="truncate text-sm font-medium text-ink">{selected.name}</span>
          {selected.kind === "lead" && <span className="shrink-0 text-xs text-muted">(lead)</span>}
        </span>
        <button type="button" onClick={reset} className="shrink-0 text-xs font-medium text-brand-strong hover:text-ink">
          Cambiar
        </button>
      </div>
    );
  }

  // Cliente nuevo: nombre + contacto opcional.
  if (creating !== null) {
    return (
      <div className="flex flex-col gap-2.5 rounded-xl border border-brand/40 bg-ice p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium uppercase tracking-wide text-brand-strong">Cliente nuevo</span>
          <button type="button" onClick={reset} className="text-xs font-medium text-muted hover:text-ink">
            Elegir uno existente
          </button>
        </div>
        <input
          name="newClientName"
          required
          aria-label="Nombre del cliente nuevo"
          value={creating}
          onChange={(e) => setCreating(e.target.value)}
          placeholder="Nombre del cliente o empresa"
          className={inputClass}
        />
        <div className="grid gap-2 sm:grid-cols-3">
          <input name="newClientContact" aria-label="Persona de contacto" placeholder="Contacto" className={`${inputClass} text-xs`} />
          <input name="newClientEmail" type="email" aria-label="Email del cliente" placeholder="Email" className={`${inputClass} text-xs`} />
          <input name="newClientPhone" aria-label="Teléfono del cliente" placeholder="Teléfono" className={`${inputClass} text-xs`} />
        </div>
        <span className="text-[11px] text-muted">Se crea junto con el proyecto. Después podés completar el resto desde Clientes.</span>
      </div>
    );
  }

  // Buscador.
  return (
    <div ref={boxRef} className="relative">
      <input
        ref={inputRef}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label="Buscar o crear cliente"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={clients.length ? "Buscá un cliente o escribí uno nuevo…" : "Escribí el nombre del cliente…"}
        className={inputClass}
      />
      {/* Para que el navegador avise si se envía sin cliente. */}
      <input tabIndex={-1} aria-hidden required value="" onChange={() => {}} className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0" />
      {open && optionCount > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-line bg-surface p-1 shadow-card"
        >
          {matches.map((c, i) => (
            <li
              key={c.id}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(c.id);
              }}
              className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-ink ${i === active ? "bg-ice" : ""}`}
            >
              <Avatar name={c.name} />
              <span className="truncate">{c.name}</span>
              {c.kind === "lead" && <span className="ml-auto shrink-0 text-xs text-muted">lead</span>}
            </li>
          ))}
          {canCreate && (
            <li
              role="option"
              aria-selected={active === matches.length}
              onMouseEnter={() => setActive(matches.length)}
              onMouseDown={(e) => {
                e.preventDefault();
                startCreate(query);
              }}
              className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-brand-strong ${active === matches.length ? "bg-ice" : ""} ${matches.length ? "mt-1 border-t border-line" : ""}`}
            >
              <span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-sm font-semibold text-white">+</span>
              <span className="truncate">
                Crear cliente «<span className="font-medium">{query.trim()}</span>»
              </span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function Avatar({ name }: { name: string }) {
  return <BaseAvatar name={name} color={colorFor(name)} size={24} />;
}
