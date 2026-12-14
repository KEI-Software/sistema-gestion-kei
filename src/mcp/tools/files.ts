import { z } from "zod";
import { PROJECT_FILE_KINDS } from "@/db/schema";
import { db, projectFiles, projects } from "@/db";
import { and, eq } from "drizzle-orm";
import { listProjectFiles } from "@/lib/queries";
import * as svc from "@/server/services/files";
import { fail, ok } from "@/server/result";
import { defineTool } from "../define";

/** Tope para pasar archivos por MCP (base64 agrega ~33 % y el transporte MCP acepta cuerpos de hasta 4 MB). */
const MCP_MAX_BYTES = 2.5 * 1024 * 1024;
const projectId = z.number().int().positive();
const fileId = z.number().int().positive();

export const fileTools = [
  defineTool({
    name: "project_files_list",
    title: "Listar adjuntos de un proyecto",
    description: "Presupuestos, contratos y otros archivos adjuntos (solo metadatos).",
    kind: "read",
    input: { projectId },
    run: async (a) => {
      const project = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, a.projectId)).get();
      if (!project) return fail("Ese proyecto no existe");
      return ok(await listProjectFiles(a.projectId));
    },
  }),
  defineTool({
    name: "project_files_get",
    title: "Leer un adjunto",
    description: "Devuelve el contenido del archivo en base64 (hasta 2,5 MB; los más grandes se bajan desde la web).",
    kind: "read",
    input: { projectId, fileId },
    run: async (a) => {
      const res = await svc.readProjectFile(a.projectId, a.fileId, MCP_MAX_BYTES);
      if (!res.ok) return res;
      const { bytes, ...meta } = res.data;
      return ok({ ...meta, contentBase64: Buffer.from(bytes).toString("base64") });
    },
  }),
  defineTool({
    name: "project_files_upload",
    title: "Subir un adjunto a un proyecto",
    description: `Sube un archivo en base64 (hasta 2,5 MB). Tipos permitidos: PDF, imágenes (png, jpeg, webp) y Office. kind: ${PROJECT_FILE_KINDS.join(", ")}.`,
    kind: "write",
    input: {
      projectId,
      fileName: z.string().min(1).describe("Nombre con extensión, por ejemplo presupuesto.pdf"),
      contentType: z.string().describe("Por ejemplo application/pdf"),
      contentBase64: z.string().describe("Contenido del archivo en base64"),
      kind: z.enum(PROJECT_FILE_KINDS).optional(),
    },
    run: async (a, ctx) => {
      if (a.contentBase64.length > Math.ceil((MCP_MAX_BYTES * 4) / 3) + 8) return fail("El archivo pesa más de 2,5 MB");
      const buf = Buffer.from(a.contentBase64, "base64");
      return svc.uploadProjectFile(ctx.actor, a.projectId, {
        fileName: a.fileName,
        contentType: a.contentType,
        data: new Blob([new Uint8Array(buf)], { type: a.contentType }),
        kind: a.kind,
        maxBytes: MCP_MAX_BYTES,
      });
    },
  }),
  defineTool({
    name: "project_files_delete",
    title: "Borrar un adjunto",
    description: "Borra el archivo adjunto del proyecto y del almacenamiento. Irreversible. Requiere confirm: true.",
    kind: "destructive",
    input: { projectId, fileId },
    impact: async (a) => {
      const f = await db.select({ fileName: projectFiles.fileName }).from(projectFiles).where(and(eq(projectFiles.id, a.fileId), eq(projectFiles.projectId, a.projectId))).get();
      return f ? ok(`el adjunto "${f.fileName}"`) : fail("Ese archivo no existe");
    },
    run: async (a, ctx) => svc.deleteProjectFile(ctx.actor, a.projectId, a.fileId),
  }),
];
