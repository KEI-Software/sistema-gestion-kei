"use client";

import type { ReactNode } from "react";
import { buttonVariants } from "./ui";

/** Botón que ejecuta una server action luego de pedir confirmación. */
export function ConfirmAction({
  action,
  message,
  children,
  variant = "danger",
  className = "",
}: {
  action: () => Promise<void>;
  message?: string;
  children: ReactNode;
  variant?: keyof typeof buttonVariants;
  className?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (message && !confirm(message)) e.preventDefault();
      }}
    >
      <button type="submit" className={`${buttonVariants[variant]} ${className}`}>
        {children}
      </button>
    </form>
  );
}
