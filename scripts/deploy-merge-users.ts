/**
 * Paso de UN SOLO USO dentro del build de Vercel: une "jeronimo" (participante pendiente) con "jero"
 * (la cuenta real). Es idempotente y nunca rompe el build; después de aplicarse se saca del buildCommand.
 */
import { createClient } from "@libsql/client";
import { describeMerge, mergeUsers, UserNotFoundError } from "./lib/merge-users";

const FROM = "jeronimo";
const TO = "jero";

async function main() {
  if (process.env.VERCEL_ENV !== "production") {
    console.log(`[merge-users] omitido (VERCEL_ENV=${process.env.VERCEL_ENV ?? "no definido"}): solo corre en producción.`);
    return;
  }
  const client = createClient({
    url: process.env.DATABASE_URL ?? process.env.TURSO_DATABASE_URL ?? "file:./data/kei.db",
    authToken: process.env.DATABASE_AUTH_TOKEN ?? process.env.TURSO_AUTH_TOKEN,
  });
  try {
    const summary = await mergeUsers(client, FROM, TO, true, { onlyIfSourcePending: true });
    console.log(`[merge-users]\n${describeMerge(summary)}`);
  } catch (e) {
    if (e instanceof UserNotFoundError) console.log(`[merge-users] nada que hacer: ${e.message}.`);
    else console.error("[merge-users] NO se aplicó (se deshizo todo):", e instanceof Error ? e.message : e);
  } finally {
    client.close();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    // Nunca rompemos el deploy por este paso.
    console.error("[merge-users] error inesperado:", e);
    process.exit(0);
  },
);
