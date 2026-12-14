import "./helpers/env";
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { setupDb } from "./helpers/db";
import type { Actor } from "@/server/result";

let ctx: Awaited<ReturnType<typeof setupDb>>;
let ana: Actor;
const svc = () => import("@/server/services/expenses");

before(async () => {
  ctx = await setupDb();
  ana = ctx.ana;
});

describe("gastos", () => {
  it("crea con valores por defecto, edita parcialmente y borra", async () => {
    const s = await svc();
    const c = await s.saveExpense(ana, null, { date: "2026-12-05", concept: "  Dominio  ", amount: "1.500,50" });
    assert.ok(c.ok);
    let row = await ctx.db.query.expenses.findFirst({ where: (t, { eq }) => eq(t.id, c.data.id) });
    assert.equal(row?.concept, "Dominio");
    assert.equal(row?.amountCents, 150050);
    assert.equal(row?.category, "otros");
    assert.equal(row?.currency, "ARS");
    assert.equal(row?.createdById, ana.id);

    const u = await s.saveExpense(ana, c.data.id, { category: "software", amount: 20 });
    assert.ok(u.ok);
    row = await ctx.db.query.expenses.findFirst({ where: (t, { eq }) => eq(t.id, c.data.id) });
    assert.equal(row?.concept, "Dominio"); // no se tocó
    assert.equal(row?.category, "software");
    assert.equal(row?.amountCents, 2000);

    assert.ok((await s.deleteExpense(ana, c.data.id)).ok);
    assert.equal((await s.deleteExpense(ana, c.data.id)).ok, false);
  });

  it("rechaza concepto vacío, monto inválido o cero, fecha y categoría inválidas", async () => {
    const s = await svc();
    const base = { date: "2026-12-05", concept: "X", amount: "10" };
    for (const bad of [{ concept: "  " }, { amount: "abc" }, { amount: "0" }, { amount: -5 }, { date: "5/12/2026" }, { category: "nada" }, { currency: "EUR" }]) {
      const r = await s.saveExpense(ana, null, { ...base, ...bad });
      assert.equal(r.ok, false, JSON.stringify(bad));
    }
    assert.equal((await s.saveExpense(ana, 999999, { concept: "Y" })).ok, false);
  });

  it("el resumen del mes separa monedas, filtra por mes y calcula el resultado", async () => {
    const s = await svc();
    const { getExpensesMonth } = await import("@/lib/queries");
    await s.saveExpense(ana, null, { date: "2027-03-01", concept: "A", amount: 100, currency: "ARS", category: "marketing" });
    await s.saveExpense(ana, null, { date: "2027-03-31", concept: "B", amount: 50, currency: "USD" });
    await s.saveExpense(ana, null, { date: "2027-04-01", concept: "C", amount: 999, currency: "ARS" });
    const [cl] = await ctx.db.insert(ctx.schema.clients).values({ name: "Cli" }).returning();
    const [pr] = await ctx.db.insert(ctx.schema.projects).values({ clientId: cl.id, name: "P", currency: "USD", budgetCents: 100000 }).returning();
    await ctx.db.insert(ctx.schema.payments).values({ projectId: pr.id, amountCents: 30000, date: "2027-03-10", status: "cobrado" });
    await ctx.db.insert(ctx.schema.payments).values({ projectId: pr.id, amountCents: 77700, date: "2027-03-11", status: "pendiente" });

    const m = await getExpensesMonth("2027-03");
    assert.equal(m.rows.length, 2);
    assert.deepEqual(m.spent, { ARS: 10000, USD: 5000 });
    assert.deepEqual(m.collected, { USD: 30000 });
    assert.deepEqual(m.result, { ARS: -10000, USD: 25000 });
    assert.equal((await getExpensesMonth("2027-03", "marketing")).rows.length, 1);
  });
});
