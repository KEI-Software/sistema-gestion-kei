import { z } from "zod";
import { listMessages, listTeam } from "@/lib/queries";
import * as svc from "@/server/services/chat";
import { ok } from "@/server/result";
import { defineTool } from "../define";

export const chatTools = [
  defineTool({
    name: "chat_list",
    title: "Leer el chat del equipo",
    description: "Últimos mensajes del canal del equipo (más viejos primero). afterId trae solo los posteriores a ese mensaje.",
    kind: "read",
    input: { limit: z.number().int().min(1).max(200).optional(), afterId: z.number().int().positive().optional() },
    run: async (a) => {
      const [messages, team] = await Promise.all([listMessages({ limit: a.limit ?? 50, afterId: a.afterId }), listTeam()]);
      const names = new Map(team.map((u) => [u.id, u.name]));
      return ok(messages.map((m) => ({ ...m, author: names.get(m.authorId) ?? "?", createdAt: new Date(m.createdAt).toISOString() })));
    },
  }),
  defineTool({
    name: "chat_post",
    title: "Escribir en el chat del equipo",
    description: "Publica un mensaje en el canal del equipo con tu nombre (máx. 2000 caracteres).",
    kind: "write",
    input: { body: z.string() },
    run: async (a, ctx) => svc.postMessage(ctx.actor, a.body),
  }),
  defineTool({
    name: "chat_delete_own",
    title: "Borrar un mensaje propio",
    description: "Borra un mensaje tuyo del chat. Requiere confirm: true.",
    kind: "destructive",
    input: { id: z.number().int().positive() },
    impact: async (a) => ok(`tu mensaje #${a.id} del chat del equipo`),
    run: async (a, ctx) => svc.deleteOwnMessage(ctx.actor, a.id),
  }),
];
