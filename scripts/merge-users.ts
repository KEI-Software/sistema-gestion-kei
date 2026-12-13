/**
 * Une dos usuarios duplicados: pasa todo lo del que sobra al que se queda y borra el que sobra.
 * Mueve: proyectos que lidera, participación en proyectos, pagos cargados, partes de pagos
 * (si los dos tienen parte en el mismo pago, las suma), archivos subidos y mensajes del chat.
 *
 * Por defecto solo muestra qué haría (no toca nada). Con --apply lo ejecuta, en una transacción.
 *
 * Uso: npm run user:merge -- <usuario-que-sobra> <usuario-que-se-queda> [--apply]
 * Ej.: npm run user:merge -- jeronimo jero --apply
 */
import { createClient, type InArgs } from "@libsql/client";

const client = createClient({
  url: process.env.DATABASE_URL ?? process.env.TURSO_DATABASE_URL ?? "file:./data/kei.db",
  authToken: process.env.DATABASE_AUTH_TOKEN ?? process.env.TURSO_AUTH_TOKEN,
});

type Row = Record<string, unknown>;

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const [fromName, toName] = args.filter((a) => !a.startsWith("--")).map((a) => a.trim().toLowerCase());
  if (!fromName || !toName || fromName === toName) {
    throw new Error("Uso: npm run user:merge -- <usuario-que-sobra> <usuario-que-se-queda> [--apply]");
  }

  const find = async (username: string) => {
    const r = await client.execute({ sql: "select id, username, name, password_hash from users where username = ?", args: [username] });
    const row = r.rows[0] as Row | undefined;
    if (!row) throw new Error(`No existe el usuario "${username}"`);
    return { id: Number(row.id), username: String(row.username), name: String(row.name), pending: !row.password_hash };
  };
  const from = await find(fromName);
  const to = await find(toName);
  console.log(`Sobra:   @${from.username} (id ${from.id}, ${from.name})${from.pending ? " — pendiente, sin contraseña" : " — TIENE cuenta activa"}`);
  console.log(`Se queda: @${to.username} (id ${to.id}, ${to.name})${to.pending ? " — pendiente, sin contraseña" : ""}`);
  if (to.pending) console.warn("Atención: el usuario que se queda no tiene contraseña; no va a poder ingresar hasta registrarse.");

  const tx = await client.transaction("write");
  try {
    const run = async (sql: string, a: InArgs) => (await tx.execute({ sql, args: a })).rowsAffected;

    const owner = await run("update projects set owner_id = ? where owner_id = ?", [to.id, from.id]);
    const created = await run("update payments set created_by_id = ? where created_by_id = ?", [to.id, from.id]);
    const files = await run("update project_files set uploaded_by_id = ? where uploaded_by_id = ?", [to.id, from.id]);
    const messages = await run("update team_messages set author_id = ? where author_id = ?", [to.id, from.id]);

    // Participación en proyectos: la clave es (proyecto, usuario), así que se ignoran los que ya estaban.
    const members = await run("insert or ignore into project_members (project_id, user_id) select project_id, ? from project_members where user_id = ?", [to.id, from.id]);
    await run("delete from project_members where user_id = ?", [from.id]);

    // Partes de pagos: único por (pago, usuario). Si los dos tienen parte en el mismo pago se suman,
    // salvo que estén en monedas distintas (ahí no hay forma segura de sumarlas).
    const shares = (await tx.execute({ sql: "select id, payment_id, amount_cents, currency from payment_shares where user_id = ?", args: [from.id] })).rows as Row[];
    let movedShares = 0;
    let summedShares = 0;
    for (const s of shares) {
      const other = (await tx.execute({ sql: "select id, currency from payment_shares where payment_id = ? and user_id = ?", args: [s.payment_id as number, to.id] })).rows[0] as Row | undefined;
      if (!other) {
        await run("update payment_shares set user_id = ? where id = ?", [to.id, s.id as number]);
        movedShares++;
      } else {
        if ((other.currency ?? null) !== (s.currency ?? null)) {
          throw new Error(`El pago ${s.payment_id} tiene partes de ambos usuarios en monedas distintas; resolvelo a mano antes de unirlos.`);
        }
        await run("update payment_shares set amount_cents = amount_cents + ? where id = ?", [s.amount_cents as number, other.id as number]);
        await run("delete from payment_shares where id = ?", [s.id as number]);
        summedShares++;
      }
    }

    await run("delete from users where id = ?", [from.id]);

    console.log(
      `\n${apply ? "Aplicado" : "Simulación (no se guardó nada)"}:\n` +
        `  proyectos que lideraba: ${owner}\n  participaciones en proyectos: ${members}\n  pagos cargados: ${created}\n` +
        `  partes de pagos movidas: ${movedShares}, sumadas a una existente: ${summedShares}\n  archivos: ${files}\n  mensajes: ${messages}\n` +
        `  se borra @${from.username}`,
    );
    if (apply) await tx.commit();
    else await tx.rollback();
  } catch (e) {
    await tx.rollback();
    throw e;
  } finally {
    tx.close();
  }
  if (!apply) console.log("\nPara aplicarlo de verdad, agregá --apply.");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
