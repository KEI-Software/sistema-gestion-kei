import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { changePassword } from "@/lib/actions";
import { ActionForm } from "@/components/action-form";
import { Card, CardHeader, Field, Input, LinkButton, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader
        title="Mi cuenta"
        subtitle={`${user.name} · @${user.username}`}
        actions={<LinkButton href={`/equipo/${user.id}/editar`} variant="secondary">Editar mi perfil</LinkButton>}
      />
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
    </>
  );
}
