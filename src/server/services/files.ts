import { and, eq } from "drizzle-orm";
import { del, get, put } from "@vercel/blob";
import { db, projects, projectFiles, PROJECT_FILE_KINDS, type ProjectFileKind } from "@/db";
import { fail, ok, type Actor, type Result } from "../result";

export const MAX_FILE_BYTES = 4 * 1024 * 1024;

// PDF, imágenes, Word, Excel y PowerPoint: lo habitual para un presupuesto.
export const ALLOWED_FILE_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

/** Sube un archivo (presupuesto, contrato…) a un proyecto. Se guarda en Blob privado. */
export async function uploadProjectFile(
  actor: Actor,
  projectId: number,
  input: { fileName: string; contentType: string; data: Blob; kind?: string | null; maxBytes?: number },
): Promise<Result<{ id: number }>> {
  const project = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).get();
  if (!project) return fail("El proyecto ya no existe");
  const { data, fileName, contentType } = input;
  if (!data || data.size === 0) return fail("Elegí un archivo");
  const max = input.maxBytes ?? MAX_FILE_BYTES;
  if (data.size > max) return fail(`El archivo pesa más de ${(max / 1024 / 1024).toString().replace(".", ",")} MB`);
  if (!ALLOWED_FILE_TYPES.has(contentType)) return fail("Formato no permitido: subí un PDF, una imagen o un archivo de Office");
  const kind: ProjectFileKind = (PROJECT_FILE_KINDS as readonly string[]).includes(input.kind ?? "") ? (input.kind as ProjectFileKind) : "presupuesto";

  const safeName = fileName.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "-").slice(-80) || "archivo";
  const blob = await put(`proyectos/${projectId}/${safeName}`, data, { access: "private", addRandomSuffix: true, contentType });
  try {
    const [row] = await db
      .insert(projectFiles)
      .values({ projectId, kind, pathname: blob.pathname, fileName: fileName.slice(0, 200), contentType, size: data.size, uploadedById: actor.id })
      .returning({ id: projectFiles.id });
    return ok({ id: row.id });
  } catch (e) {
    await del(blob.pathname).catch(() => {});
    throw e;
  }
}

/** Borra un adjunto (de la base y del almacenamiento). */
export async function deleteProjectFile(_actor: Actor, projectId: number, fileId: number): Promise<Result<{ fileName: string }>> {
  const row = await db
    .select({ pathname: projectFiles.pathname, fileName: projectFiles.fileName })
    .from(projectFiles)
    .where(and(eq(projectFiles.id, fileId), eq(projectFiles.projectId, projectId)))
    .get();
  if (!row) return fail("Ese archivo no existe");
  await del(row.pathname);
  await db.delete(projectFiles).where(eq(projectFiles.id, fileId));
  return ok({ fileName: row.fileName });
}

/** Contenido de un adjunto (para MCP). */
export async function readProjectFile(projectId: number, fileId: number, maxBytes: number): Promise<Result<{ fileName: string; contentType: string; size: number; bytes: Uint8Array }>> {
  const row = await db
    .select()
    .from(projectFiles)
    .where(and(eq(projectFiles.id, fileId), eq(projectFiles.projectId, projectId)))
    .get();
  if (!row) return fail("Ese archivo no existe");
  if (row.size > maxBytes) return fail(`El archivo pesa ${(row.size / 1024 / 1024).toFixed(1)} MB: es más grande que el máximo de ${(maxBytes / 1024 / 1024).toString().replace(".", ",")} MB para MCP. Descargalo desde la web`);
  const result = await get(row.pathname, { access: "private" });
  if (!result || result.statusCode !== 200) return fail("No se pudo leer el archivo del almacenamiento");
  const bytes = new Uint8Array(await new Response(result.stream).arrayBuffer());
  return ok({ fileName: row.fileName, contentType: row.contentType, size: row.size, bytes });
}
