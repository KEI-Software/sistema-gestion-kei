import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, projects, MAINTENANCE_STATUSES } from "@/db";
import * as svc from "@/server/services/maintenance";
import { fail, ok } from "@/server/result";
import { formatMoney } from "@/lib/format";
import { defineTool } from "../define";
import { money } from "../present";

const projectId = z.number().int().positive().describe("Id del proyecto");

async function withCurrency(id: number) {
  return db.select({ name: projects.name, currency: projects.currency }).from(projects).where(eq(projects.id, id)).get();
}

/** Plan para mostrar: monto legible y meses en texto. */
export function maintenanceOut(plan: svc.MaintenanceView | null, currency: string) {
  if (!plan) return null;
  return {
    ...plan,
    amount: money(plan.amountCents, currency),
    startLabel: svc.monthLabel(plan.startMonth),
    generatedThroughLabel: plan.generatedThrough && plan.generatedThrough >= plan.startMonth ? svc.monthLabel(plan.generatedThrough) : null,
  };
}

export const maintenanceTools = [
  defineTool({
    name: "maintenance_get",
    title: "Ver el mantenimiento mensual",
    description:
      "Mantenimiento mensual (abono fijo por mes) de un proyecto: monto, día de cobro, desde qué mes, estado y reparto (maintenance: null si no tiene). Cada mes genera solo un pago pendiente 'Mantenimiento <mes> <año>' (con maintenanceMonth) que se cobra con payments_set_status.",
    kind: "read",
    input: { projectId },
    run: async (a) => {
      const p = await withCurrency(a.projectId);
      if (!p) return fail("Ese proyecto no existe");
      return ok({ projectId: a.projectId, projectName: p.name, maintenance: maintenanceOut(await svc.getMaintenance(a.projectId), p.currency) });
    },
  }),
  defineTool({
    name: "maintenance_save",
    title: "Crear o editar el mantenimiento mensual",
    description:
      "Crea o edita el abono mensual de un proyecto (uno por proyecto, en la moneda del proyecto). Al crearlo se generan como pendientes los meses desde startMonth hasta el actual. Los cambios de monto, día o reparto valen para los meses que todavía no se generaron; startMonth solo se puede cambiar si no hay cobros generados. No cuenta para el saldo del presupuesto.",
    kind: "write",
    input: {
      projectId,
      amount: z.union([z.string(), z.number()]).describe("Monto por mes, en unidades"),
      dayOfMonth: z.number().int().min(1).max(28).describe("Día de cobro (1 a 28)"),
      startMonth: z.string().describe("YYYY-MM del primer mes que se cobra"),
      splitUserIds: z.array(z.number().int().positive()).optional().describe("Reparte cada mes en partes iguales entre estos participantes (ver team_list). Ausente = no se toca"),
    },
    run: async ({ projectId: id, ...input }, ctx) => svc.saveMaintenance(ctx.actor, id, input),
  }),
  defineTool({
    name: "maintenance_set_status",
    title: "Pausar o reactivar el mantenimiento",
    description: "pausado = deja de generar cobros nuevos (los ya creados quedan). activo = se retoma desde el mes actual, sin generar los meses de la pausa.",
    kind: "write",
    input: { projectId, status: z.enum(MAINTENANCE_STATUSES) },
    run: async (a, ctx) => svc.setMaintenanceStatus(ctx.actor, a.projectId, a.status),
  }),
  defineTool({
    name: "maintenance_delete",
    title: "Dar de baja el mantenimiento",
    description: "Borra el plan de mantenimiento del proyecto. Los cobros ya generados quedan como pagos. Requiere confirm: true.",
    kind: "destructive",
    input: { projectId },
    impact: async (a) => {
      const p = await withCurrency(a.projectId);
      const plan = p ? await svc.getMaintenance(a.projectId) : null;
      if (!p || !plan) return fail("Ese proyecto no tiene mantenimiento");
      return ok(`el mantenimiento de ${formatMoney(plan.amountCents, p.currency)} por mes del proyecto "${p.name}" (los cobros ya generados quedan)`);
    },
    run: async (a, ctx) => svc.deleteMaintenance(ctx.actor, a.projectId),
  }),
];
