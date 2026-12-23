import { NextRequest, NextResponse } from "next/server";

/**
 * Generates a unique cryptographic nonce per HTTP request and enforces a strict
 * Content-Security-Policy (`'nonce-...' 'strict-dynamic'`) without `'unsafe-inline'`
 * in `script-src`. Next.js 16 automatically reads this CSP header during dynamic
 * SSR and stamps `nonce={nonce}` onto all framework and hydration `<script>` tags.
 */
function resolveSupabaseConnectOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "https:") return parsed.origin;
    } catch {
      // fall through
    }
  }
  return "https://etgzrzpubauiciufjqan.supabase.co";
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const supabaseOrigin = resolveSupabaseConnectOrigin();

  const cspHeader = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://connect.facebook.net${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' blob: data: https://www.facebook.com https:",
    "font-src 'self' https://fonts.gstatic.com data:",
    `connect-src 'self' ${supabaseOrigin} https://challenges.cloudflare.com https://www.facebook.com`,
    "frame-src 'self' https://challenges.cloudflare.com https://www.loom.com https://cal.com https://app.cal.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set("Content-Security-Policy", cspHeader);

  return response;
}

export const config = {
  matcher: [
    {
      source:
        "/((?!api|_next/static|_next/image|favicon.ico|icon.svg|\\.well-known|robots.txt|sitemap.xml|llms.txt|openapi.json|opengraph-image).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
