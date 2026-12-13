import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listProjectOptionsForPayment, listUsers } from "@/lib/queries";
import { addPaymentWithProject } from "@/lib/actions";
import { ActionForm } from "@/components/action-form";
import { ProjectPaymentFields } from "@/components/project-payment-fields";
import { PaymentCommonFields } from "@/components/payment-common-fields";
import { FormCard, EmptyState, LinkButton, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Nuevo pago" };

export default async function NewPaymentPage({ searchParams }: PageProps<"/pagos/nuevo">) {
  await requireUser();
  const [projectOptions, people] = await Promise.all([listProjectOptionsForPayment(), listUsers()]);
  const proyecto = Number((await searchParams).proyecto) || undefined;

  return (
    <>
      <PageHeader title="Nuevo pago" back={{ href: "/pagos", label: "Pagos" }} />
      <FormCard className="max-w-xl">
        {projectOptions.length === 0 ? (
          <EmptyState title="Primero necesitás crear un proyecto">
            <LinkButton href="/proyectos/nuevo">Nuevo proyecto</LinkButton>
          </EmptyState>
        ) : (
          <ActionForm action={addPaymentWithProject} cancelHref="/pagos" submitLabel="Registrar pago">
            <ProjectPaymentFields projects={projectOptions} people={people} initialProjectId={proyecto} />
            <PaymentCommonFields />
          </ActionForm>
        )}
      </FormCard>
    </>
  );
}
