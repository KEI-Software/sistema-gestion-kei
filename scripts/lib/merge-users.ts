import type { Client, InArgs } from "@libsql/client";

type Row = Record<string, unknown>;

export type MergeSummary = {
  from: { id: number; username: string; name: string; pending: boolean };
  to: { id: number; username: string; name: string; pending: boolean };
  owner: number;
  members: number;
  created: number;
  movedShares: number;
  summedShares: number;
  files: number;
  messages: number;
  applied: boolean;
};

/** El usuario no existe (distinto de un error real: el deploy lo trata como "nada que hacer"). */
export class UserNotFoundError extends Error {}

/**
 * Pasa todo lo del usuario que sobra al que se queda y borra el que sobra, en una transacción.
 * Mueve: proyectos que lidera, participación en proyectos, pagos cargados, partes de pagos
 * (si los dos tienen parte en el mismo pago, las suma), archivos subidos y mensajes del chat.
 * Con apply=false hace todo y deshace (simulación).
 */
export async function mergeUsers(
  client: Client,
  fromName: string,
  toName: string,
  apply: boolean,
  opts: { onlyIfSourcePending?: boolean } = {},
): Promise<MergeSummary> {
  const find = async (username: string) => {
    const r = await client.execute({ sql: "select id, username, name, password_hash from users where username = ?", args: [username] });
    const row = r.rows[0] as Row | undefined;
    if (!row) throw new UserNotFoundError(`No existe el usuario "${username}"`);
    return { id: Number(row.id), username: String(row.username), name: String(row.name), pending: !row.password_hash };
  };
  const from = await find(fromName);
  const to = await find(toName);
  if (from.id === to.id) throw new Error("Son el mismo usuario");
  if (opts.onlyIfSourcePending && !from.pending) throw new Error(`@${from.username} tiene una cuenta activa: no se une sin supervisión`);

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

    if (apply) await tx.commit();
    else await tx.rollback();
    return { from, to, owner, members, created, movedShares, summedShares, files, messages, applied: apply };
  } catch (e) {
    await tx.rollback();
    throw e;
  } finally {
    tx.close();
  }
}

export function describeMerge(s: MergeSummary) {
  return (
    `Sobra:    @${s.from.username} (id ${s.from.id}, ${s.from.name})${s.from.pending ? " — pendiente, sin contraseña" : " — TIENE cuenta activa"}\n` +
    `Se queda: @${s.to.username} (id ${s.to.id}, ${s.to.name})${s.to.pending ? " — pendiente, sin contraseña" : ""}\n` +
    `${s.applied ? "Aplicado" : "Simulación (no se guardó nada)"}:\n` +
    `  proyectos que lideraba: ${s.owner}\n  participaciones en proyectos: ${s.members}\n  pagos cargados: ${s.created}\n` +
    `  partes de pagos movidas: ${s.movedShares}, sumadas a una existente: ${s.summedShares}\n  archivos: ${s.files}\n  mensajes: ${s.messages}\n` +
    `  se borra @${s.from.username}`
  );
}
