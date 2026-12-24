import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/constants";

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) {
    const origin = req.headers.get("origin");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && origin) {
      const proto =
        req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ||
        req.nextUrl.protocol.slice(0, -1);
      const host = req.headers.get("host");
      if (origin !== proto + "://" + host) {
        return NextResponse.json(
          { error: "请从本站提交请求" },
          { status: 403 },
        );
      }
    }
    return NextResponse.next();
  }

  // Only a quick redirect. The admin layout and each handler check the DB.
  if (pathname === "/admin/login" || !req.cookies.get(COOKIE_NAME)?.value) {
    const url = new URL("/login", req.url);
    url.searchParams.set(
      "from",
      pathname === "/admin/login" ? "/admin" : pathname + req.nextUrl.search,
    );
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/api/:path*"] };
