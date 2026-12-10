import { formatMoney } from "@/lib/format";
import type { MoneyByCurrency } from "@/lib/queries";

export function MoneyList({ values, empty = "—" }: { values: MoneyByCurrency; empty?: string }) {
  const entries = Object.entries(values).filter(([, v]) => v);
  if (!entries.length) return <span className="text-muted">{empty}</span>;
  return (
    <span className="flex flex-col">
      {entries.map(([cur, v]) => (
        <span key={cur}>{formatMoney(v!, cur)}</span>
      ))}
    </span>
  );
}

