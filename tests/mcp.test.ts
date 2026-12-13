import "./helpers/env";
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { mockDollar, setupDb } from "./helpers/db";

let ctx: Awaited<ReturnType<typeof setupDb>>;
let route: typeof import("@/app/mcp/route");
let tokens: typeof import("@/server/services/tokens");
let tokenAna: string;
let tokenAnaId: number;

const URL_ = "http://localhost/mcp";

/** Cliente MCP real del SDK, conectado al handler de la route sin red. */
async function connect(token: string) {
  const client = new Client({ name: "test", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(URL_), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
    fetch: (input, init) => route.POST(new Request(input as string, init)),
  });
  await client.connect(transport);
  return client;
}
async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const res = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
  const text = res.content[0].text;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { isError: !!res.isError, text, json: json as any };
}

before(async () => {
  ctx = await setupDb();
  mockDollar(165449);
  route = await import("@/app/mcp/route");
  tokens = await import("@/server/services/tokens");
  const t = await tokens.createApiToken(ctx.ana, "test");
  assert.ok(t.ok);
  tokenAna = t.data.token;
  tokenAnaId = t.data.id;
});

describe("autenticación", () => {
  const post = (headers: Record<string, string> = {}) =>
    route.POST(new Request(URL_, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) }));

  it("sin token o con token inventado responde 401", async () => {
    assert.equal((await post()).status, 401);
    assert.equal((await post({ Authorization: "Bearer kei_inventado" })).status, 401);
    assert.equal((await post({ Authorization: "Bearer nada" })).status, 401);
  });
  it("GET y DELETE no están permitidos (stateless)", async () => {
    assert.equal((await route.GET()).status, 405);
    assert.equal((await route.DELETE()).status, 405);
  });
  it("un token revocado deja de funcionar y guarda solo el hash", async () => {
    const t = await tokens.createApiToken(ctx.beto, "revocable");
    assert.ok(t.ok);
    const row = await ctx.db.query.apiTokens.findFirst({ where: (a, { eq }) => eq(a.id, t.data.id) });
    assert.notEqual(row?.tokenHash, t.data.token);
    assert.ok(!JSON.stringify(row).includes(t.data.token));
    assert.equal((await post({ Authorization: `Bearer ${t.data.token}` })).status, 200);
    assert.ok((await tokens.revokeApiToken(ctx.beto, t.data.id)).ok);
    assert.equal((await post({ Authorization: `Bearer ${t.data.token}` })).status, 401);
    assert.equal((await tokens.revokeApiToken(ctx.ana, t.data.id)).ok, false); // ajeno / ya revocado
  });
  it("limita tokens activos por usuario", async () => {
    const results = [];
    for (let i = 0; i < 7; i++) results.push(await tokens.createApiToken(ctx.beto, `t${i}`));
    assert.ok(results.some((r) => !r.ok));
  });
});

describe("tools", () => {
  it("expone el catálogo con anotaciones y sin tools de perfiles ni credenciales", async () => {
    const client = await connect(tokenAna);
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const n of ["describe_system", "get_dashboard", "clients_save", "projects_save", "payments_add", "payments_create_installments", "chat_post", "project_files_upload", "team_list"]) {
      assert.ok(names.includes(n), `falta ${n}`);
    }
    assert.ok(!names.some((n) => /profile|perfil|password|token/.test(n)));
    const del = tools.find((t) => t.name === "payments_delete");
    assert.equal(del?.annotations?.destructiveHint, true);
    assert.equal(tools.find((t) => t.name === "payments_list")?.annotations?.readOnlyHint, true);
    await client.close();
  });

  it("flujo completo: cliente → proyecto → pago → cuotas, con auditoría y atribución", async () => {
    const client = await connect(tokenAna);
    const sys = await call(client, "describe_system");
    assert.equal(sys.json.you, "Ana");
    assert.ok(sys.json.tables.some((t: { table: string }) => t.table === "payments"));
    assert.ok(!JSON.stringify(sys.json.tables).includes("password"));

    const c = await call(client, "clients_save", { name: "Gamma", email: "g@g.com" });
    assert.ok(!c.isError, c.text);
    const p = await call(client, "projects_save", { clientId: c.json.id, name: "App", currency: "USD", budget: "2.000", memberIds: [ctx.ana.id, ctx.beto.id], ownerId: ctx.ana.id });
    assert.ok(!p.isError, p.text);
    const pay = await call(client, "payments_add", { projectId: p.json.id, amount: 500, date: "2026-12-05", shares: [{ userId: ctx.ana.id, amount: 300 }, { userId: ctx.beto.id, amount: 200 }] });
    assert.ok(!pay.isError, pay.text);
    const inst = await call(client, "payments_create_installments", { projectId: p.json.id, count: 3, total: 1500, firstDate: "2027-01-15", splitUserIds: [ctx.ana.id, ctx.beto.id] });
    assert.ok(!inst.isError, inst.text);
    assert.equal(inst.json.count, 3);

    const got = await call(client, "projects_get", { id: p.json.id });
    assert.equal(got.json.payments.length, 4);
    assert.equal(got.json.paid.cents, 50000);
    assert.equal(got.json.pending.cents, 150000);
    assert.equal(got.json.members.length, 2);
    const dash = await call(client, "get_dashboard", { month: "2026-12" });
    assert.equal(dash.json.collectedThisMonth.USD.cents, 50000);
    const totals = await call(client, "payments_totals_by_participant", { projectId: p.json.id });
    assert.ok(totals.json.some((r: { userName: string; collected: { cents: number } }) => r.userName === "Ana" && r.collected.cents === 30000));

    const row = await ctx.db.query.payments.findFirst({ where: (t, { eq }) => eq(t.id, pay.json.id) });
    assert.equal(row?.createdById, ctx.ana.id);
    const log = await ctx.db.query.auditLog.findMany();
    const entry = log.find((l) => l.tool === "payments_add");
    assert.equal(entry?.userId, ctx.ana.id);
    assert.equal(entry?.tokenId, tokenAnaId);
    assert.equal(entry?.ok, true);
    assert.ok(!log.some((l) => l.tool === "get_dashboard" || l.tool === "projects_get"), "las lecturas no se auditan");
    await client.close();
  });

  it("errores de validación vuelven como isError en español y no modifican nada", async () => {
    const client = await connect(tokenAna);
    const before = (await ctx.db.query.clients.findMany()).length;
    const r = await call(client, "clients_save", { name: "Mal", email: "no-es-mail" });
    assert.equal(r.isError, true);
    assert.match(r.text, /Email inválido/);
    assert.equal((await ctx.db.query.clients.findMany()).length, before);
    const bad = await call(client, "payments_add", { projectId: 999999, amount: 10, date: "2026-12-01" });
    assert.equal(bad.isError, true);
    const log = await ctx.db.query.auditLog.findMany();
    assert.ok(log.some((l) => l.tool === "clients_save" && l.ok === false));
    await client.close();
  });

  it("los borrados exigen confirm: true y explican el impacto", async () => {
    const client = await connect(tokenAna);
    const c = await call(client, "clients_save", { name: "Para borrar" });
    const p = await call(client, "projects_save", { clientId: c.json.id, name: "P" });
    await call(client, "payments_add", { projectId: p.json.id, amount: 10, date: "2026-12-01", status: "pendiente" });

    const denied = await call(client, "clients_delete", { id: c.json.id });
    assert.equal(denied.isError, true);
    assert.match(denied.text, /1 proyecto\(s\) y 1 pago\(s\)/);
    assert.equal((await ctx.db.query.clients.findMany({ where: (t, { eq }) => eq(t.id, c.json.id) })).length, 1);

    const done = await call(client, "clients_delete", { id: c.json.id, confirm: true });
    assert.ok(!done.isError, done.text);
    assert.equal((await ctx.db.query.projects.findMany({ where: (t, { eq }) => eq(t.id, p.json.id) })).length, 0);
    await client.close();
  });

  it("el chat se publica con el nombre del dueño del token", async () => {
    const client = await connect(tokenAna);
    const m = await call(client, "chat_post", { body: "hola desde Claude" });
    assert.ok(!m.isError, m.text);
    const list = await call(client, "chat_list", {});
    assert.equal(list.json.at(-1).author, "Ana");
    assert.equal((await call(client, "chat_delete_own", { id: m.json.id })).isError, true); // falta confirm
    assert.ok(!(await call(client, "chat_delete_own", { id: m.json.id, confirm: true })).isError);
    await client.close();
  });

  it("los adjuntos validan tipo y tamaño antes de tocar el almacenamiento", async () => {
    const client = await connect(tokenAna);
    const c = await call(client, "clients_save", { name: "Adjuntos" });
    const p = await call(client, "projects_save", { clientId: c.json.id, name: "P" });
    const exe = await call(client, "project_files_upload", { projectId: p.json.id, fileName: "x.exe", contentType: "application/x-msdownload", contentBase64: Buffer.from("hola").toString("base64") });
    assert.equal(exe.isError, true);
    assert.match(exe.text, /Formato no permitido/);
    const big = await call(client, "project_files_upload", { projectId: p.json.id, fileName: "x.pdf", contentType: "application/pdf", contentBase64: "A".repeat(3_800_000) });
    assert.equal(big.isError, true);
    const log = await ctx.db.query.auditLog.findMany();
    const up = log.find((l) => l.tool === "project_files_upload");
    assert.ok(up && !up.args.includes("AAAAAAAA"), "el contenido del archivo no se guarda en la auditoría");
    await client.close();
  });
});
