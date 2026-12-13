import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db, apiTokens, users } from "@/db";
import { fail, ok, type Actor, type Result } from "../result";

export const TOKEN_PREFIX = "kei_";
export const MAX_ACTIVE_TOKENS = 5;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Crea un token para el usuario. El texto completo solo se devuelve acá: después queda únicamente el hash. */
export async function createApiToken(actor: Actor, name: string): Promise<Result<{ id: number; token: string }>> {
  const label = String(name ?? "").trim();
  if (label.length < 2) return fail("Ponele un nombre al token (por ejemplo: Notebook)");
  if (label.length > 60) return fail("El nombre es muy largo (máximo 60 caracteres)");
  const active = await db.select({ id: apiTokens.id }).from(apiTokens).where(and(eq(apiTokens.userId, actor.id), isNull(apiTokens.revokedAt)));
  if (active.length >= MAX_ACTIVE_TOKENS) return fail(`Ya tenés ${MAX_ACTIVE_TOKENS} tokens activos: revocá alguno antes de crear otro`);
  const token = TOKEN_PREFIX + randomBytes(32).toString("base64url");
  const [row] = await db
    .insert(apiTokens)
    .values({ userId: actor.id, name: label, tokenHash: hashToken(token), prefix: token.slice(0, 8) })
    .returning({ id: apiTokens.id });
  return ok({ id: row.id, token });
}

export async function listApiTokens(userId: number) {
  return db
    .select({ id: apiTokens.id, name: apiTokens.name, prefix: apiTokens.prefix, createdAt: apiTokens.createdAt, lastUsedAt: apiTokens.lastUsedAt, revokedAt: apiTokens.revokedAt })
    .from(apiTokens)
    .where(eq(apiTokens.userId, userId))
    .orderBy(desc(apiTokens.id));
}

export async function revokeApiToken(actor: Actor, id: number): Promise<Result<{ id: number }>> {
  const row = await db.select({ id: apiTokens.id }).from(apiTokens).where(and(eq(apiTokens.id, id), eq(apiTokens.userId, actor.id), isNull(apiTokens.revokedAt))).get();
  if (!row) return fail("Ese token no existe o ya estaba revocado");
  await db.update(apiTokens).set({ revokedAt: new Date() }).where(eq(apiTokens.id, id));
  return ok({ id });
}

/** Usuario dueño de un token válido (no revocado, con usuario existente y con cuenta activa). null si no sirve. */
export async function verifyApiToken(raw: string | null | undefined): Promise<{ actor: Actor; tokenId: number } | null> {
  if (!raw || !raw.startsWith(TOKEN_PREFIX) || raw.length > 200) return null;
  const row = await db
    .select({ tokenId: apiTokens.id, lastUsedAt: apiTokens.lastUsedAt, revokedAt: apiTokens.revokedAt, id: users.id, username: users.username, name: users.name, passwordHash: users.passwordHash })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .where(eq(apiTokens.tokenHash, hashToken(raw)))
    .get();
  if (!row || row.revokedAt || !row.passwordHash) return null;
  // Se marca el último uso como mucho una vez por minuto para no escribir en cada request.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, row.tokenId));
  }
  return { actor: { id: row.id, username: row.username, name: row.name }, tokenId: row.tokenId };
}
