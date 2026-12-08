import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProject, listPayments } from "@/lib/queries";
import { addPayment, deleteProject } from "@/lib/actions";
import { PAYMENT_METHODS, PAYMENT_STATUSES } from "@/db/schema";
import { formatDate, formatMoney, paymentMethodLabel, paymentStatusLabel, projectStatusLabel, projectStatusTone, todayISO } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { PaymentsTable } from "@/components/payments-table";
import { ProgressBar } from "@/components/money";
import { Badge, Card, CardHeader, EmptyState, Field, Input, LinkButton, PageHeader, Select } from "@/components/ui";

export const metadata: Metadata = { title: "Proyecto" };

export default async function ProjectPage({ params }: PageProps<"/proyectos/[id]">) {
  await requireUser();
  const id = Number((await params).id);
  const row = Number.isInteger(id) ? await getProject(id) : undefined;
  if (!row) notFound();
  const { project: p, clientName, ownerName, paidCents, pendingCents } = row;
  const paymentRows = await listPayments({ projectId: id });
  const balance = Math.max(p.budgetCents - paidCents, 0);

  const summary = [
    { label: "Presupuesto", value: formatMoney(p.budgetCents, p.currency), tone: "text-zinc-50" },
    { label: "Cobrado", value: formatMoney(paidCents, p.currency), tone: "text-emerald-300" },
    { label: "Saldo", value: formatMoney(balance, p.currency), tone: balance > 0 ? "text-amber-300" : "text-zinc-400" },
    { label: "Pendiente agendado", value: formatMoney(pendingCents, p.currency), tone: "text-zinc-300" },
  ];

  return (
    <>
      <PageHeader
        title={p.name}
        back={{ href: "/proyectos", label: "Proyectos" }}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={projectStatusTone[p.status]}>{projectStatusLabel[p.status]}</Badge>
            <Link href={`/clientes/${p.clientId}`} className="hover:underline">{clientName}</Link>
            {ownerName && <span>· Responsable: {ownerName}</span>}
          </span>
        }
        actions={
          <>
            <LinkButton href={`/proyectos/${id}/editar`} variant="secondary">Editar</LinkButton>
            <ConfirmAction action={deleteProject.bind(null, id)} message={`¿Eliminar el proyecto "${p.name}" y todos sus pagos?`}>
              Eliminar
            </ConfirmAction>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summary.map((s) => (
          <Card key={s.label} className="p-5">
            <p className="text-xs uppercase tracking-wide text-zinc-500">{s.label}</p>
            <p className={`mt-2 text-xl font-semibold tabular-nums ${s.tone}`}>{s.value}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader title="Pagos" action={<ProgressBar value={paidCents} max={p.budgetCents} />} />
            {paymentRows.length === 0 ? <EmptyState title="Todavía no hay pagos registrados" /> : <PaymentsTable rows={paymentRows} showProject={false} />}
          </Card>
          <Card className="p-5">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wide text-zinc-500">Inicio</dt>
                <dd className="mt-0.5 text-zinc-200">{formatDate(p.startDate)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-zinc-500">Entrega</dt>
                <dd className="mt-0.5 text-zinc-200">{formatDate(p.dueDate)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase tracking-wide text-zinc-500">Descripción / alcance</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-zinc-300">{p.description || <span className="text-zinc-600">—</span>}</dd>
              </div>
            </dl>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader title={`Registrar pago (${p.currency})`} />
          <div className="p-5">
            <ActionForm action={addPayment.bind(null, id)} submitLabel="Registrar pago" resetOnSuccess>
              <Field label="Monto *" hint={balance > 0 ? `Saldo: ${formatMoney(balance, p.currency)}` : undefined}>
                <Input name="amount" inputMode="decimal" required placeholder="0" />
              </Field>
              <Field label="Fecha *">
                <Input name="date" type="date" required defaultValue={todayISO()} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Estado">
                  <Select name="status" defaultValue="cobrado" options={PAYMENT_STATUSES.map((s) => ({ value: s, label: paymentStatusLabel[s] }))} />
                </Field>
                <Field label="Medio">
                  <Select name="method" defaultValue="transferencia" options={PAYMENT_METHODS.map((m) => ({ value: m, label: paymentMethodLabel[m] }))} />
                </Field>
              </div>
              <Field label="Concepto">
                <Input name="concept" placeholder="Ej: Anticipo 50%" />
              </Field>
            </ActionForm>
          </div>
        </Card>
      </div>
    </>
  );
}
