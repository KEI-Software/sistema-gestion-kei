import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { saveClient } from "@/lib/actions";
import { ActionForm } from "@/components/action-form";
import { ClientFields } from "@/components/client-fields";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Nuevo cliente" };

export default async function NewClientPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Nuevo cliente" back={{ href: "/clientes", label: "Clientes" }} />
      <Card className="max-w-3xl p-6">
        <ActionForm action={saveClient.bind(null, null)} submitLabel="Crear cliente">
          <ClientFields />
        </ActionForm>
      </Card>
    </>
  );
}
