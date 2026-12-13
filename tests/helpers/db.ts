import { pushSQLiteSchema } from "drizzle-kit/api";

/** Crea todas las tablas del schema en la base temporal y devuelve dos usuarios de prueba. */
export async function setupDb() {
  const { db, ...schema } = await import("@/db");
  const { apply } = await pushSQLiteSchema(schema as never, db as never);
  await apply();
  const [ana] = await db.insert(schema.users).values({ username: "ana", name: "Ana", passwordHash: "x" }).returning();
  const [beto] = await db.insert(schema.users).values({ username: "beto", name: "Beto", passwordHash: "x" }).returning();
  const actor = (u: { id: number; username: string; name: string }) => ({ id: u.id, username: u.username, name: u.name });
  return { db, schema, ana: actor(ana), beto: actor(beto) };
}

/** Simula el dólar de Ámbito para no depender de la red. */
export function mockDollar(cents: number | null) {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    cents === null ? new Response("x", { status: 500 }) : Response.json({ venta: String(cents / 100).replace(".", ",") })) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}
