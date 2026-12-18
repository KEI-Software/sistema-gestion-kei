import "./helpers/env";
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { setupDb } from "./helpers/db";
import type { Actor } from "@/server/result";

let ctx: Awaited<ReturnType<typeof setupDb>>;
let ana: Actor;
const clientsSvc = () => import("@/server/services/clients");
const projectsSvc = () => import("@/server/services/projects");
const queries = () => import("@/lib/queries");

before(async () => {
  ctx = await setupDb();
  ana = ctx.ana;
});

describe("clientes y leads", () => {
  it("los registros sin tipo se clasifican por sus proyectos y pagos", async () => {
    const { clients, projects, payments } = ctx.schema;
    const [sinNada] = await ctx.db.insert(clients).values({ name: "Deutsch" }).returning();
    const [conPropuesta] = await ctx.db.insert(clients).values({ name: "Propuesta SA" }).returning();
    await ctx.db.insert(projects).values({ clientId: conPropuesta.id, name: "P", status: "propuesta" });
    const [enCurso] = await ctx.db.insert(clients).values({ name: "Activo SA" }).returning();
    await ctx.db.insert(projects).values({ clientId: enCurso.id, name: "A", status: "en_curso" });
    const [cobrado] = await ctx.db.insert(clients).values({ name: "Pagó SA" }).returning();
    const [pc] = await ctx.db.insert(projects).values({ clientId: cobrado.id, name: "C", status: "cancelado" }).returning();
    await ctx.db.insert(payments).values({ projectId: pc.id, amountCents: 100, date: "2026-12-01", status: "cobrado" });

    const { getClientKind } = await clientsSvc();
    assert.equal(await getClientKind(sinNada.id), "lead");
    assert.equal(await getClientKind(conPropuesta.id), "lead");
    assert.equal(await getClientKind(enCurso.id), "cliente");
    assert.equal(await getClientKind(cobrado.id), "cliente");

    const q = await queries();
    const leads = (await q.listClients({ kind: "lead" })).map((c) => c.name);
    assert.ok(leads.includes("Deutsch") && leads.includes("Propuesta SA") && !leads.includes("Activo SA"));
    const counts = await q.countClientsByKind();
    assert.ok(counts.lead >= 2 && counts.cliente >= 2);
  });

  it("el resumen cuenta solo clientes, y los leads abiertos aparte", async () => {
    const s = await clientsSvc();
    const q = await queries();
    const before = (await q.getDashboard("2026-12")).counts;
    assert.ok((await s.saveClient(ana, null, { name: "Cliente Resumen", kind: "cliente" })).ok);
    assert.ok((await s.saveClient(ana, null, { name: "Lead Resumen", kind: "lead" })).ok);
    assert.ok((await s.saveClient(ana, null, { name: "Lead Perdido", kind: "lead", leadStage: "perdido" })).ok);
    const after = (await q.getDashboard("2026-12")).counts;
    assert.equal(Number(after.clients) - Number(before.clients), 1);
    assert.equal(Number(after.leads) - Number(before.leads), 1); // el perdido no cuenta
  });

  it("crea leads con etapa y origen; sin tipo crea un cliente", async () => {
    const s = await clientsSvc();
    const l = await s.saveClient(ana, null, { name: "Lead Uno", kind: "lead", leadSource: "Instagram" });
    assert.ok(l.ok);
    const row = await ctx.db.query.clients.findFirst({ where: (t, { eq }) => eq(t.id, l.data.id) });
    assert.equal(row?.kind, "lead");
    assert.equal(row?.leadStage, "nuevo");
    assert.equal(row?.leadSource, "Instagram");
    const c = await s.saveClient(ana, null, { name: "Cliente Directo" });
    assert.ok(c.ok);
    assert.equal(await s.getClientKind(c.data.id), "cliente");
    assert.equal((await s.saveClient(ana, null, { name: "X", kind: "otro" })).ok, false);
  });

  it("cambia la etapa y pasa a cliente a mano", async () => {
    const s = await clientsSvc();
    const l = await s.saveClient(ana, null, { name: "Lead Dos", kind: "lead" });
    assert.ok(l.ok);
    assert.ok((await s.setLeadStage(ana, l.data.id, "propuesta_enviada")).ok);
    assert.equal((await s.setLeadStage(ana, l.data.id, "ganado")).ok, false);
    assert.equal((await s.setLeadStage(ana, 9999, "nuevo")).ok, false);
    assert.ok((await s.convertToClient(ana, l.data.id)).ok);
    assert.equal(await s.getClientKind(l.data.id), "cliente");
    assert.equal((await s.convertToClient(ana, 9999)).ok, false);
  });

  it("un lead pasa a cliente cuando su proyecto queda en curso", async () => {
    const s = await clientsSvc();
    const p = await projectsSvc();
    const l = await s.saveClient(ana, null, { name: "Lead Tres", kind: "lead" });
    assert.ok(l.ok);
    const proj = await p.saveProject(ana, null, { clientId: l.data.id, name: "Web", status: "propuesta" });
    assert.ok(proj.ok, proj.ok ? "" : proj.error);
    assert.equal(await s.getClientKind(l.data.id), "lead");
    assert.ok((await p.setProjectStatus(ana, proj.data.id, "en_curso")).ok);
    assert.equal(await s.getClientKind(l.data.id), "cliente");

    const l2 = await s.saveClient(ana, null, { name: "Lead Cuatro", kind: "lead" });
    assert.ok(l2.ok);
    const proj2 = await p.saveProject(ana, null, { clientId: l2.data.id, name: "App", status: "propuesta" });
    assert.ok(proj2.ok);
    assert.ok((await p.saveProject(ana, proj2.data.id, { status: "en_curso" })).ok);
    assert.equal(await s.getClientKind(l2.data.id), "cliente");
  });
});
