import { readFileSync } from "node:fs";
import { join } from "node:path";
import { is } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "@/db/schema";
import { allTools } from "./tools";
import { ACTION_COVERAGE, FORBIDDEN_TOOL_NAME, TABLE_COVERAGE } from "./coverage";

const ACTION_FILES = ["src/lib/actions.ts", "src/lib/file-actions.ts"];

/** Funciones async exportadas de los archivos de server actions. */
export function listActions(root = process.cwd()) {
  return ACTION_FILES.flatMap((f) => [...readFileSync(join(root, f), "utf8").matchAll(/^export async function (\w+)/gm)].map((m) => m[1]));
}

export function listTables() {
  return (Object.values(schema) as unknown[]).filter((v): v is SQLiteTable => is(v, SQLiteTable)).map((t) => getTableConfig(t).name);
}

/** Devuelve la lista de problemas de cobertura (vacía = todo bien). */
export function checkCoverage(root = process.cwd()): string[] {
  const problems: string[] = [];
  const tools = new Set(allTools.map((t) => t.name));
  const need = (where: string, name: string) => {
    if (!tools.has(name)) problems.push(`${where}: la tool "${name}" no existe en el registro (src/mcp/tools/index.ts)`);
  };

  const actions = listActions(root);
  for (const a of actions) {
    const c = ACTION_COVERAGE[a];
    if (!c) problems.push(`Acción "${a}": sin tool MCP ni exclusión. Creá la tool o agregala a ACTION_COVERAGE como { excluded: "motivo" }`);
    else if (typeof c === "string") need(`Acción "${a}"`, c);
  }
  for (const a of Object.keys(ACTION_COVERAGE)) if (!actions.includes(a)) problems.push(`ACTION_COVERAGE tiene "${a}" pero esa acción ya no existe`);

  const tables = listTables();
  for (const t of tables) {
    const c = TABLE_COVERAGE[t];
    if (!c) problems.push(`Tabla "${t}": sin tools MCP ni exclusión. Agregala a TABLE_COVERAGE`);
    else if (Array.isArray(c)) c.forEach((n) => need(`Tabla "${t}"`, n));
  }
  for (const t of Object.keys(TABLE_COVERAGE)) if (!tables.includes(t)) problems.push(`TABLE_COVERAGE tiene "${t}" pero esa tabla ya no existe`);

  for (const name of tools) if (FORBIDDEN_TOOL_NAME.test(name)) problems.push(`La tool "${name}" toca credenciales o perfiles del equipo: no está permitido por MCP`);
  const dupes = allTools.map((t) => t.name).filter((n, i, a) => a.indexOf(n) !== i);
  for (const d of new Set(dupes)) problems.push(`Tool duplicada: ${d}`);
  return problems;
}
