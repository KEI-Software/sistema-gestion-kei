import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticate } from "@/mcp/auth";
import { createMcpServer } from "@/mcp/server";

// Servidor MCP (Streamable HTTP, sin sesión): una instancia nueva por request, atada al usuario del token.
// Autentica con "Authorization: Bearer kei_…" (tokens de "Mi cuenta"); no usa la cookie de la web.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const noStore = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  const auth = await authenticate(req);
  if (!auth.ok) {
    return Response.json(
      { error: auth.status === 429 ? "too_many_attempts" : "unauthorized" },
      { status: auth.status, headers: { ...noStore, ...(auth.status === 401 ? { "WWW-Authenticate": 'Bearer realm="kei-mcp"' } : {}) } },
    );
  }
  const server = createMcpServer(auth.actor, auth.tokenId);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // La respuesta ya está resuelta (modo JSON): se libera el servidor de este request.
    void server.close().catch(() => {});
  }
}

const notAllowed = () =>
  Response.json({ jsonrpc: "2.0", error: { code: -32000, message: "Método no permitido: este servidor MCP es stateless, usá POST." }, id: null }, { status: 405, headers: { Allow: "POST", ...noStore } });

export const GET = notAllowed;
export const DELETE = notAllowed;
