import { CURRENCIES, PROJECT_STATUSES, type Project } from "@/db/schema";
import { centsToInput, projectStatusLabel } from "@/lib/format";
import { ClientPicker } from "./client-picker";
import { Field, Input, Select, Textarea } from "./ui";

export function ProjectFields({
  project,
  clients,
  users,
  defaultClientId,
  defaultOwnerId,
  memberIds,
}: {
  project?: Project;
  clients: { id: number; name: string }[];
  users: { id: number; name: string; pending?: boolean | number }[];
  defaultClientId?: number;
  defaultOwnerId?: number;
  /** Participantes tildados. En un proyecto nuevo, por defecto todos. */
  memberIds?: number[];
}) {
  const members = memberIds ?? users.map((u) => u.id);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nombre del proyecto *" className="sm:col-span-2">
        <Input name="name" required defaultValue={project?.name} placeholder="Ej: Landing page + tienda online" />
      </Field>
      <Field label="Cliente *">
        <ClientPicker clients={clients} defaultClientId={project?.clientId ?? defaultClientId} />
      </Field>
      <Field label="Responsable">
        <Select
          name="ownerId"
          defaultValue={project ? (project.ownerId ?? "") : (defaultOwnerId ?? "")}
          options={[{ value: "", label: "Sin asignar" }, ...users.map((u) => ({ value: u.id, label: u.name }))]}
        />
      </Field>
      <fieldset className="flex flex-col gap-1.5 sm:col-span-2">
        <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Participantes</legend>
        <div className="flex flex-wrap gap-2">
          {users.map((u) => (
            <label
              key={u.id}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-sm text-body transition has-[:checked]:border-brand/50 has-[:checked]:bg-ice has-[:checked]:text-ink"
            >
              <input type="checkbox" name="members" value={u.id} defaultChecked={members.includes(u.id)} className="h-3.5 w-3.5 accent-[var(--color-brand)]" />
              {u.name}
              {!!u.pending && <span className="text-[11px] text-muted">(pendiente)</span>}
            </label>
          ))}
        </div>
        <span className="text-xs text-muted">Quienes trabajan en el proyecto. Al registrar un pago aparecen tildados para repartirlo.</span>
      </fieldset>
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
