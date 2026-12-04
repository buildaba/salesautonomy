import crypto from "node:crypto";

export interface BriefKpiScorecard {
  verifiedParentAccounts: number;
  missedByCurrentCrm: number;
  missedPctLabel: string;
  activeBuyingSignals: number;
  estimatedPipelineValue: string;
}

export interface BriefProofAccount {
  id: string;
  parentCompany: string;
  brandName?: string | null;
  hq: string;
  operatingStates: string[];
  locationCount: number;
  domain: string | null;
  specialty: string;
  liveSignal: string;
  sourceLabel: string;
  sourceUrl: string;
  priorityScore: number;
}

export interface BriefPilotProposal {
  pilotFeeUsd: number;
  diagnosticCreditUsd: number;
  netPilotFeeUsd: number;
  billingSchedule: string;
  creditExpiresAt: string;
  stripePaymentUrl?: string | null;
  calendarUrl?: string | null;
  scopeBullets: string[];
}

export interface DiagnosticBriefPayload {
  briefId: string;
  isDemo?: boolean;
  clientName: string;
  targetMarket: string;
  diagnosticDate: string;
  expiresAt: string;
  preparedBy: string;
  loomUrl?: string | null;
  loomTitle?: string;
  loomDuration?: string;
  executiveSummary: string;
  kpis: BriefKpiScorecard;
  proofAccounts: BriefProofAccount[];
  pilotProposal: BriefPilotProposal;
}

const MAX_TOKEN_LENGTH = 16_384;

function getBriefSigningSecret(): string {
  return (
    process.env.SA_VAULT_MASTER_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "sa-brief-local-dev-secret"
  );
}

export function sanitizeHttpsUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function toSafeLoomEmbedUrl(raw?: string | null): string | null {
  const safe = sanitizeHttpsUrl(raw);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    if (host !== "www.loom.com" && host !== "loom.com") return null;

    const match = parsed.pathname.match(/^\/(?:share|embed)\/([a-zA-Z0-9_-]{8,64})/);
    if (!match) return null;
    return `https://www.loom.com/embed/${match[1]}`;
  } catch {
    return null;
  }
}

const DEMO_HEALTHCARE_BRIEF: DiagnosticBriefPayload = {
  briefId: "demo-healthcare",
  isDemo: true,
  clientName: "Regional Healthcare SaaS (Anonymized Sample)",
  targetMarket: "Multi-Site Outpatient & Specialty Clinic Groups (5+ Locations · U.S.)",
  diagnosticDate: "2026-12-03",
  expiresAt: "2027-12-31T23:59:59.000Z",
  preparedBy: "Sales Autonomy Research Desk",
  loomUrl: null,
  loomTitle: "6-Minute Principal Walkthrough: CMS Parent Rollup & Signal Audit",
  loomDuration: "6:14",
  executiveSummary:
    "Your current CRM misses 61% of qualifying multi-site clinic groups because federal NPI filings split clinics into separate LLCs. We rolled up 2,418 CMS Type-2 locations into 412 verified parent groups and flagged 94 active 30/90-day expansion signals.",
  kpis: {
    verifiedParentAccounts: 412,
    missedByCurrentCrm: 251,
    missedPctLabel: "61% absent from ZoomInfo / CRM",
    activeBuyingSignals: 94,
    estimatedPipelineValue: "$4.8M",
  },
  proofAccounts: [
    {
      id: "sa_5a63773a3ddb",
      parentCompany: "American Current Care PA.",
      brandName: "Concentra Urgent Care",
      hq: "Addison, TX",
      operatingStates: ["AR", "AZ", "CA", "FL", "NC", "OH", "TX"],
      locationCount: 229,
      domain: "concentra.com",
      specialty: "Occupational Medicine, Physical Therapy, Urgent Care",
      liveSignal: "Recent clinic expansion into Pensacola plus active clinical hiring across 7 states.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1053212449",
      priorityScore: 96,
    },
    {
      id: "sa_389523ad1d06",
      parentCompany: "Action Behavior Centers LLC",
      brandName: "Action Behavior Centers",
      hq: "Englewood, CO",
      operatingStates: ["CO", "IL", "TX"],
      locationCount: 118,
      domain: "actionbehavior.com",
      specialty: "Autism Spectrum Evaluation & ABA Therapy",
      liveSignal: "118 CMS organization clinic filings across CO, IL, and TX with active BCBA clinic openings.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1225951536",
      priorityScore: 94,
    },
    {
      id: "sa_49847ed9ca54",
      parentCompany: "Aegis Group Practice LLC",
      brandName: null,
      hq: "Augusta, GA",
      operatingStates: ["AZ", "CA", "FL", "GA", "IL", "NC", "OH", "TX", "VA"],
      locationCount: 122,
      domain: null,
      specialty: "Outpatient Physical Therapy",
      liveSignal: "122 active registered clinical locations across 20 states; newest site filed 2026-09-18.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1104738905",
      priorityScore: 91,
    },
    {
      id: "sa_11d58bd4eb3e",
      parentCompany: "Adventist Health System/Sunbelt Inc.",
      brandName: "AdventHealth Urgent Care",
      hq: "Maitland, FL",
      operatingStates: ["FL"],
      locationCount: 64,
      domain: "adventhealth.com",
      specialty: "Multi-Site Urgent Care",
      liveSignal: "64 registered Florida urgent care clinics; newest clinical site added 2026-01-22.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1073462206",
      priorityScore: 89,
    },
    {
      id: "sa_580b97aa03a2",
      parentCompany: "Architech Sports and Physical Therapy, LLC",
      brandName: null,
      hq: "Indian Trail, NC",
      operatingStates: ["NC", "SC"],
      locationCount: 9,
      domain: "architechsports.com",
      specialty: "Physical Therapy & Sports Performance",
      liveSignal: "Independent 9-site Carolina clinic group with active regional hiring page live.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1942063466",
      priorityScore: 87,
    },
    {
      id: "sa_1909b5ffd50b",
      parentCompany: "1 Home Care Services",
      brandName: "#1 Home Care Services",
      hq: "Boca Raton, FL",
      operatingStates: ["FL"],
      locationCount: 8,
      domain: "1homecareservices.com",
      specialty: "AHCA-Licensed Private Home Care",
      liveSignal: "Operating across 29 Florida counties and 5 active service regions under AHCA licensure.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1740190925",
      priorityScore: 85,
    },
  ],
  pilotProposal: {
    pilotFeeUsd: 20_000,
    diagnosticCreditUsd: 2_500,
    netPilotFeeUsd: 17_500,
    billingSchedule: "50% Kickoff ($8,750) · 25% Day 45 ($4,375) · 25% Day 75 ($4,375)",
    creditExpiresAt: "2027-01-02",
    stripePaymentUrl: null,
    calendarUrl: null,
    scopeBullets: [
      "Complete 412-group national parent rollup with live domains, site counts, and CMS source links.",
      "Weekly Monday signal delta sync directly into your client-owned HubSpot, Salesforce, or Clay workspace.",
      "Client-direct BYOK enrichment wired inside your own workspace under CCPA § 1798.140(ag) Service-Provider terms.",
      "Integrated Professional Services SOW with zero Sales Autonomy-hosted personal contact data and zero PHI.",
      "30-day free record replacement guarantee on any account missing your written criteria.",
    ],
  },
};

export function createBriefToken(payload: DiagnosticBriefPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getBriefSigningSecret())
    .update(encoded, "utf8")
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function formatCompactUsd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "$0";
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `$${Math.round(amount / 1_000)}K`;
  return `$${Math.round(amount)}`;
}

interface CliBriefSampleAccount {
  parent_company?: string;
  domain?: string | null;
  hq_city?: string | null;
  hq_state?: string | null;
  operating_states?: string[];
  location_count?: number;
  specialty?: string | null;
  priority_score?: number;
  signal_events?: string[];
  raw_fact?: string;
  source_url?: string | null;
}

interface CliBriefPayload {
  client_name?: string;
  vertical?: string;
  prepared_date?: string;
  exp?: number;
  loom_url?: string | null;
  diagnostic_tier?: string;
  credit_applied?: number;
  pilot_price?: number;
  net_pilot_price?: number;
  metrics?: {
    verified_parent_accounts?: number;
    missed_by_current_stack_pct?: number;
    active_buying_signals?: number;
    estimated_pipeline_usd?: number;
  };
  sample_accounts?: CliBriefSampleAccount[];
  payment_url?: string | null;
  qa_booking_url?: string | null;
}

function normalizeCliBriefPayload(raw: CliBriefPayload): DiagnosticBriefPayload | null {
  if (
    typeof raw.client_name !== "string" ||
    !raw.client_name.trim() ||
    typeof raw.vertical !== "string" ||
    typeof raw.exp !== "number" ||
    !Array.isArray(raw.sample_accounts)
  ) {
    return null;
  }

  const expiresMs = raw.exp * 1000;
  if (!Number.isFinite(expiresMs) || Date.now() > expiresMs) {
    return null;
  }

  const verifiedParents = Number(raw.metrics?.verified_parent_accounts ?? raw.sample_accounts.length);
  const missedPct = Math.max(0, Math.min(100, Number(raw.metrics?.missed_by_current_stack_pct ?? 65)));
  const missedCount = Math.max(1, Math.round((verifiedParents * missedPct) / 100));
  const activeSignals = Number(raw.metrics?.active_buying_signals ?? raw.sample_accounts.length);
  const pipelineUsd = Number(raw.metrics?.estimated_pipeline_usd ?? 250000);
  const pilotFee = Number(raw.pilot_price ?? 20000);
  const creditApplied = Number(raw.credit_applied ?? (raw.diagnostic_tier === "999" ? 0 : 2500));
  const netPilot = Math.max(0, Number(raw.net_pilot_price ?? pilotFee - creditApplied));
  const expiresIso = new Date(expiresMs).toISOString();

  return {
    briefId: `brief_${raw.prepared_date || "live"}`,
    clientName: raw.client_name.trim(),
    targetMarket: raw.vertical.trim(),
    diagnosticDate: raw.prepared_date || new Date().toISOString().slice(0, 10),
    expiresAt: expiresIso,
    preparedBy: "Sales Autonomy Research Desk",
    loomUrl: raw.loom_url || null,
    loomTitle: "Principal Diagnostic Walkthrough: Parent Rollup & Signal Audit",
    loomDuration: "8:00",
    executiveSummary: `We audited your target market (${raw.vertical.trim()}) and identified ${verifiedParents} verified parent accounts—${missedPct}% missing or fragmented in standard CRM databases—alongside ${activeSignals} active corporate buying signals.`,
    kpis: {
      verifiedParentAccounts: verifiedParents,
      missedByCurrentCrm: missedCount,
      missedPctLabel: `${missedPct}% absent from current stack`,
      activeBuyingSignals: activeSignals,
      estimatedPipelineValue: formatCompactUsd(pipelineUsd),
    },
    proofAccounts: raw.sample_accounts.map((a, idx) => ({
      id: `cli_${idx + 1}`,
      parentCompany: String(a.parent_company || "Verified Organization"),
      hq: [a.hq_city, a.hq_state].filter(Boolean).join(", ") || "United States",
      operatingStates: Array.isArray(a.operating_states) ? a.operating_states : [],
      locationCount: Math.max(1, Number(a.location_count) || 1),
      domain: a.domain || null,
      specialty: a.specialty || raw.vertical || "Target Vertical",
      liveSignal:
        a.raw_fact ||
        (Array.isArray(a.signal_events) && a.signal_events.length > 0
          ? a.signal_events.join(" · ")
          : "Verified corporate filing signal"),
      sourceLabel: "Public Filing Proof",
      sourceUrl: sanitizeHttpsUrl(a.source_url) || "https://www.salesautonomy.com/accuracy",
      priorityScore: Number(a.priority_score ?? 80),
    })),
    pilotProposal: {
      pilotFeeUsd: pilotFee,
      diagnosticCreditUsd: creditApplied,
      netPilotFeeUsd: netPilot,
      billingSchedule: "50% start · 25% Day 45 · 25% Day 75",
      creditExpiresAt: expiresIso.slice(0, 10),
      stripePaymentUrl: sanitizeHttpsUrl(raw.payment_url),
      calendarUrl: sanitizeHttpsUrl(raw.qa_booking_url),
      scopeBullets: DEMO_HEALTHCARE_BRIEF.pilotProposal.scopeBullets,
    },
  };
}

export function verifyBriefToken(token: string): DiagnosticBriefPayload | null {
  if (!token || typeof token !== "string") return null;
  const trimmed = token.trim();

  if (trimmed === "demo-healthcare") {
    return DEMO_HEALTHCARE_BRIEF;
  }

  if (trimmed.length === 0 || trimmed.length > MAX_TOKEN_LENGTH) {
    return null;
  }

  const parts = trimmed.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  const [encoded, receivedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getBriefSigningSecret())
    .update(encoded, "utf8")
    .digest("base64url");

  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const receivedBuf = Buffer.from(receivedSig, "utf8");
  if (expectedBuf.length !== receivedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(expectedBuf, receivedBuf)) {
    return null;
  }

  try {
    const raw = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as DiagnosticBriefPayload & CliBriefPayload;

    if (!raw || typeof raw !== "object") {
      return null;
    }

    // Native camelCase payload
    if (
      typeof raw.clientName === "string" &&
      typeof raw.targetMarket === "string" &&
      typeof raw.expiresAt === "string" &&
      Array.isArray(raw.proofAccounts)
    ) {
      const expiresMs = Date.parse(raw.expiresAt);
      if (!Number.isFinite(expiresMs) || Date.now() > expiresMs) {
        return null;
      }
      return raw;
    }

    // CLI snake_case payload generated by pipelines/create_brief_link.mjs
    return normalizeCliBriefPayload(raw);
  } catch {
    return null;
  }
}
