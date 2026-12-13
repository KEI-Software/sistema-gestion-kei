import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listMessages, listTeam } from "@/lib/queries";
import { Avatar } from "@/components/avatar";
import { TeamChat } from "@/components/team-chat";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Equipo" };

type Member = Awaited<ReturnType<typeof listTeam>>[number];

export default async function TeamPage() {
  const me = await requireUser();
  const [team, messages] = await Promise.all([listTeam(), listMessages()]);
  const members = Object.fromEntries(team.map((u) => [u.id, { name: u.name, color: u.color }]));
  return (
    <>
      <PageHeader title="Equipo" subtitle="Los perfiles de KEI y un canal para hablar entre nosotros" />
      <div className="grid items-start gap-6 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <section aria-label="Perfiles" className="order-2 flex flex-col gap-4 lg:order-1">
          {team.map((u) => (
            <ProfileCard key={u.id} user={u} isMe={u.id === me.id} />
          ))}
        </section>

        <Card className="overflow-hidden order-1 lg:sticky lg:top-6 lg:order-2">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <div>
              <h2 className="font-display text-base font-bold text-ink"><span className="text-brand">#</span> general</h2>
              <p className="text-xs text-muted">Canal del equipo · se actualiza solo</p>
            </div>
            <div className="flex -space-x-2">
              {team.map((u) => (
                <span key={u.id} title={u.name}>
                  <Avatar name={u.name} color={u.color} size={28} ring />
                </span>
              ))}
            </div>
          </div>
          <TeamChat initial={messages} meId={me.id} members={members} />
        </Card>
      </div>
    </>
  );
}

function ProfileCard({ user: u, isMe }: { user: Member; isMe: boolean }) {
  const color = u.color || "#3f7dff";
  const wa = u.phone ? `https://wa.me/${u.phone.replace(/\D/g, "")}` : null;
  return (
    <Card className="overflow-hidden">
      <div className="h-14" style={{ backgroundImage: `linear-gradient(120deg, ${color}, ${color}55)` }} />
      <div className="px-5 pb-5">
        <div className="-mt-8 flex items-end justify-between">
          <Avatar name={u.name} color={color} size={64} ring />
          <Link href={`/equipo/${u.id}/editar`} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-brand-strong transition hover:bg-ice">
            Editar perfil
          </Link>
        </div>
        <h3 className="mt-3 flex flex-wrap items-center gap-2 font-display text-lg font-bold leading-tight text-ink">
          {u.name}
          {isMe && <span className="rounded-full bg-brand/10 px-2 py-0.5 font-sans text-[11px] font-medium text-info ring-1 ring-inset ring-brand/30">Vos</span>}
        </h3>
        <p className="text-sm text-muted">
          {u.role || "Sin cargo"} · <span className="text-faint">@{u.username}</span>
        </p>
        {u.bio && <p className="mt-3 line-clamp-4 whitespace-pre-wrap text-sm text-body">{u.bio}</p>}
        {(u.email || wa) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {u.email && (
              <a href={`mailto:${u.email}`} className="rounded-full border border-line px-3 py-1 text-xs font-medium text-body transition hover:bg-ice">
                ✉ {u.email}
              </a>
            )}
            {wa && (
              <a href={wa} target="_blank" rel="noreferrer" className="rounded-full border border-line px-3 py-1 text-xs font-medium text-body transition hover:bg-ice">
                WhatsApp {u.phone}
              </a>
            )}
          </div>
        )}
        {!u.email && !u.phone && !u.bio && <p className="mt-3 text-xs text-faint">Todavía no cargó sus datos de contacto.</p>}
        {u.pending && <p className="mt-3 text-xs text-warning">Todavía no creó su cuenta (se activa en /registro con su usuario).</p>}
      </div>
    </Card>
  );
}
