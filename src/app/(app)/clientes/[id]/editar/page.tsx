import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getClient } from "@/lib/queries";
import { saveClient } from "@/lib/actions";
import { ActionForm } from "@/components/action-form";
import { ClientFields } from "@/components/client-fields";
import { FormCard, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Editar cliente" };

export default async function EditClientPage({ params }: PageProps<"/clientes/[id]/editar">) {
  await requireUser();
  const id = Number((await params).id);
  const client = Number.isInteger(id) ? await getClient(id) : undefined;
  if (!client) notFound();
  return (
    <>
      <PageHeader title={`Editar ${client.name}`} back={{ href: `/clientes/${id}`, label: client.name }} />
      <FormCard className="max-w-3xl">
        <ActionForm action={saveClient.bind(null, id)} cancelHref={`/clientes/${id}`}>
          <ClientFields client={client} />
        </ActionForm>
      </FormCard>
    </>
  );
}
