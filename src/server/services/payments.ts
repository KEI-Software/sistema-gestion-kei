import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, payments, paymentShares, projects, CURRENCIES, PAYMENT_METHODS, PAYMENT_STATUSES, type PaymentStatus } from "@/db";
import { parseMoneyToCents } from "@/lib/format";
import { fetchOfficialSellRate } from "@/lib/dollar";
import { fail, firstError, ok, type Actor, type Result } from "../result";
import { dateField, existingUserIds, moneyToCents, requiredDate, text } from "../inputs";

type Currency = (typeof CURRENCIES)[number];
type Method = (typeof PAYMENT_METHODS)[number];

const shareSchema = z.object({
  userId: z.number().int().positive(),
  amount: moneyToCents("Reparto").refine((c) => c > 0, "Cada participante del reparto necesita un monto mayor a 0"),
  currency: z.enum(CURRENCIES).nullish(),
  date: dateField,
  method: z.enum(PAYMENT_METHODS).nullish(),
});

const shape = {
  amount: moneyToCents("Monto").refine((c) => c > 0, "El monto debe ser mayor a 0"),
  date: requiredDate,
  method: z.enum(PAYMENT_METHODS, { error: `Medio de pago inválido (${PAYMENT_METHODS.join(", ")})` }),
  status: z.enum(PAYMENT_STATUSES, { error: "Estado inválido (cobrado o pendiente)" }),
  concept: text,
  /** Reparto entre participantes; ausente = no se toca. */
  shares: z.array(shareSchema).optional(),
  /** Cotización manual (pesos por dólar). Ausente o vacía = la de Ámbito al cobrar. */
  usdRate: z.union([z.string(), z.number(), z.null()]).optional(),
};
const createSchema = z.object({ ...shape, method: shape.method.default("transferencia"), status: shape.status.default("cobrado") });
const patchSchema = z.object(shape).partial();

export type PaymentInput = z.input<typeof createSchema>;

type Rate = { usdRateCents: number | null; usdRateAt: Date | null };
const NO_RATE: Rate = { usdRateCents: null, usdRateAt: null };

/** Cotización para un cobro: la escrita a mano o, si no hay, el dólar oficial venta de Ámbito de ahora. */
async function rateForCollection(manualRate: number | null): Promise<Rate> {
  const cents = manualRate ?? (await fetchOfficialSellRate());
  return cents ? { usdRateCents: cents, usdRateAt: new Date() } : NO_RATE;
}

function parseRate(raw: string | number | null | undefined): Result<number | null> {
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) return ok(null);
  const cents = typeof raw === "number" ? Math.round(raw * 100) : parseMoneyToCents(raw);
  if (cents === null || !Number.isFinite(cents) || cents <= 0) return fail("La cotización del dólar es inválida");
  return ok(cents);
}

type ShareRow = { userId: number; amountCents: number; currency: Currency | null; date: string | null; method: Method | null };

/** Normaliza el reparto (lo que coincide con el pago se guarda como null) y valida que no pase del monto. */
async function normalizeShares(
  shares: z.output<typeof shareSchema>[],
  pay: { amountCents: number; date: string; method: Method },
  projectCurrency: Currency,
): Promise<Result<ShareRow[]>> {
  const ids = shares.map((s) => s.userId);
  if (new Set(ids).size !== ids.length) return fail("Un participante aparece dos veces en el reparto");
  const valid = await existingUserIds(ids);
  if (valid.length !== ids.length) return fail("Alguno de los participantes del reparto no existe");
  const rows: ShareRow[] = shares.map((s) => ({
    userId: s.userId,
    amountCents: s.amount,
    currency: s.currency && s.currency !== projectCurrency ? s.currency : null,
    date: s.date && s.date !== pay.date ? s.date : null,
    method: s.method && s.method !== pay.method ? s.method : null,
  }));
  const sameCurrency = rows.filter((r) => r.currency === null).reduce((sum, r) => sum + r.amountCents, 0);
  if (sameCurrency > pay.amountCents) return fail("El reparto suma más que el monto del pago");
  return ok(rows);
}

/** Registra un pago (cobrado o pendiente) en un proyecto. `withoutRate` = quedó cobrado pero Ámbito no respondió. */
export async function addPayment(actor: Actor, projectId: number, input: unknown): Promise<Result<{ id: number; withoutRate: boolean }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const project = await db.select({ currency: projects.currency }).from(projects).where(eq(projects.id, projectId)).get();
  if (!project) return fail("El proyecto ya no existe");
  const p = parsed.data;
  const shares = await normalizeShares(p.shares ?? [], { amountCents: p.amount, date: p.date, method: p.method }, project.currency);
  if (!shares.ok) return shares;
  const manual = parseRate(p.usdRate);
  if (!manual.ok) return manual;

  // Se consulta antes de abrir la transacción para no tenerla abierta mientras se espera a Ámbito.
  const rate = p.status === "cobrado" ? await rateForCollection(manual.data) : NO_RATE;
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(payments)
      .values({ projectId, amountCents: p.amount, date: p.date, method: p.method, status: p.status, concept: p.concept ?? null, ...rate, createdById: actor.id })
      .returning({ id: payments.id });
    if (shares.data.length) await tx.insert(paymentShares).values(shares.data.map((s) => ({ ...s, paymentId: row.id })));
    return row.id;
  });
  return ok({ id, withoutRate: p.status === "cobrado" && !rate.usdRateCents });
}

/** Edita un pago: solo cambian los campos presentes. `shares` reemplaza el reparto completo. */
export async function updatePayment(_actor: Actor, id: number, input: unknown): Promise<Result<{ projectId: number }>> {
  const parsed = patchSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const existing = await db
    .select({
      projectId: payments.projectId,
      currency: projects.currency,
      amountCents: payments.amountCents,
      date: payments.date,
      method: payments.method,
      status: payments.status,
      usdRateCents: payments.usdRateCents,
      usdRateAt: payments.usdRateAt,
    })
    .from(payments)
    .innerJoin(projects, eq(projects.id, payments.projectId))
    .where(eq(payments.id, id))
    .get();
  if (!existing) return fail("El pago ya no existe");
  const p = parsed.data;
  const merged = {
    amountCents: p.amount ?? existing.amountCents,
    date: p.date ?? existing.date,
    method: p.method ?? existing.method,
    status: p.status ?? existing.status,
  };

  let shares: ShareRow[] | undefined;
  if (p.shares) {
    const n = await normalizeShares(p.shares, merged, existing.currency);
    if (!n.ok) return n;
    shares = n.data;
  } else if (p.amount !== undefined) {
    // El monto cambió y el reparto se conserva: tiene que seguir entrando en el monto.
    const current = await db.select({ amountCents: paymentShares.amountCents, currency: paymentShares.currency }).from(paymentShares).where(eq(paymentShares.paymentId, id));
    const sum = current.filter((s) => s.currency === null).reduce((t, s) => t + s.amountCents, 0);
    if (sum > merged.amountCents) return fail("El reparto actual suma más que el nuevo monto: mandá también el reparto corregido");
  }

  const manual = parseRate(p.usdRate);
  if (!manual.ok) return manual;
  // Cotización: pendiente → sin cotización; si ya estaba cobrada se conserva (salvo que la cambien a mano);
  // si pasa a cobrada (o estaba cobrada sin cotización) se toma la de ahora.
  let rate: Rate;
  if (merged.status !== "cobrado") rate = NO_RATE;
  else if (manual.data !== null) {
    rate = manual.data === existing.usdRateCents ? { usdRateCents: existing.usdRateCents, usdRateAt: existing.usdRateAt } : await rateForCollection(manual.data);
  } else if (existing.status === "cobrado" && existing.usdRateCents) rate = { usdRateCents: existing.usdRateCents, usdRateAt: existing.usdRateAt };
  else rate = await rateForCollection(null);

  await db.transaction(async (tx) => {
    await tx
      .update(payments)
      .set({ ...merged, concept: p.concept === undefined ? undefined : p.concept, ...rate })
      .where(eq(payments.id, id));
    if (shares) {
      await tx.delete(paymentShares).where(eq(paymentShares.paymentId, id));
      if (shares.length) await tx.insert(paymentShares).values(shares.map((s) => ({ ...s, paymentId: id })));
    }
  });
  return ok({ projectId: existing.projectId });
}

const installmentSchema = z.object({
  installments: z
    .array(z.object({ amount: moneyToCents("Cuota").refine((c) => c > 0, "Cada cuota necesita un monto mayor a 0"), date: requiredDate }))
    .min(1, "Hace falta al menos una cuota")
    .max(36, "La cantidad de cuotas tiene que ser entre 1 y 36"),
  splitUserIds: z.array(z.number().int().positive()).optional(),
});
export type InstallmentsInput = z.input<typeof installmentSchema>;

/** Suma meses a una fecha YYYY-MM-DD (si el día no existe en el mes de destino, usa el último). */
export function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** Arma N cuotas iguales (lo que sobra de centavos va a las primeras) con una fecha por mes. */
export function planInstallments(totalCents: number, count: number, firstDate: string, everyMonths = 1) {
  const base = Math.floor(totalCents / count);
  let rest = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => {
    const extra = rest > 0 ? 1 : 0;
    rest -= extra;
    return { amount: (base + extra) / 100, date: addMonths(firstDate, i * everyMonths) };
  });
}

/**
 * Plan de cuotas: crea N pagos pendientes ("Cuota 1 de N") con su monto y fecha estimada,
 * repartidos en partes iguales entre los participantes elegidos.
 */
export async function createInstallments(actor: Actor, projectId: number, input: unknown): Promise<Result<{ count: number; ids: number[] }>> {
  const parsed = installmentSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const project = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).get();
  if (!project) return fail("El proyecto ya no existe");
  const { installments } = parsed.data;
  const count = installments.length;

  const splitIds = parsed.data.splitUserIds ? await existingUserIds(parsed.data.splitUserIds) : [];
  if (parsed.data.splitUserIds && splitIds.length !== new Set(parsed.data.splitUserIds).size) return fail("Alguno de los participantes no existe");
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

  const ids = await db.transaction(async (tx) => {
    const created: number[] = [];
    for (const [i, r] of installments.entries()) {
      const [row] = await tx
        .insert(payments)
        .values({ projectId, amountCents: r.amount, date: r.date, method: "transferencia", status: "pendiente", concept: `Cuota ${i + 1} de ${count}`, createdById: actor.id })
        .returning({ id: payments.id });
      created.push(row.id);
      const shares = splitIds.length ? shareOf(r.amount).filter((s) => s.amountCents > 0) : [];
      if (shares.length) await tx.insert(paymentShares).values(shares.map((s) => ({ ...s, paymentId: row.id })));
    }
    return created;
  });
  return ok({ count, ids });
}

/** Cambia el estado y ajusta la cotización: al cobrar se fija el dólar de ese momento; al volver a pendiente se borra. */
export async function setPaymentStatus(_actor: Actor, id: number, status: string): Promise<Result<{ status: PaymentStatus; withoutRate: boolean }>> {
  const s = z.enum(PAYMENT_STATUSES).safeParse(status);
  if (!s.success) return fail("Estado inválido (cobrado o pendiente)");
  const prev = await db.select({ status: payments.status, usdRateCents: payments.usdRateCents }).from(payments).where(eq(payments.id, id)).get();
  if (!prev) return fail("El pago ya no existe");
  if (s.data === "pendiente") {
    await db.update(payments).set({ status: s.data, ...NO_RATE }).where(eq(payments.id, id));
    return ok({ status: s.data, withoutRate: false });
  }
  if (prev.status === "cobrado" && prev.usdRateCents) return ok({ status: s.data, withoutRate: false }); // ya estaba cobrado con su cotización
  const rate = await rateForCollection(null);
  await db.update(payments).set({ status: s.data, ...rate }).where(eq(payments.id, id));
  return ok({ status: s.data, withoutRate: !rate.usdRateCents });
}

export async function deletePayment(_actor: Actor, id: number): Promise<Result<{ projectId: number }>> {
  const row = await db.select({ projectId: payments.projectId }).from(payments).where(eq(payments.id, id)).get();
  if (!row) return fail("El pago ya no existe");
  await db.delete(payments).where(eq(payments.id, id));
  return ok({ projectId: row.projectId });
}
