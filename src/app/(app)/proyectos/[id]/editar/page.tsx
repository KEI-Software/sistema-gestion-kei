import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProject, getProjectMemberIds, listClientOptions, listUsers } from "@/lib/queries";
import { saveProject } from "@/lib/actions";
import { ActionForm } from "@/components/action-form";
import { ProjectFields } from "@/components/project-fields";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Editar proyecto" };

export default async function EditProjectPage({ params }: PageProps<"/proyectos/[id]/editar">) {
  await requireUser();
  const id = Number((await params).id);
  const row = Number.isInteger(id) ? await getProject(id) : undefined;
  if (!row) notFound();
  const [clientOptions, userOptions, memberIds] = await Promise.all([listClientOptions(), listUsers(), getProjectMemberIds(id)]);
  return (
    <>
      <PageHeader title={`Editar ${row.project.name}`} back={{ href: `/proyectos/${id}`, label: row.project.name }} />
      <Card className="max-w-3xl p-6">
        <ActionForm action={saveProject.bind(null, id)}>
          <ProjectFields project={row.project} clients={clientOptions} users={userOptions} memberIds={memberIds} />
        </ActionForm>
      </Card>
    </>
  );
}
