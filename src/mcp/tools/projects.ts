import { z } from "zod";
import { CURRENCIES, PROJECT_STATUSES } from "@/db/schema";
import { getProject, getSharesByPayment, listPayments, listProjectFiles, listProjectMembers, listProjects } from "@/lib/queries";
import * as svc from "@/server/services/projects";
import { fail, ok } from "@/server/result";
import { defineTool } from "../define";
import { money, paymentOut } from "../present";
import { getMaintenance } from "@/server/services/maintenance";
import { maintenanceOut } from "./maintenance";

const id = z.number().int().positive().describe("Id del proyecto");
const amount = z.union([z.string(), z.number()]);

export const projectTools = [
  defineTool({
    name: "projects_list",
    title: "Listar proyectos",
    description: "Proyectos con cliente, responsable, presupuesto, cobrado y pendiente. Filtros opcionales por estado y cliente.",
    kind: "read",
    input: { status: z.enum(PROJECT_STATUSES).optional(), clientId: z.number().int().positive().optional() },
    run: async (a) => {
      const rows = await listProjects(a);
      return ok(rows.map((p) => ({ ...p, budget: money(p.budgetCents, p.currency), paid: money(p.paidCents, p.currency), pending: money(p.pendingCents, p.currency) })));
    },
  }),
  defineTool({
    name: "projects_get",
    title: "Ver un proyecto",
    description: "Proyecto completo: datos, participantes, pagos (con reparto) y adjuntos.",
    kind: "read",
    input: { id },
    run: async (a) => {
      const row = await getProject(a.id);
      if (!row) return fail("Ese proyecto no existe");
      const cur = row.project.currency;
      const [members, pays, files] = await Promise.all([listProjectMembers(a.id), listPayments({ projectId: a.id }), listProjectFiles(a.id)]);
      const shares = await getSharesByPayment(pays.map((p) => p.id));
      return ok({
        project: { ...row.project, budget: money(row.project.budgetCents, cur) },
        clientName: row.clientName,
        ownerName: row.ownerName,
        paid: money(row.paidCents, cur),
        pending: money(row.pendingCents, cur),
        // Lo que se descuenta del presupuesto (sin los cobros del mantenimiento mensual).
        developmentPaid: money(row.devPaidCents, cur),
        balance: money(Math.max(row.project.budgetCents - row.devPaidCents, 0), cur),
        maintenance: maintenanceOut(await getMaintenance(a.id), cur),
        members,
        payments: pays.map((p) => ({ ...paymentOut(p), shares: (shares.get(p.id) ?? []).map((s) => ({ ...s, amount: money(s.amountCents, s.currency ?? cur) })) })),
        files,
      });
    },
  }),
  defineTool({
    name: "projects_save",
    title: "Crear o editar un proyecto",
    description:
      "Sin id crea un proyecto: hace falta clientId (cliente existente) o newClient (se crea junto con el proyecto). Con id edita solo los campos que mandes. memberIds reemplaza la lista de participantes completa; si no lo mandás no se toca.",
    kind: "write",
    input: {
      id: id.optional().describe("Omitir para crear"),
      clientId: z.number().int().positive().optional(),
      newClient: z.object({ name: z.string(), contactName: z.string().nullish(), email: z.string().nullish(), phone: z.string().nullish() }).optional(),
      name: z.string().optional(),
      description: z.string().nullish(),
      status: z.enum(PROJECT_STATUSES).optional(),
      currency: z.enum(CURRENCIES).optional(),
      budget: amount.optional().describe("Presupuesto en unidades de la moneda del proyecto"),
      startDate: z.string().nullish().describe("YYYY-MM-DD"),
      dueDate: z.string().nullish().describe("YYYY-MM-DD"),
      ownerId: z.number().int().positive().nullish().describe("Id del responsable (ver team_list)"),
      memberIds: z.array(z.number().int().positive()).optional().describe("Ids de los participantes"),
    },
    run: async ({ id: projectId, ...fields }, ctx) => svc.saveProject(ctx.actor, projectId ?? null, fields),
  }),
  defineTool({
    name: "projects_set_status",
    title: "Cambiar estado de un proyecto",
    description: `Estados: ${PROJECT_STATUSES.join(", ")}.`,
    kind: "write",
    input: { id, status: z.enum(PROJECT_STATUSES) },
    run: async (a, ctx) => svc.setProjectStatus(ctx.actor, a.id, a.status),
  }),
  defineTool({
    name: "projects_delete",
    title: "Borrar un proyecto",
    description: "Borra el proyecto y todos sus pagos y adjuntos. Irreversible. Requiere confirm: true.",
    kind: "destructive",
    input: { id },
    impact: async (a) => {
      const i = await svc.projectDeletionImpact(a.id);
      return i ? ok(`el proyecto "${i.name}", sus ${i.payments} pago(s) y ${i.files} adjunto(s)`) : fail("Ese proyecto no existe");
    },
    run: async (a, ctx) => svc.deleteProject(ctx.actor, a.id),
  }),
];
