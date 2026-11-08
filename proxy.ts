import { NextResponse, type NextRequest } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";
import { updateSession } from "@/lib/supabase/proxy";
import { clientMeta, isProbePath, logSecurityEvent } from "@/lib/security/log";
import { isUnderMaintenance } from "@/lib/maintenance/status";
import { maintenanceHtml, parseReopenAt } from "@/lib/maintenance/page";

const handleI18n = createIntlMiddleware(routing);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Host health check: no session refresh, so a poll never reaches Supabase.
  if (pathname === "/api/health") return NextResponse.next();

  // Supabase out of service (e.g. quota restriction): close the whole site with a notice.
  // 200, not 503: DigitalOcean's edge swaps any 503 for its own blank 504 error page.
  if (await isUnderMaintenance()) {
    return new NextResponse(maintenanceHtml(parseReopenAt(process.env.MAINTENANCE_REOPEN_AT)), {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  if (isProbePath(pathname)) {
    logSecurityEvent("probe path", { path: pathname.slice(0, 200), method: request.method, ...clientMeta(request.headers) });
  }

  // Admin is not localized; /th/admin/... and /en/admin/... are common typos.
  const localizedAdmin = /^\/(?:th|en)(\/admin(?:\/.*)?)$/.exec(pathname);
  if (localizedAdmin) {
    const url = request.nextUrl.clone();
    url.pathname = localizedAdmin[1];
    return NextResponse.redirect(url);
  }

  // Admin (Thai-only), API and auth callback routes are not locale-prefixed.
  const skipI18n =
    pathname.startsWith("/admin") || pathname.startsWith("/api") || pathname.startsWith("/auth/");

  const response = skipI18n ? NextResponse.next({ request }) : handleI18n(request);
  return updateSession(request, response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)"],
};
