"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { del, put } from "@vercel/blob";
import { db, projects, projectFiles, PROJECT_FILE_KINDS, type ProjectFileKind } from "@/db";
import { requireUser } from "./auth";
import type { FormState } from "./actions";

const MAX_FILE_BYTES = 4 * 1024 * 1024;

// PDF, imágenes, Word, Excel y PowerPoint: lo habitual para un presupuesto.
const ALLOWED_TYPES = new Set([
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

/** Subir un archivo (presupuesto, contrato…) a un proyecto. Se guarda en Blob privado. */
export async function uploadProjectFile(projectId: number, _: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const project = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).get();
  if (!project) return { error: "El proyecto ya no existe" };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Elegí un archivo" };
  if (file.size > MAX_FILE_BYTES) return { error: "El archivo pesa más de 4 MB" };
  if (!ALLOWED_TYPES.has(file.type)) return { error: "Formato no permitido: subí un PDF, una imagen o un archivo de Office" };
  const kindRaw = String(formData.get("kind") ?? "presupuesto");
  const kind: ProjectFileKind = (PROJECT_FILE_KINDS as readonly string[]).includes(kindRaw) ? (kindRaw as ProjectFileKind) : "presupuesto";

  const safeName = file.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "-").slice(-80) || "archivo";
  const blob = await put(`proyectos/${projectId}/${safeName}`, file, {
    access: "private",
    addRandomSuffix: true,
    contentType: file.type,
  });
  try {
    await db.insert(projectFiles).values({
      projectId,
      kind,
      pathname: blob.pathname,
      fileName: file.name.slice(0, 200),
      contentType: file.type,
      size: file.size,
      uploadedById: me.id,
    });
  } catch (e) {
    await del(blob.pathname).catch(() => {});
    throw e;
  }
  revalidatePath(`/proyectos/${projectId}`);
  return { ok: "Archivo subido" };
}

/** Borrar un archivo adjunto (de la base y del almacenamiento). */
export async function deleteProjectFile(projectId: number, fileId: number) {
  await requireUser();
  const row = await db
    .select({ pathname: projectFiles.pathname })
    .from(projectFiles)
    .where(and(eq(projectFiles.id, fileId), eq(projectFiles.projectId, projectId)))
    .get();
  if (!row) return;
  await del(row.pathname);
  await db.delete(projectFiles).where(eq(projectFiles.id, fileId));
  revalidatePath(`/proyectos/${projectId}`);
}
