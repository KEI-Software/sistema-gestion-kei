"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { register } from "@/lib/actions";
import { buttonVariants, Field, inputClass } from "@/components/ui";

type Pending = { id: number; username: string; name: string };

export function RegisterForm({ pending }: { pending: Pending[] }) {
  const [state, action, pending_] = useActionState(register, undefined);
  // Cuenta pendiente elegida ("" = soy una persona nueva).
  const [claim, setClaim] = useState("");
  const claimed = pending.find((p) => String(p.id) === claim);

  // Se envía con onSubmit (y no con action={...}) porque React 19 limpia el formulario después de cada
  // envío, incluso con error, y el selector volvería a "persona nueva" aunque el usuario siga cargado.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {pending.length > 0 && (
        <Field label="¿Quién sos?" hint="Si ya te cargaron en el equipo, elegite: así conservás tus proyectos y pagos.">
          <select name="claim" value={claim} onChange={(e) => setClaim(e.target.value)} className={inputClass}>
            <option value="">Soy una persona nueva</option>
            {pending.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (@{p.username})
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Nombre">
        <input
          // Al elegir una cuenta se propone su nombre (se puede cambiar).
          key={claimed ? `claim-${claimed.id}` : "free"}
          name="name"
          autoComplete="name"
          required
          defaultValue={claimed ? claimed.name : state?.values?.name}
          placeholder="Ej: Ramiro"
          className={inputClass}
        />
      </Field>
      <Field label="Usuario" hint={claimed ? "Es el usuario de la cuenta que elegiste." : "Con esto vas a ingresar. Letras, números, punto o guion."}>
        <input
          key={claimed ? `user-${claimed.id}` : "user-free"}
          name="username"
          autoComplete="username"
          required
          minLength={3}
          maxLength={30}
          readOnly={!!claimed}
          defaultValue={claimed ? claimed.username : state?.values?.username}
          autoCapitalize="none"
          className={`${inputClass} ${claimed ? "cursor-not-allowed opacity-70" : ""}`}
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
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button type="submit" disabled={pending_} className={`${buttonVariants.primary} w-full`}>
        {pending_ ? "Creando cuenta…" : "Crear cuenta"}
      </button>
    </form>
  );
}
