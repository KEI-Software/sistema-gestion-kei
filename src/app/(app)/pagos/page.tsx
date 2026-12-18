import type { Metadata } from "next";
import { syncMaintenanceChargesSafe } from "@/server/services/maintenance";
import { requireUser } from "@/lib/auth";
import { getParticipantTotals, getSharesByPayment, listPayments } from "@/lib/queries";
import { CURRENCIES, PAYMENT_STATUSES, type Currency, type PaymentStatus } from "@/db/schema";
import { formatMoney, paymentStatusLabel } from "@/lib/format";
import { PaymentsBoard } from "@/components/payments-board";
import { WideBoardPage } from "@/components/kanban-board";
import { PaymentsTable } from "@/components/payments-table";
import { ParticipantTotalsList } from "@/components/participant-totals";
import { Card, CardHeader, EmptyState, FilterTabs, LinkButton, PageHeader, StatCard } from "@/components/ui";

export const metadata: Metadata = { title: "Pagos" };

export default async function PaymentsPage({ searchParams }: PageProps<"/pagos">) {
  await requireUser();
  await syncMaintenanceChargesSafe(); // cobros del mantenimiento mensual que falten, antes de leer pagos
  const sp = await searchParams;
  // El tablero es la vista por defecto; la lista (con filtro por estado) queda en ?vista=lista.
  const list = sp.vista === "lista";
  const status = list && PAYMENT_STATUSES.includes(sp.estado as PaymentStatus) ? (sp.estado as PaymentStatus) : undefined;
  const currency = CURRENCIES.includes(sp.moneda as Currency) ? (sp.moneda as Currency) : undefined;
  const [rows, participantTotals] = await Promise.all([listPayments({ status, currency }), getParticipantTotals({ status, currency })]);
  const shares = await getSharesByPayment(rows.map((r) => r.id));

  const totals = new Map<string, number>();
  for (const r of rows) totals.set(`${r.status}|${r.currency}`, (totals.get(`${r.status}|${r.currency}`) ?? 0) + r.amountCents);

  const href = (next: { estado?: string; moneda?: string; vista?: "tablero" | "lista" }) => {
    const q = new URLSearchParams();
    const v = next.vista ?? (list ? "lista" : "tablero");
    const e = "estado" in next ? next.estado : status;
    const m = "moneda" in next ? next.moneda : currency;
    if (v === "lista") q.set("vista", "lista");
    if (e && v === "lista") q.set("estado", e);
    if (m) q.set("moneda", m);
    const s = q.toString();
    return s ? `/pagos?${s}` : "/pagos";
  };

  return (
    <WideBoardPage wide={!list}>
      <PageHeader
        title="Pagos"
        actions={<LinkButton href="/pagos/nuevo">+ Nuevo pago</LinkButton>}
        subtitle={`${rows.length} pago${rows.length === 1 ? "" : "s"}`}
      />
      {totals.size > 0 && (
        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[...totals.entries()].map(([k, v]) => {
            const [st, cur] = k.split("|");
            const paid = st === "cobrado";
            return (
              <StatCard key={k} label={`${paymentStatusLabel[st as PaymentStatus]} · ${cur}`} icon={paid ? "✓" : "◔"} tone={paid ? "success" : "warning"}>
                <span className={paid ? "text-success" : "text-warning"}>{formatMoney(v, cur)}</span>
              </StatCard>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <FilterTabs
          active={list ? "lista" : "tablero"}
          items={[
            { key: "tablero", label: "Tablero", href: href({ vista: "tablero" }) },
            { key: "lista", label: "Lista", href: href({ vista: "lista" }) },
          ]}
        />
        {list && (
          <FilterTabs
            active={status ?? "todos"}
            items={[{ key: "todos", label: "Todos", href: href({ estado: undefined }) }, ...PAYMENT_STATUSES.map((s) => ({ key: s, label: paymentStatusLabel[s], href: href({ estado: s }) }))]}
          />
        )}
        <FilterTabs
          active={currency ?? "todas"}
          items={[{ key: "todas", label: "Todas las monedas", href: href({ moneda: undefined }) }, ...CURRENCIES.map((c) => ({ key: c, label: c, href: href({ moneda: c }) }))]}
        />
      </div>
      {rows.length === 0 ? (
        <Card>
          <EmptyState title="No hay pagos para mostrar">
            <p className="text-xs text-muted">Los pagos se registran desde la página de cada proyecto.</p>
          </EmptyState>
        </Card>
      ) : list ? (
        <Card className="overflow-hidden">
          <PaymentsTable rows={rows} shares={shares} />
        </Card>
      ) : (
        <PaymentsBoard rows={rows} shares={shares} />
      )}
      <Card className="mt-6">
        <CardHeader title="Cuánto le tocó a cada participante" />
        <ParticipantTotalsList rows={participantTotals} />
      </Card>
    </WideBoardPage>
  );
}
