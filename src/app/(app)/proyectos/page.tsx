import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listProjects } from "@/lib/queries";
import { PROJECT_STATUSES, type ProjectStatus } from "@/db/schema";
import { formatDate, formatMoney, projectStatusLabel, projectStatusTone } from "@/lib/format";
import { Badge, Card, EmptyState, FilterTabs, LinkButton, PageHeader, Table, Td } from "@/components/ui";
import { ProgressBar } from "@/components/money";

export const metadata: Metadata = { title: "Proyectos" };

export default async function ProjectsPage({ searchParams }: PageProps<"/proyectos">) {
  await requireUser();
  const estado = (await searchParams).estado;
  const status = PROJECT_STATUSES.includes(estado as ProjectStatus) ? (estado as ProjectStatus) : undefined;
  const rows = await listProjects({ status });

  return (
    <>
      <PageHeader title="Proyectos" subtitle={`${rows.length} proyecto${rows.length === 1 ? "" : "s"}`} actions={<LinkButton href="/proyectos/nuevo">+ Nuevo proyecto</LinkButton>} />
      <FilterTabs
        active={status ?? "todos"}
        items={[{ key: "todos", label: "Todos", href: "/proyectos" }, ...PROJECT_STATUSES.map((s) => ({ key: s, label: projectStatusLabel[s], href: `/proyectos?estado=${s}` }))]}
      />
      <Card>
        {rows.length === 0 ? (
          <EmptyState title="No hay proyectos para mostrar">
            <LinkButton href="/proyectos/nuevo">Crear proyecto</LinkButton>
          </EmptyState>
        ) : (
          <Table head={["Proyecto", "Cliente", "Estado", "Responsable", "Cobrado / Total", "Avance", "Entrega"]}>
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-zinc-900/60">
                <Td><Link href={`/proyectos/${p.id}`} className="font-medium text-zinc-100 hover:underline">{p.name}</Link></Td>
                <Td><Link href={`/clientes/${p.clientId}`} className="text-zinc-400 hover:underline">{p.clientName}</Link></Td>
                <Td><Badge tone={projectStatusTone[p.status]}>{projectStatusLabel[p.status]}</Badge></Td>
                <Td className="text-zinc-400">{p.ownerName ?? "—"}</Td>
                <Td className="whitespace-nowrap tabular-nums text-zinc-300">
                  {formatMoney(p.paidCents, p.currency)} <span className="text-zinc-500">/ {formatMoney(p.budgetCents, p.currency)}</span>
                </Td>
                <Td><ProgressBar value={p.paidCents} max={p.budgetCents} /></Td>
                <Td className="whitespace-nowrap text-zinc-400">{formatDate(p.dueDate)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
