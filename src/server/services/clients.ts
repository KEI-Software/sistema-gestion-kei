import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, clients, projects, payments } from "@/db";
import { fail, firstError, ok, type Actor, type Result } from "../result";
import { defined, emailField, text } from "../inputs";

const shape = {
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  contactName: text,
  email: emailField,
  phone: text,
  website: text,
  location: text,
  notes: text,
};
const createSchema = z.object(shape);
const patchSchema = z.object(shape).partial();

export type ClientInput = z.input<typeof createSchema>;

/** Crea (id = null) o edita un cliente. Al editar, solo cambian los campos presentes. */
export async function saveClient(_actor: Actor, id: number | null, input: unknown): Promise<Result<{ id: number; created: boolean }>> {
  if (id === null) {
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) return fail(firstError(parsed.error));
    const [row] = await db.insert(clients).values(defined(parsed.data) as typeof parsed.data).returning({ id: clients.id });
    return ok({ id: row.id, created: true });
  }
  const parsed = patchSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const exists = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, id)).get();
  if (!exists) return fail("Ese cliente no existe");
  const values = defined(parsed.data);
  if (Object.keys(values).length) await db.update(clients).set(values).where(eq(clients.id, id));
  return ok({ id, created: false });
}

/** Qué se borraría junto con el cliente (para pedir confirmación). */
export async function clientDeletionImpact(id: number) {
  const client = await db.select({ name: clients.name }).from(clients).where(eq(clients.id, id)).get();
  if (!client) return null;
  const row = await db
    .select({
      projects: sql<number>`count(distinct ${projects.id})`,
      payments: sql<number>`count(${payments.id})`,
    })
    .from(projects)
    .leftJoin(payments, eq(payments.projectId, projects.id))
    .where(eq(projects.clientId, id))
    .get();
  return { name: client.name, projects: Number(row?.projects ?? 0), payments: Number(row?.payments ?? 0) };
}

export async function deleteClient(_actor: Actor, id: number): Promise<Result<{ name: string }>> {
  const impact = await clientDeletionImpact(id);
  if (!impact) return fail("Ese cliente no existe");
  await db.delete(clients).where(eq(clients.id, id));
  return ok({ name: impact.name });
}
