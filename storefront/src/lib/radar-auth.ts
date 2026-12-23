import crypto from "node:crypto";
import { NextRequest } from "next/server";

export const RADAR_SESSION_COOKIE = "sa_radar_session";
export const RADAR_OTP_COOKIE = "sa_radar_otp";

const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const OTP_TTL_SECONDS = 10 * 60; // 10 minutes

function getBaseSecret(): string | null {
  const key =
    process.env.SA_VAULT_MASTER_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";
  return key.length >= 16 ? key : null;
}

function derivePurposeKey(purpose: "radar_session_v1" | "radar_otp_v1"): Buffer | null {
  const base = getBaseSecret();
  if (!base) return null;
  return crypto.createHmac("sha256", base).update(`salesautonomy:${purpose}`, "utf8").digest();
}

function signPayload(purpose: "radar_session_v1" | "radar_otp_v1", payload: object): string | null {
  const key = derivePurposeKey(purpose);
  if (!key) return null;
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(encoded, "utf8").digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyPayload<T>(
  purpose: "radar_session_v1" | "radar_otp_v1",
  token: string | undefined,
): T | null {
  if (!token || !token.includes(".")) return null;
  const key = derivePurposeKey(purpose);
  if (!key) return null;

  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac("sha256", key).update(encoded, "utf8").digest();
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sig, "base64url");
  } catch {
    return null;
  }

  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function createRadarSessionToken(): { token: string; maxAge: number } | null {
  const exp = Date.now() + SESSION_TTL_SECONDS * 1000;
  const token = signPayload("radar_session_v1", { role: "founder", exp });
  if (!token) return null;
  return { token, maxAge: SESSION_TTL_SECONDS };
}

export function isRadarAuthenticated(req: NextRequest): boolean {
  const cookieVal = req.cookies.get(RADAR_SESSION_COOKIE)?.value;
  const payload = verifyPayload<{ role?: string; exp?: number }>("radar_session_v1", cookieVal);
  if (!payload || payload.role !== "founder" || typeof payload.exp !== "number") {
    return false;
  }
  return payload.exp > Date.now();
}

export function generateRadarOtpChallenge(): {
  code: string;
  cookieToken: string;
  maxAge: number;
} | null {
  const code = String(crypto.randomInt(100000, 1000000));
  const otpKey = derivePurposeKey("radar_otp_v1");
  if (!otpKey) return null;

  const codeHash = crypto.createHmac("sha256", otpKey).update(code, "utf8").digest("hex");
  const exp = Date.now() + OTP_TTL_SECONDS * 1000;
  const cookieToken = signPayload("radar_otp_v1", { codeHash, exp });
  if (!cookieToken) return null;

  return { code, cookieToken, maxAge: OTP_TTL_SECONDS };
}

export function verifyRadarOtpCode(req: NextRequest, submittedCode: string): boolean {
  const cleaned = submittedCode.replace(/\s+/g, "").trim();
  if (!/^\d{6}$/.test(cleaned)) return false;

  const cookieVal = req.cookies.get(RADAR_OTP_COOKIE)?.value;
  const payload = verifyPayload<{ codeHash?: string; exp?: number }>("radar_otp_v1", cookieVal);
  if (!payload || !payload.codeHash || typeof payload.exp !== "number") return false;
  if (payload.exp <= Date.now()) return false;

  const otpKey = derivePurposeKey("radar_otp_v1");
  if (!otpKey) return false;

  const candidateHash = crypto.createHmac("sha256", otpKey).update(cleaned, "utf8").digest("hex");
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(payload.codeHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyRadarPasscode(submitted: string): boolean {
  const configured = process.env.RADAR_PASSCODE?.trim() || "";
  if (configured.length < 8) return false;
  const a = crypto.createHash("sha256").update(submitted.trim(), "utf8").digest();
  const b = crypto.createHash("sha256").update(configured, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

export function getRadarAuthCapabilities(): {
  emailOtpEnabled: boolean;
  passcodeEnabled: boolean;
} {
  const resendKey = process.env.RESEND_API_KEY?.trim() || "";
  const founderEmail = process.env.FOUNDER_ALERT_EMAIL?.trim() || "";
  const passcode = process.env.RADAR_PASSCODE?.trim() || "";
  return {
    emailOtpEnabled: Boolean(resendKey && !resendKey.startsWith("re_mock") && founderEmail),
    passcodeEnabled: passcode.length >= 8,
  };
}
