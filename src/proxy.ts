import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session-token";

// Chequeo rápido: sin sesión válida → /login. La verificación real se hace en cada página/acción (requireUser).
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const uid = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login" || pathname === "/registro") {
    return uid ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }
  if (!uid) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|ico)$).*)"],
};
