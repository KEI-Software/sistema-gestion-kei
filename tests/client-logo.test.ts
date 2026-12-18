import "./helpers/env";
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { setupDb } from "./helpers/db";
import { dominantColor, hasSolidBackground } from "@/lib/dominant-color";
import type { Actor } from "@/server/result";

/** Arma una "imagen" RGBA con N píxeles de cada color. */
function pixels(...groups: [number, [number, number, number, number]][]) {
  const out: number[] = [];
  for (const [n, rgba] of groups) for (let i = 0; i < n; i++) out.push(...rgba);
  return new Uint8ClampedArray(out);
}

describe("color dominante del logo", () => {
  it("ignora fondo blanco, transparente y gris, y elige el color del logo", () => {
    const img = pixels([500, [255, 255, 255, 255]], [300, [0, 0, 0, 0]], [200, [128, 128, 128, 255]], [80, [220, 30, 60, 255]], [20, [30, 90, 200, 255]]);
    assert.equal(dominantColor(img), "#dc1e3c");
  });
  it("prioriza el color vivo frente a uno apagado parecido en cantidad", () => {
    const img = pixels([100, [150, 120, 110, 255]], [90, [20, 160, 90, 255]]);
    assert.equal(dominantColor(img), "#14a05a");
  });
  it("detecta si el logo tiene fondo propio (esquinas opacas y no blancas)", () => {
    const solid = pixels([100, [0, 0, 0, 255]]); // 10x10 negro
    assert.equal(hasSolidBackground(solid, 10, 10), true);
    const transparent = pixels([100, [0, 0, 0, 0]]);
    assert.equal(hasSolidBackground(transparent, 10, 10), false);
    const white = pixels([100, [255, 255, 255, 255]]);
    assert.equal(hasSolidBackground(white, 10, 10), false);
  });
  it("sin colores (todo blanco y negro) devuelve null", () => {
    assert.equal(dominantColor(pixels([10, [255, 255, 255, 255]], [10, [5, 5, 5, 255]])), null);
  });
});

let ctx: Awaited<ReturnType<typeof setupDb>>;
let ana: Actor;
const svc = () => import("@/server/services/clients");

before(async () => {
  ctx = await setupDb();
  ana = ctx.ana;
});

describe("logo y color del cliente", () => {
  it("guarda y valida el color del banner", async () => {
    const s = await svc();
    const c = await s.saveClient(ana, null, { name: "Alfa Club", brandColor: "#8B5CF6" });
    assert.ok(c.ok);
    let row = await ctx.db.query.clients.findFirst({ where: (t, { eq }) => eq(t.id, c.data.id) });
    assert.equal(row?.brandColor, "#8b5cf6");
    assert.equal((await s.saveClient(ana, c.data.id, { brandColor: "violeta" })).ok, false);
    assert.ok((await s.saveClient(ana, c.data.id, { brandColor: null })).ok);
    row = await ctx.db.query.clients.findFirst({ where: (t, { eq }) => eq(t.id, c.data.id) });
    assert.equal(row?.brandColor, null);
    assert.equal(!!row?.logoFill, false);
    assert.ok((await s.saveClient(ana, c.data.id, { logoFill: true })).ok);
    row = await ctx.db.query.clients.findFirst({ where: (t, { eq }) => eq(t.id, c.data.id) });
    assert.equal(row?.logoFill, true);
    assert.equal((await s.saveClient(ana, c.data.id, { logoFill: "si" })).ok, false);
  });

  it("rechaza logos inválidos antes de subir nada", async () => {
    const s = await svc();
    // Alta sin logoFill (como la web): tiene que funcionar.
    const c = await s.saveClient(ana, null, { name: "Logo SA" });
    assert.ok(c.ok);
    const png = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });
    assert.equal((await s.uploadClientLogo(ana, 9999, { data: png, contentType: "image/png" })).ok, false);
    const svg = await s.uploadClientLogo(ana, c.data.id, { data: png, contentType: "image/svg+xml" });
    assert.deepEqual(svg, { ok: false, error: "Formato no permitido: subí una imagen PNG, JPEG o WebP" });
    const big = new Blob([new Uint8Array(s.MAX_LOGO_BYTES + 1)], { type: "image/png" });
    assert.deepEqual(await s.uploadClientLogo(ana, c.data.id, { data: big, contentType: "image/png" }), { ok: false, error: "La imagen pesa más de 2 MB" });
    assert.equal((await s.uploadClientLogo(ana, c.data.id, { data: png, contentType: "image/png", color: "rojo" })).ok, false);
    assert.deepEqual(await s.deleteClientLogo(ana, c.data.id), { ok: false, error: "Ese cliente no tiene logo" });
  });
});
