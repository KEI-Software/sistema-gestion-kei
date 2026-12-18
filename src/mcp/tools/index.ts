import type { ToolDef } from "../define";
import { systemTools } from "./system";
import { clientTools } from "./clients";
import { projectTools } from "./projects";
import { paymentTools } from "./payments";
import { teamTools } from "./team";
import { chatTools } from "./chat";
import { fileTools } from "./files";
import { expenseTools } from "./expenses";
import { maintenanceTools } from "./maintenance";

/**
 * Registro central de tools. Para sumar funcionalidad nueva: creá `tools/<dominio>.ts`,
 * agregalo acá y declarala en `../coverage.ts` (`npm run mcp:check` lo verifica).
 */
export const allTools: ToolDef[] = [...systemTools, ...clientTools, ...projectTools, ...paymentTools, ...teamTools, ...chatTools, ...fileTools, ...expenseTools, ...maintenanceTools];
