import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listMessages, listTeam } from "@/lib/queries";
import { Avatar } from "@/components/avatar";
import { TeamChat } from "@/components/team-chat";
import { Badge, Card, CardHeader, LinkButton, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Equipo" };

export default async function TeamPage() {
  const me = await requireUser();
  const [team, messages] = await Promise.all([listTeam(), listMessages()]);
  const members = Object.fromEntries(team.map((u) => [u.id, { name: u.name, color: u.color }]));
  return (
    <>
      <PageHeader title="Equipo" subtitle="Los perfiles de KEI y un canal para hablar entre nosotros" />
      <div className="grid gap-4 md:grid-cols-3">
        {team.map((u) => (
          <Card key={u.id} className="flex flex-col gap-3 p-5">
            <div className="flex items-center gap-3">
              <Avatar name={u.name} color={u.color} size={48} />
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">
                  {u.name} {u.id === me.id && <Badge tone="bg-brand/10 text-info ring-brand/30">Vos</Badge>}
                </p>
                <p className="truncate text-sm text-muted">{u.role || "Sin cargo"}</p>
              </div>
            </div>
            <dl className="space-y-1 text-sm">
              <Row label="Usuario" value={`@${u.username}`} />
              <Row label="Email" value={u.email} href={u.email ? `mailto:${u.email}` : undefined} />
              <Row label="Teléfono" value={u.phone} href={u.phone ? `https://wa.me/${u.phone.replace(/\D/g, "")}` : undefined} />
            </dl>
            {u.bio && <p className="whitespace-pre-wrap text-sm text-body">{u.bio}</p>}
            {u.pending && <p className="text-xs text-warning">Todavía no creó su cuenta (se activa en /registro con su usuario).</p>}
            <div className="mt-auto pt-1">
              <LinkButton href={`/equipo/${u.id}/editar`} variant="secondary">
                Editar perfil
              </LinkButton>
            </div>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader title="Canal del equipo" />
        <TeamChat initial={messages} meId={me.id} members={members} />
      </Card>
    </>
  );
}

function Row({ label, value, href }: { label: string; value: string | null; href?: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-16 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-body">
        {value ? href ? <a href={href} target="_blank" rel="noreferrer" className="text-brand-strong hover:underline">{value}</a> : value : <span className="text-faint">—</span>}
      </dd>
    </div>
  );
}
