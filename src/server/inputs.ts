import { z } from "zod";
import { inArray } from "drizzle-orm";
import { db, users } from "@/db";
import { parseMoneyToCents } from "@/lib/format";

/**
 * Convención de los campos de los servicios:
 *  - `undefined` (campo ausente) = no tocar el valor actual (al crear: valor por defecto).
 *  - `null` o "" = vaciar el campo.
 */
export const text = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v === undefined ? undefined : v === null || v === "" ? null : v));

export const emailField = text.refine((v) => !v || z.email().safeParse(v).success, "Email inválido");

export const dateField = z
  .string()
  .trim()
  .nullish()
  .refine((v) => v == null || v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Fecha inválida (usá YYYY-MM-DD)")
  .transform((v) => (v === undefined ? undefined : v === null || v === "" ? null : v));

export const requiredDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (usá YYYY-MM-DD)");

/** Monto en unidades ("1.500,50", "1500.50" o número) → centavos. */
export function moneyToCents(label: string) {
  return z.union([z.string(), z.number()]).transform((v, ctx) => {
    const cents = typeof v === "number" ? (Number.isFinite(v) ? Math.round(v * 100) : null) : parseMoneyToCents(v || "0");
    if (cents === null || cents < 0) {
      ctx.addIssue({ code: "custom", message: `${label}: monto inválido` });
      return z.NEVER;
    }
    return cents;
  });
}

/** Id numérico que puede venir como número o texto; "" y null = vaciar. */
export const optionalId = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v, ctx) => {
    if (v === undefined) return undefined;
    if (v === null || v === "") return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) {
      ctx.addIssue({ code: "custom", message: "Id inválido" });
      return z.NEVER;
    }
    return n;
  });

/** Ids de usuarios que existen (sin repetir). */
export async function existingUserIds(ids: number[]) {
  const wanted = [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))];
  if (!wanted.length) return [];
  const rows = await db.select({ id: users.id }).from(users).where(inArray(users.id, wanted));
  return rows.map((r) => r.id);
}

/** Saca las claves con valor undefined (campos que no se tocan). */
export function defined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}
