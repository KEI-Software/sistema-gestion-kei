import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getPaymentForEdit, getProjectMemberIds, listUsers } from "@/lib/queries";
import { updatePayment } from "@/lib/actions";
import { ActionForm } from "@/components/action-form";
import { PaymentSplitFields } from "@/components/payment-split-fields";
import { PaymentCommonFields } from "@/components/payment-common-fields";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Editar pago" };

export default async function EditPaymentPage({ params }: PageProps<"/pagos/[id]/editar">) {
  await requireUser();
  const id = Number((await params).id);
  const row = Number.isInteger(id) ? await getPaymentForEdit(id) : undefined;
  if (!row) notFound();
  const { payment, projectName, clientName, currency, shares } = row;
  const [people, memberIds] = await Promise.all([listUsers(), getProjectMemberIds(payment.projectId)]);

  return (
    <>
      <PageHeader
        title="Editar pago"
        subtitle={`${projectName} · ${clientName} · ${currency}`}
        back={{ href: `/proyectos/${payment.projectId}`, label: projectName }}
      />
      <Card className="max-w-xl p-6">
        <ActionForm action={updatePayment.bind(null, id)} submitLabel="Guardar cambios">
          <PaymentSplitFields people={people} defaultIds={memberIds} currency={currency} initialAmountCents={payment.amountCents} initialShares={shares} />
          <PaymentCommonFields payment={payment} />
        </ActionForm>
      </Card>
    </>
  );
}
