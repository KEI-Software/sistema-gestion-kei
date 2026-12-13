import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, clients } from "@/db";
import { listClients, listProjects } from "@/lib/queries";
import * as svc from "@/server/services/clients";
import { fail, ok } from "@/server/result";
import { defineTool } from "../define";
import { money } from "../present";

const id = z.number().int().positive().describe("Id del cliente");

export const clientTools = [
  defineTool({
    name: "clients_list",
    title: "Listar clientes",
    description: "Clientes con cantidad de proyectos y proyectos en curso. Podés filtrar por texto (nombre, contacto o email).",
    kind: "read",
    input: { search: z.string().optional().describe("Texto a buscar") },
    run: async ({ search }) => {
      const q = search?.trim().toLowerCase();
      const rows = await listClients();
      return ok(q ? rows.filter((c) => [c.name, c.contactName, c.email].some((v) => v?.toLowerCase().includes(q))) : rows);
    },
  }),
  defineTool({
    name: "clients_get",
    title: "Ver un cliente",
    description: "Datos completos de un cliente y sus proyectos.",
    kind: "read",
    input: { id },
    run: async (a) => {
      const client = await db.select().from(clients).where(eq(clients.id, a.id)).get();
      if (!client) return fail("Ese cliente no existe");
      const projects = await listProjects({ clientId: a.id });
      return ok({ client, projects: projects.map((p) => ({ ...p, budget: money(p.budgetCents, p.currency), paid: money(p.paidCents, p.currency) })) });
    },
  }),
  defineTool({
    name: "clients_save",
    title: "Crear o editar un cliente",
    description: "Sin id crea un cliente (name obligatorio); con id edita solo los campos que mandes. null o '' vacía un campo.",
    kind: "write",
    input: {
      id: id.optional().describe("Omitir para crear"),
      name: z.string().optional().describe("Empresa o nombre del cliente"),
      contactName: z.string().nullish(),
      email: z.string().nullish(),
      phone: z.string().nullish(),
      website: z.string().nullish(),
      location: z.string().nullish(),
      notes: z.string().nullish(),
    },
    run: async ({ id: clientId, ...fields }, ctx) => {
      const res = await svc.saveClient(ctx.actor, clientId ?? null, fields);
      return res.ok ? ok(res.data) : res;
    },
  }),
  defineTool({
    name: "clients_delete",
    title: "Borrar un cliente",
    description: "Borra un cliente Y todos sus proyectos, pagos y adjuntos (cascada). Irreversible. Requiere confirm: true.",
    kind: "destructive",
    input: { id },
    impact: async (a) => {
      const i = await svc.clientDeletionImpact(a.id);
      return i ? ok(`el cliente "${i.name}", sus ${i.projects} proyecto(s) y ${i.payments} pago(s)`) : fail("Ese cliente no existe");
    },
    run: async (a, ctx) => svc.deleteClient(ctx.actor, a.id),
  }),
];
