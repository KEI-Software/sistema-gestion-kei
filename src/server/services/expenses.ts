import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, expenses, CURRENCIES, EXPENSE_CATEGORIES } from "@/db";
import { fail, firstError, ok, type Actor, type Result } from "../result";
import { defined, moneyToCents, requiredDate } from "../inputs";

const shape = {
  date: requiredDate,
  concept: z.string().trim().min(1, "El concepto es obligatorio").max(200, "El concepto es muy largo"),
  category: z.enum(EXPENSE_CATEGORIES, { error: "Categoría inválida" }),
  amount: moneyToCents("Monto").refine((c) => c > 0, "El monto debe ser mayor a cero"),
  currency: z.enum(CURRENCIES, { error: "Moneda inválida" }),
};
const createSchema = z.object({ ...shape, category: shape.category.default("otros"), currency: shape.currency.default("ARS") });
const patchSchema = z.object(shape).partial();

/** Crea (id = null) o edita un gasto. Al editar, solo cambian los campos presentes. */
export async function saveExpense(actor: Actor, id: number | null, input: unknown): Promise<Result<{ id: number; created: boolean }>> {
  if (id === null) {
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) return fail(firstError(parsed.error));
    const { amount, ...rest } = parsed.data;
    const [row] = await db.insert(expenses).values({ ...rest, amountCents: amount, createdById: actor.id }).returning({ id: expenses.id });
    return ok({ id: row.id, created: true });
  }
  const parsed = patchSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const exists = await db.select({ id: expenses.id }).from(expenses).where(eq(expenses.id, id)).get();
  if (!exists) return fail("Ese gasto no existe");
  const { amount, ...rest } = defined(parsed.data);
  const values = { ...rest, ...(amount !== undefined ? { amountCents: amount } : {}) };
  if (Object.keys(values).length) await db.update(expenses).set(values).where(eq(expenses.id, id));
  return ok({ id, created: false });
}

export async function expenseDeletionImpact(id: number) {
  return db.select({ concept: expenses.concept, date: expenses.date, amountCents: expenses.amountCents, currency: expenses.currency }).from(expenses).where(eq(expenses.id, id)).get();
}

export async function deleteExpense(_actor: Actor, id: number): Promise<Result<{ concept: string }>> {
  const e = await expenseDeletionImpact(id);
  if (!e) return fail("Ese gasto no existe");
  await db.delete(expenses).where(eq(expenses.id, id));
  return ok({ concept: e.concept });
}
