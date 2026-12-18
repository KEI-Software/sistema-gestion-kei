import type { Metadata } from "next";
import { LEAD_STAGES, PROJECT_STATUSES } from "@/db/schema";
import { StatusMenu } from "@/components/status-menu";
import { setProjectStatus } from "@/lib/actions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getClient, listProjects } from "@/lib/queries";
import { convertToClient, deleteClient, setLeadStage } from "@/lib/actions";
import { formatDate, formatMoney, leadStageLabel, leadStageTone, projectStatusLabel, projectStatusTone } from "@/lib/format";
import { ConfirmAction } from "@/components/confirm-action";
import { Avatar, ClientBanner, clientLook } from "@/components/avatar";
import { ClientLogoForm } from "@/components/client-logo-form";
import { deleteClientLogo, uploadClientLogo } from "@/lib/file-actions";
import { Card, CardHeader, Chip, EmptyState, LinkButton, PageHeader, Table, Td } from "@/components/ui";

export const metadata: Metadata = { title: "Cliente" };

function whatsappLink(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

function websiteHref(site: string) {
  return /^https?:\/\//i.test(site) ? site : `https://${site}`;
}

export default async function ClientPage({ params }: PageProps<"/clientes/[id]">) {
  await requireUser();
  const id = Number((await params).id);
  const client = Number.isInteger(id) ? await getClient(id) : undefined;
  if (!client) notFound();
  const projectRows = await listProjects({ clientId: id });
  const wa = client.phone ? whatsappLink(client.phone) : null;

  const { color, logoUrl, logoFill } = clientLook(client);
  const isLead = client.kind === "lead";

  return (
    <>
      <PageHeader
        title={client.name}
        subtitle={
          isLead ? (
            <span className="flex flex-wrap items-center gap-2">
              <span>Lead</span>
              <StatusMenu value={client.leadStage} options={LEAD_STAGES} labels={leadStageLabel} tones={leadStageTone} onChange={setLeadStage.bind(null, id)} label="Etapa del lead" />
              {client.leadSource && <span>· Origen: {client.leadSource}</span>}
              <span>· Cargado el {client.createdAt.toLocaleDateString("es-AR")}</span>
            </span>
          ) : (
            `Cliente desde ${client.createdAt.toLocaleDateString("es-AR")}`
          )
        }
        back={isLead ? { href: "/clientes?tipo=leads", label: "Leads" } : { href: "/clientes", label: "Clientes" }}
        actions={
          <>
            {isLead && (
              <ConfirmAction action={convertToClient.bind(null, id)} message={`¿Pasar a ${client.name} a cliente?`} variant="primary">
                Pasar a cliente
              </ConfirmAction>
            )}
            <LinkButton href={`/clientes/${id}/editar`} variant="secondary">Editar</LinkButton>
            <ConfirmAction action={deleteClient.bind(null, id)} message={`¿Eliminar a ${client.name}? Se borran también sus proyectos y pagos.`}>
              Eliminar
            </ConfirmAction>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit overflow-hidden">
          <ClientBanner color={color} logoUrl={logoUrl} className="h-20" />
          <div className="px-5 pb-5">
            <div className="relative z-10 -mt-10">
              <Avatar name={client.name} color={color} size={80} ring src={logoUrl} fill={logoFill} />
            </div>
            <h2 className="mt-3 font-display text-lg font-bold leading-tight text-ink">{client.name}</h2>
            <p className="text-sm text-muted">{client.contactName ?? "Sin persona de contacto"}</p>
            <ClientLogoForm upload={uploadClientLogo.bind(null, id)} remove={deleteClientLogo.bind(null, id)} hasLogo={!!client.logoPathname} logoUrl={logoUrl} currentColor={color} />
            {(client.email || client.phone || client.website) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {client.email && <Chip href={`mailto:${client.email}`}>✉ {client.email}</Chip>}
                {client.phone && <Chip href={`tel:${client.phone}`}>{client.phone}</Chip>}
                {wa && <Chip href={wa} external>WhatsApp ↗</Chip>}
                {client.website && <Chip href={websiteHref(client.website)} external>{client.website} ↗</Chip>}
              </div>
            )}
            {client.location && <p className="mt-4 text-sm text-body"><span className="text-muted">Ubicación:</span> {client.location}</p>}
            {client.notes && (
              <div className="mt-4 rounded-xl bg-canvas p-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted">Notas</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-body">{client.notes}</p>
              </div>
            )}
          </div>
        </Card>
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader title="Proyectos" action={<LinkButton href={`/proyectos/nuevo?cliente=${id}`} variant="ghost">+ Proyecto</LinkButton>} />
          {projectRows.length === 0 ? (
            <EmptyState title="Este cliente no tiene proyectos" />
          ) : (
            <Table head={["Proyecto", "Estado", "Cobrado", "Entrega"]}>
              {projectRows.map((p) => (
                <tr key={p.id} className="hover:bg-ice/40">
                  <Td><Link href={`/proyectos/${p.id}`} className="font-medium text-ink hover:underline">{p.name}</Link></Td>
                  <Td><StatusMenu value={p.status} options={PROJECT_STATUSES} labels={projectStatusLabel} tones={projectStatusTone} onChange={setProjectStatus.bind(null, p.id)} label="Estado del proyecto" /></Td>
                  <Td className="whitespace-nowrap tabular-nums text-body">
                    {formatMoney(p.devPaidCents, p.currency)} <span className="text-muted">/ {formatMoney(p.budgetCents, p.currency)}</span>
                  </Td>
                  <Td className="text-muted">{formatDate(p.dueDate)}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
