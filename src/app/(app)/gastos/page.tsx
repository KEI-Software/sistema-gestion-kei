import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getExpensesMonth, type MoneyByCurrency } from "@/lib/queries";
import { deleteExpense } from "@/lib/actions";
import { CURRENCIES } from "@/db/schema";
import { expenseCategoryLabel, formatDate, formatMoney, todayISO } from "@/lib/format";
import { ConfirmAction } from "@/components/confirm-action";
import { ExpenseForm } from "@/components/expense-form";
import { Card, CardHeader, EmptyState, LinkButton, PageHeader, StatCard } from "@/components/ui";

export const metadata: Metadata = { title: "Gastos" };

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function ExpensesPage({ searchParams }: PageProps<"/gastos">) {
  await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const month = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : today.slice(0, 7);
  const { rows, spent, collected, result } = await getExpensesMonth(month);
  const [y, m] = month.split("-").map(Number);
  const currencies = CURRENCIES.filter((c) => spent[c] !== undefined || collected[c] !== undefined);
  const amount = (map: MoneyByCurrency, c: string) => formatMoney(map[c as keyof MoneyByCurrency] ?? 0, c);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader
        title="Gastos"
        subtitle={`${MONTHS[m - 1]} de ${y}`}
        actions={
          <div className="flex gap-2">
            <LinkButton variant="secondary" href={`/gastos?mes=${shiftMonth(month, -1)}`}>←</LinkButton>
            <LinkButton variant="secondary" href="/gastos">Hoy</LinkButton>
            <LinkButton variant="secondary" href={`/gastos?mes=${shiftMonth(month, 1)}`}>→</LinkButton>
          </div>
        }
      />
      {currencies.length > 0 && (
        <div className="mb-5 grid gap-4 sm:grid-cols-3">
          {currencies.map((c) => {
            const res = result[c] ?? 0;
            return (
              <StatCard key={c} label={`Resultado · ${c}`} icon={res >= 0 ? "▲" : "▼"} tone={res >= 0 ? "success" : "danger"}>
                <span className={res >= 0 ? "text-success" : "text-danger"}>{formatMoney(res, c)}</span>
                <span className="mt-1 block text-xs font-normal text-muted">
                  Cobrado {amount(collected, c)} · Gastos {amount(spent, c)}
                </span>
              </StatCard>
            );
          })}
        </div>
      )}
      <Card className="mb-5 p-5">
        <ExpenseForm today={today} />
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title={`${rows.length} gasto${rows.length === 1 ? "" : "s"}`} />
        {rows.length === 0 ? (
          <EmptyState title="Sin gastos este mes" />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <span className="w-20 shrink-0 text-xs text-muted">{formatDate(r.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{r.concept}</span>
                  <span className="text-xs text-muted">
                    {expenseCategoryLabel[r.category]}
                    {r.createdByName ? ` · ${r.createdByName}` : ""}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-ink">{formatMoney(r.amountCents, r.currency)}</span>
                <ConfirmAction action={deleteExpense.bind(null, r.id)} message="¿Eliminar este gasto?" variant="ghost" className="!px-2 !py-1 text-xs hover:!text-danger">
                  Eliminar
                </ConfirmAction>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
