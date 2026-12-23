import crypto from "node:crypto";

export interface QualifiedQuizTokenPayload {
  rid: string;
  qualified: boolean;
  name: string;
  email: string;
  website: string;
  model: string;
  leak: string;
  revenueBand: string;
  timeline: string;
  recommendedOffer: "acquisition-engine" | "full-revenue-engine";
  exp: number;
}

function getQuizSigningSecret(): string {
  return (
    process.env.SA_VAULT_MASTER_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "sa-quiz-local-dev-secret"
  );
}

export function signQuizToken(payload: QualifiedQuizTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getQuizSigningSecret())
    .update(encoded, "utf8")
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyQuizToken(token: string | null | undefined): QualifiedQuizTokenPayload | null {
  if (!token || typeof token !== "string") return null;
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 4096) return null;

  const parts = trimmed.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getQuizSigningSecret())
    .update(encoded, "utf8")
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as QualifiedQuizTokenPayload;
    if (!parsed || typeof parsed !== "object" || typeof parsed.rid !== "string") {
      return null;
    }
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifyCalcomWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.CALCOM_WEBHOOK_SECRET?.trim();
  if (!secret || !signatureHeader) return false;

  const provided = signatureHeader.trim().replace(/^sha256=/i, "");
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");

  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}
