"use client";

import { useActionState } from "react";
import { login } from "@/lib/actions";
import { buttonVariants, Field, inputClass } from "@/components/ui";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Usuario">
        <input name="username" autoComplete="username" required autoFocus className={inputClass} />
      </Field>
      <Field label="Contraseña">
        <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
      <button type="submit" disabled={pending} className={`${buttonVariants.primary} w-full`}>
        {pending ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}
