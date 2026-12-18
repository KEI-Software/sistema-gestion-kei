import Link from "next/link";
import { syncMaintenanceChargesSafe } from "@/server/services/maintenance";
import { getDashboard, getMyCollectedInMonth } from "@/lib/queries";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMoney, paymentMethodLabel, todayISO } from "@/lib/format";
import { Card, CardHeader, EmptyState, LinkButton, PageHeader, StatCard } from "@/components/ui";
import { MoneyList } from "@/components/money";
import { Avatar, clientLook } from "@/components/avatar";

export default async function DashboardPage() {
  const user = await requireUser();
  await syncMaintenanceChargesSafe(); // cobros del mantenimiento mensual que falten, antes de leer pagos
  const today = todayISO();
  const [d, myShare] = await Promise.all([getDashboard(today.slice(0, 7)), getMyCollectedInMonth(user.id, today.slice(0, 7))]);
  const monthName = new Date(`${today}T12:00:00`).toLocaleDateString("es-AR", { month: "long" });

  const counters = [
    {
      label: "Clientes",
      value: d.counts.clients,
      sub: `${d.counts.leads} lead${d.counts.leads === 1 ? "" : "s"} abierto${d.counts.leads === 1 ? "" : "s"}`,
      href: "/clientes",
      icon: "◉",
      tone: "brand" as const,
    },
    { label: "Proyectos en curso", value: d.counts.active, href: "/proyectos?estado=en_curso", icon: "▤", tone: "success" as const },
    { label: "Propuestas abiertas", value: d.counts.proposals, href: "/proyectos?estado=propuesta", icon: "◧", tone: "warning" as const },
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
        {counters.map((s) => (
          <Link key={s.label} href={s.href} className="group">
            <StatCard label={s.label} icon={s.icon} tone={s.tone} className="group-hover:-translate-y-0.5 group-hover:border-brand/40">
              {s.value}
              {"sub" in s && s.sub && <span className="mt-1 block font-sans text-xs font-normal text-muted">{s.sub}</span>}
            </StatCard>
          </Link>
        ))}
        <StatCard label={`Cobrado en ${monthName}`} icon="$" tone="success">
          <span className="text-success"><MoneyList values={d.collectedThisMonth} empty="$ 0" /></span>
        </StatCard>
        <Link href="/pagos?estado=cobrado" className="group">
          <StatCard label={`Tu parte en ${monthName}`} icon="☺" featured className="h-full group-hover:-translate-y-0.5">
            <MoneyList values={myShare} empty="$ 0" />
          </StatCard>
        </Link>
        <StatCard label="Saldo por cobrar" icon="◔" tone="warning">
          <span className="text-warning"><MoneyList values={d.outstanding} empty="$ 0" /></span>
        </StatCard>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader title="Proyectos en curso" action={<Link href="/proyectos" className="text-xs font-medium text-brand-strong hover:underline">Ver todos →</Link>} />
          {d.active.length === 0 ? (
            <EmptyState title="No hay proyectos en curso" />
          ) : (
            <ul className="divide-y divide-line">
              {d.active.map((p) => (
                <li key={p.id}>
                  <Link href={`/proyectos/${p.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 transition hover:bg-ice/40">
                    <Avatar name={p.clientName} color={clientLook({ id: p.clientId, name: p.clientName, brandColor: p.clientBrandColor, logoPathname: p.clientLogoPathname, logoFill: p.clientLogoFill }).color} src={clientLook({ id: p.clientId, name: p.clientName, brandColor: p.clientBrandColor, logoPathname: p.clientLogoPathname, logoFill: p.clientLogoFill }).logoUrl} fill={clientLook({ id: p.clientId, name: p.clientName, brandColor: p.clientBrandColor, logoPathname: p.clientLogoPathname, logoFill: p.clientLogoFill }).logoFill} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">{p.name}</p>
                      <p className="text-xs text-muted">
                        {p.clientName}
                        {p.ownerName && ` · ${p.ownerName}`}
                        {p.dueDate && ` · entrega ${formatDate(p.dueDate)}`}
                      </p>
                    </div>
                    <div className="text-right text-sm tabular-nums">
                      <span className="font-medium text-ink">{formatMoney(p.devPaidCents, p.currency)}</span>
                      <span className="text-muted"> / {formatMoney(p.budgetCents, p.currency)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader title="Pagos pendientes" action={<Link href="/pagos?estado=pendiente" className="text-xs font-medium text-brand-strong hover:underline">Ver todos →</Link>} />
          {d.upcoming.length === 0 ? (
            <EmptyState title="No hay pagos pendientes" />
          ) : (
            <ul className="divide-y divide-line">
              {d.upcoming.map((p) => {
                const late = p.date < today;
                return (
                  <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3">
                    <div className="min-w-0">
                      <Link href={`/proyectos/${p.projectId}`} className="block truncate text-sm font-medium text-ink hover:underline">{p.projectName}</Link>
                      <p className="text-xs text-muted">
                        {p.clientName} ·{" "}
                        <span className={late ? "rounded-full bg-danger/10 px-1.5 py-0.5 font-medium text-danger" : ""}>
                          {late ? "Vencido " : ""}{formatDate(p.date)}
                        </span>
                      </p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-warning">{formatMoney(p.amountCents, p.currency)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader title="Últimos cobros" action={<Link href="/pagos" className="text-xs font-medium text-brand-strong hover:underline">Ver todos →</Link>} />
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
                  <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-success">+ {formatMoney(p.amountCents, p.currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
