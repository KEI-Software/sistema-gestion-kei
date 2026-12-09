import { PROJECT_FILE_KINDS, type ProjectFileKind } from "@/db/schema";
import { deleteProjectFile, uploadProjectFile } from "@/lib/file-actions";
import { ActionForm } from "./action-form";
import { ConfirmAction } from "./confirm-action";
import { Card, CardHeader, Select, inputClass } from "./ui";

type FileRow = {
  id: number;
  kind: ProjectFileKind;
  fileName: string;
  contentType: string;
  size: number;
  createdAt: Date;
  uploadedByName: string | null;
};

const kindLabel: Record<ProjectFileKind, string> = { presupuesto: "Presupuesto", contrato: "Contrato", otro: "Otro" };

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

function fileBadge(type: string) {
  if (type === "application/pdf") return "PDF";
  if (type.startsWith("image/")) return "IMG";
  if (type.includes("sheet") || type.includes("excel")) return "XLS";
  if (type.includes("presentation") || type.includes("powerpoint")) return "PPT";
  return "DOC";
}

/** Presupuesto y otros archivos adjuntos del proyecto. */
export function ProjectFiles({ projectId, files }: { projectId: number; files: FileRow[] }) {
  return (
    <Card>
      <CardHeader title="Presupuesto y archivos" />
      {files.length > 0 && (
        <ul className="divide-y divide-line">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-5 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ice text-[10px] font-bold text-brand-strong">{fileBadge(f.contentType)}</span>
              <div className="min-w-0 flex-1">
                <a
                  href={`/proyectos/${projectId}/archivos/${f.id}`}
                  target="_blank"
                  rel="noopener"
                  className="block truncate text-sm font-medium text-ink hover:underline"
                  title={f.fileName}
                >
                  {f.fileName}
                </a>
                <p className="text-xs text-muted">
                  {kindLabel[f.kind]} · {formatSize(f.size)} · {f.createdAt.toLocaleDateString("es-AR")}
                  {f.uploadedByName ? ` · ${f.uploadedByName}` : ""}
                </p>
              </div>
              <ConfirmAction
                action={deleteProjectFile.bind(null, projectId, f.id)}
                message={`¿Eliminar "${f.fileName}"?`}
                variant="ghost"
                className="!px-2 !py-1 text-xs hover:!text-danger"
              >
                Eliminar
              </ConfirmAction>
            </li>
          ))}
        </ul>
      )}
      <div className={`px-5 py-4 ${files.length ? "border-t border-line" : ""}`}>
        {files.length === 0 && <p className="mb-3 text-sm text-muted">Todavía no hay archivos. Subí el presupuesto que le pasaste al cliente.</p>}
        <ActionForm action={uploadProjectFile.bind(null, projectId)} submitLabel="Subir archivo" resetOnSuccess>
          <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
            <input
              type="file"
              name="file"
              required
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
              aria-label="Archivo"
              className={`${inputClass} file:mr-3 file:rounded-full file:border-0 file:bg-ice file:px-3 file:py-1 file:text-xs file:font-medium file:text-brand-strong`}
            />
            <Select name="kind" aria-label="Tipo de archivo" defaultValue="presupuesto" options={PROJECT_FILE_KINDS.map((k) => ({ value: k, label: kindLabel[k] }))} />
          </div>
          <p className="-mt-2 text-[11px] text-muted">PDF, imagen u Office, hasta 4 MB.</p>
        </ActionForm>
      </div>
    </Card>
  );
}
