"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { deleteMessage, postMessage, type ChatMessage } from "@/lib/actions";
import { Avatar } from "./avatar";

type Member = { name: string; color: string | null };

const POLL_MS = 4000;
const GROUP_GAP_MS = 5 * 60 * 1000;
// Fijo, para que servidor y navegador agrupen los mensajes por día igual.
const TZ = "America/Argentina/Buenos_Aires";

const dayKey = (ts: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(ts);
const hour = (ts: number) => new Intl.DateTimeFormat("es-AR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(ts);

function dayLabel(ts: number) {
  const key = dayKey(ts);
  const now = Date.now();
  if (key === dayKey(now)) return "Hoy";
  if (key === dayKey(now - 86400000)) return "Ayer";
  return new Intl.DateTimeFormat("es-AR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(ts);
}

export function TeamChat({ initial, meId, members }: { initial: ChatMessage[]; meId: number; members: Record<number, Member> }) {
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true); // solo se acompaña la conversación si ya estabas abajo
  const lastId = useRef(initial.at(-1)?.id ?? 0);

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMessages((prev) => {
      const known = new Set(prev.map((m) => m.id));
      const fresh = incoming.filter((m) => !known.has(m.id));
      return fresh.length ? [...prev, ...fresh] : prev;
    });
    lastId.current = Math.max(lastId.current, incoming[incoming.length - 1].id);
  }, []);

  useEffect(() => {
    let stopped = false;
    async function poll() {
      if (stopped || document.hidden) return;
      try {
        const res = await fetch(`/equipo/mensajes?after=${lastId.current}`, { cache: "no-store" });
        if (res.ok) merge((await res.json()).messages);
      } catch {
        // sin conexión: se reintenta en el próximo ciclo
      }
    }
    const timer = setInterval(poll, POLL_MS);
    const onVisible = () => !document.hidden && poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [merge]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  function resize() {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }

  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (sending || !text.trim()) return;
    setSending(true);
    setError(undefined);
    const res = await postMessage(text);
    setSending(false);
    if ("error" in res) return setError(res.error);
    setText("");
    requestAnimationFrame(resize);
    stick.current = true;
    merge([res.message]);
    inputRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  async function remove(id: number) {
    setMessages((prev) => prev.filter((m) => m.id !== id));
    await deleteMessage(id);
  }

  return (
    <div className="flex h-[min(36rem,calc(100dvh-13rem))] min-h-[22rem] flex-col">
      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex-1 overflow-y-auto bg-canvas/60 px-4 py-4 sm:px-6"
      >
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
            <p className="font-display text-base font-bold text-ink">Canal vacío</p>
            <p className="text-sm text-muted">Escribí el primer mensaje para arrancar la conversación.</p>
          </div>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
          const startsGroup = newDay || prev.authorId !== m.authorId || m.createdAt - prev.createdAt > GROUP_GAP_MS;
          const author = members[m.authorId];
          const mine = m.authorId === meId;
          return (
            <div key={m.id}>
              {newDay && (
                <div className="my-4 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wide text-faint first:mt-0">
                  <span className="h-px flex-1 bg-line" />
                  <span suppressHydrationWarning>{dayLabel(m.createdAt)}</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
              )}
              <div className={`group flex items-end gap-2 ${mine ? "flex-row-reverse" : ""} ${startsGroup ? "mt-3" : "mt-0.5"}`}>
                <div className="w-8 shrink-0">{startsGroup && !mine && <Avatar name={author?.name ?? "?"} color={author?.color} size={32} />}</div>
                <div className={`flex min-w-0 max-w-[80%] flex-col ${mine ? "items-end" : "items-start"}`}>
                  {startsGroup && !mine && <span className="mb-1 ml-1 text-xs font-semibold text-muted">{author?.name ?? "Ex integrante"}</span>}
                  <div className={`flex items-center gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                    <p
                      className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                        mine ? "rounded-br-md bg-brand text-white" : "rounded-bl-md border border-line bg-surface text-body"
                      }`}
                    >
                      {m.body}
                    </p>
                    {mine && (
                      <button
                        type="button"
                        onClick={() => remove(m.id)}
                        aria-label="Borrar mensaje"
                        className="text-xs text-faint opacity-0 transition hover:text-danger focus:opacity-100 group-hover:opacity-100"
                      >
                        Borrar
                      </button>
                    )}
                  </div>
                  <time suppressHydrationWarning className="mx-1 mt-0.5 text-[10px] text-faint">
                    {hour(m.createdAt)}
                  </time>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={send} className="border-t border-line bg-surface p-3">
        {error && <p className="mb-2 text-sm text-danger">{error}</p>}
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              resize();
            }}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={2000}
            aria-label="Mensaje"
            placeholder="Escribí un mensaje…"
            className="max-h-36 w-full resize-none rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-muted outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            aria-label="Enviar"
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-brand px-4 text-sm font-medium text-white shadow-sm transition hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-40"
          >
            Enviar
          </button>
        </div>
        <p className="mt-1.5 px-1 text-[11px] text-faint">Enter envía · Shift+Enter salto de línea</p>
      </form>
    </div>
  );
}
