import "./helpers/env";
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { setupDb } from "./helpers/db";

let ctx: Awaited<ReturnType<typeof setupDb>>;

before(async () => {
  ctx = await setupDb();
});

describe("listClients", () => {
  it("cuenta los proyectos y los activos de cada cliente", async () => {
    const { db, schema } = ctx;
    // Cliente a propósito con id distinto de los ids de proyecto, para detectar columnas mal resueltas.
    await db.insert(schema.clients).values({ name: "Relleno" });
    const [a] = await db.insert(schema.clients).values({ name: "Alfa" }).returning();
    const [b] = await db.insert(schema.clients).values({ name: "Beta" }).returning();
    await db.insert(schema.clients).values({ name: "Sin proyectos" });
    await db.insert(schema.projects).values([
      { name: "P1", clientId: b.id, status: "en_curso" },
      { name: "P2", clientId: b.id, status: "terminado" },
      { name: "P3", clientId: a.id, status: "en_curso" },
    ]);
    const { listClients } = await import("@/lib/queries");
    const rows = await listClients();
    const by = Object.fromEntries(rows.map((r) => [r.name, r]));
    assert.equal(Number(by["Alfa"].projectCount), 1);
    assert.equal(Number(by["Alfa"].activeCount), 1);
    assert.equal(Number(by["Beta"].projectCount), 2);
    assert.equal(Number(by["Beta"].activeCount), 1);
    assert.equal(Number(by["Sin proyectos"].projectCount), 0);
  });
});

describe("consultas con subconsultas correlacionadas", () => {
  it("proyectos y dashboard calculan cobrado, pendiente y saldo por proyecto", async () => {
    const { db, schema } = ctx;
    const { saveProject } = await import("@/server/services/projects");
    const { addPayment } = await import("@/server/services/payments");
    const ana = { id: 1, username: "ana", name: "Ana" };
    // Pagos de relleno para que los ids de pagos y de proyectos no coincidan por casualidad.
    const filler = await saveProject(ana, null, { newClient: { name: "Relleno 2" }, name: "Relleno", status: "propuesta", budget: 1 });
    assert.ok(filler.ok);
    for (let i = 0; i < 5; i++) await addPayment(ana, filler.data.id, { amount: 1, date: "2026-01-01", status: "pendiente" });

    const p1 = await saveProject(ana, null, { newClient: { name: "Saldo SA" }, name: "Saldo 1", status: "en_curso", currency: "USD", budget: 1000 });
    const p2 = await saveProject(ana, null, { clientId: p1.ok ? (await db.query.projects.findFirst({ where: (t, { eq }) => eq(t.id, p1.data.id) }))!.clientId : 0, name: "Saldo 2", status: "terminado", currency: "USD", budget: 500 });
    assert.ok(p1.ok && p2.ok);
    await addPayment(ana, p1.data.id, { amount: 300, date: "2026-12-05", status: "cobrado", usdRate: "1000" });
    await addPayment(ana, p1.data.id, { amount: 200, date: "2026-12-20", status: "pendiente" });
    await addPayment(ana, p2.data.id, { amount: 500, date: "2026-11-01", status: "cobrado", usdRate: "1000" });

    const { listProjects, getProject, getDashboard } = await import("@/lib/queries");
    const list = await listProjects();
    const row1 = list.find((p) => p.id === p1.data.id)!;
    assert.equal(Number(row1.paidCents), 30000);
    assert.equal(Number(row1.pendingCents), 20000);
    const row2 = list.find((p) => p.id === p2.data.id)!;
    assert.equal(Number(row2.paidCents), 50000);
    assert.equal(Number(row2.pendingCents), 0);
    assert.equal(Number((await getProject(p1.data.id))!.paidCents), 30000);

    const d = await getDashboard("2026-12");
    // Saldo = (1000 - 300) + max(500 - 500, 0); el proyecto "propuesta" de relleno no cuenta.
    assert.equal(d.outstanding.USD, 70000);
    assert.equal(d.collectedThisMonth.USD, 30000);
    const activeInDb = (await db.query.projects.findMany()).filter((x) => x.status === "en_curso").length;
    assert.equal(Number(d.counts.active), activeInDb);
    assert.ok(Number(d.counts.clients) + Number(d.counts.leads) >= 5); // clientes + leads abiertos
    void schema;
  });

  it("totales por participante separan cobrado y pendiente", async () => {
    const { saveProject } = await import("@/server/services/projects");
    const { addPayment } = await import("@/server/services/payments");
    const { getParticipantTotals } = await import("@/lib/queries");
    const ana = { id: 1, username: "ana", name: "Ana" };
    const p = await saveProject(ana, null, { newClient: { name: "Reparto SA" }, name: "Reparto", currency: "USD", budget: 1000 });
    assert.ok(p.ok);
    await addPayment(ana, p.data.id, { amount: 100, date: "2026-12-01", status: "cobrado", usdRate: "1000", shares: [{ userId: 1, amount: 60 }, { userId: 2, amount: 40 }] });
    await addPayment(ana, p.data.id, { amount: 50, date: "2026-12-10", status: "pendiente", shares: [{ userId: 1, amount: 50 }] });
    const totals = await getParticipantTotals({ projectId: p.data.id });
    const t = (id: number) => totals.find((x) => x.userId === id)!;
    assert.equal(t(1).cobrado, 6000);
    assert.equal(t(1).pendiente, 5000);
    assert.equal(t(2).cobrado, 4000);
    assert.equal(t(2).pendiente, 0);
  });
});
