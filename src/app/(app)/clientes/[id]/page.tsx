import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getClient, listProjects } from "@/lib/queries";
import { deleteClient } from "@/lib/actions";
import { formatDate, formatMoney, projectStatusLabel, projectStatusTone } from "@/lib/format";
import { ConfirmAction } from "@/components/confirm-action";
import { Badge, Card, CardHeader, EmptyState, LinkButton, PageHeader, Table, Td } from "@/components/ui";
import { ProgressBar } from "@/components/money";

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

  const info: [string, React.ReactNode][] = [
    ["Contacto", client.contactName],
    ["Email", client.email && <a href={`mailto:${client.email}`} className="hover:underline">{client.email}</a>],
    [
      "Teléfono",
      client.phone && (
        <span className="flex flex-wrap items-center gap-2">
          <a href={`tel:${client.phone}`} className="hover:underline">{client.phone}</a>
          {wa && <a href={wa} target="_blank" rel="noreferrer" className="text-xs text-emerald-400 hover:underline">WhatsApp ↗</a>}
        </span>
      ),
    ],
    ["Web", client.website && <a href={websiteHref(client.website)} target="_blank" rel="noreferrer" className="hover:underline">{client.website} ↗</a>],
    ["Ubicación", client.location],
  ];

  return (
    <>
      <PageHeader
        title={client.name}
        subtitle={`Cliente desde ${client.createdAt.toLocaleDateString("es-AR")}`}
        back={{ href: "/clientes", label: "Clientes" }}
        actions={
          <>
            <LinkButton href={`/clientes/${id}/editar`} variant="secondary">Editar</LinkButton>
            <ConfirmAction action={deleteClient.bind(null, id)} message={`¿Eliminar a ${client.name}? Se borran también sus proyectos y pagos.`}>
              Eliminar
            </ConfirmAction>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <dl className="flex flex-col gap-4 text-sm">
            {info.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs uppercase tracking-wide text-zinc-500">{label}</dt>
                <dd className="mt-0.5 text-zinc-200">{value || <span className="text-zinc-600">—</span>}</dd>
              </div>
            ))}
            {client.notes && (
              <div>
                <dt className="text-xs uppercase tracking-wide text-zinc-500">Notas</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-zinc-300">{client.notes}</dd>
              </div>
            )}
          </dl>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Proyectos" action={<LinkButton href={`/proyectos/nuevo?cliente=${id}`} variant="ghost">+ Proyecto</LinkButton>} />
          {projectRows.length === 0 ? (
            <EmptyState title="Este cliente no tiene proyectos" />
          ) : (
            <Table head={["Proyecto", "Estado", "Cobrado", "Avance", "Entrega"]}>
              {projectRows.map((p) => (
                <tr key={p.id} className="hover:bg-zinc-900/60">
                  <Td><Link href={`/proyectos/${p.id}`} className="font-medium text-zinc-100 hover:underline">{p.name}</Link></Td>
                  <Td><Badge tone={projectStatusTone[p.status]}>{projectStatusLabel[p.status]}</Badge></Td>
                  <Td className="whitespace-nowrap tabular-nums text-zinc-300">
                    {formatMoney(p.paidCents, p.currency)} <span className="text-zinc-500">/ {formatMoney(p.budgetCents, p.currency)}</span>
                  </Td>
                  <Td><ProgressBar value={p.paidCents} max={p.budgetCents} /></Td>
                  <Td className="text-zinc-400">{formatDate(p.dueDate)}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
