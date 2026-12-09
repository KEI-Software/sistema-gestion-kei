import type { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { get } from "@vercel/blob";
import { db, projectFiles } from "@/db";
import { getCurrentUser } from "@/lib/auth";

/**
 * Descarga un adjunto del proyecto. El store de Blob es privado: el archivo
 * solo sale por acá, y solo para usuarios con sesión.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/proyectos/[id]/archivos/[fileId]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado", { status: 401 });

  const { id, fileId } = await ctx.params;
  const row = await db
    .select()
    .from(projectFiles)
    .where(and(eq(projectFiles.id, Number(fileId)), eq(projectFiles.projectId, Number(id))))
    .get();
  if (!row) return new Response("No encontrado", { status: 404 });

  const result = await get(row.pathname, { access: "private" });
  if (!result || result.statusCode !== 200) return new Response("No encontrado", { status: 404 });

  // PDF e imágenes se abren en el navegador; el resto se descarga.
  const inline = row.contentType === "application/pdf" || row.contentType.startsWith("image/");
  const ascii = row.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return new Response(result.stream, {
    headers: {
      "Content-Type": row.contentType,
      "Content-Length": String(row.size),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(row.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
