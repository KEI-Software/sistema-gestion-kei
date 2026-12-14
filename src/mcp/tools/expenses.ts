import { z } from "zod";
import { CURRENCIES, EXPENSE_CATEGORIES } from "@/db/schema";
import { getExpensesMonth } from "@/lib/queries";
import * as svc from "@/server/services/expenses";
import { fail, ok } from "@/server/result";
import { defineTool } from "../define";
import { money, moneyByCurrency, todayAR } from "../present";

const id = z.number().int().positive().describe("Id del gasto");

export const expenseTools = [
  defineTool({
    name: "expenses_list",
    title: "Listar gastos de un mes",
    description: "Gastos del mes con lo gastado, lo cobrado y el resultado (cobrado − gastos) por moneda. Se puede filtrar por categoría.",
    kind: "read",
    input: {
      month: z.string().regex(/^\d{4}-\d{2}$/, "Usá YYYY-MM").optional().describe("Mes (YYYY-MM). Por defecto el actual."),
      category: z.enum(EXPENSE_CATEGORIES).optional(),
    },
    run: async ({ month, category }) => {
      const prefix = month ?? todayAR().slice(0, 7);
      const d = await getExpensesMonth(prefix, category);
      return ok({
        month: prefix,
        spent: moneyByCurrency(d.spent),
        collected: moneyByCurrency(d.collected),
        result: moneyByCurrency(d.result),
        expenses: d.rows.map((r) => ({ ...r, amount: money(r.amountCents, r.currency) })),
      });
    },
  }),
  defineTool({
    name: "expenses_save",
    title: "Crear o editar un gasto",
    description: "Sin id crea un gasto (date, concept y amount obligatorios; category por defecto 'otros', currency 'ARS'); con id edita solo los campos que mandes.",
    kind: "write",
    input: {
      id: id.optional().describe("Omitir para crear"),
      date: z.string().optional().describe("YYYY-MM-DD"),
      concept: z.string().optional(),
      category: z.enum(EXPENSE_CATEGORIES).optional(),
      amount: z.union([z.string(), z.number()]).optional().describe("Monto en unidades, ej. 1500.50"),
      currency: z.enum(CURRENCIES).optional(),
    },
    run: async ({ id: expenseId, ...fields }, ctx) => {
      const res = await svc.saveExpense(ctx.actor, expenseId ?? null, fields);
      return res.ok ? ok(res.data) : res;
    },
  }),
  defineTool({
    name: "expenses_delete",
    title: "Borrar un gasto",
    description: "Borra un gasto. Irreversible. Requiere confirm: true.",
    kind: "destructive",
    input: { id },
    impact: async (a) => {
      const e = await svc.expenseDeletionImpact(a.id);
      return e ? ok(`el gasto "${e.concept}" del ${e.date} (${money(e.amountCents, e.currency).formatted})`) : fail("Ese gasto no existe");
    },
    run: async (a, ctx) => svc.deleteExpense(ctx.actor, a.id),
  }),
];
