import Link from "next/link";
import { getDashboard, getMyCollectedInMonth } from "@/lib/queries";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMoney, paymentMethodLabel, todayISO } from "@/lib/format";
import { Card, CardHeader, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { MoneyList, ProgressBar } from "@/components/money";

export default async function DashboardPage() {
  const user = await requireUser();
  const today = todayISO();
  const [d, myShare] = await Promise.all([getDashboard(today.slice(0, 7)), getMyCollectedInMonth(user.id, today.slice(0, 7))]);
  const monthName = new Date(`${today}T12:00:00`).toLocaleDateString("es-AR", { month: "long" });

  const stats = [
    { label: "Clientes", value: d.counts.clients, href: "/clientes" },
    { label: "Proyectos en curso", value: d.counts.active, href: "/proyectos?estado=en_curso" },
    { label: "Propuestas abiertas", value: d.counts.proposals, href: "/proyectos?estado=propuesta" },
  ];

  return (
    <>
      <PageHeader
        title={`Hola, ${user.name.split(" ")[0]}`}
        subtitle="Resumen general de KEI Software"
        actions={
          <>
            <LinkButton href="/clientes/nuevo" variant="secondary">+ Cliente</LinkButton>
            <LinkButton href="/proyectos/nuevo">+ Proyecto</LinkButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className="p-5 transition hover:border-brand/40">
              <p className="text-xs uppercase tracking-wide text-muted">{s.label}</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums text-ink">{s.value}</p>
            </Card>
          </Link>
        ))}
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-muted">Cobrado en {monthName}</p>
          <div className="mt-2 text-xl font-semibold tabular-nums text-success">
            <MoneyList values={d.collectedThisMonth} empty="$ 0" />
          </div>
        </Card>
        <Link href="/pagos?estado=cobrado">
          <Card className="h-full border-brand/30 bg-ice p-5 transition hover:border-brand/60">
            <p className="text-xs uppercase tracking-wide text-brand-strong">Tu parte en {monthName}</p>
            <div className="mt-2 text-xl font-semibold tabular-nums text-ink">
              <MoneyList values={myShare} empty="$ 0" />
            </div>
          </Card>
        </Link>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-muted">Saldo por cobrar</p>
          <div className="mt-2 text-xl font-semibold tabular-nums text-warning">
            <MoneyList values={d.outstanding} empty="$ 0" />
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader title="Proyectos en curso" action={<Link href="/proyectos" className="text-xs text-muted hover:text-ink">Ver todos →</Link>} />
          {d.active.length === 0 ? (
            <EmptyState title="No hay proyectos en curso" />
          ) : (
            <ul className="divide-y divide-line">
              {d.active.map((p) => (
                <li key={p.id}>
                  <Link href={`/proyectos/${p.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 hover:bg-surface">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">{p.name}</p>
                      <p className="text-xs text-muted">
                        {p.clientName}
                        {p.ownerName && ` · ${p.ownerName}`}
                        {p.dueDate && ` · entrega ${formatDate(p.dueDate)}`}
                      </p>
                    </div>
                    <div className="text-right text-sm tabular-nums">
                      <span className="text-ink">{formatMoney(p.paidCents, p.currency)}</span>
                      <span className="text-muted"> / {formatMoney(p.budgetCents, p.currency)}</span>
                    </div>
                    <ProgressBar value={p.paidCents} max={p.budgetCents} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Pagos pendientes" action={<Link href="/pagos?estado=pendiente" className="text-xs text-muted hover:text-ink">Ver todos →</Link>} />
          {d.upcoming.length === 0 ? (
            <EmptyState title="No hay pagos pendientes" />
          ) : (
            <ul className="divide-y divide-line">
              {d.upcoming.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div className="min-w-0">
                    <Link href={`/proyectos/${p.projectId}`} className="block truncate text-sm font-medium text-ink hover:underline">{p.projectName}</Link>
                    <p className="text-xs text-muted">
                      {p.clientName} · <span className={p.date < today ? "text-danger" : ""}>{formatDate(p.date)}</span>
                    </p>
                  </div>
                  <span className="text-sm font-medium tabular-nums text-warning">{formatMoney(p.amountCents, p.currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Últimos cobros" action={<Link href="/pagos" className="text-xs text-muted hover:text-ink">Ver todos →</Link>} />
          {d.recent.length === 0 ? (
            <EmptyState title="Todavía no hay cobros registrados" />
          ) : (
            <ul className="divide-y divide-line">
              {d.recent.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div className="min-w-0">
                    <Link href={`/proyectos/${p.projectId}`} className="block truncate text-sm font-medium text-ink hover:underline">{p.projectName}</Link>
                    <p className="text-xs text-muted">
                      {p.clientName} · {formatDate(p.date)} · {paymentMethodLabel[p.method]}
                    </p>
                  </div>
                  <span className="text-sm font-medium tabular-nums text-success">{formatMoney(p.amountCents, p.currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
