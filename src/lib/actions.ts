"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { count as sqlCount, eq } from "drizzle-orm";
import { createHash, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db, users, TEAM_SIZE, PROFILE_COLORS } from "@/db";
import { createSession, destroySession, requireUser } from "./auth";
import type { Actor } from "@/server/result";
import * as clientsSvc from "@/server/services/clients";
import * as projectsSvc from "@/server/services/projects";
import * as paymentsSvc from "@/server/services/payments";
import * as maintenanceSvc from "@/server/services/maintenance";
import * as chatSvc from "@/server/services/chat";
import * as expensesSvc from "@/server/services/expenses";
import * as tokensSvc from "@/server/services/tokens";

export type FormState = { error?: string; ok?: string } | undefined;
export type RegisterState = { error?: string; values?: { name: string; username: string } } | undefined;

const optional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v));
function fields(formData: FormData) {
  return Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
}

function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Datos inválidos";
}

// ---------- Auth ----------

let dummyHash: string | undefined;

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const user = username ? await db.select().from(users).where(eq(users.username, username)).get() : undefined;
  // Comparamos siempre (aunque no exista el usuario) para no revelar cuáles existen por tiempos de respuesta.
  dummyHash ??= await bcrypt.hash("dummy-password", 12);
  // Un participante pendiente (passwordHash vacío) todavía no puede entrar: tiene que registrarse.
  const ok = await bcrypt.compare(password, user?.passwordHash || dummyHash);
  if (!user || !user.passwordHash || !ok) return { error: "Usuario o contraseña incorrectos" };
  await createSession(user.id);
  redirect("/");
}

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Ingresá tu nombre").max(60, "El nombre es muy largo"),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9._-]{3,30}$/, "El usuario debe tener entre 3 y 30 caracteres: letras, números, punto, guion o guion bajo"),
    password: z.string().min(10, "La contraseña debe tener al menos 10 caracteres").max(200, "La contraseña es muy larga"),
    confirm: z.string(),
    code: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Las contraseñas no coinciden" });

function sameSecret(a: string, b: string) {
  // Comparación en tiempo constante (hasheamos para igualar longitudes).
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function register(_: RegisterState, formData: FormData): Promise<RegisterState> {
  const values = { name: String(formData.get("name") ?? ""), username: String(formData.get("username") ?? "") };
  const expected = process.env.REGISTRATION_CODE;
  if (!expected) return { error: "La creación de cuentas está deshabilitada.", values };

  const input = fields(formData);
  // "Soy esta persona": elige una cuenta pendiente; el usuario sale de la base, no de lo que se escriba.
  const claim = Number(input.claim);
  if (input.claim) {
    const pending = Number.isInteger(claim)
      ? await db.select({ username: users.username, passwordHash: users.passwordHash }).from(users).where(eq(users.id, claim)).get()
      : undefined;
    if (!pending || pending.passwordHash) return { error: "Esa cuenta ya fue activada o no existe. Recargá la página.", values };
    input.username = pending.username;
    values.username = pending.username;
  }
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { error: firstError(parsed.error), values };
  const { name, username, password, code } = parsed.data;

  if (!sameSecret(code.trim(), expected)) return { error: "El código de acceso no es correcto", values };

  const existing = await db.select({ id: users.id, passwordHash: users.passwordHash }).from(users).where(eq(users.username, username)).get();
  if (existing && existing.passwordHash) return { error: "Ese usuario ya existe, elegí otro", values };

  // Participante cargado de antemano (sin contraseña): al registrarse activa esa cuenta
  // y se queda con los proyectos y pagos que ya tenía asignados.
  if (existing) {
    await db.update(users).set({ name, passwordHash: await bcrypt.hash(password, 12) }).where(eq(users.id, existing.id));
    await createSession(existing.id);
    redirect("/");
  }

  // El equipo es fijo: una vez completo no se crean más cuentas nuevas.
  const [{ total }] = await db.select({ total: sqlCount() }).from(users);
  if (total >= TEAM_SIZE) return { error: "El equipo ya está completo: no se pueden crear más cuentas.", values };

  const [row] = await db
    .insert(users)
    .values({ name, username, passwordHash: await bcrypt.hash(password, 12) })
    .returning({ id: users.id });
  await createSession(row.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (next.length < 10) return { error: "La nueva contraseña debe tener al menos 10 caracteres" };
  if (next !== confirm) return { error: "Las contraseñas nuevas no coinciden" };
  const user = await db.select().from(users).where(eq(users.id, me.id)).get();
  if (!user || !(await bcrypt.compare(current, user.passwordHash))) return { error: "La contraseña actual no es correcta" };
  await db.update(users).set({ passwordHash: await bcrypt.hash(next, 12) }).where(eq(users.id, me.id));
  return { ok: "Contraseña actualizada" };
}

// ---------- Equipo ----------

const profileSchema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre").max(60, "El nombre es muy largo"),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,30}$/, "El usuario debe tener entre 3 y 30 caracteres: letras, números, punto, guion o guion bajo"),
  email: optional.refine((v) => v === null || z.email().safeParse(v).success, "Email inválido"),
  phone: optional,
  role: optional.refine((v) => v === null || v.length <= 60, "El cargo es muy largo"),
  bio: optional.refine((v) => v === null || v.length <= 500, "La descripción es muy larga (máximo 500 caracteres)"),
  color: z.enum(PROFILE_COLORS),
});

/** Edita el perfil de cualquier integrante del equipo (la contraseña solo la cambia cada uno desde Mi cuenta). */
export async function saveProfile(id: number, _: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = profileSchema.safeParse(fields(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const target = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).get();
  if (!target) return { error: "Ese perfil ya no existe" };
  const clash = await db.select({ id: users.id }).from(users).where(eq(users.username, parsed.data.username)).get();
  if (clash && clash.id !== id) return { error: "Ese usuario ya lo usa otra persona" };
  await db.update(users).set(parsed.data).where(eq(users.id, id));
  revalidatePath("/", "layout");
  redirect("/equipo");
}

// ---------- Canal del equipo ----------

export type ChatMessage = chatSvc.ChatMessage;

export async function postMessage(body: string): Promise<{ error: string } | { message: ChatMessage }> {
  const me = await requireUser();
  const res = await chatSvc.postMessage(me, body);
  return res.ok ? { message: res.data } : { error: res.error };
}

/** Solo se puede borrar un mensaje propio. */
export async function deleteMessage(id: number) {
  await chatSvc.deleteOwnMessage(await requireUser(), id);
}

// ---------- Clientes ----------

export async function saveClient(id: number | null, _: FormState, formData: FormData): Promise<FormState> {
  const me: Actor = await requireUser();
  const res = await clientsSvc.saveClient(me, id, fields(formData));
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/clientes/${res.data.id}`);
}

/** Cambia la etapa de un lead (desde el badge). */
export async function setLeadStage(id: number, stage: string) {
  await clientsSvc.setLeadStage(await requireUser(), id, stage);
  revalidatePath("/", "layout");
}

/** Pasa un lead a cliente. */
export async function convertToClient(id: number) {
  await clientsSvc.convertToClient(await requireUser(), id);
  revalidatePath("/", "layout");
}

export async function deleteClient(id: number) {
  await clientsSvc.deleteClient(await requireUser(), id);
  revalidatePath("/", "layout");
  redirect("/clientes");
}

// ---------- Gastos ----------

export async function saveExpense(_: FormState, formData: FormData): Promise<FormState> {
  const res = await expensesSvc.saveExpense(await requireUser(), null, fields(formData));
  if (!res.ok) return { error: res.error };
  revalidatePath("/gastos");
  return { ok: "Gasto guardado" };
}

export async function deleteExpense(id: number) {
  await expensesSvc.deleteExpense(await requireUser(), id);
  revalidatePath("/gastos");
}

// ---------- Proyectos ----------

export async function saveProject(id: number | null, _: FormState, formData: FormData): Promise<FormState> {
  const me: Actor = await requireUser();
  const f = fields(formData);
  const newClientName = String(formData.get("newClientName") ?? "").trim();
  const res = await projectsSvc.saveProject(me, id, {
    clientId: f.clientId || null,
    newClient: newClientName
      ? {
          name: newClientName,
          contactName: String(formData.get("newClientContact") ?? ""),
          email: String(formData.get("newClientEmail") ?? ""),
          phone: String(formData.get("newClientPhone") ?? ""),
        }
      : undefined,
    name: f.name,
    description: f.description,
    status: f.status,
    currency: f.currency,
    budget: f.budget,
    startDate: f.startDate,
    dueDate: f.dueDate,
    ownerId: f.ownerId || null,
    memberIds: formData.getAll("members").map(Number).filter((n) => Number.isInteger(n) && n > 0),
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/proyectos/${res.data.id}`);
}

export async function deleteProject(id: number) {
  await projectsSvc.deleteProject(await requireUser(), id);
  revalidatePath("/", "layout");
  redirect("/proyectos");
}

// ---------- Pagos ----------

/**
 * Pasa el formulario al input del servicio. Por participante: share_<id> (tildado), shareAmount_<id>,
 * y opcionales shareCurrency_<id>, shareDate_<id>, shareMethod_<id> (vacío = igual que el pago).
 */
function paymentInput(formData: FormData) {
  const f = fields(formData);
  const shares = [...formData.keys()]
    .filter((k) => k.startsWith("share_"))
    .map((k) => Number(k.slice(6)))
    .filter((n) => Number.isInteger(n) && n > 0)
    .map((userId) => ({
      userId,
      amount: String(formData.get(`shareAmount_${userId}`) ?? ""),
      currency: String(formData.get(`shareCurrency_${userId}`) ?? "") || null,
      date: String(formData.get(`shareDate_${userId}`) ?? "") || null,
      method: String(formData.get(`shareMethod_${userId}`) ?? "") || null,
    }));
  return { amount: f.amount, date: f.date, method: f.method, status: f.status, concept: f.concept, shares, usdRate: f.usdRate ?? "" };
}

/** Registrar un pago desde la página del proyecto. */
export async function addPayment(projectId: number, _: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const res = await paymentsSvc.addPayment(me, projectId, paymentInput(formData));
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  return { ok: res.data.withoutRate ? "Pago registrado, pero no se pudo consultar el dólar de Ámbito. Cargá la cotización desde Editar." : "Pago registrado" };
}

/** Registrar un pago desde la sección Pagos, eligiendo el proyecto. */
export async function addPaymentWithProject(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const projectId = Number(formData.get("projectId"));
  if (!Number.isInteger(projectId) || projectId <= 0) return { error: "Elegí un proyecto" };
  const res = await paymentsSvc.addPayment(me, projectId, paymentInput(formData));
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/proyectos/${projectId}`);
}

/** Editar un pago existente (datos y reparto). */
export async function updatePayment(id: number, _: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const res = await paymentsSvc.updatePayment(me, id, paymentInput(formData));
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/proyectos/${res.data.projectId}`);
}

/**
 * Plan de cuotas: crea N pagos pendientes ("Cuota 1 de N") con su monto y fecha estimada,
 * repartidos en partes iguales entre los participantes elegidos.
 */
export async function createInstallments(projectId: number, _: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const count = Number(formData.get("count"));
  if (!Number.isInteger(count) || count < 1 || count > 36) return { error: "La cantidad de cuotas tiene que ser entre 1 y 36" };
  const installments = Array.from({ length: count }, (_, i) => ({
    amount: String(formData.get(`amount_${i}`) ?? ""),
    date: String(formData.get(`date_${i}`) ?? ""),
  }));
  const res = await paymentsSvc.createInstallments(me, projectId, {
    installments,
    splitUserIds: formData.getAll("split").map(Number).filter((n) => Number.isInteger(n) && n > 0),
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  return { ok: `Se crearon ${count} ${count === 1 ? "cuota" : "cuotas"}` };
}

/** Crea o edita el mantenimiento mensual del proyecto. */
export async function saveMaintenance(projectId: number, _: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const res = await maintenanceSvc.saveMaintenance(me, projectId, {
    amount: String(formData.get("amount") ?? ""),
    dayOfMonth: String(formData.get("dayOfMonth") ?? ""),
    startMonth: String(formData.get("startMonth") ?? ""),
    splitUserIds: formData.getAll("split").map(Number).filter((n) => Number.isInteger(n) && n > 0),
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  return { ok: res.data.created ? "Mantenimiento creado" : "Mantenimiento actualizado" };
}

/** Pausa o reactiva el mantenimiento mensual. */
export async function setMaintenanceStatus(projectId: number, status: string) {
  await maintenanceSvc.setMaintenanceStatus(await requireUser(), projectId, status);
  revalidatePath("/", "layout");
}

/** Da de baja el mantenimiento (los cobros ya generados quedan). */
export async function deleteMaintenance(projectId: number) {
  await maintenanceSvc.deleteMaintenance(await requireUser(), projectId);
  revalidatePath("/", "layout");
}

/** Cambiar el estado de un proyecto desde el badge (StatusMenu). */
export async function setProjectStatus(id: number, status: string) {
  await projectsSvc.setProjectStatus(await requireUser(), id, status);
  revalidatePath("/", "layout");
}

/** Cambiar el estado de un pago (cobrado / pendiente) desde el badge. */
export async function setPaymentStatus(id: number, status: string) {
  await paymentsSvc.setPaymentStatus(await requireUser(), id, status);
  revalidatePath("/", "layout");
}

export async function markPaymentCollected(id: number) {
  await paymentsSvc.setPaymentStatus(await requireUser(), id, "cobrado");
  revalidatePath("/", "layout");
}

export async function deletePayment(id: number) {
  await paymentsSvc.deletePayment(await requireUser(), id);
  revalidatePath("/", "layout");
}

// ---------- Tokens de API (MCP) ----------

export type TokenState = { error?: string; token?: string } | undefined;

/** Crea un token personal. El texto completo se devuelve una sola vez. */
export async function createApiToken(_: TokenState, formData: FormData): Promise<TokenState> {
  const me = await requireUser();
  const res = await tokensSvc.createApiToken(me, String(formData.get("name") ?? ""));
  if (!res.ok) return { error: res.error };
  revalidatePath("/cuenta");
  return { token: res.data.token };
}

export async function revokeApiToken(id: number) {
  await tokensSvc.revokeApiToken(await requireUser(), id);
  revalidatePath("/cuenta");
}
