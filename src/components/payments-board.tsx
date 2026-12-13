import Link from "next/link";
import { PAYMENT_STATUSES, type Currency, type PaymentStatus } from "@/db/schema";
import { deletePayment, setPaymentStatus } from "@/lib/actions";
import { formatMoney, paymentMethodLabel, paymentStatusLabel, paymentStatusTone, todayISO } from "@/lib/format";
import { formatDate } from "@/lib/format";
import type { ShareRow } from "@/lib/queries";
import { ConfirmAction } from "./confirm-action";
import { KanbanBoard, Pill } from "./kanban-board";
import { RateNote, type PaymentRow } from "./payments-table";
import { CalendarIcon } from "./projects-board";
import { StatusMenu } from "./status-menu";

// Primero lo que falta cobrar, después lo ya cobrado.
const COLUMN_ORDER: PaymentStatus[] = ["pendiente", "cobrado"];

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
      columns={COLUMN_ORDER.map((s) => ({ status: s, label: paymentStatusLabel[s], dot: DOT[s], summary: summary(s) }))}
      onMove={setPaymentStatus}
      cards={rows.map((p) => {
        const overdue = p.status === "pendiente" && p.date < today;
        return {
          id: p.id,
          status: p.status,
          content: (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-medium tabular-nums text-faint">PAG-{p.id}</span>
                  <p className="truncate text-sm font-semibold leading-tight text-ink" title={p.concept ?? undefined}>
                    {p.concept ?? <span className="font-normal text-faint">Sin concepto</span>}
                  </p>
                </div>
                <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
                  {formatMoney(p.amountCents, p.currency)}
                  <RateNote payment={p} />
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <StatusMenu value={p.status} options={PAYMENT_STATUSES} labels={paymentStatusLabel} tones={paymentStatusTone} onChange={setPaymentStatus.bind(null, p.id)} label="Estado del pago" />
                <Pill tone={overdue ? "border-danger/40 text-danger" : undefined} title={overdue ? "Vencido" : "Fecha"}>
                  <CalendarIcon />
                  {formatDate(p.date)}
                </Pill>
                <Pill>{paymentMethodLabel[p.method]}</Pill>
              </div>
              <Link href={`/proyectos/${p.projectId}`} draggable={false} className="truncate text-xs text-body hover:underline" title={`${p.projectName} · ${p.clientName}`}>
                {p.projectName} <span className="text-muted">· {p.clientName}</span>
              </Link>
              <div className="flex items-end justify-between gap-2 border-t border-line pt-1.5">
                <ShareLine shares={shares.get(p.id) ?? []} total={p.amountCents} currency={p.currency} createdBy={p.createdByName} />
                <div className="-mb-0.5 flex shrink-0 gap-0.5">
                  <Link href={`/pagos/${p.id}/editar`} draggable={false} className="rounded-full px-1.5 py-0.5 text-[11px] font-medium text-muted transition hover:bg-ice hover:text-ink">
                    Editar
                  </Link>
                  <ConfirmAction action={deletePayment.bind(null, p.id)} message="¿Eliminar este pago?" variant="ghost" className="!px-1.5 !py-0.5 text-[11px] hover:!text-danger">
                    Eliminar
                  </ConfirmAction>
                </div>
              </div>
            </div>
          ),
        };
      })}
    />
  );
}

/** Reparto en una sola línea: "Nombre US$ 100 · Nombre US$ 50". */
function ShareLine({ shares, total, currency, createdBy }: { shares: ShareRow[]; total: number; currency: Currency; createdBy: string | null }) {
  if (shares.length === 0) return <span className="text-[11px] text-faint">Sin repartir</span>;
  const assigned = shares.filter((x) => !x.currency || x.currency === currency).reduce((n, x) => n + x.amountCents, 0);
  return (
    <p className="flex min-w-0 flex-wrap gap-x-2 text-[11px] leading-snug" title={createdBy ? `Cargado por ${createdBy}` : undefined}>
      {shares.map((x) => (
        <span key={x.userId} className="whitespace-nowrap">
          <span className="text-muted">{x.userName.split(" ")[0]}</span> <span className="tabular-nums text-ink">{formatMoney(x.amountCents, x.currency ?? currency)}</span>
        </span>
      ))}
      {assigned < total && <span className="whitespace-nowrap text-warning">Sin repartir {formatMoney(total - assigned, currency)}</span>}
    </p>
  );
}
