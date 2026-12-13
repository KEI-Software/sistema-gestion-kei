"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count as sqlCount, eq, inArray } from "drizzle-orm";
import { createHash, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  db,
  users,
  clients,
  projects,
  payments,
  projectMembers,
  paymentShares,
  teamMessages,
  TEAM_SIZE,
  PROFILE_COLORS,
  CURRENCIES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PROJECT_STATUSES,
} from "@/db";
import { createSession, destroySession, requireUser } from "./auth";
import { parseMoneyToCents } from "./format";
import { fetchOfficialSellRate } from "./dollar";

export type FormState = { error?: string; ok?: string } | undefined;
export type RegisterState = { error?: string; values?: { name: string; username: string } } | undefined;

const optional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v));
const date = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Fecha inválida")
  .transform((v) => (v === "" ? null : v));
const money = (label: string) =>
  z.string().transform((v, ctx) => {
    const cents = parseMoneyToCents(v || "0");
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: `${label}: monto inválido` });
      return z.NEVER;
    }
    return cents;
  });

function fields(formData: FormData) {
  return Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
}

/** Devuelve solo los ids de usuarios que existen (sin repetir). */
async function validUserIds(ids: number[]) {
  const wanted = new Set(ids.filter((n) => Number.isInteger(n) && n > 0));
  if (!wanted.size) return [];
  const rows = await db.select({ id: users.id }).from(users).where(inArray(users.id, [...wanted]));
  return rows.map((r) => r.id);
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

export type ChatMessage = { id: number; authorId: number; body: string; createdAt: number };

export async function postMessage(body: string): Promise<{ error: string } | { message: ChatMessage }> {
  const me = await requireUser();
  const text = body.trim();
  if (!text) return { error: "Escribí un mensaje" };
  if (text.length > 2000) return { error: "El mensaje es muy largo (máximo 2000 caracteres)" };
  const [row] = await db.insert(teamMessages).values({ authorId: me.id, body: text }).returning();
  return { message: { id: row.id, authorId: row.authorId, body: row.body, createdAt: row.createdAt.getTime() } };
}

/** Solo se puede borrar un mensaje propio. */
export async function deleteMessage(id: number) {
  const me = await requireUser();
  await db.delete(teamMessages).where(and(eq(teamMessages.id, id), eq(teamMessages.authorId, me.id)));
}

// ---------- Clientes ----------

const clientSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  contactName: optional,
  email: optional.refine((v) => v === null || z.email().safeParse(v).success, "Email inválido"),
  phone: optional,
  website: optional,
  location: optional,
  notes: optional,
});

export async function saveClient(id: number | null, _: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = clientSchema.safeParse(fields(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  let clientId = id;
  if (id) {
    await db.update(clients).set(parsed.data).where(eq(clients.id, id));
  } else {
    const [row] = await db.insert(clients).values(parsed.data).returning({ id: clients.id });
    clientId = row.id;
  }
  revalidatePath("/", "layout");
  redirect(`/clientes/${clientId}`);
}

export async function deleteClient(id: number) {
  await requireUser();
  await db.delete(clients).where(eq(clients.id, id));
  revalidatePath("/", "layout");
  redirect("/clientes");
}

// ---------- Proyectos ----------

const projectSchema = z.object({
  // Vacío cuando se crea un cliente nuevo junto con el proyecto (newClientName).
  clientId: z.string().optional().transform((v) => (v ? Number(v) : null)),
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  description: optional,
  status: z.enum(PROJECT_STATUSES),
  currency: z.enum(CURRENCIES),
  budget: money("Presupuesto"),
  startDate: date,
  dueDate: date,
  ownerId: z
    .string()
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number().int().positive().nullable()),
});

export async function saveProject(id: number | null, _: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = projectSchema.safeParse(fields(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { budget, clientId, ...rest } = parsed.data;

  // Cliente: uno existente o uno nuevo que se crea junto con el proyecto.
  const newClient = clientSchema.pick({ name: true, contactName: true, email: true, phone: true }).safeParse({
    name: String(formData.get("newClientName") ?? ""),
    contactName: String(formData.get("newClientContact") ?? ""),
    email: String(formData.get("newClientEmail") ?? ""),
    phone: String(formData.get("newClientPhone") ?? ""),
  });
  const creatingClient = String(formData.get("newClientName") ?? "").trim() !== "";
  if (creatingClient && !newClient.success) return { error: firstError(newClient.error) };
  if (!creatingClient) {
    const exists = clientId && Number.isInteger(clientId) ? await db.select({ id: clients.id }).from(clients).where(eq(clients.id, clientId)).get() : undefined;
    if (!exists) return { error: "Elegí un cliente" };
  }

  const memberIds = await validUserIds(formData.getAll("members").map(Number));
  const projectId = await db.transaction(async (tx) => {
    let cid = clientId!;
    if (creatingClient && newClient.success) {
      const [c] = await tx.insert(clients).values(newClient.data).returning({ id: clients.id });
      cid = c.id;
    }
    const values = { ...rest, clientId: cid, budgetCents: budget };
    let pid = id;
    if (pid) {
      await tx.update(projects).set(values).where(eq(projects.id, pid));
    } else {
      const [row] = await tx.insert(projects).values(values).returning({ id: projects.id });
      pid = row.id;
    }
    await tx.delete(projectMembers).where(eq(projectMembers.projectId, pid));
    if (memberIds.length) await tx.insert(projectMembers).values(memberIds.map((userId) => ({ projectId: pid!, userId })));
    return pid;
  });
  revalidatePath("/", "layout");
  redirect(`/proyectos/${projectId}`);
}

export async function deleteProject(id: number) {
  await requireUser();
  await db.delete(projects).where(eq(projects.id, id));
  revalidatePath("/", "layout");
  redirect("/proyectos");
}

// ---------- Pagos ----------

const paymentSchema = z.object({
  amount: money("Monto").refine((c) => c > 0, "El monto debe ser mayor a 0"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  method: z.enum(PAYMENT_METHODS),
  status: z.enum(PAYMENT_STATUSES),
  concept: optional,
});

type ParsedPayment =
  | { error: string }
  | {
      values: { amountCents: number; date: string; method: (typeof PAYMENT_METHODS)[number]; status: (typeof PAYMENT_STATUSES)[number]; concept: string | null };
      shares: ShareInput[];
      /** Cotización escrita a mano (centavos de peso por dólar); null = tomar la de Ámbito al cobrar. */
      manualRate: number | null;
    };

type Rate = { usdRateCents: number | null; usdRateAt: Date | null };
const NO_RATE: Rate = { usdRateCents: null, usdRateAt: null };

/** Cotización para un cobro: la escrita a mano o, si no hay, el dólar oficial venta de Ámbito de ahora. */
async function rateForCollection(manualRate: number | null): Promise<Rate> {
  const cents = manualRate ?? (await fetchOfficialSellRate());
  return cents ? { usdRateCents: cents, usdRateAt: new Date() } : NO_RATE;
}

type ShareInput = {
  userId: number;
  amountCents: number;
  currency: (typeof CURRENCIES)[number] | null;
  date: string | null;
  method: (typeof PAYMENT_METHODS)[number] | null;
};

/**
 * Valida el pago y su reparto. Por participante: share_<id> (tildado), shareAmount_<id>,
 * y opcionales shareCurrency_<id>, shareDate_<id>, shareMethod_<id> (vacío = igual que el pago).
 * Solo las partes en la moneda del proyecto se comparan contra el monto del pago.
 */
async function parsePaymentForm(formData: FormData, projectCurrency: (typeof CURRENCIES)[number]): Promise<ParsedPayment> {
  const parsed = paymentSchema.safeParse(fields(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { amount, ...rest } = parsed.data;

  const allowed = await validUserIds([...formData.keys()].filter((k) => k.startsWith("share_")).map((k) => Number(k.slice(6))));
  const shares: ShareInput[] = [];
  for (const userId of allowed) {
    const cents = parseMoneyToCents(String(formData.get(`shareAmount_${userId}`) ?? ""));
    if (cents === null || cents <= 0) return { error: "Revisá los montos del reparto: cada participante tildado necesita un monto mayor a 0" };
    const cur = String(formData.get(`shareCurrency_${userId}`) ?? "");
    const date = String(formData.get(`shareDate_${userId}`) ?? "");
    const method = String(formData.get(`shareMethod_${userId}`) ?? "");
    if (cur && !(CURRENCIES as readonly string[]).includes(cur)) return { error: "Moneda inválida en el reparto" };
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Fecha inválida en el reparto" };
    if (method && !(PAYMENT_METHODS as readonly string[]).includes(method)) return { error: "Medio de pago inválido en el reparto" };
    shares.push({
      userId,
      amountCents: cents,
      // Se guarda null cuando coincide con el pago, así sigue los cambios del pago.
      currency: cur && cur !== projectCurrency ? (cur as ShareInput["currency"]) : null,
      date: date && date !== rest.date ? date : null,
      method: method && method !== rest.method ? (method as ShareInput["method"]) : null,
    });
  }
  const sameCurrency = shares.filter((x) => x.currency === null).reduce((s, x) => s + x.amountCents, 0);
  if (sameCurrency > amount) return { error: "El reparto suma más que el monto del pago" };

  const rateText = String(formData.get("usdRate") ?? "").trim();
  const manualRate = rateText ? parseMoneyToCents(rateText) : null;
  if (rateText && (manualRate === null || manualRate <= 0)) return { error: "La cotización del dólar es inválida" };

  return { values: { ...rest, amountCents: amount }, shares, manualRate };
}

/** Devuelve true si el pago quedó cobrado pero sin cotización (Ámbito no respondió). */
async function insertPayment(projectId: number, createdById: number, p: Exclude<ParsedPayment, { error: string }>) {
  // Se consulta antes de abrir la transacción para no tenerla abierta mientras se espera a Ámbito.
  const rate = p.values.status === "cobrado" ? await rateForCollection(p.manualRate) : NO_RATE;
  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(payments)
      .values({ ...p.values, ...rate, projectId, createdById })
      .returning({ id: payments.id });
    if (p.shares.length) await tx.insert(paymentShares).values(p.shares.map((s) => ({ ...s, paymentId: row.id })));
  });
  return p.values.status === "cobrado" && !rate.usdRateCents;
}

/** Registrar un pago desde la página del proyecto. */
export async function addPayment(projectId: number, _: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const project = await db.select({ currency: projects.currency }).from(projects).where(eq(projects.id, projectId)).get();
  if (!project) return { error: "El proyecto ya no existe" };
  const p = await parsePaymentForm(formData, project.currency);
  if ("error" in p) return { error: p.error };
  const withoutRate = await insertPayment(projectId, me.id, p);
  revalidatePath("/", "layout");
  return { ok: withoutRate ? "Pago registrado, pero no se pudo consultar el dólar de Ámbito. Cargá la cotización desde Editar." : "Pago registrado" };
}

/** Registrar un pago desde la sección Pagos, eligiendo el proyecto. */
export async function addPaymentWithProject(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const projectId = Number(formData.get("projectId"));
  const project = Number.isInteger(projectId) && projectId > 0
    ? await db.select({ id: projects.id, currency: projects.currency }).from(projects).where(eq(projects.id, projectId)).get()
    : undefined;
  if (!project) return { error: "Elegí un proyecto" };
  const p = await parsePaymentForm(formData, project.currency);
  if ("error" in p) return { error: p.error };
  await insertPayment(project.id, me.id, p);
  revalidatePath("/", "layout");
  redirect(`/proyectos/${project.id}`);
}

/** Editar un pago existente (datos y reparto). */
export async function updatePayment(id: number, _: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const existing = await db
    .select({ projectId: payments.projectId, currency: projects.currency, status: payments.status, usdRateCents: payments.usdRateCents, usdRateAt: payments.usdRateAt })
    .from(payments)
    .innerJoin(projects, eq(projects.id, payments.projectId))
    .where(eq(payments.id, id))
    .get();
  if (!existing) return { error: "El pago ya no existe" };
  const p = await parsePaymentForm(formData, existing.currency);
  if ("error" in p) return { error: p.error };
  // Cotización: pendiente → sin cotización; si ya estaba cobrada se conserva (salvo que la cambien a mano);
  // si pasa a cobrada (o estaba cobrada sin cotización) se toma la de ahora.
  let rate: Rate;
  if (p.values.status !== "cobrado") rate = NO_RATE;
  else if (p.manualRate !== null) {
    rate = p.manualRate === existing.usdRateCents ? { usdRateCents: existing.usdRateCents, usdRateAt: existing.usdRateAt } : await rateForCollection(p.manualRate);
  } else if (existing.status === "cobrado" && existing.usdRateCents) rate = { usdRateCents: existing.usdRateCents, usdRateAt: existing.usdRateAt };
  else rate = await rateForCollection(null);
  await db.transaction(async (tx) => {
    await tx.update(payments).set({ ...p.values, ...rate }).where(eq(payments.id, id));
    await tx.delete(paymentShares).where(eq(paymentShares.paymentId, id));
    if (p.shares.length) await tx.insert(paymentShares).values(p.shares.map((s) => ({ ...s, paymentId: id })));
  });
  revalidatePath("/", "layout");
  redirect(`/proyectos/${existing.projectId}`);
}

/**
 * Plan de cuotas: crea N pagos pendientes ("Cuota 1 de N") con su monto y fecha estimada,
 * repartidos en partes iguales entre los participantes elegidos.
 */
export async function createInstallments(projectId: number, _: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const project = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).get();
  if (!project) return { error: "El proyecto ya no existe" };

  const count = Number(formData.get("count"));
  if (!Number.isInteger(count) || count < 1 || count > 36) return { error: "La cantidad de cuotas tiene que ser entre 1 y 36" };

  const rows: { amountCents: number; date: string }[] = [];
  for (let i = 0; i < count; i++) {
    const amountCents = parseMoneyToCents(String(formData.get(`amount_${i}`) ?? ""));
    const date = String(formData.get(`date_${i}`) ?? "");
    if (amountCents === null || amountCents <= 0) return { error: `Revisá el monto de la cuota ${i + 1}` };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: `Revisá la fecha de la cuota ${i + 1}` };
    rows.push({ amountCents, date });
  }

  const splitIds = await validUserIds(formData.getAll("split").map(Number));
  /** Partes iguales en centavos; lo que sobra va a los primeros. */
  const shareOf = (total: number) => {
    const base = Math.floor(total / splitIds.length);
    let rest = total - base * splitIds.length;
    return splitIds.map((userId) => {
      const extra = rest > 0 ? 1 : 0;
      rest -= extra;
      return { userId, amountCents: base + extra };
    });
  };

  await db.transaction(async (tx) => {
    for (const [i, r] of rows.entries()) {
      const [row] = await tx
        .insert(payments)
        .values({
          projectId,
          amountCents: r.amountCents,
          date: r.date,
          method: "transferencia",
          status: "pendiente",
          concept: `Cuota ${i + 1} de ${count}`,
          createdById: me.id,
        })
        .returning({ id: payments.id });
      const shares = splitIds.length ? shareOf(r.amountCents).filter((s) => s.amountCents > 0) : [];
      if (shares.length) await tx.insert(paymentShares).values(shares.map((s) => ({ ...s, paymentId: row.id })));
    }
  });
  revalidatePath("/", "layout");
  return { ok: `Se crearon ${count} ${count === 1 ? "cuota" : "cuotas"}` };
}

/** Cambiar el estado de un proyecto desde el badge (StatusMenu). */
export async function setProjectStatus(id: number, status: string) {
  await requireUser();
  const s = z.enum(PROJECT_STATUSES).parse(status);
  await db.update(projects).set({ status: s }).where(eq(projects.id, id));
  revalidatePath("/", "layout");
}

/** Cambiar el estado de un pago (cobrado / pendiente) desde el badge. */
export async function setPaymentStatus(id: number, status: string) {
  await requireUser();
  const s = z.enum(PAYMENT_STATUSES).parse(status);
  await changePaymentStatus(id, s);
  revalidatePath("/", "layout");
}

export async function markPaymentCollected(id: number) {
  await requireUser();
  await changePaymentStatus(id, "cobrado");
  revalidatePath("/", "layout");
}

/** Cambia el estado y ajusta la cotización: al cobrar se fija el dólar de ese momento; al volver a pendiente se borra. */
async function changePaymentStatus(id: number, status: (typeof PAYMENT_STATUSES)[number]) {
  const prev = await db.select({ status: payments.status, usdRateCents: payments.usdRateCents }).from(payments).where(eq(payments.id, id)).get();
  if (!prev) return;
  if (status === "pendiente") {
    await db.update(payments).set({ status, ...NO_RATE }).where(eq(payments.id, id));
  } else if (prev.status === "cobrado" && prev.usdRateCents) {
    return; // ya estaba cobrado con su cotización: no se toca
  } else {
    await db.update(payments).set({ status, ...(await rateForCollection(null)) }).where(eq(payments.id, id));
  }
}

export async function deletePayment(id: number) {
  await requireUser();
  await db.delete(payments).where(eq(payments.id, id));
  revalidatePath("/", "layout");
}
