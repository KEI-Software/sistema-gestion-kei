import type { Metadata } from "next";
import { StatusMenu } from "@/components/status-menu";
import { setProjectStatus } from "@/lib/actions";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listProjects } from "@/lib/queries";
import { PROJECT_STATUSES, type ProjectStatus } from "@/db/schema";
import { formatDate, formatMoney, projectStatusLabel, projectStatusTone } from "@/lib/format";
import { Avatar, clientLook } from "@/components/avatar";
import { ProjectsBoard } from "@/components/projects-board";
import { WideBoardPage } from "@/components/kanban-board";
import { Card, EmptyState, FilterTabs, LinkButton, PageHeader, Table, Td } from "@/components/ui";

export const metadata: Metadata = { title: "Proyectos" };

export default async function ProjectsPage({ searchParams }: PageProps<"/proyectos">) {
  await requireUser();
  const sp = await searchParams;
  // El tablero es la vista por defecto; la lista (con filtro por estado) queda en ?vista=lista.
  const list = sp.vista === "lista";
  const status = list && PROJECT_STATUSES.includes(sp.estado as ProjectStatus) ? (sp.estado as ProjectStatus) : undefined;
  const rows = await listProjects({ status });

  return (
    <WideBoardPage wide={!list}>
      <PageHeader title="Proyectos" subtitle={`${rows.length} proyecto${rows.length === 1 ? "" : "s"}`} actions={<LinkButton href="/proyectos/nuevo">+ Nuevo proyecto</LinkButton>} />
      <FilterTabs
        active={list ? "lista" : "tablero"}
        items={[
          { key: "tablero", label: "Tablero", href: "/proyectos" },
          { key: "lista", label: "Lista", href: "/proyectos?vista=lista" },
        ]}
      />
      {list && (
        <FilterTabs
          active={status ?? "todos"}
          items={[{ key: "todos", label: "Todos", href: "/proyectos?vista=lista" }, ...PROJECT_STATUSES.map((s) => ({ key: s, label: projectStatusLabel[s], href: `/proyectos?vista=lista&estado=${s}` }))]}
        />
      )}
      {rows.length === 0 ? (
        <Card>
          <EmptyState title="No hay proyectos para mostrar">
            <LinkButton href="/proyectos/nuevo">Crear proyecto</LinkButton>
          </EmptyState>
        </Card>
      ) : !list ? (
        <ProjectsBoard rows={rows} />
      ) : (
        <Card className="overflow-hidden">
          <Table head={["Proyecto", "Cliente", "Estado", "Responsable", "Cobrado / Total", "Entrega"]}>
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-ice/40">
                <Td><Link href={`/proyectos/${p.id}`} className="font-medium text-ink hover:underline">{p.name}</Link></Td>
                <Td>
                  <Link href={`/clientes/${p.clientId}`} className="flex items-center gap-2 text-muted hover:underline">
                    <Avatar name={p.clientName} color={clientLook({ id: p.clientId, name: p.clientName, brandColor: p.clientBrandColor, logoPathname: p.clientLogoPathname, logoFill: p.clientLogoFill }).color} src={clientLook({ id: p.clientId, name: p.clientName, brandColor: p.clientBrandColor, logoPathname: p.clientLogoPathname, logoFill: p.clientLogoFill }).logoUrl} fill={clientLook({ id: p.clientId, name: p.clientName, brandColor: p.clientBrandColor, logoPathname: p.clientLogoPathname, logoFill: p.clientLogoFill }).logoFill} size={24} />
                    {p.clientName}
                  </Link>
                </Td>
                <Td><StatusMenu value={p.status} options={PROJECT_STATUSES} labels={projectStatusLabel} tones={projectStatusTone} onChange={setProjectStatus.bind(null, p.id)} label="Estado del proyecto" /></Td>
                <Td className="text-muted">{p.ownerName ?? "—"}</Td>
                <Td className="whitespace-nowrap tabular-nums text-body">
                  {formatMoney(p.devPaidCents, p.currency)} <span className="text-muted">/ {formatMoney(p.budgetCents, p.currency)}</span>
                </Td>
                <Td className="whitespace-nowrap text-muted">{formatDate(p.dueDate)}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </WideBoardPage>
  );
}
