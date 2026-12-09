import type { ParticipantTotals } from "@/lib/queries";
import { formatMoney } from "@/lib/format";
import { EmptyState, Table, Td } from "./ui";

/** Tabla: cuánto cobró y cuánto tiene pendiente cada participante, por moneda. */
export function ParticipantTotalsList({ rows }: { rows: ParticipantTotals[] }) {
  if (!rows.length) return <EmptyState title="Todavía no hay pagos repartidos" />;
  return (
    <Table head={["Participante", "Moneda", "Cobrado", "Pendiente"]}>
      {rows.map((r) => (
        <tr key={`${r.userId}-${r.currency}`}>
          <Td className="font-medium text-ink">{r.userName}</Td>
          <Td className="text-muted">{r.currency}</Td>
          <Td className="tabular-nums text-success">{formatMoney(r.cobrado, r.currency)}</Td>
          <Td className="tabular-nums text-warning">{r.pendiente ? formatMoney(r.pendiente, r.currency) : <span className="text-faint">—</span>}</Td>
        </tr>
      ))}
    </Table>
  );
}
