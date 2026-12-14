import "./helpers/env";
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@libsql/client";
import { setupDb } from "./helpers/db";
import { mergeUsers, UserNotFoundError } from "../scripts/lib/merge-users";

let ctx: Awaited<ReturnType<typeof setupDb>>;
const client = () => createClient({ url: process.env.DATABASE_URL! });

before(async () => {
  ctx = await setupDb();
});

/** Un participante pendiente (sin contraseña), un usuario real y sus datos entrelazados. */
async function scenario(tag: string, opts: { sharesCurrency?: [string | null, string | null] } = {}) {
  const { db, schema } = ctx;
  const [dup] = await db.insert(schema.users).values({ username: `dup_${tag}`, name: "Dup", passwordHash: "" }).returning();
  const [real] = await db.insert(schema.users).values({ username: `real_${tag}`, name: "Real", passwordHash: "hash" }).returning();
  const [c] = await db.insert(schema.clients).values({ name: `C ${tag}` }).returning();
  const [p1] = await db.insert(schema.projects).values({ clientId: c.id, name: "P1", ownerId: dup.id }).returning();
  const [p2] = await db.insert(schema.projects).values({ clientId: c.id, name: "P2" }).returning();
  // dup participa en P1 y P2; real ya estaba en P2 (clave duplicada que hay que ignorar).
  await db.insert(schema.projectMembers).values([
    { projectId: p1.id, userId: dup.id },
    { projectId: p2.id, userId: dup.id },
    { projectId: p2.id, userId: real.id },
  ]);
  const [pay1] = await db.insert(schema.payments).values({ projectId: p1.id, amountCents: 10000, date: "2026-12-01", status: "pendiente", createdById: dup.id }).returning();
  const [pay2] = await db.insert(schema.payments).values({ projectId: p2.id, amountCents: 10000, date: "2026-12-02", status: "pendiente", createdById: real.id }).returning();
  const [curDup, curReal] = opts.sharesCurrency ?? [null, null];
  await db.insert(schema.paymentShares).values([
    { paymentId: pay1.id, userId: dup.id, amountCents: 4000 }, // solo dup: se mueve
    { paymentId: pay2.id, userId: dup.id, amountCents: 3000, currency: curDup as never }, // los dos: se suman
    { paymentId: pay2.id, userId: real.id, amountCents: 2000, currency: curReal as never },
  ]);
  await db.insert(schema.projectFiles).values({ projectId: p1.id, pathname: "x", fileName: "x.pdf", contentType: "application/pdf", size: 1, uploadedById: dup.id });
  await db.insert(schema.teamMessages).values({ authorId: dup.id, body: "hola" });
  return { dup, real, p1, p2, pay1, pay2 };
}

describe("unión de usuarios", () => {
  it("la simulación no guarda nada", async () => {
    const s = await scenario("sim");
    const r = await mergeUsers(client(), s.dup.username, s.real.username, false);
    assert.equal(r.applied, false);
    assert.equal(r.owner, 1);
    assert.ok(await ctx.db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, s.dup.id) }), "el duplicado sigue existiendo");
    assert.equal((await ctx.db.query.projects.findFirst({ where: (t, { eq }) => eq(t.id, s.p1.id) }))?.ownerId, s.dup.id);
  });

  it("pasa todo al usuario real, suma partes repetidas y borra al duplicado", async () => {
    const s = await scenario("ok");
    const r = await mergeUsers(client(), s.dup.username, s.real.username, true, { onlyIfSourcePending: true });
    assert.equal(r.applied, true);
    assert.deepEqual([r.owner, r.created, r.files, r.messages, r.movedShares, r.summedShares], [1, 1, 1, 1, 1, 1]);
    const { db } = ctx;
    assert.equal(await db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, s.dup.id) }), undefined);
    assert.equal((await db.query.projects.findFirst({ where: (t, { eq }) => eq(t.id, s.p1.id) }))?.ownerId, s.real.id);
    assert.equal((await db.query.payments.findFirst({ where: (t, { eq }) => eq(t.id, s.pay1.id) }))?.createdById, s.real.id);
    const members = await db.query.projectMembers.findMany();
    const mine = members.filter((m) => [s.p1.id, s.p2.id].includes(m.projectId));
    assert.deepEqual(mine.map((m) => `${m.projectId}:${m.userId}`).sort(), [`${s.p1.id}:${s.real.id}`, `${s.p2.id}:${s.real.id}`].sort());
    const shares = await db.query.paymentShares.findMany();
    const forPay2 = shares.filter((x) => x.paymentId === s.pay2.id);
    assert.equal(forPay2.length, 1);
    assert.equal(forPay2[0].amountCents, 5000);
    assert.equal(forPay2[0].userId, s.real.id);
    assert.equal(shares.find((x) => x.paymentId === s.pay1.id)?.userId, s.real.id);
    assert.equal((await db.query.teamMessages.findMany()).filter((m) => m.authorId === s.dup.id).length, 0);
  });

  it("si las partes están en monedas distintas deshace todo", async () => {
    const s = await scenario("mon", { sharesCurrency: ["USD", "ARS"] });
    await assert.rejects(mergeUsers(client(), s.dup.username, s.real.username, true), /monedas distintas/);
    assert.ok(await ctx.db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, s.dup.id) }));
    assert.equal((await ctx.db.query.projects.findFirst({ where: (t, { eq }) => eq(t.id, s.p1.id) }))?.ownerId, s.dup.id);
    assert.equal((await ctx.db.query.paymentShares.findMany()).filter((x) => x.userId === s.dup.id).length, 2);
  });

  it("no une si el que sobra tiene cuenta activa (modo deploy) ni si falta alguno", async () => {
    const { db, schema } = ctx;
    const [a] = await db.insert(schema.users).values({ username: "act_a", name: "A", passwordHash: "h" }).returning();
    const [b] = await db.insert(schema.users).values({ username: "act_b", name: "B", passwordHash: "h" }).returning();
    await assert.rejects(mergeUsers(client(), a.username, b.username, true, { onlyIfSourcePending: true }), /cuenta activa/);
    assert.ok(await db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, a.id) }));
    await assert.rejects(mergeUsers(client(), "no_existe", b.username, true), UserNotFoundError);
    await assert.rejects(mergeUsers(client(), a.username, "no_existe", true), UserNotFoundError);
    await assert.rejects(mergeUsers(client(), a.username, a.username, true), /mismo usuario/);
  });
});
