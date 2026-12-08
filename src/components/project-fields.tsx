import { CURRENCIES, PROJECT_STATUSES, type Project } from "@/db/schema";
import { centsToInput, projectStatusLabel } from "@/lib/format";
import { Field, Input, Select, Textarea } from "./ui";

export function ProjectFields({
  project,
  clients,
  users,
  defaultClientId,
  defaultOwnerId,
}: {
  project?: Project;
  clients: { id: number; name: string }[];
  users: { id: number; name: string }[];
  defaultClientId?: number;
  defaultOwnerId?: number;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nombre del proyecto *" className="sm:col-span-2">
        <Input name="name" required defaultValue={project?.name} placeholder="Ej: Landing page + tienda online" />
      </Field>
      <Field label="Cliente *">
        <Select
          name="clientId"
          required
          defaultValue={project?.clientId ?? defaultClientId ?? ""}
          options={[{ value: "", label: "Elegí un cliente…" }, ...clients.map((c) => ({ value: c.id, label: c.name }))]}
        />
      </Field>
      <Field label="Responsable">
        <Select
          name="ownerId"
          defaultValue={project ? (project.ownerId ?? "") : (defaultOwnerId ?? "")}
          options={[{ value: "", label: "Sin asignar" }, ...users.map((u) => ({ value: u.id, label: u.name }))]}
        />
      </Field>
      <Field label="Estado">
        <Select
          name="status"
          defaultValue={project?.status ?? "propuesta"}
          options={PROJECT_STATUSES.map((s) => ({ value: s, label: projectStatusLabel[s] }))}
        />
      </Field>
      <div className="grid grid-cols-[110px_1fr] gap-3">
        <Field label="Moneda">
          <Select name="currency" defaultValue={project?.currency ?? "USD"} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
        </Field>
        <Field label="Presupuesto total">
          <Input name="budget" inputMode="decimal" defaultValue={project ? centsToInput(project.budgetCents) : ""} placeholder="0" />
        </Field>
      </div>
      <Field label="Fecha de inicio">
        <Input name="startDate" type="date" defaultValue={project?.startDate ?? ""} />
      </Field>
      <Field label="Fecha de entrega">
        <Input name="dueDate" type="date" defaultValue={project?.dueDate ?? ""} />
      </Field>
      <Field label="Descripción / alcance" className="sm:col-span-2">
        <Textarea name="description" rows={4} defaultValue={project?.description ?? ""} placeholder="Qué incluye, entregables, stack, links…" />
      </Field>
    </div>
  );
}
