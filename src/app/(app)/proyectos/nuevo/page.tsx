import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listClientOptions, listUsers } from "@/lib/queries";
import { saveProject } from "@/lib/actions";
import { ActionForm } from "@/components/action-form";
import { ProjectFields } from "@/components/project-fields";
import { FormCard, EmptyState, LinkButton, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Nuevo proyecto" };

export default async function NewProjectPage({ searchParams }: PageProps<"/proyectos/nuevo">) {
  const me = await requireUser();
  const [clientOptions, userOptions] = await Promise.all([listClientOptions(), listUsers()]);
  const cliente = Number((await searchParams).cliente) || undefined;

  return (
    <>
      <PageHeader title="Nuevo proyecto" back={{ href: "/proyectos", label: "Proyectos" }} />
      <FormCard className="max-w-3xl">
        {clientOptions.length === 0 ? (
          <EmptyState title="Primero necesitás cargar un cliente">
            <LinkButton href="/clientes/nuevo">Nuevo cliente</LinkButton>
          </EmptyState>
        ) : (
          <ActionForm action={saveProject.bind(null, null)} cancelHref="/proyectos" submitLabel="Crear proyecto">
            <ProjectFields clients={clientOptions} users={userOptions} defaultClientId={cliente} defaultOwnerId={me.id} />
          </ActionForm>
        )}
      </FormCard>
    </>
  );
}
