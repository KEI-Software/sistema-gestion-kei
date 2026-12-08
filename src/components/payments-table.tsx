import Link from "next/link";
import type { Currency, PaymentMethod, PaymentStatus } from "@/db/schema";
import { deletePayment, markPaymentCollected } from "@/lib/actions";
import { formatDate, formatMoney, paymentMethodLabel, paymentStatusLabel, paymentStatusTone, todayISO } from "@/lib/format";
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

export function PaymentsTable({ rows, showProject = true }: { rows: PaymentRow[]; showProject?: boolean }) {
  const today = todayISO();
  return (
    <Table head={["Fecha", ...(showProject ? ["Proyecto"] : []), "Concepto", "Medio", "Estado", "Monto", "Cargó", ""]}>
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
          <Td className="text-xs text-muted">{p.createdByName ?? "—"}</Td>
          <Td>
            <div className="flex justify-end gap-1">
              {p.status === "pendiente" && (
                <ConfirmAction action={markPaymentCollected.bind(null, p.id)} variant="ghost" className="!px-2 !py-1 text-xs text-success">
                  Marcar cobrado
                </ConfirmAction>
              )}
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
