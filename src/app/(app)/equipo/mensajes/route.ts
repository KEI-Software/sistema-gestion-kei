import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listMessages } from "@/lib/queries";

/** Mensajes nuevos del canal del equipo (para el refresco automático del chat). */
export async function GET(request: NextRequest) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const after = Number(request.nextUrl.searchParams.get("after"));
  const messages = await listMessages({ afterId: Number.isInteger(after) && after > 0 ? after : undefined });
  return NextResponse.json({ messages }, { headers: { "Cache-Control": "no-store" } });
}
