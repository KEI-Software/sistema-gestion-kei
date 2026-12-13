import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "./session-token";

export type CurrentUser = { id: number; username: string; name: string; color: string | null };

export async function createSession(userId: number) {
  const token = await signSession(userId);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Usuario logueado o null. Se cachea por request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const uid = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!uid) return null;
  const user = await db
    .select({ id: users.id, username: users.username, name: users.name, color: users.color })
    .from(users)
    .where(eq(users.id, uid))
    .get();
  return user ?? null;
});

/** Usuario logueado; si no hay sesión válida redirige a /login. Usar en páginas y acciones. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    // Cookie válida pero el usuario ya no existe (o se borró): el proxy la elimina al ver ?expirada,
    // así no queda un bucle /login → / → /login.
    const hasCookie = !!(await cookies()).get(SESSION_COOKIE)?.value;
    redirect(hasCookie ? "/login?expirada=1" : "/login");
  }
  return user;
}
