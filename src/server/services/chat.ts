import { and, eq } from "drizzle-orm";
import { db, teamMessages } from "@/db";
import { fail, ok, type Actor, type Result } from "../result";

export type ChatMessage = { id: number; authorId: number; body: string; createdAt: number };

export async function postMessage(actor: Actor, body: string): Promise<Result<ChatMessage>> {
  const text = String(body ?? "").trim();
  if (!text) return fail("Escribí un mensaje");
  if (text.length > 2000) return fail("El mensaje es muy largo (máximo 2000 caracteres)");
  const [row] = await db.insert(teamMessages).values({ authorId: actor.id, body: text }).returning();
  return ok({ id: row.id, authorId: row.authorId, body: row.body, createdAt: row.createdAt.getTime() });
}

/** Solo se puede borrar un mensaje propio. */
export async function deleteOwnMessage(actor: Actor, id: number): Promise<Result<{ id: number }>> {
  const row = await db.select({ id: teamMessages.id }).from(teamMessages).where(and(eq(teamMessages.id, id), eq(teamMessages.authorId, actor.id))).get();
  if (!row) return fail("Ese mensaje no existe o no es tuyo");
  await db.delete(teamMessages).where(eq(teamMessages.id, id));
  return ok({ id });
}
