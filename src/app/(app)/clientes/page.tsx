import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listClients } from "@/lib/queries";
import { Card, EmptyState, LinkButton, PageHeader, Table, Td } from "@/components/ui";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientsPage() {
  await requireUser();
  const rows = await listClients();
  return (
    <>
      <PageHeader title="Clientes" subtitle={`${rows.length} cliente${rows.length === 1 ? "" : "s"}`} actions={<LinkButton href="/clientes/nuevo">+ Nuevo cliente</LinkButton>} />
      <Card>
        {rows.length === 0 ? (
          <EmptyState title="Todavía no cargaste clientes">
            <LinkButton href="/clientes/nuevo">Cargar el primero</LinkButton>
          </EmptyState>
        ) : (
          <Table head={["Cliente", "Contacto", "Email", "Teléfono", "Proyectos"]}>
            {rows.map((c) => (
              <tr key={c.id} className="hover:bg-zinc-900/60">
                <Td>
                  <Link href={`/clientes/${c.id}`} className="font-medium text-zinc-100 hover:underline">{c.name}</Link>
                </Td>
                <Td className="text-zinc-400">{c.contactName ?? "—"}</Td>
                <Td>{c.email ? <a href={`mailto:${c.email}`} className="text-zinc-300 hover:underline">{c.email}</a> : <span className="text-zinc-600">—</span>}</Td>
                <Td className="whitespace-nowrap text-zinc-300">{c.phone ?? <span className="text-zinc-600">—</span>}</Td>
                <Td className="tabular-nums text-zinc-400">
                  {c.projectCount}
                  {c.activeCount > 0 && <span className="ml-1 text-emerald-400">({c.activeCount} en curso)</span>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
