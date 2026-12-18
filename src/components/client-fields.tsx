import { LEAD_STAGES, type Client, type ClientKind } from "@/db/schema";
import { leadStageLabel } from "@/lib/format";
import { Field, FormSection, Input, Select, Textarea } from "./ui";

export function ClientFields({ client, defaultKind = "cliente" }: { client?: Omit<Client, "kind"> & { kind: ClientKind | null }; defaultKind?: ClientKind }) {
  return (
    <div className="flex flex-col gap-6">
      <FormSection title="Tipo" description="Cliente: ya contrató. Lead: todavía es una oportunidad.">
        <Field label="Tipo *">
          <Select
            name="kind"
            defaultValue={client?.kind ?? defaultKind}
            options={[
              { value: "cliente", label: "Cliente" },
              { value: "lead", label: "Lead" },
            ]}
          />
        </Field>
        <Field label="Etapa (si es lead)">
          <Select name="leadStage" defaultValue={client?.leadStage ?? "nuevo"} options={LEAD_STAGES.map((s) => ({ value: s, label: leadStageLabel[s] }))} />
        </Field>
        <Field label="Origen del lead" className="sm:col-span-2">
          <Input name="leadSource" defaultValue={client?.leadSource ?? ""} placeholder="Ej: referido de Cela, Instagram, web" />
        </Field>
      </FormSection>
      <FormSection title="Cliente" description="Quién es: una empresa o una persona.">
        <Field label="Cliente / Empresa *" className="sm:col-span-2">
          <Input name="name" required defaultValue={client?.name} placeholder="Ej: Fidalgo Studio" />
        </Field>
        <Field label="Ubicación" className="sm:col-span-2">
          <Input name="location" defaultValue={client?.location ?? ""} placeholder="Ciudad, país" />
        </Field>
      </FormSection>
      <FormSection title="Contacto" description="Con quién hablamos y por dónde.">
        <Field label="Persona de contacto">
          <Input name="contactName" defaultValue={client?.contactName ?? ""} placeholder="Nombre y apellido" />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={client?.email ?? ""} placeholder="contacto@empresa.com" />
        </Field>
        <Field label="Teléfono / WhatsApp">
          <Input name="phone" defaultValue={client?.phone ?? ""} placeholder="+54 9 11 1234-5678" />
        </Field>
        <Field label="Sitio web / Instagram">
          <Input name="website" defaultValue={client?.website ?? ""} placeholder="empresa.com" />
        </Field>
      </FormSection>
      <FormSection title="Notas" description="Lo que conviene recordar de este cliente.">
        <Field label="Notas" className="sm:col-span-2">
          <Textarea name="notes" defaultValue={client?.notes ?? ""} placeholder="Cómo llegó, preferencias, datos de facturación…" />
        </Field>
      </FormSection>
    </div>
  );
}
