import "./helpers/env";
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { setupDb } from "./helpers/db";
import type { Actor } from "@/server/result";

// Ojo: syncMaintenanceCharges procesa todos los planes. Cada test usa su propio proyecto y
// las fechas "de hoy" van en orden creciente a lo largo del archivo.

let ctx: Awaited<ReturnType<typeof setupDb>>;
let ana: Actor;
let beto: Actor;
const svc = () => import("@/server/services/maintenance");

async function newProject(name: string, budget = 0) {
  const [client] = await ctx.db.insert(ctx.schema.clients).values({ name: `Cliente ${name}` }).returning();
  const [p] = await ctx.db.insert(ctx.schema.projects).values({ clientId: client.id, name, currency: "ARS", budgetCents: budget }).returning();
  return p.id;
}

async function charges(projectId: number) {
  const rows = await ctx.db.query.payments.findMany({ where: (t, { eq }) => eq(t.projectId, projectId), orderBy: (t, { asc }) => asc(t.date) });
  return rows.filter((r) => r.maintenanceMonth !== null);
}

before(async () => {
  ctx = await setupDb();
  ana = ctx.ana;
  beto = ctx.beto;
});

describe("helpers de meses", () => {
  it("suma meses, arma rangos y etiquetas", async () => {
    const s = await svc();
    assert.equal(s.addMonthsYM("2026-12", 1), "2027-01");
    assert.equal(s.addMonthsYM("2027-01", -1), "2026-12");
    assert.equal(s.addMonthsYM("2026-03", -15), "2024-12");
    assert.deepEqual(s.monthRange("2026-11", "2027-02"), ["2026-11", "2026-12", "2027-01", "2027-02"]);
    assert.deepEqual(s.monthRange("2027-01", "2026-12"), []);
    assert.equal(s.monthLabel("2026-12"), "dic 2026");
  });
});

describe("mantenimiento mensual", () => {
  it("al crearlo genera los meses vencidos como pendientes, con reparto", async () => {
    const s = await svc();
    const pid = await newProject("Alfa");
    const r = await s.saveMaintenance(ana, pid, { amount: "80.000", dayOfMonth: 10, startMonth: "2026-10", splitUserIds: [ana.id, beto.id] }, "2026-12-18");
    assert.ok(r.ok);
    assert.equal(r.data.created, true);
    const rows = await charges(pid);
    assert.deepEqual(rows.map((x) => x.maintenanceMonth), ["2026-10", "2026-11", "2026-12"]);
    assert.deepEqual(rows.map((x) => x.date), ["2026-10-10", "2026-11-10", "2026-12-10"]);
    assert.ok(rows.every((x) => x.status === "pendiente" && x.amountCents === 8_000_000));
    assert.equal(rows[2].concept, "Mantenimiento dic 2026");
    const shares = await ctx.db.query.paymentShares.findMany({ where: (t, { eq }) => eq(t.paymentId, rows[0].id) });
    assert.deepEqual(shares.map((x) => x.amountCents).sort(), [4_000_000, 4_000_000]);
  });

  it("es idempotente y no recrea un mes borrado", async () => {
    const s = await svc();
    const pid = await newProject("Beta");
    assert.ok((await s.saveMaintenance(ana, pid, { amount: 100, dayOfMonth: 5, startMonth: "2026-11" }, "2026-12-18")).ok);
    await s.syncMaintenanceCharges("2026-12-20");
    await s.syncMaintenanceCharges("2026-12-21");
    let rows = await charges(pid);
    assert.equal(rows.length, 2);
    // Se bonifica noviembre: se borra y no vuelve.
    const { eq } = await import("drizzle-orm");
    await ctx.db.delete(ctx.schema.payments).where(eq(ctx.schema.payments.id, rows[0].id));
    await s.syncMaintenanceCharges("2026-12-22");
    rows = await charges(pid);
    assert.deepEqual(rows.map((x) => x.maintenanceMonth), ["2026-12"]);
  });

  it("un aumento vale solo para los meses nuevos; el inicio no se cambia con cobros", async () => {
    const s = await svc();
    const pid = await newProject("Gamma");
    assert.ok((await s.saveMaintenance(ana, pid, { amount: 1000, dayOfMonth: 1, startMonth: "2026-12" }, "2026-12-23")).ok);
    const edit = await s.saveMaintenance(ana, pid, { amount: 1500, dayOfMonth: 15, startMonth: "2026-12" }, "2026-12-23");
    assert.ok(edit.ok);
    assert.equal(edit.data.created, false);
    await s.syncMaintenanceCharges("2027-01-02");
    const rows = await charges(pid);
    assert.deepEqual(rows.map((x) => [x.maintenanceMonth, x.amountCents, x.date]), [
      ["2026-12", 100_000, "2026-12-01"],
      ["2027-01", 150_000, "2027-01-15"],
    ]);
    const bad = await s.saveMaintenance(ana, pid, { amount: 1500, dayOfMonth: 15, startMonth: "2026-06" }, "2027-01-02");
    assert.deepEqual(bad, { ok: false, error: "El inicio no se puede cambiar: ya hay cobros generados" });
  });

  it("con inicio futuro no genera nada hasta ese mes, y el inicio se puede mover", async () => {
    const s = await svc();
    const pid = await newProject("Delta");
    assert.ok((await s.saveMaintenance(ana, pid, { amount: 10, dayOfMonth: 3, startMonth: "2027-03" }, "2027-01-03")).ok);
    assert.equal((await charges(pid)).length, 0);
    assert.ok((await s.saveMaintenance(ana, pid, { amount: 10, dayOfMonth: 3, startMonth: "2027-02" }, "2027-01-03")).ok);
    await s.syncMaintenanceCharges("2027-02-01");
    assert.deepEqual((await charges(pid)).map((x) => x.maintenanceMonth), ["2027-02"]);
  });

  it("pausado no genera; al reactivar retoma desde el mes actual", async () => {
    const s = await svc();
    const pid = await newProject("Epsilon");
    assert.ok((await s.saveMaintenance(ana, pid, { amount: 50, dayOfMonth: 20, startMonth: "2027-02" }, "2027-02-05")).ok);
    assert.ok((await s.setMaintenanceStatus(ana, pid, "pausado", "2027-02-06")).ok);
    await s.syncMaintenanceCharges("2027-04-10");
    assert.equal((await charges(pid)).length, 1);
    assert.ok((await s.setMaintenanceStatus(ana, pid, "activo", "2027-05-02")).ok);
    assert.deepEqual((await charges(pid)).map((x) => x.maintenanceMonth), ["2027-02", "2027-05"]);
    assert.equal((await s.setMaintenanceStatus(ana, pid, "otro")).ok, false);
  });

  it("los cobros de mantenimiento suman en cobrado pero no descuentan del saldo", async () => {
    const s = await svc();
    const { getProject } = await import("@/lib/queries");
    const { eq } = await import("drizzle-orm");
    const pid = await newProject("Eta", 1_000_000);
    await ctx.db.insert(ctx.schema.payments).values({ projectId: pid, amountCents: 300_000, date: "2027-05-01", status: "cobrado" });
    assert.ok((await s.saveMaintenance(ana, pid, { amount: 800, dayOfMonth: 2, startMonth: "2027-05" }, "2027-05-02")).ok);
    const [m] = await charges(pid);
    await ctx.db.update(ctx.schema.payments).set({ status: "cobrado" }).where(eq(ctx.schema.payments.id, m.id));
    const row = await getProject(pid);
    assert.equal(row?.paidCents, 380_000);
    assert.equal(row?.devPaidCents, 300_000);
    assert.equal(row?.devPendingCents, 0);
  });

  it("valida los datos y la baja conserva los cobros", async () => {
    const s = await svc();
    const pid = await newProject("Zeta");
    assert.equal((await s.saveMaintenance(ana, pid, { amount: 0, dayOfMonth: 1, startMonth: "2027-05" })).ok, false);
    assert.equal((await s.saveMaintenance(ana, pid, { amount: 10, dayOfMonth: 29, startMonth: "2027-05" })).ok, false);
    assert.equal((await s.saveMaintenance(ana, pid, { amount: 10, dayOfMonth: 1, startMonth: "2027-13" })).ok, false);
    assert.equal((await s.saveMaintenance(ana, pid, { amount: 10, dayOfMonth: 1, startMonth: "2027-05", splitUserIds: [9999] })).ok, false);
    assert.equal((await s.saveMaintenance(ana, 9999, { amount: 10, dayOfMonth: 1, startMonth: "2027-05" })).ok, false);

    assert.ok((await s.saveMaintenance(ana, pid, { amount: 10, dayOfMonth: 1, startMonth: "2027-05" }, "2027-05-03")).ok);
    assert.ok((await s.deleteMaintenance(ana, pid)).ok);
    assert.equal(await s.getMaintenance(pid), null);
    assert.equal((await charges(pid)).length, 1);
    assert.equal((await s.deleteMaintenance(ana, pid)).ok, false);
  });
});
