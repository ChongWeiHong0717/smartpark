import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: no cookie means not logged in, so skip rendering and go to /login.
// The real checks (session in the database, role) happen in every page and action via lib/auth/dal.
const SESSION_COOKIE = "sp_session";

export function proxy(request: NextRequest) {
  if (!request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.nextUrl));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/customer/:path*", "/security/:path*", "/admin/:path*", "/carparks/:path*", "/notifications"],
};
