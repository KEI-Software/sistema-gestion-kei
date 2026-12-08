/**
 * Crea los usuarios definidos en KEI_USERS si todavía no existen.
 * Uso: npm run db:seed
 */
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { users } from "../src/db/schema";

const db = drizzle(
  createClient({
    url: process.env.DATABASE_URL ?? process.env.TURSO_DATABASE_URL ?? "file:./data/kei.db",
    authToken: process.env.DATABASE_AUTH_TOKEN ?? process.env.TURSO_AUTH_TOKEN,
  }),
);

async function main() {
  const raw = process.env.KEI_USERS;
  if (!raw) throw new Error("Falta KEI_USERS en .env.local (corré npm run setup)");

  const entries = raw.split(",").map((e) => e.trim()).filter(Boolean);
  if (entries.length !== 3) console.warn(`Atención: KEI_USERS tiene ${entries.length} usuarios (se esperaban 3).`);

  for (const entry of entries) {
    const [username, name, password] = entry.split("|");
    if (!username || !name || !password) throw new Error(`Entrada inválida en KEI_USERS: "${username ?? entry}"`);
    const existing = await db.select().from(users).where(eq(users.username, username)).get();
    if (existing) {
      console.log(`- ${username}: ya existe, sin cambios`);
      continue;
    }
    await db.insert(users).values({ username, name, passwordHash: await bcrypt.hash(password, 12) });
    console.log(`- ${username}: creado`);
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
