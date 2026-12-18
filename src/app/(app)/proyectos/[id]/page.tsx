import type { Metadata } from "next";
import { PROJECT_STATUSES } from "@/db/schema";
import { StatusMenu } from "@/components/status-menu";
import { setProjectStatus } from "@/lib/actions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getParticipantTotals, getProject, getSharesByPayment, listPayments, listProjectFiles, listProjectMembers, listUsers } from "@/lib/queries";
import { addPayment, deleteProject } from "@/lib/actions";
import { PAYMENT_METHODS, PAYMENT_STATUSES } from "@/db/schema";
import { convertCents, formatDate, formatMoney, paymentMethodLabel, paymentStatusLabel, projectStatusLabel, projectStatusTone, todayISO } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { PaymentsTable } from "@/components/payments-table";
import { PaymentSplitFields } from "@/components/payment-split-fields";
import { ParticipantTotalsList } from "@/components/participant-totals";
import { ProjectFiles } from "@/components/project-files";
import { InstallmentPlanner } from "@/components/installment-planner";
import { createInstallments, deleteMaintenance, saveMaintenance, setMaintenanceStatus } from "@/lib/actions";
import { MaintenanceCard } from "@/components/maintenance-card";
import { getMaintenance, syncMaintenanceChargesSafe } from "@/server/services/maintenance";
import { Card, CardHeader, EmptyState, Field, Input, LinkButton, PageHeader, Select, StatCard } from "@/components/ui";

export const metadata: Metadata = { title: "Proyecto" };

export default async function ProjectPage({ params }: PageProps<"/proyectos/[id]">) {
  await requireUser();
  await syncMaintenanceChargesSafe(); // cobros del mantenimiento mensual que falten, antes de leer pagos
  const id = Number((await params).id);
  const row = Number.isInteger(id) ? await getProject(id) : undefined;
  if (!row) notFound();
  const { project: p, clientName, ownerName, paidCents, pendingCents, devPaidCents, devPendingCents } = row;
  const [paymentRows, members, people, totals, files, maintenance] = await Promise.all([
    listPayments({ projectId: id }),
    listProjectMembers(id),
    listUsers(),
    getParticipantTotals({ projectId: id }),
    listProjectFiles(id),
    getMaintenance(id),
  ]);
  const shares = await getSharesByPayment(paymentRows.map((r) => r.id));
  // El saldo es del precio del desarrollo: los cobros del mantenimiento mensual no lo descuentan.
  const balance = Math.max(p.budgetCents - devPaidCents, 0);

  // Lo cobrado en la otra moneda, con el dólar de cada cobro (los que no tienen cotización no suman).
  const collected = paymentRows.filter((r) => r.status === "cobrado");
  const rated = collected.filter((r) => r.usdRateCents);
  const otherCurrency = p.currency === "USD" ? "ARS" : "USD";
  const otherPaid = rated.reduce((sum, r) => {
    const eq = convertCents(r.amountCents, p.currency, r.usdRateCents!);
    return sum + (p.currency === "USD" ? eq.ars : eq.usd);
  }, 0);
  const unrated = collected.length - rated.length;

  const summary = [
    { label: "Presupuesto", value: formatMoney(p.budgetCents, p.currency), icon: "$", tone: "brand" as const, text: "text-ink" },
    {
      label: "Cobrado",
      value: formatMoney(paidCents, p.currency),
      sub: rated.length ? `≈ ${formatMoney(otherPaid, otherCurrency)} al dólar de cada cobro${unrated ? ` (${unrated} sin cotización)` : ""}` : undefined,
      icon: "✓",
      tone: "success" as const,
      text: "text-success",
    },
    { label: "Saldo", value: formatMoney(balance, p.currency), icon: "◔", tone: (balance > 0 ? "warning" : "muted") as "warning" | "muted", text: balance > 0 ? "text-warning" : "text-muted" },
    { label: "Pendiente agendado", value: formatMoney(pendingCents, p.currency), icon: "◷", tone: "muted" as const, text: "text-body" },
  ];

  return (
    <>
      <PageHeader
        title={p.name}
        back={{ href: "/proyectos", label: "Proyectos" }}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusMenu value={p.status} options={PROJECT_STATUSES} labels={projectStatusLabel} tones={projectStatusTone} onChange={setProjectStatus.bind(null, p.id)} label="Estado del proyecto" />
            <Link href={`/clientes/${p.clientId}`} className="hover:underline">{clientName}</Link>
            {ownerName && <span>· Responsable: {ownerName}</span>}
            {members.length > 0 && <span>· Participan: {members.map((m) => m.name).join(", ")}</span>}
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
          <StatCard key={s.label} label={s.label} icon={s.icon} tone={s.tone}>
            <span className={s.text}>{s.value}</span>
            {"sub" in s && s.sub && <span className="mt-1 block font-sans text-xs font-normal text-muted">{s.sub}</span>}
          </StatCard>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
          <MaintenanceCard
            plan={maintenance}
            currency={p.currency}
            people={people}
            memberIds={members.map((m) => m.id)}
            save={saveMaintenance.bind(null, id)}
            pause={setMaintenanceStatus.bind(null, id, "pausado")}
            resume={setMaintenanceStatus.bind(null, id, "activo")}
            remove={deleteMaintenance.bind(null, id)}
          />
          <InstallmentPlanner
            action={createInstallments.bind(null, id)}
            currency={p.currency}
            budgetCents={p.budgetCents}
            alreadyPlannedCents={devPaidCents + devPendingCents}
            people={people}
            memberIds={members.map((m) => m.id)}
            startOpen={paymentRows.length === 0}
          />
          <Card>
            <CardHeader title="Pagos" />
            {paymentRows.length === 0 ? (
              <EmptyState title="Todavía no hay pagos registrados" />
            ) : (
              <PaymentsTable rows={paymentRows} shares={shares} showProject={false} />
            )}
          </Card>
          <Card>
            <CardHeader title="Reparto por participante" />
            <ParticipantTotalsList rows={totals} />
          </Card>
          <ProjectFiles projectId={id} files={files} />
          <Card className="p-5">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">Inicio</dt>
                <dd className="mt-0.5 text-ink">{formatDate(p.startDate)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">Entrega</dt>
                <dd className="mt-0.5 text-ink">{formatDate(p.dueDate)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase tracking-wide text-muted">Descripción / alcance</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-body">{p.description || <span className="text-faint">—</span>}</dd>
              </div>
            </dl>
          </Card>
        </div>

        <Card className="h-fit min-w-0 xl:sticky xl:top-8">
          <CardHeader title={`Registrar pago (${p.currency})`} />
          <div className="p-5">
            <ActionForm action={addPayment.bind(null, id)} submitLabel="Registrar pago" resetOnSuccess>
              {balance > 0 && <p className="-mb-2 text-xs text-muted">Saldo del proyecto: {formatMoney(balance, p.currency)}</p>}
              <PaymentSplitFields people={people} defaultIds={members.map((m) => m.id)} currency={p.currency} />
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
                <Input name="concept" placeholder="Ej: Cuota 1 de 3" />
              </Field>
            </ActionForm>
          </div>
        </Card>
      </div>
    </>
  );
}
