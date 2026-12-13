import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamMember } from "@/lib/queries";
import { saveProfile } from "@/lib/actions";
import { PROFILE_COLORS } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { ProfileFields } from "@/components/profile-fields";
import { FormCard, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Editar perfil" };

export default async function EditProfilePage({ params }: PageProps<"/equipo/[id]/editar">) {
  const me = await requireUser();
  const id = Number((await params).id);
  const member = Number.isInteger(id) ? await getTeamMember(id) : undefined;
  if (!member) notFound();
  return (
    <>
      <PageHeader title={`Editar perfil de ${member.name}`} back={{ href: "/equipo", label: "Equipo" }} />
      <FormCard className="max-w-3xl">
        {member.id !== me.id && (
          <p className="mb-4 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-sm text-warning">
            Estás editando el perfil de otra persona. Si cambiás su usuario, tiene que ingresar con el nuevo.
          </p>
        )}
        <ActionForm action={saveProfile.bind(null, id)} cancelHref="/equipo">
          <ProfileFields profile={member} colors={PROFILE_COLORS} />
        </ActionForm>
      </FormCard>
    </>
  );
}
