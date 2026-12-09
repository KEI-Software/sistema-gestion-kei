/**
 * Carga un participante que todavía no se registró, para poder sumarlo a proyectos y pagos.
 * Queda sin contraseña: no puede entrar hasta que se registre en /registro con ese mismo
 * usuario (y el código de acceso); ahí elige su contraseña y conserva lo que ya tenía asignado.
 *
 * Uso: npm run participant:add -- <usuario> "<Nombre y apellido>"
 * Ej.: npm run participant:add -- jeronimo "Jeronimo Zalloco"
 */
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";
import { users } from "../src/db/schema";

const db = drizzle(
  createClient({
    url: process.env.DATABASE_URL ?? process.env.TURSO_DATABASE_URL ?? "file:./data/kei.db",
    authToken: process.env.DATABASE_AUTH_TOKEN ?? process.env.TURSO_AUTH_TOKEN,
  }),
);

async function main() {
  const [rawUsername, ...nameParts] = process.argv.slice(2);
  const username = (rawUsername ?? "").trim().toLowerCase();
  const name = nameParts.join(" ").trim();
  if (!/^[a-z0-9._-]{3,30}$/.test(username) || name.length < 2) {
    throw new Error('Uso: npm run participant:add -- <usuario> "<Nombre y apellido>"');
  }
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).get();
  if (existing) {
    console.log(`- ${username}: ya existe, sin cambios`);
    return;
  }
  await db.insert(users).values({ username, name, passwordHash: "" });
  console.log(`- ${username} (${name}): cargado como pendiente. Se activa cuando se registre con ese usuario.`);
}

main().then(() => process.exit(0), (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
