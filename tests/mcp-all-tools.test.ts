import "./helpers/env";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { mockDollar, setupDb } from "./helpers/db";

let ctx: Awaited<ReturnType<typeof setupDb>>;
let route: typeof import("@/app/mcp/route");
let client: Client;

type Res = { isError: boolean; text: string; json: any }; // eslint-disable-line @typescript-eslint/no-explicit-any

async function call(name: string, args: Record<string, unknown> = {}): Promise<Res> {
  try {
    const res = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
    const text = res.content[0]?.text ?? "";
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
    return { isError: !!res.isError, text, json };
  } catch (e) {
    // El SDK puede rechazar argumentos inválidos lanzando; lo tratamos como error de validación.
    return { isError: true, text: String(e), json: undefined };
  }
}

before(async () => {
  ctx = await setupDb();
  mockDollar(165449);
  route = await import("@/app/mcp/route");
  const tokens = await import("@/server/services/tokens");
  const t = await tokens.createApiToken(ctx.ana, "todas");
  assert.ok(t.ok);
  client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
      requestInit: { headers: { Authorization: `Bearer ${t.data.token}` } },
      fetch: (input, init) => route.POST(new Request(input as string, init)),
    }),
  );
});

after(async () => {
  await client.close();
});

describe("todas las tools", () => {
  it("el catálogo tiene las 35 tools esperadas", async () => {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 35);
  });

  it("ninguna tool responde 'Error interno' ante ids inexistentes o argumentos de tipo incorrecto", async () => {
    const { tools } = await client.listTools();
    for (const t of tools) {
      const props = Object.keys((t.inputSchema as { properties?: Record<string, unknown> }).properties ?? {});
      // 1) Ids inexistentes en todos los campos *Id / id.
      const ghost: Record<string, unknown> = { confirm: true };
      for (const p of props) if (p === "id" || p.endsWith("Id")) ghost[p] = 999999;
      if (Object.keys(ghost).length > 1) {
        const r = await call(t.name, ghost);
        assert.ok(!/Error interno/.test(r.text), `${t.name} con ids inexistentes: ${r.text}`);
      }
      // 2) Tipos incorrectos en cada campo.
      for (const p of props) {
        const r = await call(t.name, { [p]: { raro: true } });
        assert.ok(!/Error interno/.test(r.text), `${t.name}.${p} con un objeto: ${r.text}`);
      }
    }
  });

  it("clientes: alta, búsqueda, detalle y borrado", async () => {
    const a = await call("clients_save", { name: "Zeta SA", contactName: "Zoe", email: "z@z.com", phone: "11", notes: "n" });
    assert.ok(!a.isError, a.text);
    const list = await call("clients_list", { search: "zeta" });
    assert.ok(!list.isError, list.text);
    assert.equal(list.json.length, 1);
    assert.equal((await call("clients_list", { search: "no-existe-xyz" })).json.length, 0);
    const got = await call("clients_get", { id: a.json.id });
    assert.equal(got.json.client.name, "Zeta SA");
    const upd = await call("clients_save", { id: a.json.id, phone: null });
    assert.ok(!upd.isError, upd.text);
    assert.equal((await call("clients_get", { id: a.json.id })).json.client.phone ?? null, null);
    assert.equal((await call("clients_get", { id: 424242 })).isError, true);
    assert.ok(!(await call("clients_delete", { id: a.json.id, confirm: true })).isError);
    assert.equal((await call("clients_get", { id: a.json.id })).isError, true);
  });

  it("leads: alta, filtro por tipo y etapa, y pase a cliente", async () => {
    const l = await call("clients_save", { name: "Lead MCP", kind: "lead", leadStage: "contactado", leadSource: "web" });
    assert.ok(!l.isError, l.text);
    const leads = await call("clients_list", { kind: "lead", leadStage: "contactado" });
    assert.ok(leads.json.some((c: { id: number }) => c.id === l.json.id));
    assert.equal((await call("clients_get", { id: l.json.id })).json.client.kind, "lead");
    assert.ok(!(await call("clients_save", { id: l.json.id, kind: "cliente" })).isError);
    assert.equal((await call("clients_get", { id: l.json.id })).json.client.kind, "cliente");
    assert.ok(!(await call("clients_list", { kind: "lead" })).json.some((c: { id: number }) => c.id === l.json.id));
    assert.equal((await call("clients_save", { name: "X", leadStage: "ganado" })).isError, true);
    assert.ok(!(await call("clients_delete", { id: l.json.id, confirm: true })).isError);
  });

  it("gastos: alta, listado del mes, edición y borrado con confirmación", async () => {
    const a = await call("expenses_save", { date: "2031-05-10", concept: "Hosting", category: "software", amount: "1.000,50", currency: "USD" });
    assert.ok(!a.isError, a.text);
    const list = await call("expenses_list", { month: "2031-05" });
    assert.ok(!list.isError, list.text);
    assert.equal(list.json.expenses.length, 1);
    assert.equal(list.json.spent.USD.cents, 100050);
    assert.equal((await call("expenses_list", { month: "2031-05", category: "marketing" })).json.expenses.length, 0);
    assert.ok(!(await call("expenses_save", { id: a.json.id, amount: 20 })).isError);
    assert.equal((await call("expenses_list", { month: "2031-05" })).json.spent.USD.cents, 2000);
    assert.equal((await call("expenses_save", { concept: "sin fecha ni monto" })).isError, true);
    assert.equal((await call("expenses_delete", { id: a.json.id })).isError, true); // sin confirm
    assert.ok(!(await call("expenses_delete", { id: a.json.id, confirm: true })).isError);
    assert.equal((await call("expenses_delete", { id: a.json.id, confirm: true })).isError, true);
  });

  it("mantenimiento mensual: alta, cobro del mes, pausa y baja con confirmación", async () => {
    const { todayAR, addMonthsYM } = await import("@/server/services/maintenance");
    const thisMonth = todayAR().slice(0, 7);
    const c = await call("clients_save", { name: "Alfa SA" });
    const p = await call("projects_save", { clientId: c.json.id, name: "Sistema Alfa", currency: "ARS", budget: 0 });
    assert.equal((await call("maintenance_get", { projectId: p.json.id })).json.maintenance, null);
    const save = await call("maintenance_save", { projectId: p.json.id, amount: 80000, dayOfMonth: 10, startMonth: addMonthsYM(thisMonth, -1) });
    assert.ok(!save.isError, save.text);
    const got = await call("maintenance_get", { projectId: p.json.id });
    assert.equal(got.json.maintenance.amount.cents, 8_000_000);
    assert.equal(got.json.maintenance.status, "activo");
    const pays = await call("payments_list", { projectId: p.json.id });
    assert.deepEqual(pays.json.map((x: { maintenanceMonth: string }) => x.maintenanceMonth).sort(), [addMonthsYM(thisMonth, -1), thisMonth]);
    const proj = await call("projects_get", { id: p.json.id });
    assert.equal(proj.json.maintenance.amount.cents, 8_000_000);
    assert.equal((await call("maintenance_save", { projectId: p.json.id, amount: 0, dayOfMonth: 10, startMonth: thisMonth })).isError, true);
    assert.ok(!(await call("maintenance_set_status", { projectId: p.json.id, status: "pausado" })).isError);
    assert.equal((await call("maintenance_get", { projectId: p.json.id })).json.maintenance.status, "pausado");
    assert.equal((await call("maintenance_delete", { projectId: p.json.id })).isError, true); // sin confirm
    assert.ok(!(await call("maintenance_delete", { projectId: p.json.id, confirm: true })).isError);
    assert.equal((await call("maintenance_get", { projectId: p.json.id })).json.maintenance, null);
    assert.equal((await call("payments_list", { projectId: p.json.id })).json.length, 2); // los cobros quedan
  });

  it("proyectos: ciclo completo con estados, filtros y borrado", async () => {
    const c = await call("clients_save", { name: "Proy SA" });
    const p = await call("projects_save", { clientId: c.json.id, name: "Sitio", status: "propuesta", currency: "ARS", budget: "10.000,50", startDate: "2026-12-01", dueDate: "2027-01-31", description: "d" });
    assert.ok(!p.isError, p.text);
    const set = await call("projects_set_status", { id: p.json.id, status: "en_curso" });
    assert.ok(!set.isError, set.text);
    assert.equal((await call("projects_set_status", { id: p.json.id, status: "volando" })).isError, true);
    const byStatus = await call("projects_list", { status: "en_curso" });
    assert.ok(byStatus.json.some((x: { id: number }) => x.id === p.json.id));
    const byClient = await call("projects_list", { clientId: c.json.id });
    assert.equal(byClient.json.length, 1);
    const got = await call("projects_get", { id: p.json.id });
    assert.equal(got.json.project.budget.cents, 1000050);
    // el conteo del cliente refleja el proyecto
    const cl = (await call("clients_list", { search: "Proy SA" })).json[0];
    assert.equal(cl.projectCount ?? cl.projects?.total, 1, JSON.stringify(cl));
    assert.equal((await call("projects_delete", { id: p.json.id })).isError, true); // sin confirm
    assert.ok(!(await call("projects_delete", { id: p.json.id, confirm: true })).isError);
    assert.equal((await call("projects_get", { id: p.json.id })).isError, true);
  });

  it("pagos: alta, edición, estados, listado con filtros, totales y borrado", async () => {
    const c = await call("clients_save", { name: "Pagos SA" });
    const p = await call("projects_save", { clientId: c.json.id, name: "P", currency: "USD", budget: 1000, memberIds: [ctx.ana.id, ctx.beto.id] });
    const a = await call("payments_add", { projectId: p.json.id, amount: 100, date: "2026-12-02", status: "pendiente", concept: "Seña" });
    assert.ok(!a.isError, a.text);
    assert.ok(!(await call("payments_set_status", { id: a.json.id, status: "cobrado" })).isError);
    const got = await call("payments_get", { id: a.json.id });
    assert.equal(got.json.status, "cobrado");
    assert.ok(got.json.usdRateCents > 0);
    const upd = await call("payments_update", { id: a.json.id, concept: "Seña 2", shares: [{ userId: ctx.ana.id, amount: 70 }, { userId: ctx.beto.id, amount: 30 }] });
    assert.ok(!upd.isError, upd.text);
    assert.equal((await call("payments_get", { id: a.json.id })).json.shares.length, 2);
    // Filtros
    assert.equal((await call("payments_list", { projectId: p.json.id, status: "cobrado" })).json.length, 1);
    assert.equal((await call("payments_list", { projectId: p.json.id, status: "pendiente" })).json.length, 0);
    assert.equal((await call("payments_list", { projectId: p.json.id, currency: "ARS" })).json.length, 0);
    const totals = await call("payments_totals_by_participant", { projectId: p.json.id });
    assert.ok(!totals.isError, totals.text);
    assert.equal(totals.json.find((r: { userName: string }) => r.userName === "Ana").collected.cents, 7000);
    assert.equal((await call("payments_set_status", { id: 999999, status: "cobrado" })).isError, true);
    assert.equal((await call("payments_delete", { id: a.json.id })).isError, true);
    assert.ok(!(await call("payments_delete", { id: a.json.id, confirm: true })).isError);
    assert.equal((await call("payments_get", { id: a.json.id })).isError, true);
  });

  it("cuotas: valida cantidad, total y fecha", async () => {
    const c = await call("clients_save", { name: "Cuotas SA" });
    const p = await call("projects_save", { clientId: c.json.id, name: "P" });
    for (const bad of [{ count: 0 }, { count: 61 }, { total: 0 }, { total: -5 }, { firstDate: "ayer" }]) {
      const r = await call("payments_create_installments", { projectId: p.json.id, count: 2, total: 100, firstDate: "2027-01-10", ...bad });
      assert.equal(r.isError, true, JSON.stringify(bad));
      assert.ok(!/Error interno/.test(r.text));
    }
    const ok = await call("payments_create_installments", { projectId: p.json.id, count: 2, total: 100, firstDate: "2027-01-31" });
    assert.ok(!ok.isError, ok.text);
  });

  it("equipo, dólar, dashboard y chat", async () => {
    const team = await call("team_list");
    assert.ok(!team.isError);
    assert.deepEqual(team.json.map((u: { name: string }) => u.name).sort(), ["Ana", "Beto"]);
    assert.ok(!JSON.stringify(team.json).includes("passwordHash"));
    const usd = await call("get_dollar_rate");
    assert.ok(!usd.isError, usd.text);
    assert.equal((await call("get_dashboard", { month: "2026-13x" })).isError, true);
    assert.ok(!(await call("get_dashboard")).isError);
    const m = await call("chat_post", { body: "uno" });
    await call("chat_post", { body: "dos" });
    const after = await call("chat_list", { afterId: m.json.id });
    assert.equal(after.json.length, 1);
    assert.equal((await call("chat_list", { limit: 1 })).json.length, 1);
    assert.equal((await call("chat_list", { limit: 0 })).isError, true);
    assert.equal((await call("chat_post", { body: "" })).isError, true);
  });

  it("adjuntos: listar vacío y errores de ids inexistentes", async () => {
    const c = await call("clients_save", { name: "Files SA" });
    const p = await call("projects_save", { clientId: c.json.id, name: "P" });
    const list = await call("project_files_list", { projectId: p.json.id });
    assert.ok(!list.isError, list.text);
    assert.equal(list.json.length, 0);
    assert.equal((await call("project_files_get", { projectId: p.json.id, fileId: 999999 })).isError, true);
    assert.equal((await call("project_files_delete", { projectId: p.json.id, fileId: 999999, confirm: true })).isError, true);
    assert.equal((await call("project_files_list", { projectId: 999999 })).isError, true);
  });
});
