import { z } from "zod";
import { CURRENCIES, PAYMENT_METHODS, PAYMENT_STATUSES } from "@/db/schema";
import { db, payments, projects } from "@/db";
import { eq } from "drizzle-orm";
import { getParticipantTotals, getPaymentForEdit, listPayments } from "@/lib/queries";
import * as svc from "@/server/services/payments";
import { fail, ok } from "@/server/result";
import { formatMoney, parseMoneyToCents } from "@/lib/format";
import { defineTool } from "../define";
import { money, paymentOut } from "../present";

const id = z.number().int().positive().describe("Id del pago");
const amount = z.union([z.string(), z.number()]);
const share = z.object({
  userId: z.number().int().positive().describe("Id del participante (ver team_list)"),
  amount,
  currency: z.enum(CURRENCIES).nullish().describe("Si se le pagó en otra moneda que el proyecto"),
  date: z.string().nullish(),
  method: z.enum(PAYMENT_METHODS).nullish(),
});
const sharesDoc = "shares: reparto entre participantes; las partes en la moneda del proyecto no pueden sumar más que el monto.";

export const paymentTools = [
  defineTool({
    name: "payments_list",
    title: "Listar pagos",
    description: "Pagos (cobrados y pendientes) con proyecto, cliente y cotización del dólar. Filtros opcionales.",
    kind: "read",
    input: { projectId: z.number().int().positive().optional(), status: z.enum(PAYMENT_STATUSES).optional(), currency: z.enum(CURRENCIES).optional() },
    run: async (a) => ok((await listPayments(a)).map(paymentOut)),
  }),
  defineTool({
    name: "payments_get",
    title: "Ver un pago",
    description: "Un pago con su reparto entre participantes.",
    kind: "read",
    input: { id },
    run: async (a) => {
      const row = await getPaymentForEdit(a.id);
      if (!row) return fail("Ese pago no existe");
      return ok({
        ...row.payment,
        amount: money(row.payment.amountCents, row.currency),
        projectName: row.projectName,
        clientName: row.clientName,
        currency: row.currency,
        shares: row.shares.map((s) => ({ ...s, amount: money(s.amountCents, s.currency ?? row.currency) })),
      });
    },
  }),
  defineTool({
    name: "payments_add",
    title: "Registrar un pago",
    description: `Registra un pago cobrado o pendiente en un proyecto. Si queda 'cobrado' se guarda el dólar oficial de Ámbito (o usdRate si lo mandás). ${sharesDoc}`,
    kind: "write",
    input: {
      projectId: z.number().int().positive(),
      amount,
      date: z.string().describe("YYYY-MM-DD: fecha de cobro o de vencimiento"),
      method: z.enum(PAYMENT_METHODS).optional().describe("Por defecto transferencia"),
      status: z.enum(PAYMENT_STATUSES).optional().describe("Por defecto cobrado"),
      concept: z.string().nullish(),
      shares: z.array(share).optional(),
      usdRate: amount.nullish().describe("Cotización manual (pesos por dólar)"),
    },
    run: async ({ projectId, ...input }, ctx) => svc.addPayment(ctx.actor, projectId, input),
  }),
  defineTool({
    name: "payments_update",
    title: "Editar un pago",
    description: `Edita solo los campos que mandes. shares reemplaza el reparto completo (si no lo mandás se conserva). ${sharesDoc}`,
    kind: "write",
    input: {
      id,
      amount: amount.optional(),
      date: z.string().optional(),
      method: z.enum(PAYMENT_METHODS).optional(),
      status: z.enum(PAYMENT_STATUSES).optional(),
      concept: z.string().nullish(),
      shares: z.array(share).optional(),
      usdRate: amount.nullish().describe("Cotización manual (pesos por dólar), solo para pagos cobrados"),
    },
    run: async ({ id: paymentId, ...input }, ctx) => svc.updatePayment(ctx.actor, paymentId, input),
  }),
  defineTool({
    name: "payments_set_status",
    title: "Marcar pago cobrado o pendiente",
    description: "Al pasar a cobrado se fija el dólar de ese momento; al volver a pendiente se borra la cotización.",
    kind: "write",
    input: { id, status: z.enum(PAYMENT_STATUSES) },
    run: async (a, ctx) => svc.setPaymentStatus(ctx.actor, a.id, a.status),
  }),
  defineTool({
    name: "payments_create_installments",
    title: "Crear plan de cuotas",
    description:
      "Crea pagos pendientes 'Cuota i de N'. Dos formas: (a) installments explícitas [{amount, date}], o (b) count + total + firstDate (+ everyMonths) para cuotas iguales una por mes. splitUserIds reparte cada cuota en partes iguales entre esos participantes.",
    kind: "write",
    input: {
      projectId: z.number().int().positive(),
      installments: z.array(z.object({ amount, date: z.string() })).optional(),
      count: z.number().int().min(1).max(36).optional(),
      total: amount.optional(),
      firstDate: z.string().optional().describe("YYYY-MM-DD de la primera cuota"),
      everyMonths: z.number().int().min(1).max(12).optional().describe("Meses entre cuotas (por defecto 1)"),
      splitUserIds: z.array(z.number().int().positive()).optional(),
    },
    run: async (a, ctx) => {
      let installments = a.installments;
      if (!installments) {
        if (!a.count || a.total === undefined || !a.firstDate) return fail("Mandá installments, o count + total + firstDate");
        const cents = typeof a.total === "number" ? Math.round(a.total * 100) : parseMoneyToCents(a.total);
        if (!cents || cents <= 0) return fail("El total es inválido");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(a.firstDate)) return fail("firstDate inválida (usá YYYY-MM-DD)");
        installments = svc.planInstallments(cents, a.count, a.firstDate, a.everyMonths ?? 1);
      }
      return svc.createInstallments(ctx.actor, a.projectId, { installments, splitUserIds: a.splitUserIds });
    },
  }),
  defineTool({
    name: "payments_totals_by_participant",
    title: "Totales por participante",
    description: "Cuánto cobró y cuánto tiene pendiente cada participante, por moneda. Filtros opcionales.",
    kind: "read",
    input: { projectId: z.number().int().positive().optional(), currency: z.enum(CURRENCIES).optional(), status: z.enum(PAYMENT_STATUSES).optional() },
    run: async (a) => {
      const rows = await getParticipantTotals(a);
      return ok(rows.map((r) => ({ ...r, collected: money(r.cobrado, r.currency), pending: money(r.pendiente, r.currency) })));
    },
  }),
  defineTool({
    name: "payments_delete",
    title: "Borrar un pago",
    description: "Borra el pago y su reparto. Irreversible. Requiere confirm: true.",
    kind: "destructive",
    input: { id },
    impact: async (a) => {
      const p = await db
        .select({ amountCents: payments.amountCents, concept: payments.concept, date: payments.date, project: projects.name, currency: projects.currency })
        .from(payments)
        .innerJoin(projects, eq(projects.id, payments.projectId))
        .where(eq(payments.id, a.id))
        .get();
      return p ? ok(`el pago de ${formatMoney(p.amountCents, p.currency)} del ${p.date}${p.concept ? ` ("${p.concept}")` : ""} del proyecto "${p.project}"`) : fail("Ese pago no existe");
    },
    run: async (a, ctx) => svc.deletePayment(ctx.actor, a.id),
  }),
];
