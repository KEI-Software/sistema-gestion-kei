import Link from "next/link";
import type { Currency, PaymentMethod, PaymentStatus } from "@/db/schema";
import { deletePayment, markPaymentCollected } from "@/lib/actions";
import { formatDate, formatMoney, paymentMethodLabel, paymentStatusLabel, paymentStatusTone, todayISO } from "@/lib/format";
import type { ShareRow } from "@/lib/queries";
import { ConfirmAction } from "./confirm-action";
import { Badge, Table, Td } from "./ui";

export type PaymentRow = {
  id: number;
  amountCents: number;
  date: string;
  method: PaymentMethod;
  status: PaymentStatus;
  concept: string | null;
  currency: Currency;
  projectId: number;
  projectName: string;
  clientId: number;
  clientName: string;
  createdByName: string | null;
};

export function PaymentsTable({ rows, shares, showProject = true }: { rows: PaymentRow[]; shares: Map<number, ShareRow[]>; showProject?: boolean }) {
  const today = todayISO();
  return (
    <Table head={["Fecha", ...(showProject ? ["Proyecto"] : []), "Concepto", "Medio", "Estado", "Monto", "Reparto", ""]}>
      {rows.map((p) => (
        <tr key={p.id} className="hover:bg-surface">
          <Td className={`whitespace-nowrap tabular-nums ${p.status === "pendiente" && p.date < today ? "text-danger" : "text-muted"}`}>
            {formatDate(p.date)}
          </Td>
          {showProject && (
            <Td>
              <Link href={`/proyectos/${p.projectId}`} className="font-medium text-ink hover:underline">{p.projectName}</Link>
              <Link href={`/clientes/${p.clientId}`} className="block text-xs text-muted hover:underline">{p.clientName}</Link>
            </Td>
          )}
          <Td className="text-body">{p.concept ?? <span className="text-faint">—</span>}</Td>
          <Td className="whitespace-nowrap text-muted">{paymentMethodLabel[p.method]}</Td>
          <Td><Badge tone={paymentStatusTone[p.status]}>{paymentStatusLabel[p.status]}</Badge></Td>
          <Td className="whitespace-nowrap text-right font-medium tabular-nums text-ink">{formatMoney(p.amountCents, p.currency)}</Td>
          <Td className="text-xs">
            <SplitCell shares={shares.get(p.id) ?? []} total={p.amountCents} currency={p.currency} createdBy={p.createdByName} />
          </Td>
          <Td>
            <div className="flex justify-end gap-1">
              {p.status === "pendiente" && (
                <ConfirmAction action={markPaymentCollected.bind(null, p.id)} variant="ghost" className="!px-2 !py-1 text-xs text-success">
                  Marcar cobrado
                </ConfirmAction>
              )}
              <Link href={`/pagos/${p.id}/editar`} className="rounded-full px-2 py-1 text-xs font-medium text-muted transition hover:bg-ice hover:text-ink">
                Editar
              </Link>
              <ConfirmAction action={deletePayment.bind(null, p.id)} message="¿Eliminar este pago?" variant="ghost" className="!px-2 !py-1 text-xs hover:!text-danger">
                Eliminar
              </ConfirmAction>
            </div>
          </Td>
        </tr>
      ))}
    </Table>
  );
}

function SplitCell({ shares, total, currency, createdBy }: { shares: ShareRow[]; total: number; currency: Currency; createdBy: string | null }) {
  // Solo las partes en la moneda del pago cuentan para "sin repartir".
  const assigned = shares.filter((x) => !x.currency || x.currency === currency).reduce((s, x) => s + x.amountCents, 0);
  return (
    <div className="flex min-w-40 flex-col gap-1" title={createdBy ? `Cargado por ${createdBy}` : undefined}>
      {shares.length === 0 ? (
        <span className="text-faint">Sin repartir</span>
      ) : (
        shares.map((s) => {
          const extra = [s.date ? formatDate(s.date) : null, s.method ? paymentMethodLabel[s.method] : null].filter(Boolean).join(" · ");
          return (
            <span key={s.userId} className="flex flex-col">
              <span className="flex justify-between gap-3 whitespace-nowrap">
                <span className="text-muted">{s.userName}</span>
                <span className="tabular-nums text-ink">{formatMoney(s.amountCents, s.currency ?? currency)}</span>
              </span>
              {extra && <span className="text-[11px] text-faint">{extra}</span>}
            </span>
          );
        })
      )}
      {shares.length > 0 && assigned < total && (
        <span className="flex justify-between gap-3 whitespace-nowrap text-warning">
          <span>Sin repartir</span>
          <span className="tabular-nums">{formatMoney(total - assigned, currency)}</span>
        </span>
      )}
    </div>
  );
}
