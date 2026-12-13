"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { createApiToken, revokeApiToken, type TokenState } from "@/lib/actions";
import { ConfirmAction } from "./confirm-action";
import { buttonVariants, Field, Input } from "./ui";

export type TokenRow = { id: number; name: string; prefix: string; createdAt: string; lastUsedAt: string | null; revoked: boolean };

function Copy({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={buttonVariants.secondary}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        });
      }}
    >
      {done ? "Copiado" : label}
    </button>
  );
}

export function ApiTokens({ tokens, mcpUrl }: { tokens: TokenRow[]; mcpUrl: string }) {
  const [state, formAction, pending] = useActionState<TokenState, FormData>(createApiToken, undefined);
  const command = state?.token ? `claude mcp add --transport http kei ${mcpUrl} --header "Authorization: Bearer ${state.token}"` : null;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    startTransition(() => formAction(new FormData(form)));
    form.reset();
  }

  return (
    <div className="flex flex-col gap-5 p-5">
      <p className="text-sm text-muted">
        Un token conecta Claude (Claude Code o Claude Desktop) con este sistema, actuando como vos. <strong>Tratalo como una contraseña</strong>: da acceso a clientes, proyectos y pagos. URL del MCP:{" "}
        <code className="rounded bg-ice px-1.5 py-0.5 text-xs">{mcpUrl}</code>
      </p>

      <form onSubmit={onSubmit} aria-busy={pending} className="flex flex-wrap items-end gap-3">
        <Field label="Nombre del token" hint="Por ejemplo: Notebook de casa" className="min-w-56 flex-1">
          <Input name="name" required minLength={2} maxLength={60} />
        </Field>
        <button type="submit" disabled={pending} className={buttonVariants.primary}>
          Crear token
        </button>
      </form>
      {state?.error && <p className="rounded-lg border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>}

      {state?.token && command && (
        <div className="flex flex-col gap-3 rounded-lg border border-success/25 bg-success/10 p-4 text-sm">
          <p className="font-medium text-success">Token creado. Copialo ahora: no se vuelve a mostrar.</p>
          <code className="break-all rounded bg-surface px-2 py-1.5 text-xs">{state.token}</code>
          <div className="flex flex-wrap gap-2">
            <Copy text={state.token} label="Copiar token" />
            <Copy text={command} label="Copiar comando de Claude Code" />
          </div>
          <p className="text-xs text-muted">Claude Code: pegá el comando en una terminal. Claude Desktop y otros clientes: usá la URL con el header <code>Authorization: Bearer &lt;token&gt;</code>.</p>
        </div>
      )}

      {tokens.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {tokens.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className={t.revoked ? "opacity-50" : ""}>
                <p className="font-medium">
                  {t.name} <span className="font-mono text-xs text-muted">{t.prefix}…</span>
                  {t.revoked && <span className="ml-2 text-xs text-danger">revocado</span>}
                </p>
                <p className="text-xs text-muted">
                  Creado {t.createdAt} · {t.lastUsedAt ? `último uso ${t.lastUsedAt}` : "sin usar"}
                </p>
              </div>
              {!t.revoked && (
                <ConfirmAction action={revokeApiToken.bind(null, t.id)} message={`¿Revocar el token "${t.name}"? Deja de funcionar al instante.`}>
                  Revocar
                </ConfirmAction>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
