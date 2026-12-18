"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "./auth";
import type { FormState } from "./actions";
import * as filesSvc from "@/server/services/files";
import * as clientsSvc from "@/server/services/clients";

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

/** Subir o cambiar el logo de un cliente, con el color del banner (detectado en el navegador). */
export async function uploadClientLogo(clientId: number, _: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Elegí una imagen" };
  const res = await clientsSvc.uploadClientLogo(me, clientId, {
    data: file,
    contentType: file.type,
    color: String(formData.get("color") ?? "") || null,
    fill: formData.get("fill") === "1",
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  return { ok: "Logo guardado" };
}

/** Quitar el logo de un cliente (el color del banner se conserva). */
export async function deleteClientLogo(clientId: number) {
  await clientsSvc.deleteClientLogo(await requireUser(), clientId);
  revalidatePath("/", "layout");
}
