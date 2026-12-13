import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session-token";

// Chequeo rápido: sin sesión válida → /login. La verificación real se hace en cada página/acción (requireUser).
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const uid = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login" || pathname === "/registro") {
    // Sesión de un usuario que ya no existe: se borra la cookie y se muestra el login.
    if (request.nextUrl.searchParams.has("expirada")) {
      const res = NextResponse.next();
      res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    return uid ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }
  if (!uid) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|mcp(?:/|$)|.*\.(?:svg|png|jpg|ico)$).*)"],
};
