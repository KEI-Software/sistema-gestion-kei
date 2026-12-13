"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { deleteMessage, postMessage, type ChatMessage } from "@/lib/actions";
import { Avatar } from "./avatar";
import { buttonVariants } from "./ui";

type Member = { name: string; color: string | null };

const POLL_MS = 4000;

function timeLabel(ts: number) {
  const d = new Date(ts);
  const time = d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? time : `${d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })} ${time}`;
}

export function TeamChat({ initial, meId, members }: { initial: ChatMessage[]; meId: number; members: Record<number, Member> }) {
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // pegado al final: se acompaña la conversación solo si ya estabas abajo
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

  // Refresco periódico mientras la pestaña está a la vista.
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

  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (sending || !text.trim()) return;
    setSending(true);
    setError(undefined);
    const res = await postMessage(text);
    setSending(false);
    if ("error" in res) return setError(res.error);
    setText("");
    stick.current = true;
    merge([res.message]);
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
    <div className="flex h-[28rem] flex-col">
      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
      >
        {messages.length === 0 && <p className="py-10 text-center text-sm text-muted">Todavía no hay mensajes. Escribí el primero.</p>}
        {messages.map((m) => {
          const author = members[m.authorId];
          const mine = m.authorId === meId;
          return (
            <div key={m.id} className="group flex gap-3">
              <Avatar name={author?.name ?? "?"} color={author?.color} size={32} />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-2 text-xs">
                  <span className="text-sm font-semibold text-ink">{author?.name ?? "Ex integrante"}</span>
                  <time suppressHydrationWarning className="text-muted">{timeLabel(m.createdAt)}</time>
                  {mine && (
                    <button type="button" onClick={() => remove(m.id)} className="ml-auto text-faint opacity-0 transition hover:text-danger focus:opacity-100 group-hover:opacity-100">
                      Borrar
                    </button>
                  )}
                </p>
                <p className="whitespace-pre-wrap break-words text-sm text-body">{m.body}</p>
              </div>
            </div>
          );
        })}
      </div>
      <form onSubmit={send} className="border-t border-line p-3">
        {error && <p className="mb-2 text-sm text-danger">{error}</p>}
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            rows={2}
            maxLength={2000}
            placeholder="Escribí un mensaje… (Enter envía, Shift+Enter hace un salto de línea)"
            className="w-full resize-none rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
          <button type="submit" disabled={sending || !text.trim()} className={buttonVariants.primary}>
            Enviar
          </button>
        </div>
      </form>
    </div>
  );
}
