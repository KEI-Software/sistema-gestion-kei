import "./helpers/env";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mockDollar, setupDb } from "./helpers/db";
import type { Actor } from "@/server/result";

let ctx: Awaited<ReturnType<typeof setupDb>>;
let ana: Actor;
let beto: Actor;
let restore: () => void;
const svc = async () => ({
  clients: await import("@/server/services/clients"),
  projects: await import("@/server/services/projects"),
  payments: await import("@/server/services/payments"),
  chat: await import("@/server/services/chat"),
});

before(async () => {
  ctx = await setupDb();
  ana = ctx.ana;
  beto = ctx.beto;
  restore = mockDollar(165449);
});
after(() => restore());

describe("clientes", () => {
  it("crea, edita parcialmente y borra", async () => {
    const { clients } = await svc();
    const c = await clients.saveClient(ana, null, { name: "  Acme  ", email: "a@acme.com", phone: "123" });
    assert.ok(c.ok);
    const id = c.data.id;
    const u = await clients.saveClient(ana, id, { phone: "" });
    assert.ok(u.ok);
    const row = await ctx.db.query.clients.findFirst({ where: (t, { eq }) => eq(t.id, id) });
    assert.equal(row?.name, "Acme");
    assert.equal(row?.email, "a@acme.com"); // no se tocó
    assert.equal(row?.phone, null); // se vació
    const del = await clients.deleteClient(ana, id);
    assert.ok(del.ok);
  });
  it("valida nombre y email", async () => {
    const { clients } = await svc();
    assert.deepEqual(await clients.saveClient(ana, null, { name: "" }), { ok: false, error: "El nombre es obligatorio" });
    const bad = await clients.saveClient(ana, null, { name: "X", email: "no-es-email" });
    assert.equal(bad.ok, false);
    assert.equal((await clients.saveClient(ana, 9999, { name: "Y" })).ok, false);
  });
});

describe("proyectos", () => {
  it("crea con cliente nuevo, participantes y presupuesto en formato argentino", async () => {
    const { projects } = await svc();
    const r = await projects.saveProject(ana, null, {
      newClient: { name: "Beta SA" },
      name: "Web",
      status: "en_curso",
      currency: "ARS",
      budget: "1.500,50",
      memberIds: [ana.id, beto.id],
    });
    assert.ok(r.ok, JSON.stringify(r));
    const p = await ctx.db.query.projects.findFirst({ where: (t, { eq }) => eq(t.id, r.data.id) });
    assert.equal(p?.budgetCents, 150050);
    const members = await ctx.db.query.projectMembers.findMany({ where: (t, { eq }) => eq(t.projectId, r.data.id) });
    assert.equal(members.length, 2);
  });
  it("exige cliente al crear y rechaza datos inválidos", async () => {
    const { projects } = await svc();
    assert.equal((await projects.saveProject(ana, null, { name: "Sin cliente" })).ok, false);
    assert.equal((await projects.saveProject(ana, null, { clientId: 99999, name: "X" })).ok, false);
    assert.equal((await projects.setProjectStatus(ana, 1, "inventado")).ok, false);
  });
  it("editar sin memberIds conserva participantes; con memberIds los reemplaza", async () => {
    const { projects } = await svc();
    const r = await projects.saveProject(ana, null, { newClient: { name: "C" }, name: "P", memberIds: [ana.id] });
    assert.ok(r.ok);
    await projects.saveProject(ana, r.data.id, { name: "P2" });
    let m = await ctx.db.query.projectMembers.findMany({ where: (t, { eq }) => eq(t.projectId, r.data.id) });
    assert.equal(m.length, 1);
    await projects.saveProject(ana, r.data.id, { memberIds: [] });
    m = await ctx.db.query.projectMembers.findMany({ where: (t, { eq }) => eq(t.projectId, r.data.id) });
    assert.equal(m.length, 0);
    assert.equal((await projects.saveProject(ana, r.data.id, { memberIds: [424242] })).ok, false);
  });
});

describe("pagos", () => {
  async function newProject() {
    const { projects } = await svc();
    const r = await projects.saveProject(ana, null, { newClient: { name: "Pagos SA" }, name: "Proy", currency: "USD", budget: 1000 });
    assert.ok(r.ok);
    return r.data.id;
  }
  it("pago cobrado guarda la cotización y el reparto", async () => {
    const { payments } = await svc();
    const pid = await newProject();
    const r = await payments.addPayment(ana, pid, {
      amount: "100", date: "2026-12-01", method: "transferencia", status: "cobrado",
      shares: [{ userId: ana.id, amount: 60 }, { userId: beto.id, amount: 40 }],
    });
    assert.ok(r.ok);
    assert.equal(r.data.withoutRate, false);
    const row = await ctx.db.query.payments.findFirst({ where: (t, { eq }) => eq(t.id, r.data.id) });
    assert.equal(row?.usdRateCents, 165449);
    assert.equal(row?.createdById, ana.id);
    const shares = await ctx.db.query.paymentShares.findMany({ where: (t, { eq }) => eq(t.paymentId, r.data.id) });
    assert.equal(shares.length, 2);
  });
  it("rechaza reparto mayor al monto, monto 0 y fecha inválida", async () => {
    const { payments } = await svc();
    const pid = await newProject();
    const base = { amount: 100, date: "2026-12-01", method: "efectivo", status: "pendiente" };
    assert.equal((await payments.addPayment(ana, pid, { ...base, shares: [{ userId: ana.id, amount: 150 }] })).ok, false);
    assert.equal((await payments.addPayment(ana, pid, { ...base, amount: 0 })).ok, false);
    assert.equal((await payments.addPayment(ana, pid, { ...base, date: "01/12/2026" })).ok, false);
    assert.equal((await payments.addPayment(ana, 99999, base)).ok, false);
  });
  it("pendiente no tiene cotización; al cobrar se fija; al volver a pendiente se borra", async () => {
    const { payments } = await svc();
    const pid = await newProject();
    const r = await payments.addPayment(ana, pid, { amount: 50, date: "2026-12-10", status: "pendiente" });
    assert.ok(r.ok);
    const get = () => ctx.db.query.payments.findFirst({ where: (t, { eq }) => eq(t.id, r.data.id) });
    assert.equal((await get())?.usdRateCents, null);
    assert.ok((await payments.setPaymentStatus(ana, r.data.id, "cobrado")).ok);
    assert.equal((await get())?.usdRateCents, 165449);
    assert.ok((await payments.setPaymentStatus(ana, r.data.id, "pendiente")).ok);
    assert.equal((await get())?.usdRateCents, null);
    assert.equal((await payments.setPaymentStatus(ana, r.data.id, "otro")).ok, false);
  });
  it("si Ámbito no responde el cobro se registra sin cotización", async () => {
    const { payments } = await svc();
    const pid = await newProject();
    const off = mockDollar(null);
    try {
      const r = await payments.addPayment(ana, pid, { amount: 10, date: "2026-12-01", status: "cobrado" });
      assert.ok(r.ok);
      assert.equal(r.data.withoutRate, true);
    } finally {
      off();
      restore = mockDollar(165449);
    }
  });
  it("edición parcial: cotización manual y reparto conservado", async () => {
    const { payments } = await svc();
    const pid = await newProject();
    const r = await payments.addPayment(ana, pid, { amount: 100, date: "2026-12-01", status: "cobrado", shares: [{ userId: ana.id, amount: 100 }] });
    assert.ok(r.ok);
    assert.ok((await payments.updatePayment(ana, r.data.id, { concept: "Anticipo", usdRate: "1700,25" })).ok);
    const row = await ctx.db.query.payments.findFirst({ where: (t, { eq }) => eq(t.id, r.data.id) });
    assert.equal(row?.concept, "Anticipo");
    assert.equal(row?.usdRateCents, 170025);
    assert.equal(row?.amountCents, 10000);
    const shares = await ctx.db.query.paymentShares.findMany({ where: (t, { eq }) => eq(t.paymentId, r.data.id) });
    assert.equal(shares.length, 1);
    // bajar el monto por debajo del reparto actual debe fallar
    assert.equal((await payments.updatePayment(ana, r.data.id, { amount: 50 })).ok, false);
  });
  it("cuotas: crea N pendientes con reparto en partes iguales", async () => {
    const { payments } = await svc();
    const pid = await newProject();
    const plan = payments.planInstallments(10000, 3, "2026-01-31");
    assert.deepEqual(plan.map((p) => p.date), ["2026-01-31", "2026-02-28", "2026-03-31"]);
    assert.equal(plan.reduce((s, p) => s + Math.round(p.amount * 100), 0), 10000);
    const r = await payments.createInstallments(ana, pid, { installments: plan, splitUserIds: [ana.id, beto.id] });
    assert.ok(r.ok);
    assert.equal(r.data.count, 3);
    const rows = await ctx.db.query.payments.findMany({ where: (t, { eq }) => eq(t.projectId, pid) });
    assert.deepEqual(rows.map((p) => p.concept).sort(), ["Cuota 1 de 3", "Cuota 2 de 3", "Cuota 3 de 3"]);
    assert.ok(rows.every((p) => p.status === "pendiente"));
    assert.equal((await payments.createInstallments(ana, pid, { installments: [] })).ok, false);
  });
  it("borrar el proyecto borra sus pagos (cascada)", async () => {
    const { payments, projects } = await svc();
    const pid = await newProject();
    await payments.addPayment(ana, pid, { amount: 5, date: "2026-12-01", status: "pendiente" });
    const impact = await projects.projectDeletionImpact(pid);
    assert.equal(impact?.payments, 1);
    assert.ok((await projects.deleteProject(ana, pid)).ok);
    assert.equal((await ctx.db.query.payments.findMany({ where: (t, { eq }) => eq(t.projectId, pid) })).length, 0);
  });
});

describe("chat", () => {
  it("publica con el autor del actor y solo borra mensajes propios", async () => {
    const { chat } = await svc();
    const m = await chat.postMessage(ana, " hola ");
    assert.ok(m.ok);
    assert.equal(m.data.body, "hola");
    assert.equal(m.data.authorId, ana.id);
    assert.equal((await chat.deleteOwnMessage(beto, m.data.id)).ok, false);
    assert.ok((await chat.deleteOwnMessage(ana, m.data.id)).ok);
    assert.equal((await chat.postMessage(ana, "   ")).ok, false);
    assert.equal((await chat.postMessage(ana, "x".repeat(2001))).ok, false);
  });
});
