import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listClients } from "@/lib/queries";
import { Avatar, colorFor } from "@/components/avatar";
import { Card, Chip, EmptyState, LinkButton, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientsPage() {
  await requireUser();
  const rows = await listClients();
  return (
    <>
      <PageHeader title="Clientes" subtitle={`${rows.length} cliente${rows.length === 1 ? "" : "s"}`} actions={<LinkButton href="/clientes/nuevo">+ Nuevo cliente</LinkButton>} />
      {rows.length === 0 ? (
        <Card>
          <EmptyState title="Todavía no cargaste clientes">
            <LinkButton href="/clientes/nuevo">Cargar el primero</LinkButton>
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const color = colorFor(c.name);
            return (
              <Card key={c.id} className="group relative overflow-hidden transition hover:-translate-y-0.5 hover:border-brand/40">
                <div className="h-12" style={{ backgroundImage: `linear-gradient(120deg, ${color}, ${color}55)` }} />
                <div className="px-5 pb-5">
                  <div className="-mt-7 flex items-end justify-between">
                    <Avatar name={c.name} color={color} size={56} ring />
                    <span className="mb-1 rounded-full bg-ice px-2.5 py-0.5 text-xs font-medium tabular-nums text-muted">
                      {c.projectCount} proyecto{c.projectCount === 1 ? "" : "s"}
                      {c.activeCount > 0 && <span className="text-success"> · {c.activeCount} en curso</span>}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold leading-tight text-ink">
                    <Link href={`/clientes/${c.id}`} className="after:absolute after:inset-0 hover:underline">{c.name}</Link>
                  </h3>
                  <p className="text-sm text-muted">{c.contactName ?? "Sin persona de contacto"}</p>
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
