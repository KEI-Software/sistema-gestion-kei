import { and, eq, isNull, lt, or } from "drizzle-orm";
import { z } from "zod";
import { db, maintenancePlans, payments, paymentShares, projects, MAINTENANCE_STATUSES, type MaintenancePlan, type MaintenanceStatus } from "@/db";
import { fail, firstError, ok, type Actor, type Result } from "../result";
import { existingUserIds, moneyToCents } from "../inputs";

// ---------- Helpers de meses (YYYY-MM) ----------

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_NAMES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Suma (o resta) meses a un YYYY-MM. */
export function addMonthsYM(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** Meses de `from` a `to`, ambos incluidos (vacío si from > to). */
export function monthRange(from: string, to: string) {
  const out: string[] = [];
  for (let m = from; m <= to; m = addMonthsYM(m, 1)) out.push(m);
  return out;
}

/** "2026-12" → "dic 2026". */
export function monthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** Hoy en Buenos Aires (YYYY-MM-DD): el servidor corre en UTC. */
export const todayAR = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" });

const maxMonth = (a: string | null, b: string) => (a && a > b ? a : b);

// ---------- Lectura ----------

export type MaintenanceView = Omit<MaintenancePlan, "splitUserIds"> & { splitUserIds: number[] };

function parseIds(raw: string): number[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((n) => Number.isInteger(n) && n > 0) : [];
  } catch {
    return [];
  }
}

const view = (p: MaintenancePlan): MaintenanceView => ({ ...p, splitUserIds: parseIds(p.splitUserIds) });

export async function getMaintenance(projectId: number): Promise<MaintenanceView | null> {
  const row = await db.select().from(maintenancePlans).where(eq(maintenancePlans.projectId, projectId)).get();
  return row ? view(row) : null;
}

// ---------- Escritura ----------

const saveSchema = z.object({
  amount: moneyToCents("Monto mensual").refine((c) => c > 0, "El monto mensual debe ser mayor a 0"),
  dayOfMonth: z.coerce
    .number({ error: "El día de cobro tiene que ser un número entre 1 y 28" })
    .int("El día de cobro tiene que ser un número entre 1 y 28")
    .min(1, "El día de cobro tiene que ser entre 1 y 28")
    .max(28, "El día de cobro tiene que ser entre 1 y 28"),
  startMonth: z.string().trim().regex(MONTH_RE, "Mes de inicio inválido (usá YYYY-MM)"),
  splitUserIds: z.array(z.coerce.number().int().positive()).optional(),
});
export type MaintenanceInput = z.input<typeof saveSchema>;

/**
 * Crea o edita el mantenimiento del proyecto. Los cambios de monto, día y reparto valen para los
 * meses que todavía no se generaron; los cobros ya creados no se tocan.
 */
export async function saveMaintenance(actor: Actor, projectId: number, input: unknown, today = todayAR()): Promise<Result<{ id: number; created: boolean }>> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const project = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).get();
  if (!project) return fail("El proyecto ya no existe");
  const p = parsed.data;

  let split: string | undefined;
  if (p.splitUserIds) {
    const wanted = [...new Set(p.splitUserIds)];
    const valid = await existingUserIds(wanted);
    if (valid.length !== wanted.length) return fail("Alguno de los participantes no existe");
    split = JSON.stringify(wanted);
  }

  const existing = await getMaintenance(projectId);
  let id: number;
  if (!existing) {
    const [row] = await db
      .insert(maintenancePlans)
      .values({
        projectId,
        amountCents: p.amount,
        dayOfMonth: p.dayOfMonth,
        startMonth: p.startMonth,
        generatedThrough: addMonthsYM(p.startMonth, -1),
        splitUserIds: split ?? "[]",
        createdById: actor.id,
      })
      .returning({ id: maintenancePlans.id });
    id = row.id;
  } else {
    const generated = existing.generatedThrough !== null && existing.generatedThrough >= existing.startMonth;
    if (p.startMonth !== existing.startMonth && generated) return fail("El inicio no se puede cambiar: ya hay cobros generados");
    await db
      .update(maintenancePlans)
      .set({
        amountCents: p.amount,
        dayOfMonth: p.dayOfMonth,
        startMonth: p.startMonth,
        // Sin meses generados todavía: el punto de partida sigue al inicio.
        ...(generated ? {} : { generatedThrough: addMonthsYM(p.startMonth, -1) }),
        ...(split !== undefined ? { splitUserIds: split } : {}),
      })
      .where(eq(maintenancePlans.id, existing.id));
    id = existing.id;
  }
  await syncMaintenanceCharges(today);
  return ok({ id, created: !existing });
}

/** Pausa o reactiva. Al reactivar se retoma desde el mes actual, sin los meses de la pausa. */
export async function setMaintenanceStatus(_actor: Actor, projectId: number, status: string, today = todayAR()): Promise<Result<{ status: MaintenanceStatus }>> {
  const s = z.enum(MAINTENANCE_STATUSES).safeParse(status);
  if (!s.success) return fail("Estado inválido (activo o pausado)");
  const plan = await getMaintenance(projectId);
  if (!plan) return fail("Este proyecto no tiene mantenimiento");
  if (plan.status === s.data) return ok({ status: s.data });
  if (s.data === "pausado") {
    await db.update(maintenancePlans).set({ status: "pausado" }).where(eq(maintenancePlans.id, plan.id));
  } else {
    const previous = addMonthsYM(today.slice(0, 7), -1);
    await db
      .update(maintenancePlans)
      .set({ status: "activo", generatedThrough: maxMonth(plan.generatedThrough, previous) })
      .where(eq(maintenancePlans.id, plan.id));
    await syncMaintenanceCharges(today);
  }
  return ok({ status: s.data });
}

/** Da de baja el mantenimiento. Los cobros ya generados quedan como pagos del proyecto. */
export async function deleteMaintenance(_actor: Actor, projectId: number): Promise<Result<{ projectId: number }>> {
  const plan = await getMaintenance(projectId);
  if (!plan) return fail("Este proyecto no tiene mantenimiento");
  await db.delete(maintenancePlans).where(eq(maintenancePlans.id, plan.id));
  return ok({ projectId });
}

// ---------- Generación de los cobros mensuales ----------

/** Partes iguales en centavos; lo que sobra va a los primeros. */
function equalShares(total: number, userIds: number[]) {
  const base = Math.floor(total / userIds.length);
  let rest = total - base * userIds.length;
  return userIds.map((userId) => {
    const extra = rest > 0 ? 1 : 0;
    rest -= extra;
    return { userId, amountCents: base + extra };
  });
}

/**
 * Crea, como pagos pendientes, los cobros de mantenimiento que falten hasta el mes actual.
 * Idempotente: se puede llamar en cada request (el índice único evita duplicados).
 */
export async function syncMaintenanceCharges(today = todayAR()): Promise<{ created: number }> {
  const current = today.slice(0, 7);
  const due = await db
    .select()
    .from(maintenancePlans)
    .where(and(eq(maintenancePlans.status, "activo"), or(isNull(maintenancePlans.generatedThrough), lt(maintenancePlans.generatedThrough, current))));
  let created = 0;
  for (const raw of due) {
    const plan = view(raw);
    const from = maxMonth(plan.generatedThrough ? addMonthsYM(plan.generatedThrough, 1) : null, plan.startMonth);
    const months = monthRange(from, current);
    const splitIds = plan.splitUserIds.length ? await existingUserIds(plan.splitUserIds) : [];
    created += await db.transaction(async (tx) => {
      let n = 0;
      for (const month of months) {
        const [row] = await tx
          .insert(payments)
          .values({
            projectId: plan.projectId,
            amountCents: plan.amountCents,
            date: `${month}-${String(plan.dayOfMonth).padStart(2, "0")}`,
            method: "transferencia",
            status: "pendiente",
            concept: `Mantenimiento ${monthLabel(month)}`,
            maintenanceMonth: month,
            createdById: plan.createdById,
          })
          .onConflictDoNothing()
          .returning({ id: payments.id });
        if (!row) continue; // ya existía (otra request lo creó)
        n++;
        if (splitIds.length) {
          const shares = equalShares(plan.amountCents, splitIds).filter((s) => s.amountCents > 0);
          if (shares.length) await tx.insert(paymentShares).values(shares.map((s) => ({ ...s, paymentId: row.id })));
        }
      }
      await tx.update(maintenancePlans).set({ generatedThrough: current }).where(eq(maintenancePlans.id, plan.id));
      return n;
    });
  }
  return { created };
}

/** Versión para páginas y tools: nunca rompe la request si algo falla. */
export async function syncMaintenanceChargesSafe() {
  try {
    return await syncMaintenanceCharges();
  } catch (e) {
    console.error("[mantenimiento] no se pudieron generar los cobros del mes", e);
    return { created: 0 };
  }
}
