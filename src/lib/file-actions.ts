"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "./auth";
import type { FormState } from "./actions";
import * as filesSvc from "@/server/services/files";

/** Subir un archivo (presupuesto, contrato…) a un proyecto. Se guarda en Blob privado. */
export async function uploadProjectFile(projectId: number, _: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Elegí un archivo" };
  const res = await filesSvc.uploadProjectFile(me, projectId, {
    fileName: file.name,
    contentType: file.type,
    data: file,
    kind: String(formData.get("kind") ?? "presupuesto"),
  });
  if (!res.ok) return { error: res.error };
  revalidatePath(`/proyectos/${projectId}`);
  return { ok: "Archivo subido" };
}

/** Borrar un archivo adjunto (de la base y del almacenamiento). */
export async function deleteProjectFile(projectId: number, fileId: number) {
  await filesSvc.deleteProjectFile(await requireUser(), projectId, fileId);
  revalidatePath(`/proyectos/${projectId}`);
}
