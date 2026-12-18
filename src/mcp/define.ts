import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { db, auditLog } from "@/db";
import type { Actor, Result } from "@/server/result";
import { syncMaintenanceChargesSafe } from "@/server/services/maintenance";

/** read = solo consulta · write = crea o modifica · destructive = borra (exige confirm: true). */
export type ToolKind = "read" | "write" | "destructive";

export type ToolContext = { actor: Actor; tokenId: number | null; toolNames: () => string[] };

export type ToolDef = {
  name: string;
  title: string;
  description: string;
  kind: ToolKind;
  input: z.ZodRawShape;
  /** Solo destructivas: describe qué se borraría, se muestra cuando falta `confirm: true`. */
  impact?: (args: never, ctx: ToolContext) => Promise<Result<string>>;
  run: (args: never, ctx: ToolContext) => Promise<Result<unknown>>;
};

type DefineArgs<S extends z.ZodRawShape> = {
  name: string;
  title: string;
  description: string;
  kind: ToolKind;
  input: S;
  impact?: (args: z.infer<z.ZodObject<S>>, ctx: ToolContext) => Promise<Result<string>>;
  run: (args: z.infer<z.ZodObject<S>>, ctx: ToolContext) => Promise<Result<unknown>>;
};

/** Convención de nombres: <dominio>_<verbo> en minúsculas con guion bajo. */
export function defineTool<S extends z.ZodRawShape>(def: DefineArgs<S>): ToolDef {
  if (!/^[a-z]+(_[a-z]+)*$/.test(def.name)) throw new Error(`Nombre de tool inválido: ${def.name}`);
  if (def.kind === "destructive" && !def.impact) throw new Error(`La tool destructiva ${def.name} necesita impact()`);
  return def as unknown as ToolDef;
}

export type ToolResponse = { content: { type: "text"; text: string }[]; isError?: boolean };

const reply = (data: unknown, isError = false): ToolResponse => ({
  content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
  ...(isError ? { isError: true } : {}),
});

const SENSITIVE = /password|contrase|token|secret/i;

/** Argumentos para el log de auditoría: sin secretos y sin contenido de archivos. */
export function redactArgs(args: unknown): unknown {
  if (typeof args === "string") return args.length > 500 ? `${args.slice(0, 500)}… (${args.length} caracteres)` : args;
  if (Array.isArray(args)) return args.map(redactArgs);
  if (args && typeof args === "object") {
    return Object.fromEntries(
      Object.entries(args).map(([k, v]) => [k, SENSITIVE.test(k) ? "[oculto]" : /base64|content$/i.test(k) && typeof v === "string" ? `[${v.length} caracteres]` : redactArgs(v)]),
    );
  }
  return args;
}

async function audit(tool: ToolDef, args: unknown, ctx: ToolContext, ok: boolean, error?: string) {
  try {
    await db.insert(auditLog).values({ userId: ctx.actor.id, tokenId: ctx.tokenId, tool: tool.name, args: JSON.stringify(redactArgs(args)), ok, error: error ?? null });
  } catch (e) {
    console.error("[mcp] no se pudo registrar la auditoría", e);
  }
}

/** Ejecuta una tool: valida `confirm`, captura errores y registra las escrituras. */
export async function runTool(tool: ToolDef, rawArgs: Record<string, unknown>, ctx: ToolContext): Promise<ToolResponse> {
  const { confirm, ...args } = rawArgs;
  try {
    if (tool.kind === "destructive" && confirm !== true) {
      const impact = await tool.impact!(args as never, ctx);
      if (!impact.ok) return reply(impact.error, true);
      return reply(`Falta confirmación. Esto borraría de forma permanente: ${impact.data}. Si es lo que querés, volvé a llamar a ${tool.name} con los mismos argumentos y confirm: true.`, true);
    }
    await syncMaintenanceChargesSafe(); // los cobros mensuales del mes, antes de leer o escribir
    const res = await tool.run(args as never, ctx);
    if (tool.kind !== "read") await audit(tool, args, ctx, res.ok, res.ok ? undefined : res.error);
    return res.ok ? reply(res.data ?? { ok: true }) : reply(res.error, true);
  } catch (e) {
    console.error(`[mcp] error en ${tool.name}`, e);
    if (tool.kind !== "read") await audit(tool, args, ctx, false, "error interno");
    return reply("Error interno al ejecutar la tool. Probá de nuevo; si sigue fallando avisale al equipo.", true);
  }
}

export function registerTools(server: McpServer, tools: ToolDef[], ctx: ToolContext) {
  for (const tool of tools) {
    const shape = tool.kind === "destructive" ? { ...tool.input, confirm: z.boolean().optional().describe("true para confirmar el borrado") } : tool.input;
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: shape,
        annotations: {
          readOnlyHint: tool.kind === "read",
          destructiveHint: tool.kind === "destructive",
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      (async (args: Record<string, unknown>) => runTool(tool, args, ctx)) as never,
    );
  }
}
