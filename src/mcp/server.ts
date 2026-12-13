import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Actor } from "@/server/result";
import { registerTools } from "./define";
import { allTools } from "./tools";

/** Un servidor MCP por request (stateless), con las tools ya atadas al usuario del token. */
export function createMcpServer(actor: Actor, tokenId: number | null) {
  const server = new McpServer(
    { name: "kei-management-studio", version: "1.0.0" },
    {
      instructions:
        "Sistema interno de KEI Software (clientes, proyectos, pagos, equipo, chat). Empezá con describe_system. Los montos van en unidades; las tools que borran piden confirm: true y conviene confirmarlo con la persona antes.",
    },
  );
  registerTools(server, allTools, { actor, tokenId, toolNames: () => allTools.map((t) => t.name) });
  return server;
}
