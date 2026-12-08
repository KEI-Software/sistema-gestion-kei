"use client";

import { useActionState } from "react";
import { register } from "@/lib/actions";
import { buttonVariants, Field, inputClass } from "@/components/ui";

export function RegisterForm() {
  const [state, action, pending] = useActionState(register, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Nombre">
        <input name="name" autoComplete="name" required defaultValue={state?.values?.name} placeholder="Ej: Ramiro" className={inputClass} />
      </Field>
      <Field label="Usuario" hint="Con esto vas a ingresar. Letras, números, punto o guion.">
        <input
          name="username"
          autoComplete="username"
          required
          minLength={3}
          maxLength={30}
          defaultValue={state?.values?.username}
          autoCapitalize="none"
          className={inputClass}
        />
      </Field>
      <Field label="Contraseña" hint="Mínimo 10 caracteres">
        <input name="password" type="password" autoComplete="new-password" required minLength={10} className={inputClass} />
      </Field>
      <Field label="Repetir contraseña">
        <input name="confirm" type="password" autoComplete="new-password" required minLength={10} className={inputClass} />
      </Field>
      <Field label="Código de acceso">
        <input name="code" type="password" autoComplete="off" required className={inputClass} />
      </Field>
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
      <button type="submit" disabled={pending} className={`${buttonVariants.primary} w-full`}>
        {pending ? "Creando cuenta…" : "Crear cuenta"}
      </button>
    </form>
  );
}
