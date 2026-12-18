import { z } from "zod";
import { CLIENT_KINDS, LEAD_STAGES } from "@/db";
import { getClient, listClients, listProjects } from "@/lib/queries";
import * as svc from "@/server/services/clients";
import { fail, ok } from "@/server/result";
import { defineTool } from "../define";
import { money } from "../present";

const id = z.number().int().positive().describe("Id del cliente");

export const clientTools = [
  defineTool({
    name: "clients_list",
    title: "Listar clientes y leads",
    description:
      "Clientes y leads con kind (cliente o lead), etapa y origen del lead, cantidad de proyectos y proyectos en curso. Filtros: kind, leadStage y texto (nombre, contacto o email). Los leads perdidos van al final.",
    kind: "read",
    input: {
      search: z.string().optional().describe("Texto a buscar"),
      kind: z.enum(CLIENT_KINDS).optional().describe("Solo clientes o solo leads"),
      leadStage: z.enum(LEAD_STAGES).optional(),
    },
    run: async ({ search, kind, leadStage }) => {
      const q = search?.trim().toLowerCase();
      const rows = await listClients({ kind, leadStage });
      return ok(q ? rows.filter((c) => [c.name, c.contactName, c.email].some((v) => v?.toLowerCase().includes(q))) : rows);
    },
  }),
  defineTool({
    name: "clients_get",
    title: "Ver un cliente o lead",
    description: "Datos completos de un cliente o lead (kind, leadStage, leadSource) y sus proyectos.",
    kind: "read",
    input: { id },
    run: async (a) => {
      const client = await getClient(a.id);
      if (!client) return fail("Ese cliente no existe");
      const projects = await listProjects({ clientId: a.id });
      return ok({ client, projects: projects.map((p) => ({ ...p, budget: money(p.budgetCents, p.currency), paid: money(p.paidCents, p.currency) })) });
    },
  }),
  defineTool({
    name: "clients_save",
    title: "Crear o editar un cliente",
    description:
      "Sin id crea un cliente o lead (name obligatorio; kind por defecto 'cliente'); con id edita solo los campos que mandes. null o '' vacía un campo. Para pasar un lead a cliente mandá kind: 'cliente'. Un lead también pasa a cliente solo cuando uno de sus proyectos queda en curso.",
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
      kind: z.enum(CLIENT_KINDS).optional().describe("cliente (ya contrató) o lead (oportunidad)"),
      leadStage: z.enum(LEAD_STAGES).optional().describe("Etapa del lead"),
      leadSource: z.string().nullish().describe("De dónde vino el lead"),
      brandColor: z.string().nullish().describe("Color del banner de la tarjeta, #rrggbb (normalmente el color principal del logo). null = el color automático"),
      logoFill: z.boolean().optional().describe("true si el logo tiene fondo propio y debe llenar el círculo del avatar; false = sobre blanco con margen"),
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
  defineTool({
    name: "clients_logo_upload",
    title: "Subir el logo de un cliente",
    description:
      "Sube (o reemplaza) el logo / foto de perfil de un cliente o lead, en base64. PNG, JPEG o WebP, hasta 2 MB. color (#rrggbb) es el color del banner: mandá el color principal del logo; si no lo mandás se conserva el actual (en la web se detecta solo).",
    kind: "write",
    input: {
      id,
      contentType: z.enum(["image/png", "image/jpeg", "image/webp"]),
      contentBase64: z.string().describe("Imagen en base64"),
      color: z.string().nullish().describe("#rrggbb del banner"),
      fill: z.boolean().optional().describe("true si el logo tiene fondo propio (esquinas opacas, no blancas) y debe llenar el círculo; por defecto false"),
    },
    run: async (a, ctx) => {
      if (a.contentBase64.length > Math.ceil((svc.MAX_LOGO_BYTES * 4) / 3) + 8) return fail("La imagen pesa más de 2 MB");
      const buf = Buffer.from(a.contentBase64, "base64");
      return svc.uploadClientLogo(ctx.actor, a.id, { data: new Blob([new Uint8Array(buf)], { type: a.contentType }), contentType: a.contentType, color: a.color, fill: a.fill });
    },
  }),
  defineTool({
    name: "clients_logo_delete",
    title: "Quitar el logo de un cliente",
    description: "Borra el logo del cliente del almacenamiento (el color del banner se conserva). Requiere confirm: true.",
    kind: "destructive",
    input: { id },
    impact: async (a) => {
      const c = await getClient(a.id);
      if (!c) return fail("Ese cliente no existe");
      if (!c.logoPathname) return fail("Ese cliente no tiene logo");
      return ok(`el logo de "${c.name}"`);
    },
    run: async (a, ctx) => svc.deleteClientLogo(ctx.actor, a.id),
  }),
];
