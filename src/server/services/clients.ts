import { and, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { del, put } from "@vercel/blob";
import { db, clients, projects, payments, CLIENT_KINDS, LEAD_STAGES, type ClientKind, type LeadStage } from "@/db";
import { clientKindSql } from "../client-kind";
import { fail, firstError, ok, type Actor, type Result } from "../result";
import { defined, emailField, text } from "../inputs";

export const HEX_COLOR = /^#[0-9a-f]{6}$/;

const shape = {
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  contactName: text,
  email: emailField,
  phone: text,
  website: text,
  location: text,
  notes: text,
  kind: z.enum(CLIENT_KINDS, { error: "Tipo inválido (cliente o lead)" }),
  leadStage: z.enum(LEAD_STAGES, { error: `Etapa inválida (${LEAD_STAGES.join(", ")})` }),
  leadSource: text,
  brandColor: z
    .string()
    .trim()
    .nullish()
    .transform((v) => (v === undefined ? undefined : v ? v.toLowerCase() : null))
    .refine((v) => v == null || HEX_COLOR.test(v), "Color inválido (usá #rrggbb)"),
  /** El logo llena el círculo (fondo propio) o va sobre blanco con margen. */
  logoFill: z.boolean({ error: "logoFill tiene que ser true o false" }),
};
// Al crear sin tipo queda como cliente (compatibilidad con clients_save de antes de los leads).
const createSchema = z.object({ ...shape, kind: shape.kind.default("cliente"), leadStage: shape.leadStage.optional(), logoFill: shape.logoFill.optional() });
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

/** Tipo efectivo de un registro (el guardado o el deducido de sus proyectos y pagos). */
export async function getClientKind(id: number): Promise<ClientKind | null> {
  const row = await db.select({ kind: clientKindSql }).from(clients).where(eq(clients.id, id)).get();
  return row?.kind ?? null;
}

/** Cambia la etapa de un lead. */
export async function setLeadStage(_actor: Actor, id: number, stage: string): Promise<Result<{ stage: LeadStage }>> {
  const s = z.enum(LEAD_STAGES).safeParse(stage);
  if (!s.success) return fail(`Etapa inválida (${LEAD_STAGES.join(", ")})`);
  const kind = await getClientKind(id);
  if (!kind) return fail("Ese cliente no existe");
  // Si era un registro viejo sin tipo, al tocar la etapa queda guardado como lead.
  await db.update(clients).set({ leadStage: s.data, kind: "lead" }).where(eq(clients.id, id));
  return ok({ stage: s.data });
}

/** Pasa un lead a cliente. Conserva todo (datos, proyectos, pagos y adjuntos). */
export async function convertToClient(_actor: Actor, id: number): Promise<Result<{ id: number }>> {
  const exists = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, id)).get();
  if (!exists) return fail("Ese cliente no existe");
  await db.update(clients).set({ kind: "cliente" }).where(eq(clients.id, id));
  return ok({ id });
}

/** Si el dueño del proyecto es un lead, lo pasa a cliente (se llama cuando un proyecto queda en curso). */
export async function convertOwnerOfProjectToClient(projectId: number) {
  const p = await db.select({ clientId: projects.clientId }).from(projects).where(eq(projects.id, projectId)).get();
  if (!p) return;
  await db
    .update(clients)
    .set({ kind: "cliente" })
    .where(and(eq(clients.id, p.clientId), or(isNull(clients.kind), eq(clients.kind, "lead"))));
}

export async function deleteClient(_actor: Actor, id: number): Promise<Result<{ name: string }>> {
  const impact = await clientDeletionImpact(id);
  if (!impact) return fail("Ese cliente no existe");
  const logo = await db.select({ pathname: clients.logoPathname }).from(clients).where(eq(clients.id, id)).get();
  await db.delete(clients).where(eq(clients.id, id));
  if (logo?.pathname) await del(logo.pathname).catch(() => {});
  return ok({ name: impact.name });
}

// ---------- Logo / foto de perfil ----------

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
// Sin SVG: servido desde el mismo dominio podría ejecutar scripts.
export const LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/**
 * Sube (o reemplaza) el logo del cliente en Blob privado. `color` (#rrggbb) es el color del banner:
 * si viene se guarda; si no, se conserva el que hubiera.
 */
export async function uploadClientLogo(
  _actor: Actor,
  id: number,
  input: { data: Blob; contentType: string; color?: string | null; fill?: boolean },
): Promise<Result<{ id: number; brandColor: string | null }>> {
  const current = await db.select({ pathname: clients.logoPathname, brandColor: clients.brandColor }).from(clients).where(eq(clients.id, id)).get();
  if (!current) return fail("Ese cliente no existe");
  const { data, contentType } = input;
  if (!data || data.size === 0) return fail("Elegí una imagen");
  if (!LOGO_TYPES.has(contentType)) return fail("Formato no permitido: subí una imagen PNG, JPEG o WebP");
  if (data.size > MAX_LOGO_BYTES) return fail("La imagen pesa más de 2 MB");
  const color = input.color ? input.color.trim().toLowerCase() : null;
  if (color && !HEX_COLOR.test(color)) return fail("Color inválido (usá #rrggbb)");

  const ext = contentType.split("/")[1].replace("jpeg", "jpg");
  const blob = await put(`clientes/${id}/logo.${ext}`, data, { access: "private", addRandomSuffix: true, contentType });
  const brandColor = color ?? current.brandColor;
  try {
    await db
      .update(clients)
      .set({ logoPathname: blob.pathname, logoContentType: contentType, brandColor, logoFill: input.fill ?? false })
      .where(eq(clients.id, id));
  } catch (e) {
    await del(blob.pathname).catch(() => {});
    throw e;
  }
  if (current.pathname) await del(current.pathname).catch(() => {});
  return ok({ id, brandColor });
}

/** Quita el logo (el color del banner se conserva). */
export async function deleteClientLogo(_actor: Actor, id: number): Promise<Result<{ id: number }>> {
  const current = await db.select({ pathname: clients.logoPathname }).from(clients).where(eq(clients.id, id)).get();
  if (!current) return fail("Ese cliente no existe");
  if (!current.pathname) return fail("Ese cliente no tiene logo");
  await db.update(clients).set({ logoPathname: null, logoContentType: null }).where(eq(clients.id, id));
  await del(current.pathname).catch(() => {});
  return ok({ id });
}
