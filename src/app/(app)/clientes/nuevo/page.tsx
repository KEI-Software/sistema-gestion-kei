import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { saveClient } from "@/lib/actions";
import { ActionForm } from "@/components/action-form";
import { ClientFields } from "@/components/client-fields";
import { FormCard, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Nuevo cliente" };

export default async function NewClientPage({ searchParams }: PageProps<"/clientes/nuevo">) {
  await requireUser();
  const lead = (await searchParams).tipo === "lead";
  const back = lead ? "/clientes?tipo=leads" : "/clientes";
  return (
    <>
      <PageHeader title={lead ? "Nuevo lead" : "Nuevo cliente"} back={{ href: back, label: lead ? "Leads" : "Clientes" }} />
      <FormCard className="max-w-3xl">
        <ActionForm action={saveClient.bind(null, null)} cancelHref={back} submitLabel={lead ? "Crear lead" : "Crear cliente"}>
          <ClientFields defaultKind={lead ? "lead" : "cliente"} />
        </ActionForm>
      </FormCard>
    </>
  );
}
