import { CURRENCIES, PROJECT_STATUSES, type Project } from "@/db/schema";
import { centsToInput, projectStatusLabel } from "@/lib/format";
import { Avatar } from "./avatar";
import { ClientPicker } from "./client-picker";
import { Field, FormSection, Input, Select, Textarea } from "./ui";

export function ProjectFields({
  project,
  clients,
  users,
  defaultClientId,
  defaultOwnerId,
  memberIds,
}: {
  project?: Project;
  clients: { id: number; name: string; kind?: "cliente" | "lead" }[];
  users: { id: number; name: string; color?: string | null; pending?: boolean | number }[];
  defaultClientId?: number;
  defaultOwnerId?: number;
  /** Participantes tildados. En un proyecto nuevo, por defecto todos. */
  memberIds?: number[];
}) {
  const members = memberIds ?? users.map((u) => u.id);
  return (
    <div className="flex flex-col gap-6">
      <FormSection title="General" description="Cómo se llama, para quién es y quién lo lidera.">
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
        <Field label="Estado">
          <Select
            name="status"
            defaultValue={project?.status ?? "propuesta"}
            options={PROJECT_STATUSES.map((s) => ({ value: s, label: projectStatusLabel[s] }))}
          />
        </Field>
      </FormSection>

      <FormSection title="Participantes" description="Quienes trabajan en el proyecto. Al registrar un pago aparecen tildados para repartirlo.">
        <fieldset className="sm:col-span-2">
          <legend className="sr-only">Participantes</legend>
          <div className="flex flex-wrap gap-2">
            {users.map((u) => (
              <label
                key={u.id}
                className="flex cursor-pointer items-center gap-2 rounded-full border border-line py-1 pl-1.5 pr-3.5 text-sm text-body transition hover:border-line-strong has-[:checked]:border-brand/50 has-[:checked]:bg-ice has-[:checked]:text-ink"
              >
                <input type="checkbox" name="members" value={u.id} defaultChecked={members.includes(u.id)} className="h-3.5 w-3.5 accent-[var(--color-brand)]" />
                <Avatar name={u.name} color={u.color} size={24} />
                {u.name}
                {!!u.pending && <span className="text-[11px] text-muted">(pendiente)</span>}
              </label>
            ))}
          </div>
        </fieldset>
      </FormSection>

      <FormSection title="Presupuesto y fechas" description="Cuánto vale y cuándo arranca y se entrega.">
        <div className="grid grid-cols-[110px_1fr] gap-3 sm:col-span-2">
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
      </FormSection>

      <FormSection title="Alcance" description="Qué incluye el proyecto.">
        <Field label="Descripción / alcance" className="sm:col-span-2">
          <Textarea name="description" rows={4} defaultValue={project?.description ?? ""} placeholder="Qué incluye, entregables, stack, links…" />
        </Field>
      </FormSection>
    </div>
  );
}
