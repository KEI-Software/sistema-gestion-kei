import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { get } from "@vercel/blob";
import { db, clients } from "@/db";
import { getCurrentUser } from "@/lib/auth";

/**
 * Logo de un cliente. El store de Blob es privado: la imagen solo sale por acá y solo con sesión.
 * La URL lleva ?v=<versión>, así que se puede cachear en el navegador.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/clientes/[id]/logo">) {
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado", { status: 401 });

  const { id } = await ctx.params;
  const row = await db
    .select({ pathname: clients.logoPathname, contentType: clients.logoContentType })
    .from(clients)
    .where(eq(clients.id, Number(id)))
    .get();
  if (!row?.pathname || !row.contentType) return new Response("No encontrado", { status: 404 });

  const result = await get(row.pathname, { access: "private" });
  if (!result || result.statusCode !== 200) return new Response("No encontrado", { status: 404 });
  return new Response(result.stream, {
    headers: {
      "Content-Type": row.contentType,
      "Cache-Control": "private, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
