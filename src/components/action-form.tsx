"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import type { FormState } from "@/lib/actions";
import { buttonVariants } from "./ui";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

export function ActionForm({
  action,
  children,
  submitLabel = "Guardar",
  className = "",
  resetOnSuccess = false,
  cancelHref,
}: {
  action: Action;
  children: ReactNode;
  submitLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
  /** Si se pasa, el pie del formulario muestra un botón "Cancelar" que vuelve ahí. */
  cancelHref?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (resetOnSuccess && state?.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);

  // Se envía con onSubmit (y no con action={...}) porque React 19 limpia el formulario
  // después de cada envío, incluso cuando hay un error, y se pierde lo que se cargó.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form ref={ref} onSubmit={onSubmit} aria-busy={pending} className={`flex flex-col gap-4 ${className}`}>
      {children}
      {state?.error && <p className="rounded-lg border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>}
      {state?.ok && <p className="rounded-lg border border-success/25 bg-success/10 px-3 py-2 text-sm text-success">{state.ok}</p>}
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
        {cancelHref && (
          <Link href={cancelHref} className={buttonVariants.ghost}>
            Cancelar
          </Link>
        )}
      </div>
    </form>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  pending: pendingProp,
}: {
  children: ReactNode;
  variant?: keyof typeof buttonVariants;
  /** Si no se pasa, se toma del formulario que lo contiene (useFormStatus). */
  pending?: boolean;
}) {
  const status = useFormStatus();
  const pending = pendingProp ?? status.pending;
  return (
    <button type="submit" disabled={pending} className={buttonVariants[variant]}>
      {pending ? "Guardando…" : children}
    </button>
  );
}
