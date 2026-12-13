import Link from "next/link";
import { PAYMENT_STATUSES, type PaymentStatus } from "@/db/schema";
import { deletePayment, setPaymentStatus } from "@/lib/actions";
import { formatMoney, paymentMethodLabel, paymentStatusLabel, paymentStatusTone, todayISO } from "@/lib/format";
import { formatDate } from "@/lib/format";
import type { ShareRow } from "@/lib/queries";
import { ConfirmAction } from "./confirm-action";
import { KanbanBoard, Pill } from "./kanban-board";
import { RateNote, SplitCell, type PaymentRow } from "./payments-table";
import { CalendarIcon } from "./projects-board";
import { StatusMenu } from "./status-menu";

const DOT: Record<PaymentStatus, string> = {
  pendiente: "var(--color-warning)",
  cobrado: "var(--color-success)",
};

export function PaymentsBoard({ rows, shares }: { rows: PaymentRow[]; shares: Map<number, ShareRow[]> }) {
  const today = todayISO();

  const summary = (status: PaymentStatus) => {
    const totals = new Map<string, number>();
    for (const r of rows) if (r.status === status) totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.amountCents);
    return totals.size === 0 ? null : [...totals.entries()].map(([cur, v]) => formatMoney(v, cur)).join(" · ");
  };

  return (
    <KanbanBoard
      itemLabel="pago"
      addHref="/pagos/nuevo"
      emptyHint="Sin pagos"
      columns={PAYMENT_STATUSES.map((s) => ({ status: s, label: paymentStatusLabel[s], dot: DOT[s], summary: summary(s) }))}
      onMove={setPaymentStatus}
      cards={rows.map((p) => {
        const overdue = p.status === "pendiente" && p.date < today;
        return {
          id: p.id,
          status: p.status,
          content: (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-medium tabular-nums text-faint">PAG-{p.id}</span>
                <span className="text-right text-sm font-semibold tabular-nums text-ink">
                  {formatMoney(p.amountCents, p.currency)}
                  <RateNote payment={p} />
                </span>
              </div>
              <p className="text-sm font-semibold leading-snug text-ink">{p.concept ?? <span className="font-normal text-faint">Sin concepto</span>}</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusMenu value={p.status} options={PAYMENT_STATUSES} labels={paymentStatusLabel} tones={paymentStatusTone} onChange={setPaymentStatus.bind(null, p.id)} label="Estado del pago" />
                <Pill tone={overdue ? "border-danger/40 text-danger" : undefined} title={overdue ? "Vencido" : "Fecha"}>
                  <CalendarIcon />
                  {formatDate(p.date)}
                </Pill>
                <Pill>{paymentMethodLabel[p.method]}</Pill>
              </div>
              <div className="text-xs">
                <Link href={`/proyectos/${p.projectId}`} draggable={false} className="font-medium text-body hover:underline">
                  {p.projectName}
                </Link>
                <Link href={`/clientes/${p.clientId}`} draggable={false} className="block text-muted hover:underline">
                  {p.clientName}
                </Link>
              </div>
              <div className="border-t border-line pt-2 text-xs">
                <SplitCell shares={shares.get(p.id) ?? []} total={p.amountCents} currency={p.currency} createdBy={p.createdByName} />
              </div>
              <div className="-mb-1 flex justify-end gap-1">
                <Link href={`/pagos/${p.id}/editar`} draggable={false} className="rounded-full px-2 py-1 text-xs font-medium text-muted transition hover:bg-ice hover:text-ink">
                  Editar
                </Link>
                <ConfirmAction action={deletePayment.bind(null, p.id)} message="¿Eliminar este pago?" variant="ghost" className="!px-2 !py-1 text-xs hover:!text-danger">
                  Eliminar
                </ConfirmAction>
              </div>
            </div>
          ),
        };
      })}
    />
  );
}
