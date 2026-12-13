import type { z } from "zod";

/** Resultado de un servicio: nunca lanza por errores de validación o de negocio. */
export type Result<T = void> = { ok: true; data: T } | { ok: false; error: string };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Quién ejecuta la acción (usuario de la sesión web o dueño del token MCP). */
export type Actor = { id: number; username: string; name: string };

export function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Datos inválidos";
}
