import { formatMoney } from "@/lib/format";
import type { MoneyByCurrency } from "@/lib/queries";

export function MoneyList({ values, empty = "—" }: { values: MoneyByCurrency; empty?: string }) {
  const entries = Object.entries(values).filter(([, v]) => v);
  if (!entries.length) return <span className="text-zinc-500">{empty}</span>;
  return (
    <span className="flex flex-col">
      {entries.map(([cur, v]) => (
        <span key={cur}>{formatMoney(v!, cur)}</span>
      ))}
    </span>
  );
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-800">
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-violet-500"}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-zinc-500">{pct}%</span>
    </div>
  );
}
