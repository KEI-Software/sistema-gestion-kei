import type { Metadata } from "next";
import Link from "next/link";
import { LEAD_STAGES } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { countClientsByKind, listClients } from "@/lib/queries";
import { setLeadStage } from "@/lib/actions";
import { leadStageLabel, leadStageTone } from "@/lib/format";
import { Avatar, ClientBanner, clientLook } from "@/components/avatar";
import { StatusMenu } from "@/components/status-menu";
import { Card, Chip, EmptyState, FilterTabs, LinkButton, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientsPage({ searchParams }: PageProps<"/clientes">) {
  await requireUser();
  const showLeads = (await searchParams).tipo === "leads";
  const kind = showLeads ? "lead" : "cliente";
  const [rows, counts] = await Promise.all([listClients({ kind }), countClientsByKind()]);
  const noun = showLeads ? "lead" : "cliente";
  const newHref = showLeads ? "/clientes/nuevo?tipo=lead" : "/clientes/nuevo";

  return (
    <>
      <PageHeader
        title={showLeads ? "Leads" : "Clientes"}
        subtitle={`${rows.length} ${noun}${rows.length === 1 ? "" : "s"}`}
        actions={<LinkButton href={newHref}>+ Nuevo {noun}</LinkButton>}
      />
      <FilterTabs
        active={kind}
        items={[
          { key: "cliente", href: "/clientes", label: `Clientes (${counts.cliente})` },
          { key: "lead", href: "/clientes?tipo=leads", label: `Leads (${counts.lead})` },
        ]}
      />
      {rows.length === 0 ? (
        <Card>
          <EmptyState title={showLeads ? "No hay leads cargados" : "Todavía no cargaste clientes"}>
            <LinkButton href={newHref}>Cargar el primero</LinkButton>
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const { color, logoUrl, logoFill } = clientLook(c);
            const lost = c.kind === "lead" && c.leadStage === "perdido";
            return (
              <Card key={c.id} className={`group relative overflow-hidden transition hover:-translate-y-0.5 hover:border-brand/40 ${lost ? "opacity-60" : ""}`}>
                <ClientBanner color={color} logoUrl={logoUrl} />
                <div className="px-5 pb-5">
                  <div className="pointer-events-none relative z-10 -mt-8 flex items-end justify-between">
                    <Avatar name={c.name} color={color} size={64} ring src={logoUrl} fill={logoFill} />
                    <span className="mb-1 rounded-full bg-ice px-2.5 py-0.5 text-xs font-medium tabular-nums text-muted">
                      {c.projectCount} proyecto{c.projectCount === 1 ? "" : "s"}
                      {c.activeCount > 0 && <span className="text-success"> · {c.activeCount} en curso</span>}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold leading-tight text-ink">
                    <Link href={`/clientes/${c.id}`} className="after:absolute after:inset-0 hover:underline">{c.name}</Link>
                  </h3>
                  <p className="text-sm text-muted">{c.contactName ?? "Sin persona de contacto"}</p>
                  {c.kind === "lead" && (
                    <div className="relative z-10 mt-3 flex flex-wrap items-center gap-2">
                      <StatusMenu value={c.leadStage} options={LEAD_STAGES} labels={leadStageLabel} tones={leadStageTone} onChange={setLeadStage.bind(null, c.id)} label="Etapa del lead" />
                      {c.leadSource && <span className="text-xs text-muted">Origen: {c.leadSource}</span>}
                    </div>
                  )}
                  {(c.email || c.phone) && (
                    <div className="relative z-10 mt-3 flex flex-wrap gap-2">
                      {c.email && <Chip href={`mailto:${c.email}`}>✉ {c.email}</Chip>}
                      {c.phone && <Chip href={`tel:${c.phone}`}>{c.phone}</Chip>}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
