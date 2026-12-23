import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  RADAR_OTP_COOKIE,
  RADAR_SESSION_COOKIE,
  createRadarSessionToken,
  generateRadarOtpChallenge,
  getRadarAuthCapabilities,
  isRadarAuthenticated,
  verifyRadarOtpCode,
  verifyRadarPasscode,
} from "@/lib/radar-auth";
import { enforcePublicRateLimit, getRestrictedCorsHeaders } from "@/lib/security-guard";

export const dynamic = "force-dynamic";

const AuthActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request_code") }),
  z.object({ action: z.literal("verify_code"), code: z.string().trim().min(6).max(12) }),
  z.object({ action: z.literal("verify_passcode"), passcode: z.string().trim().min(4).max(128) }),
  z.object({ action: z.literal("logout") }),
]);

export async function GET(req: NextRequest) {
  const headers = getRestrictedCorsHeaders(req, { "Cache-Control": "no-store" });
  return NextResponse.json(
    {
      authenticated: isRadarAuthenticated(req),
      ...getRadarAuthCapabilities(),
    },
    { status: 200, headers },
  );
}

export async function POST(req: NextRequest) {
  const headers = getRestrictedCorsHeaders(req, { "Cache-Control": "no-store" });
  const isProd = process.env.NODE_ENV === "production";

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400, headers });
  }

  const parsed = AuthActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid sign-in request." }, { status: 400, headers });
  }

  const body = parsed.data;

  if (body.action === "logout") {
    const res = NextResponse.json({ ok: true, authenticated: false }, { status: 200, headers });
    res.cookies.set(RADAR_SESSION_COOKIE, "", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    res.cookies.set(RADAR_OTP_COOKIE, "", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return res;
  }

  // Strict rate limit on all sign-in attempts (6 attempts per 15 min per IP)
  const rl = await enforcePublicRateLimit(req, "radar_auth", 6, 15 * 60_000, undefined, headers);
  if (!rl.ok) return rl.response;

  if (body.action === "request_code") {
    const resendKey = process.env.RESEND_API_KEY?.trim() || "";
    const founderEmail = process.env.FOUNDER_ALERT_EMAIL?.trim() || "";
    const fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() || "Sales Autonomy <hello@salesautonomy.com>";

    if (!resendKey || resendKey.startsWith("re_mock") || !founderEmail) {
      return NextResponse.json(
        { ok: false, error: "Email code sign-in is not configured on this server." },
        { status: 503, headers },
      );
    }

    const challenge = generateRadarOtpChallenge();
    if (!challenge) {
      return NextResponse.json(
        { ok: false, error: "Server signing key is unavailable." },
        { status: 503, headers },
      );
    }

    try {
      const mailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(6000),
        body: JSON.stringify({
          from: fromEmail,
          to: [founderEmail],
          subject: `${challenge.code} — Sales Autonomy Traffic Radar code`,
          html: `
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:480px;color:#1e1c1a;line-height:1.55;">
              <p style="font-size:12px;color:#945b3a;font-weight:600;margin:0 0 8px;">FIRST-PARTY TRAFFIC RADAR</p>
              <h2 style="margin:0 0 12px;font-size:20px;">Your 6-digit sign-in code</h2>
              <div style="font-size:32px;font-weight:700;letter-spacing:0.18em;background:#f6f4ef;border:1px solid #d9d3c7;border-radius:12px;padding:16px 20px;text-align:center;margin:16px 0;">
                ${challenge.code}
              </div>
              <p style="font-size:13px;color:#5a564f;margin:0;">This code expires in 10 minutes. Ignore this email if you did not request access.</p>
            </div>
          `,
        }),
      });

      if (!mailRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not deliver the sign-in code. Check Resend sender verification." },
          { status: 502, headers },
        );
      }
    } catch {
      return NextResponse.json(
        { ok: false, error: "Email service timed out. Try again shortly." },
        { status: 502, headers },
      );
    }

    const res = NextResponse.json(
      { ok: true, message: "Code sent to your founder inbox. Expires in 10 minutes." },
      { status: 200, headers },
    );
    res.cookies.set(RADAR_OTP_COOKIE, challenge.cookieToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: challenge.maxAge,
    });
    return res;
  }

  if (body.action === "verify_code") {
    if (!verifyRadarOtpCode(req, body.code)) {
      return NextResponse.json(
        { ok: false, error: "Invalid or expired code. Request a new code and try again." },
        { status: 401, headers },
      );
    }

    const session = createRadarSessionToken();
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "Server signing key is unavailable." },
        { status: 503, headers },
      );
    }

    const res = NextResponse.json({ ok: true, authenticated: true }, { status: 200, headers });
    res.cookies.set(RADAR_SESSION_COOKIE, session.token, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: session.maxAge,
    });
    res.cookies.set(RADAR_OTP_COOKIE, "", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return res;
  }

  // verify_passcode
  if (!verifyRadarPasscode(body.passcode)) {
    return NextResponse.json(
      { ok: false, error: "Invalid passcode." },
      { status: 401, headers },
    );
  }

  const session = createRadarSessionToken();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Server signing key is unavailable." },
      { status: 503, headers },
    );
  }

  const res = NextResponse.json({ ok: true, authenticated: true }, { status: 200, headers });
  res.cookies.set(RADAR_SESSION_COOKIE, session.token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: session.maxAge,
  });
  return res;
}
