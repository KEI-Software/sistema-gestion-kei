import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, clients, projects, projectMembers, payments, projectFiles, CURRENCIES, PROJECT_STATUSES, type ProjectStatus } from "@/db";
import { fail, firstError, ok, type Actor, type Result } from "../result";
import { convertOwnerOfProjectToClient } from "./clients";
import { defined, dateField, emailField, existingUserIds, moneyToCents, optionalId, text } from "../inputs";

const newClientSchema = z.object({
  name: z.string().trim().min(1, "El nombre del cliente nuevo es obligatorio"),
  contactName: text,
  email: emailField,
  phone: text,
});

const shape = {
  clientId: optionalId,
  newClient: newClientSchema.optional(),
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  description: text,
  status: z.enum(PROJECT_STATUSES, { error: `Estado inválido (${PROJECT_STATUSES.join(", ")})` }),
  currency: z.enum(CURRENCIES, { error: "Moneda inválida (USD o ARS)" }),
  budget: moneyToCents("Presupuesto"),
  startDate: dateField,
  dueDate: dateField,
  ownerId: optionalId,
  memberIds: z.array(z.number().int().positive()).optional(),
};
const createSchema = z.object({ ...shape, status: shape.status.optional(), currency: shape.currency.optional(), budget: shape.budget.optional() });
const patchSchema = z.object(shape).partial();

export type ProjectInput = z.input<typeof createSchema>;

/**
 * Crea (id = null) o edita un proyecto. Al crear hace falta `clientId` o `newClient`.
 * `memberIds` reemplaza la lista de participantes; ausente = no se toca.
 */
export async function saveProject(_actor: Actor, id: number | null, input: unknown): Promise<Result<{ id: number; created: boolean }>> {
  const parsed = (id === null ? createSchema : patchSchema).safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const { budget, clientId, newClient, memberIds, ...rest } = parsed.data as z.output<typeof createSchema>;

  if (id !== null) {
    const exists = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).get();
    if (!exists) return fail("Ese proyecto no existe");
  }
  if (newClient && clientId) return fail("Indicá un cliente existente o uno nuevo, no los dos");
  if (id === null && !newClient && !clientId) return fail("Elegí un cliente");
  if (clientId) {
    const c = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, clientId)).get();
    if (!c) return fail("Ese cliente no existe");
  }
  if (rest.ownerId) {
    if (!(await existingUserIds([rest.ownerId])).length) return fail("El responsable no existe");
  }
  let members: number[] | undefined;
  if (memberIds) {
    members = await existingUserIds(memberIds);
    if (members.length !== new Set(memberIds).size) return fail("Alguno de los participantes no existe");
  }

  const projectId = await db.transaction(async (tx) => {
    let cid = clientId ?? undefined;
    if (newClient) {
      const [c] = await tx.insert(clients).values(defined(newClient) as typeof newClient).returning({ id: clients.id });
      cid = c.id;
    }
    const values = defined({ ...rest, clientId: cid, budgetCents: budget });
    let pid = id;
    if (pid !== null) {
      if (Object.keys(values).length) await tx.update(projects).set(values).where(eq(projects.id, pid));
    } else {
      const [row] = await tx.insert(projects).values(values as typeof projects.$inferInsert).returning({ id: projects.id });
      pid = row.id;
    }
    if (members) {
      await tx.delete(projectMembers).where(eq(projectMembers.projectId, pid));
      if (members.length) await tx.insert(projectMembers).values(members.map((userId) => ({ projectId: pid, userId })));
    }
    return pid;
  });
  // Un lead cuyo proyecto queda en curso pasa a ser cliente.
  if (rest.status === "en_curso") await convertOwnerOfProjectToClient(projectId);
  return ok({ id: projectId, created: id === null });
}

export async function setProjectStatus(_actor: Actor, id: number, status: string): Promise<Result<{ status: ProjectStatus }>> {
  const s = z.enum(PROJECT_STATUSES).safeParse(status);
  if (!s.success) return fail(`Estado inválido (${PROJECT_STATUSES.join(", ")})`);
  const exists = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).get();
  if (!exists) return fail("Ese proyecto no existe");
  await db.update(projects).set({ status: s.data }).where(eq(projects.id, id));
  if (s.data === "en_curso") await convertOwnerOfProjectToClient(id);
  return ok({ status: s.data });
}

/** Qué se borraría junto con el proyecto (para pedir confirmación). */
export async function projectDeletionImpact(id: number) {
  const project = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, id)).get();
  if (!project) return null;
  const row = await db
    .select({
      payments: sql<number>`(select count(*) from ${payments} where ${payments.projectId} = ${id})`,
      files: sql<number>`(select count(*) from ${projectFiles} where ${projectFiles.projectId} = ${id})`,
    })
    .from(sql`(select 1)`)
    .get();
  return { name: project.name, payments: Number(row?.payments ?? 0), files: Number(row?.files ?? 0) };
}

export async function deleteProject(_actor: Actor, id: number): Promise<Result<{ name: string }>> {
  const impact = await projectDeletionImpact(id);
  if (!impact) return fail("Ese proyecto no existe");
  await db.delete(projects).where(eq(projects.id, id));
  return ok({ name: impact.name });
}
