/**
 * Une dos usuarios duplicados: pasa todo lo del que sobra al que se queda y borra el que sobra.
 * Por defecto solo muestra qué haría (no toca nada). Con --apply lo ejecuta, en una transacción.
 *
 * Uso: npm run user:merge -- <usuario-que-sobra> <usuario-que-se-queda> [--apply]
 * Ej.: npm run user:merge -- jeronimo jero --apply
 */
import { createClient } from "@libsql/client";
import { describeMerge, mergeUsers } from "./lib/merge-users";

const client = createClient({
  url: process.env.DATABASE_URL ?? process.env.TURSO_DATABASE_URL ?? "file:./data/kei.db",
  authToken: process.env.DATABASE_AUTH_TOKEN ?? process.env.TURSO_AUTH_TOKEN,
});

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const [fromName, toName] = args.filter((a) => !a.startsWith("--")).map((a) => a.trim().toLowerCase());
  if (!fromName || !toName || fromName === toName) {
    throw new Error("Uso: npm run user:merge -- <usuario-que-sobra> <usuario-que-se-queda> [--apply]");
  }
  const summary = await mergeUsers(client, fromName, toName, apply);
  if (summary.to.pending) console.warn("Atención: el usuario que se queda no tiene contraseña; no va a poder ingresar hasta registrarse.");
  console.log(describeMerge(summary));
  if (!apply) console.log("\nPara aplicarlo de verdad, agregá --apply.");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
