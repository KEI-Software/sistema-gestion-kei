import type { Metadata } from "next";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { changePassword } from "@/lib/actions";
import { listApiTokens } from "@/server/services/tokens";
import { ActionForm } from "@/components/action-form";
import { ApiTokens } from "@/components/api-tokens";
import { Card, CardHeader, Field, Input, LinkButton, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Mi cuenta" };

const fmt = (d: Date) => d.toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

export default async function AccountPage() {
  const user = await requireUser();
  const tokens = (await listApiTokens(user.id)).map((t) => ({
    id: t.id,
    name: t.name,
    prefix: t.prefix,
    createdAt: fmt(t.createdAt),
    lastUsedAt: t.lastUsedAt ? fmt(t.lastUsedAt) : null,
    revoked: !!t.revokedAt,
  }));
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return (
    <>
      <PageHeader
        title="Mi cuenta"
        subtitle={`${user.name} · @${user.username}`}
        actions={<LinkButton href={`/equipo/${user.id}/editar`} variant="secondary">Editar mi perfil</LinkButton>}
      />
      <div className="flex max-w-3xl flex-col gap-6">
        <Card className="max-w-md">
          <CardHeader title="Cambiar contraseña" />
          <div className="p-5">
            <ActionForm action={changePassword} submitLabel="Actualizar contraseña" resetOnSuccess>
              <Field label="Contraseña actual">
                <Input name="current" type="password" autoComplete="current-password" required />
              </Field>
              <Field label="Nueva contraseña" hint="Mínimo 10 caracteres">
                <Input name="next" type="password" autoComplete="new-password" minLength={10} required />
              </Field>
              <Field label="Repetir nueva contraseña">
                <Input name="confirm" type="password" autoComplete="new-password" minLength={10} required />
              </Field>
            </ActionForm>
          </div>
        </Card>
        <Card>
          <CardHeader title="Conectar Claude (MCP)" />
          <ApiTokens tokens={tokens} mcpUrl={`${proto}://${host}/mcp`} />
        </Card>
      </div>
    </>
  );
}
