import crypto from "node:crypto";
import { getSupabaseAdmin } from "@/lib/tenant-auth";

export interface BriefKpiScorecard {
  verifiedParentAccounts: number;
  missedByCurrentCrm: number;
  missedPctLabel: string;
  crmGapMeasured?: boolean;
  activeBuyingSignals: number;
  signalsSubtitle: string;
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
  sourceUrl: string | null;
  priorityScore: number;
  customFitFields?: Record<string, unknown>;
  customFitEvidence?: Record<string, { value?: unknown; proof_url?: string | null; evidence_quote?: string | null }>;
}

export interface BriefBuyingSignal {
  accountId: string;
  parentCompany: string;
  domain: string | null;
  hq: string;
  signalTag: string;
  observedFact: string;
  priorityScore: number;
  sourceLabel: string;
  sourceUrl: string | null;
  detectedAt: string;
}

export interface BriefAccountDeepDive {
  rank: number;
  parentCompany: string;
  domain: string | null;
  hq: string;
  locationCount: number;
  priorityScore: number;
  whyNow: string;
  fitSummary: string;
  recommendedBuyers: string[];
  teamPageUrl: string | null;
  sourceUrl: string | null;
  verifiedAttributes: Array<{
    label: string;
    value: string;
    proofUrl: string | null;
  }>;
  outreachAngle: string;
}

export interface BriefPilotPhase {
  phase: string;
  detail: string;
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

export interface AcquisitionProofLeak {
  code: string;
  headline: string;
  explanation: string;
  monthlyMissedQualifiedCalls: number;
  monthlyLeakUsd: number;
  annualLeakUsd: number;
  mathFormula: string;
  evidencePoints: string[];
}

export interface AcquisitionProofTechnicalCheck {
  label: string;
  status: "pass" | "fail";
  detail: string;
}

export interface AcquisitionProofFunnelPreview {
  brandName: string;
  brandColor: string;
  accentColor: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubhead: string;
  binaryYes: string;
  binaryNo: string;
  questions: Array<{ prompt: string; options: string[] }>;
  ctaLabel: string;
}

export interface AcquisitionProofData {
  prospectDomain: string;
  prospectUrl: string;
  category: string;
  diagnosticEngine: string;
  singleBiggestLeak: AcquisitionProofLeak;
  technicalChecks: AcquisitionProofTechnicalCheck[];
  funnelPreview: AcquisitionProofFunnelPreview;
}

export interface DiagnosticBriefPayload {
  briefId: string;
  briefKind?: "tam_diagnostic" | "acquisition_proof_brief";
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
  buyingSignals: BriefBuyingSignal[];
  accountBriefs: BriefAccountDeepDive[];
  pilotBlueprint: BriefPilotPhase[];
  exportableAccountCount: number;
  pilotProposal: BriefPilotProposal;
  acquisitionProof?: AcquisitionProofData;
}

export interface BriefExportAccount {
  external_account_id?: string;
  parent_company: string;
  domain: string | null;
  hq_city?: string | null;
  hq_state?: string | null;
  operating_states?: string[];
  location_count?: number;
  specialty?: string | null;
  target_buyer_titles?: string[];
  team_page_url?: string | null;
  priority_score?: number;
  signal_events?: string[];
  raw_fact?: string;
  fit_rule_passed?: string;
  custom_fit_fields?: Record<string, unknown>;
  custom_fit_evidence?: Record<string, { value?: unknown; proof_url?: string | null; evidence_quote?: string | null }>;
  source_url?: string | null;
  confidence_status?: string;
  record_status?: string;
  last_checked_at?: string;
}

const MAX_TOKEN_LENGTH = 16_384;
const SHORT_TOKEN_RE = /^brf_[A-Za-z0-9_-]{12,64}$/;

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

function getDefaultVerticalCopy(verticalRaw: string, verifiedCount: number): {
  sourceLabel: string;
  signalsSubtitle: string;
  scopeBullets: string[];
} {
  const v = String(verticalRaw || "").toUpperCase();
  if (v.includes("FLEET") || v.includes("TRUCK") || v.includes("FREIGHT")) {
    return {
      sourceLabel: "U.S. DOT FMCSA Filing",
      signalsSubtitle: "Fleet size tiers, hazmat authority, active driver hiring",
      scopeBullets: [
        `Full ${Math.max(500, verifiedCount).toLocaleString()}+ commercial fleet universe filtered by DOT power units, cargo focus, and live corporate domains.`,
        "Weekly Monday delta sync directly into your HubSpot, Salesforce, or Clay workspace.",
        "Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag).",
        "Integrated Services SOW with zero Sales Autonomy-hosted personal contact data.",
        "30-day free record replacement guarantee on any carrier missing your written criteria.",
      ],
    };
  }
  if (v.includes("GOV") || v.includes("FEDERAL") || v.includes("DEFENSE")) {
    return {
      sourceLabel: "USAspending Award Filing",
      signalsSubtitle: "Active federal awards, 6–18 mo renewal windows, agency buyers",
      scopeBullets: [
        `Full ${Math.max(500, verifiedCount).toLocaleString()}+ active federal contractor table anchored on UEI, NAICS, award value, and contract end dates.`,
        "Weekly Monday delta sync into your HubSpot, Salesforce, or Clay workspace for new awards and renewals.",
        "Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag).",
        "Integrated Services SOW with zero Sales Autonomy-hosted personal contact data.",
        "30-day free record replacement guarantee on any contractor missing your written criteria.",
      ],
    };
  }
  if (v.includes("PERMIT") || v.includes("TRADE") || v.includes("CONSTRUCT")) {
    return {
      sourceLabel: "Municipal Commercial Permit",
      signalsSubtitle: "$250K+ commercial permits, buildouts, active contractor filings",
      scopeBullets: [
        `Full ${Math.max(500, verifiedCount).toLocaleString()}+ commercial contractor table backed by issued municipal permit filings and live domains.`,
        "Weekly Monday delta sync into your HubSpot, Salesforce, or Clay workspace on new $250K+ commercial permits.",
        "Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag).",
        "Integrated Services SOW with zero Sales Autonomy-hosted personal contact data.",
        "30-day free record replacement guarantee on any contractor missing your written criteria.",
      ],
    };
  }
  if (v.includes("BENEFIT") || v.includes("5500") || v.includes("HR")) {
    return {
      sourceLabel: "DOL Form 5500 Filing",
      signalsSubtitle: "Audited headcount, Schedule A broker, renewal windows",
      scopeBullets: [
        `Full ${Math.max(500, verifiedCount).toLocaleString()}+ mid-market employer universe anchored on IRS EIN, Form 5500 headcount, Schedule A broker, and renewal month.`,
        "Weekly Monday delta sync into your HubSpot, Salesforce, or Clay workspace ahead of benefit renewals.",
        "Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag).",
        "Integrated Services SOW with zero Sales Autonomy-hosted personal contact data.",
        "30-day free record replacement guarantee on any employer missing your written criteria.",
      ],
    };
  }
  if (v.includes("K12") || v.includes("SCHOOL") || v.includes("TECH") || v.includes("ATS")) {
    return {
      sourceLabel: "NCES Directory & Careers Portal",
      signalsSubtitle: "Live ATS/HR platforms, LMS/SIS stack, active hiring counts",
      scopeBullets: [
        `Full ${Math.max(500, verifiedCount).toLocaleString()}+ K-12 district & employer directory with live 2-hop ATS/LMS fingerprints and open roles.`,
        "Weekly Monday delta sync into your HubSpot, Salesforce, or Clay workspace on career-platform shifts.",
        "Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag).",
        "Integrated Services SOW with zero Sales Autonomy-hosted personal contact data.",
        "30-day free record replacement guarantee on any organization missing your written criteria.",
      ],
    };
  }
  const isHealth = v.includes("HEALTH") || v.includes("CLINIC") || v.includes("DENTAL") || v.includes("ABA");
  return {
    sourceLabel: isHealth ? "CMS NPPES Type-2 Filing" : "Public Filing Proof",
    signalsSubtitle: isHealth
      ? "De novo 30/90d openings, ownership rollups, active hiring"
      : "Verified expansion, tech stack, and active hiring signals",
    scopeBullets: [
      isHealth
        ? `Complete ${Math.max(400, verifiedCount).toLocaleString()}+ multi-site clinic parent rollup with live domains, site counts, hospital exclusions, and CMS links.`
        : `Complete ${Math.max(500, verifiedCount).toLocaleString()}+ verified parent-company table built to your exact fit rules with public source links.`,
      "Weekly Monday signal delta sync directly into your HubSpot, Salesforce, or Clay workspace.",
      "Client-direct BYOK enrichment wired inside your own workspace under CCPA § 1798.140(ag).",
      "Integrated Services SOW with zero Sales Autonomy-hosted personal contact data and zero PHI.",
      "30-day free record replacement guarantee on any account missing your written criteria.",
    ],
  };
}

export const DEMO_HEALTHCARE_BRIEF: DiagnosticBriefPayload = {
  briefId: "demo-healthcare",
  isDemo: true,
  clientName: "Regional Healthcare SaaS (Anonymized Sample)",
  targetMarket: "Independent Multi-Site Outpatient & Specialty Clinic Groups (5+ Locations · U.S.)",
  diagnosticDate: "2026-12-04",
  expiresAt: "2027-12-31T23:59:59.000Z",
  preparedBy: "Sales Autonomy Research Desk",
  loomUrl: null,
  loomTitle: "6-Minute Principal Walkthrough: CMS Parent Rollup & Signal Audit",
  loomDuration: "6:14",
  executiveSummary:
    "Your current CRM misses 61% of independent multi-site clinic groups because federal NPI filings split clinics into separate LLCs. We excluded national hospital chains, rolled up 1,940 CMS Type-2 outpatient clinics into 384 verified parent groups, and flagged 88 live 30/90-day expansion signals.",
  kpis: {
    verifiedParentAccounts: 384,
    missedByCurrentCrm: 234,
    missedPctLabel: "61% absent from ZoomInfo / CRM",
    crmGapMeasured: true,
    activeBuyingSignals: 88,
    signalsSubtitle: "De novo 30/90d openings, multi-state expansion, active clinical hiring",
    estimatedPipelineValue: "$4.6M",
  },
  proofAccounts: [
    {
      id: "sa_nppes_e1a7b7191ed733d6",
      parentCompany: "Action Behavior Centers, LLC",
      brandName: "Action Behavior Centers",
      hq: "Austin, TX",
      operatingStates: ["CO", "IL", "TX"],
      locationCount: 144,
      domain: "actionbehavior.com",
      specialty: "ABA Therapy / Autism Spectrum Disorder",
      liveSignal: "144 active CMS Type-2 clinics across CO, IL, and TX with active BCBA recruiting.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1730089541",
      priorityScore: 94,
    },
    {
      id: "sa_nppes_37261ddfe925ddd2",
      parentCompany: "Aptc of North Little Rock, Inc.",
      brandName: "Advanced Physical Therapy",
      hq: "North Little Rock, AR",
      operatingStates: ["AR", "CO", "FL", "KY", "NC", "OK", "PA", "TN", "TX", "VA", "WV"],
      locationCount: 58,
      domain: "aptlr.com",
      specialty: "Outpatient Physical Therapy",
      liveSignal: "Added 1 de novo CMS Type-2 clinic within the last 30 days across an 11-state footprint.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1770484206",
      priorityScore: 92,
    },
    {
      id: "sa_nppes_14e45a40c4606115",
      parentCompany: "Summit Orthopedics, Ltd",
      brandName: "Summit Orthopedics",
      hq: "Woodbury, MN",
      operatingStates: ["MN"],
      locationCount: 7,
      domain: "summitortho.com",
      specialty: "Orthopedics & Orthopedic Urgent Care",
      liveSignal: "Active UKG recruiting portal and online patient portal detected across Twin Cities sites.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1356242820",
      priorityScore: 91,
    },
    {
      id: "sa_nppes_05ee5f96dc5325df",
      parentCompany: "Can Community Health, Inc.",
      brandName: "CAN Community Health",
      hq: "Sarasota, FL",
      operatingStates: ["FL", "TX"],
      locationCount: 22,
      domain: "cancommunityhealth.org",
      specialty: "Outpatient Dental & Behavioral Health",
      liveSignal: "22 multi-state outpatient centers running Paylocity recruiting and live patient portals.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1811893423",
      priorityScore: 90,
    },
    {
      id: "sa_nppes_31b10b9caa706da8",
      parentCompany: "Rural Urgent Care LLC",
      brandName: "MainStreet Family Care",
      hq: "Bainbridge, GA",
      operatingStates: ["GA", "NC"],
      locationCount: 43,
      domain: "mainstreetfamilycare.com",
      specialty: "Multi-Site Urgent Care & Primary Care",
      liveSignal: "Added 7 de novo CMS Type-2 urgent care sites within 90 days; active careers page live.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1063317865",
      priorityScore: 87,
    },
    {
      id: "sa_nppes_05b93ff35e7ba817",
      parentCompany: "Cherry Street Services, Inc.",
      brandName: "Cherry Health",
      hq: "Grand Rapids, MI",
      operatingStates: ["MI"],
      locationCount: 21,
      domain: "cherryhealth.org",
      specialty: "Outpatient Dental & Behavioral Health",
      liveSignal: "21 Michigan outpatient clinics verified with live patient portal and clinical careers.",
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1114825700",
      priorityScore: 86,
    },
  ],
  buyingSignals: [
    {
      accountId: "sa_nppes_e1a7b7191ed733d6",
      parentCompany: "Action Behavior Centers, LLC",
      domain: "actionbehavior.com",
      hq: "Austin, TX",
      signalTag: "multi state expansion",
      observedFact: "144 CMS Type-2 locations across CO, IL, and TX; live careers portal shows active clinical openings.",
      priorityScore: 94,
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1730089541",
      detectedAt: "2026-12-04",
    },
    {
      accountId: "sa_nppes_37261ddfe925ddd2",
      parentCompany: "Aptc of North Little Rock, Inc.",
      domain: "aptlr.com",
      hq: "North Little Rock, AR",
      signalTag: "de novo clinic 30d",
      observedFact: "Added 1 new CMS Type-2 physical therapy location in the last 30 days across an 11-state footprint.",
      priorityScore: 92,
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1770484206",
      detectedAt: "2026-12-04",
    },
    {
      accountId: "sa_nppes_14e45a40c4606115",
      parentCompany: "Summit Orthopedics, Ltd",
      domain: "summitortho.com",
      hq: "Woodbury, MN",
      signalTag: "ats stack detected",
      observedFact: "UKG recruiting stack and online patient portal detected across 7 Minnesota orthopedic clinics.",
      priorityScore: 91,
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1356242820",
      detectedAt: "2026-12-04",
    },
    {
      accountId: "sa_nppes_05ee5f96dc5325df",
      parentCompany: "Can Community Health, Inc.",
      domain: "cancommunityhealth.org",
      hq: "Sarasota, FL",
      signalTag: "ats stack detected",
      observedFact: "22 outpatient dental and behavioral health centers across FL and TX running Paylocity recruiting.",
      priorityScore: 90,
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1811893423",
      detectedAt: "2026-12-04",
    },
    {
      accountId: "sa_nppes_31b10b9caa706da8",
      parentCompany: "Rural Urgent Care LLC",
      domain: "mainstreetfamilycare.com",
      hq: "Bainbridge, GA",
      signalTag: "de novo clinic 90d",
      observedFact: "MainStreet Family Care added 7 new CMS Type-2 clinics in 90 days across Georgia and North Carolina.",
      priorityScore: 87,
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1063317865",
      detectedAt: "2026-12-04",
    },
    {
      accountId: "sa_nppes_05b93ff35e7ba817",
      parentCompany: "Cherry Street Services, Inc.",
      domain: "cherryhealth.org",
      hq: "Grand Rapids, MI",
      signalTag: "active hiring page",
      observedFact: "21 Michigan outpatient dental and behavioral health centers with active clinical careers live.",
      priorityScore: 86,
      sourceLabel: "CMS NPPES Type-2 Filing",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1114825700",
      detectedAt: "2026-12-04",
    },
  ],
  accountBriefs: [
    {
      rank: 1,
      parentCompany: "Action Behavior Centers, LLC",
      domain: "actionbehavior.com",
      hq: "Austin, TX",
      locationCount: 144,
      priorityScore: 94,
      whyNow: "144 CMS Type-2 clinic sites across CO, IL, and TX with active clinical hiring on live careers pages.",
      fitSummary: "Multi-site outpatient ABA clinic group (144 clinics, non-hospital).",
      recommendedBuyers: ["VP of Operations", "Chief Operating Officer", "Director of Revenue Cycle"],
      teamPageUrl: "https://www.actionbehavior.com/about",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1730089541",
      verifiedAttributes: [
        {
          label: "clinic count",
          value: "144 verified CMS Type-2 clinics",
          proofUrl: "https://npiregistry.cms.hhs.gov/provider-view/1730089541",
        },
        {
          label: "footprint",
          value: "CO, IL, TX",
          proofUrl: "https://www.actionbehavior.com/about",
        },
        {
          label: "hiring status",
          value: "Active clinical recruiting live",
          proofUrl: "https://www.actionbehavior.com/about",
        },
      ],
      outreachAngle:
        "Lead with their 144-clinic multi-state ABA footprint and show how standardized intake removes billing bottlenecks across new openings.",
    },
    {
      rank: 2,
      parentCompany: "Rural Urgent Care LLC (MainStreet Family Care)",
      domain: "mainstreetfamilycare.com",
      hq: "Bainbridge, GA",
      locationCount: 43,
      priorityScore: 87,
      whyNow: "Added 7 de novo CMS Type-2 urgent care clinics in the past 90 days across GA and NC.",
      fitSummary: "Fast-growing multi-site urgent care group (43 clinics, non-hospital).",
      recommendedBuyers: ["VP of Operations", "Director of Revenue Cycle", "Practice Administrator"],
      teamPageUrl: "https://www.mainstreetfamilycare.com/about-us",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1063317865",
      verifiedAttributes: [
        {
          label: "de novo openings",
          value: "7 new CMS clinics added in 90 days",
          proofUrl: "https://npiregistry.cms.hhs.gov/provider-view/1063317865",
        },
        {
          label: "patient portal",
          value: "Online patient portal verified on live site",
          proofUrl: "https://www.mainstreetfamilycare.com/about-us",
        },
      ],
      outreachAngle:
        "Tie your outreach directly to their 7 new Southeast urgent care clinics opened in the last 90 days.",
    },
    {
      rank: 3,
      parentCompany: "Summit Orthopedics, Ltd",
      domain: "summitortho.com",
      hq: "Woodbury, MN",
      locationCount: 7,
      priorityScore: 91,
      whyNow: "Independent multi-site orthopedic urgent care group running UKG recruiting and live patient portals.",
      fitSummary: "Independent multi-site outpatient orthopedics group (7 CMS clinics, MN).",
      recommendedBuyers: ["VP of Operations", "Chief Operating Officer", "Practice Administrator"],
      teamPageUrl: "https://www.summitortho.com/about/",
      sourceUrl: "https://npiregistry.cms.hhs.gov/provider-view/1356242820",
      verifiedAttributes: [
        {
          label: "recruiting stack",
          value: "UKG careers portal detected",
          proofUrl: "https://www.summitortho.com/about/",
        },
        {
          label: "clinic count",
          value: "7 verified Minnesota clinics",
          proofUrl: "https://npiregistry.cms.hhs.gov/provider-view/1356242820",
        },
      ],
      outreachAngle:
        "Reference their Twin Cities orthopedic urgent care footprint and live UKG hiring ramp.",
    },
  ],
  pilotBlueprint: [
    {
      phase: "Weeks 1–2 · Universe Rollup & CRM Hygiene",
      detail:
        "Roll up all independent multi-site clinics nationwide, exclude national hospital systems and existing customers, and run pre-delivery QA.",
    },
    {
      phase: "Weeks 3–6 · Live Signal Routing & BYOK Wiring",
      detail:
        "Provision non-destructive custom fields in HubSpot, Salesforce, or Clay, activate Monday SHA-256 delta syncs, and connect BYOK enrichment.",
    },
    {
      phase: "Weeks 7–12 · Signal Calibration & Monthly Lift Audit",
      detail:
        "Compare rep meeting rates on signal-triggered clinics against static control accounts and tune scoring weights for expansion.",
    },
  ],
  exportableAccountCount: 6,
  pilotProposal: {
    pilotFeeUsd: 20_000,
    diagnosticCreditUsd: 2_500,
    netPilotFeeUsd: 17_500,
    billingSchedule: "50% Kickoff ($8,750) · 25% Day 45 ($4,375) · 25% Day 75 ($4,375)",
    creditExpiresAt: "2027-01-02",
    stripePaymentUrl: null,
    calendarUrl: null,
    scopeBullets: [
      "Complete 384-group independent clinic rollup with live domains, site counts, hospital exclusions, and CMS links.",
      "Weekly Monday signal delta sync directly into your client-owned HubSpot, Salesforce, or Clay workspace.",
      "Client-direct BYOK enrichment wired inside your own workspace under CCPA § 1798.140(ag) Service-Provider terms.",
      "Integrated Services SOW with zero Sales Autonomy-hosted personal contact data and zero PHI.",
      "30-day free record replacement guarantee on any account missing your written criteria.",
    ],
  },
};

export const DEMO_ACQUISITION_BRIEF: DiagnosticBriefPayload = {
  briefId: "demo-acquisition",
  briefKind: "acquisition_proof_brief",
  isDemo: true,
  clientName: "Meridian Advisory Partners (Sample)",
  targetMarket: "Meridian Advisory Partners — Paid Acquisition & Conversion Leak Audit",
  diagnosticDate: "2026-12-22",
  expiresAt: "2027-12-31T23:59:59.000Z",
  preparedBy: "Sales Autonomy · Powered by GrowthFetch Diagnostics",
  loomUrl: null,
  loomTitle: "5-Minute Acquisition Teardown for Meridian Advisory Partners",
  loomDuration: "5:00",
  executiveSummary:
    "meridianadvisory.example has no Meta conversion pixel and no qualification funnel. Fixing this single bottleneck inside accounts you own unlocks an estimated $80,000/mo in recoverable pipeline.",
  kpis: {
    verifiedParentAccounts: 1,
    missedByCurrentCrm: 8,
    missedPctLabel: "Est. missed qualified calls / mo",
    crmGapMeasured: true,
    activeBuyingSignals: 4,
    signalsSubtitle: "Live site, pixel, booking & AI-search checks",
    estimatedPipelineValue: "$960K/yr",
  },
  proofAccounts: [],
  buyingSignals: [],
  accountBriefs: [],
  pilotBlueprint: [],
  exportableAccountCount: 0,
  pilotProposal: {
    pilotFeeUsd: 8500,
    diagnosticCreditUsd: 0,
    netPilotFeeUsd: 8500,
    billingSchedule: "$8,500 Setup Sprint (14–21 days) + $3,500–$5,000/mo Autonomous Ops (90-day min)",
    creditExpiresAt: "2027-01-31",
    stripePaymentUrl: null,
    calendarUrl: "https://cal.com/salesautonomy/working-session",
    scopeBullets: [
      "Complete mobile-first qualification funnel built inside accounts you own.",
      "Split-pixel Meta CAPI firing strictly on qualified bookings—never blank form clicks.",
      "Angle-isolated native static test suite + PAUSED ABO launch (Advantage+ noise off).",
      "72-hour rolling calendar cap + plain-text 5-minute 'Reply Yes' show-up sequence.",
      "Daily 8:00 AM 2x tCPA ad guardrail, Monday A/B funnel test, and Friday report.",
    ],
  },
  acquisitionProof: {
    prospectDomain: "meridianadvisory.example",
    prospectUrl: "https://meridianadvisory.example",
    category: "fractional CFO advisory",
    diagnosticEngine: "growthfetch_b2b_gtm_dossier",
    singleBiggestLeak: {
      code: "MISSING_QUALIFICATION_FUNNEL_AND_PIXEL",
      headline: "meridianadvisory.example has no Meta conversion pixel and no qualification funnel.",
      explanation:
        "Warm referrals and paid clicks land on a generic homepage with no fit filter, no split-pixel tracking, and no 72-hour show-up sequence.",
      monthlyMissedQualifiedCalls: 8,
      monthlyLeakUsd: 80000,
      annualLeakUsd: 960000,
      mathFormula: "8 recoverable qualified calls/mo x 25% close rate x $40,000 LTV",
      evidencePoints: [
        "Meta Pixel on meridianadvisory.example: Not detected",
        "Interactive qualification funnel: Not detected",
        "Embedded calendar widget: Not detected",
        "AI Search llms.txt manifest: Missing",
      ],
    },
    technicalChecks: [
      { label: "Meta Conversion Pixel", status: "fail", detail: "Missing — zero paid retargeting or CAPI signal" },
      { label: "Qualification Quiz Funnel", status: "fail", detail: "Missing — visitors land on static pages with no fit filter" },
      { label: "Embedded Booking Calendar", status: "fail", detail: "Missing — extra clicks kill mobile bookings" },
      { label: "AI Search Manifest (llms.txt)", status: "fail", detail: "Missing — AI engines lack clean offer summary" },
    ],
    funnelPreview: {
      brandName: "Meridian Advisory Partners",
      brandColor: "#1e1c1a",
      accentColor: "#945b3a",
      heroEyebrow: "Meridian Advisory · 60-Second Fit Check",
      heroHeadline: "See if fractional CFO leadership fits your next 90 days.",
      heroSubhead: "Answer three quick questions. Qualified teams unlock a working session inside 72 hours.",
      binaryYes: "Yes, check fit now",
      binaryNo: "Just researching",
      questions: [
        {
          prompt: "What is your #1 finance bottleneck right now?",
          options: ["Cash flow visibility", "Preparing for a raise or exit", "Replacing messy monthly closes"],
        },
        {
          prompt: "How soon do you want clean reporting live?",
          options: ["Within 14–30 days", "This quarter", "Just exploring"],
        },
        {
          prompt: "Which annual revenue stage fits your company?",
          options: ["$2M – $10M", "$10M – $25M+", "Under $2M (no pixel fire)"],
        },
      ],
      ctaLabel: "Unlock 72-Hour Booking Slots",
    },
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
  external_account_id?: string;
  parent_company?: string;
  brand_name?: string | null;
  domain?: string | null;
  hq_city?: string | null;
  hq_state?: string | null;
  operating_states?: string[];
  location_count?: number;
  specialty?: string | null;
  target_buyer_titles?: string[];
  team_page_url?: string | null;
  priority_score?: number;
  signal_events?: string[];
  raw_fact?: string;
  fit_rule_passed?: string;
  custom_fit_fields?: Record<string, unknown>;
  custom_fit_evidence?: Record<string, { value?: unknown; proof_url?: string | null; evidence_quote?: string | null }>;
  source_url?: string | null;
  confidence_status?: string;
  record_status?: string;
  last_checked_at?: string;
}

interface CliBriefBuyingSignal {
  account_id?: string;
  parent_company?: string;
  domain?: string | null;
  hq?: string;
  signal_tag?: string;
  observed_fact?: string;
  priority_score?: number;
  source_label?: string;
  source_url?: string | null;
  detected_at?: string;
}

interface CliBriefDeepDive {
  rank?: number;
  parent_company?: string;
  domain?: string | null;
  hq?: string;
  location_count?: number;
  priority_score?: number;
  why_now?: string;
  fit_summary?: string;
  recommended_buyers?: string[];
  team_page_url?: string | null;
  source_url?: string | null;
  verified_attributes?: Array<{ label?: string; value?: string; proof_url?: string | null }>;
  outreach_angle?: string;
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
  source_label?: string;
  signals_subtitle?: string;
  scope_bullets?: string[];
  crm_gap_measured?: boolean;
  metrics?: {
    verified_parent_accounts?: number;
    missed_by_current_crm_count?: number;
    missed_by_current_stack_pct?: number | null;
    crm_rows_audited?: number | null;
    active_buying_signals?: number;
    estimated_pipeline_usd?: number;
    total_exportable_accounts?: number;
  };
  sample_accounts?: CliBriefSampleAccount[];
  buying_signals?: CliBriefBuyingSignal[];
  account_briefs?: CliBriefDeepDive[];
  pilot_blueprint?: Array<{ phase?: string; detail?: string }>;
  payment_url?: string | null;
  qa_booking_url?: string | null;
}

export function normalizeCliBriefPayload(
  raw: CliBriefPayload,
  briefIdOverride?: string,
  fullAccountsCount?: number,
): DiagnosticBriefPayload | null {
  if (
    typeof raw.client_name !== "string" ||
    !raw.client_name.trim() ||
    typeof raw.vertical !== "string" ||
    typeof raw.exp !== "number" ||
    !Array.isArray(raw.sample_accounts)
  ) {
    return null;
  }

  const expiresMs = raw.exp > 1e12 ? raw.exp : raw.exp * 1000;
  if (!Number.isFinite(expiresMs) || Date.now() > expiresMs) {
    return null;
  }

  const verifiedParents = Number(raw.metrics?.verified_parent_accounts ?? raw.sample_accounts.length);
  const rawMissedPct = raw.metrics?.missed_by_current_stack_pct;
  const hasMissedPct = typeof rawMissedPct === "number" && Number.isFinite(rawMissedPct);
  const missedPct = hasMissedPct ? Math.max(0, Math.min(100, Math.round(rawMissedPct))) : null;
  const crmGapMeasured = Boolean(raw.crm_gap_measured) || hasMissedPct;
  const missedCount =
    typeof raw.metrics?.missed_by_current_crm_count === "number" &&
    Number.isFinite(raw.metrics.missed_by_current_crm_count)
      ? Math.max(0, Math.round(raw.metrics.missed_by_current_crm_count))
      : missedPct !== null
        ? Math.round((verifiedParents * missedPct) / 100)
        : 0;

  const activeSignals = Number(raw.metrics?.active_buying_signals ?? raw.sample_accounts.length);
  const pipelineUsd = Number(raw.metrics?.estimated_pipeline_usd ?? 250_000);
  const pilotFee = Number(raw.pilot_price ?? 20_000);
  const creditApplied = Number(raw.credit_applied ?? (raw.diagnostic_tier === "999" ? 0 : 2_500));
  const netPilot = Math.max(0, Number(raw.net_pilot_price ?? pilotFee - creditApplied));
  const expiresIso = new Date(expiresMs).toISOString();

  const verticalCopy = getDefaultVerticalCopy(raw.vertical, verifiedParents);
  const sourceLabel = raw.source_label?.trim() || verticalCopy.sourceLabel;
  const signalsSubtitle = raw.signals_subtitle?.trim() || verticalCopy.signalsSubtitle;
  const scopeBullets =
    Array.isArray(raw.scope_bullets) && raw.scope_bullets.length > 0
      ? raw.scope_bullets.map((s) => String(s)).filter(Boolean)
      : verticalCopy.scopeBullets;

  const proofAccounts: BriefProofAccount[] = raw.sample_accounts.map((a, idx) => ({
    id: String(a.external_account_id || `cli_${idx + 1}`),
    parentCompany: String(a.parent_company || "Verified Organization"),
    brandName: a.brand_name || null,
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
    sourceLabel,
    sourceUrl: sanitizeHttpsUrl(a.source_url),
    priorityScore: Number(a.priority_score ?? 80),
    customFitFields: a.custom_fit_fields,
    customFitEvidence: a.custom_fit_evidence,
  }));

  const buyingSignals: BriefBuyingSignal[] = Array.isArray(raw.buying_signals)
    ? raw.buying_signals.map((sig, idx) => ({
        accountId: String(sig.account_id || `sig_${idx + 1}`),
        parentCompany: String(sig.parent_company || "Verified Organization"),
        domain: sig.domain || null,
        hq: String(sig.hq || "United States"),
        signalTag: String(sig.signal_tag || "verified signal"),
        observedFact: String(sig.observed_fact || "Verified corporate filing signal"),
        priorityScore: Number(sig.priority_score ?? 80),
        sourceLabel: String(sig.source_label || sourceLabel),
        sourceUrl: sanitizeHttpsUrl(sig.source_url),
        detectedAt: String(sig.detected_at || raw.prepared_date || new Date().toISOString().slice(0, 10)),
      }))
    : [];

  const accountBriefs: BriefAccountDeepDive[] = Array.isArray(raw.account_briefs)
    ? raw.account_briefs.map((b, idx) => ({
        rank: Number(b.rank ?? idx + 1),
        parentCompany: String(b.parent_company || "Verified Organization"),
        domain: b.domain || null,
        hq: String(b.hq || "United States"),
        locationCount: Math.max(1, Number(b.location_count) || 1),
        priorityScore: Number(b.priority_score ?? 85),
        whyNow: String(b.why_now || ""),
        fitSummary: String(b.fit_summary || ""),
        recommendedBuyers: Array.isArray(b.recommended_buyers) ? b.recommended_buyers.map(String) : [],
        teamPageUrl: sanitizeHttpsUrl(b.team_page_url),
        sourceUrl: sanitizeHttpsUrl(b.source_url),
        verifiedAttributes: Array.isArray(b.verified_attributes)
          ? b.verified_attributes.map((attr) => ({
              label: String(attr.label || ""),
              value: String(attr.value || ""),
              proofUrl: sanitizeHttpsUrl(attr.proof_url),
            }))
          : [],
        outreachAngle: String(b.outreach_angle || ""),
      }))
    : [];

  const pilotBlueprint: BriefPilotPhase[] =
    Array.isArray(raw.pilot_blueprint) && raw.pilot_blueprint.length > 0
      ? raw.pilot_blueprint
          .filter((p) => p && typeof p.phase === "string" && typeof p.detail === "string")
          .map((p) => ({ phase: String(p.phase), detail: String(p.detail) }))
      : [
          {
            phase: "Weeks 1–2 · Universe Rollup & CRM Hygiene",
            detail: `Ingest full ${raw.vertical.trim()} territory, suppress existing customer domains, merge duplicates under immutable parent IDs, and pass pre-delivery QA.`,
          },
          {
            phase: "Weeks 3–6 · Live Signal Routing & BYOK Wiring",
            detail:
              "Provision non-destructive custom fields in your CRM, activate weekly Monday SHA-256 delta syncs, and wire client-owned BYOK enrichment under CCPA § 1798.140(ag).",
          },
          {
            phase: "Weeks 7–12 · Signal Calibration & Monthly Lift Audit",
            detail:
              "Measure rep reply and meeting lift on signal-triggered accounts vs. static control accounts and refine scoring weights.",
          },
        ];

  const gapSentence =
    missedPct !== null
      ? `${missedPct}% missing or fragmented in your current CRM stack—`
      : "deduplicated under verified parent domains—";

  return {
    briefId: briefIdOverride || `brief_${raw.prepared_date || "live"}`,
    clientName: raw.client_name.trim(),
    targetMarket: raw.vertical.trim(),
    diagnosticDate: raw.prepared_date || new Date().toISOString().slice(0, 10),
    expiresAt: expiresIso,
    preparedBy: "Sales Autonomy Research Desk",
    loomUrl: raw.loom_url || null,
    loomTitle: "Principal Diagnostic Walkthrough: Parent Rollup & Signal Audit",
    loomDuration: "8:00",
    executiveSummary: `We audited your target market (${raw.vertical.trim()}) and verified ${verifiedParents} parent accounts—${gapSentence}alongside ${activeSignals} active corporate buying signals.`,
    kpis: {
      verifiedParentAccounts: verifiedParents,
      missedByCurrentCrm: missedCount,
      missedPctLabel:
        missedPct !== null
          ? `${missedPct}% absent from current CRM`
          : "Upload a CRM export to measure exact coverage gap",
      crmGapMeasured,
      activeBuyingSignals: activeSignals,
      signalsSubtitle,
      estimatedPipelineValue: formatCompactUsd(pipelineUsd),
    },
    proofAccounts,
    buyingSignals,
    accountBriefs,
    pilotBlueprint,
    exportableAccountCount:
      typeof fullAccountsCount === "number" && fullAccountsCount > 0
        ? fullAccountsCount
        : Number(raw.metrics?.total_exportable_accounts ?? proofAccounts.length),
    pilotProposal: {
      pilotFeeUsd: pilotFee,
      diagnosticCreditUsd: creditApplied,
      netPilotFeeUsd: netPilot,
      billingSchedule: "50% start · 25% Day 45 · 25% Day 75",
      creditExpiresAt: expiresIso.slice(0, 10),
      stripePaymentUrl: sanitizeHttpsUrl(raw.payment_url),
      calendarUrl: sanitizeHttpsUrl(raw.qa_booking_url),
      scopeBullets,
    },
  };
}

export function verifyBriefToken(token: string): DiagnosticBriefPayload | null {
  if (!token || typeof token !== "string") return null;
  const trimmed = token.trim();

  if (trimmed === "demo-healthcare") {
    return DEMO_HEALTHCARE_BRIEF;
  }
  if (trimmed === "demo-acquisition") {
    return DEMO_ACQUISITION_BRIEF;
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
      return {
        ...raw,
        kpis: {
          ...raw.kpis,
          signalsSubtitle:
            raw.kpis.signalsSubtitle ||
            getDefaultVerticalCopy(raw.targetMarket, raw.kpis.verifiedParentAccounts).signalsSubtitle,
        },
        buyingSignals: Array.isArray(raw.buyingSignals) ? raw.buyingSignals : [],
        accountBriefs: Array.isArray(raw.accountBriefs) ? raw.accountBriefs : [],
        pilotBlueprint: Array.isArray(raw.pilotBlueprint) ? raw.pilotBlueprint : [],
        exportableAccountCount: raw.exportableAccountCount || raw.proofAccounts.length,
      };
    }

    // CLI snake_case payload generated by pipelines/create_brief_link.mjs
    return normalizeCliBriefPayload(raw);
  } catch {
    return null;
  }
}

function proofAccountsToExportRows(accounts: BriefProofAccount[]): BriefExportAccount[] {
  return accounts.map((a) => {
    const [city, state] = a.hq.split(",").map((s) => s.trim());
    return {
      external_account_id: a.id,
      parent_company: a.parentCompany,
      domain: a.domain,
      hq_city: city || null,
      hq_state: state || null,
      operating_states: a.operatingStates,
      location_count: a.locationCount,
      specialty: a.specialty,
      priority_score: a.priorityScore,
      raw_fact: a.liveSignal,
      custom_fit_fields: a.customFitFields || {},
      custom_fit_evidence: a.customFitEvidence || {},
      source_url: a.sourceUrl,
      confidence_status: "verified",
      record_status: "active",
    };
  });
}

export async function resolveBriefWithFullAccounts(token: string): Promise<{
  brief: DiagnosticBriefPayload;
  fullAccounts: BriefExportAccount[];
} | null> {
  if (!token || typeof token !== "string") return null;
  const trimmed = token.trim();
  if (!trimmed) return null;

  if (trimmed === "demo-healthcare") {
    return {
      brief: DEMO_HEALTHCARE_BRIEF,
      fullAccounts: proofAccountsToExportRows(DEMO_HEALTHCARE_BRIEF.proofAccounts),
    };
  }
  if (trimmed === "demo-acquisition") {
    return {
      brief: DEMO_ACQUISITION_BRIEF,
      fullAccounts: [],
    };
  }

  // Short opaque token persisted in Supabase public.diagnostic_briefs
  if (SHORT_TOKEN_RE.test(trimmed)) {
    const admin = getSupabaseAdmin();
    if (!admin) return null;

    const { data, error } = await admin
      .from("diagnostic_briefs")
      .select("token_id, payload, full_accounts, expires_at")
      .eq("token_id", trimmed)
      .maybeSingle();

    if (error || !data) return null;

    const expiresMs = Date.parse(String(data.expires_at || ""));
    if (!Number.isFinite(expiresMs) || Date.now() > expiresMs) {
      return null;
    }

    const rawPayload = data.payload as DiagnosticBriefPayload & CliBriefPayload;
    const rawFull = Array.isArray(data.full_accounts)
      ? (data.full_accounts as BriefExportAccount[])
      : [];

    let brief: DiagnosticBriefPayload | null = null;
    if (
      rawPayload &&
      typeof rawPayload.clientName === "string" &&
      Array.isArray(rawPayload.proofAccounts)
    ) {
      const defaults = getDefaultVerticalCopy(
        rawPayload.targetMarket || "",
        rawPayload.kpis?.verifiedParentAccounts || rawPayload.proofAccounts.length,
      );
      brief = {
        ...rawPayload,
        briefId: String(data.token_id),
        loomUrl: sanitizeHttpsUrl(rawPayload.loomUrl),
        kpis: {
          ...rawPayload.kpis,
          signalsSubtitle: rawPayload.kpis?.signalsSubtitle || defaults.signalsSubtitle,
        },
        proofAccounts: rawPayload.proofAccounts.map((a) => ({
          ...a,
          sourceUrl: sanitizeHttpsUrl(a.sourceUrl),
        })),
        buyingSignals: Array.isArray(rawPayload.buyingSignals)
          ? rawPayload.buyingSignals.map((s) => ({
              ...s,
              sourceUrl: sanitizeHttpsUrl(s.sourceUrl),
            }))
          : [],
        accountBriefs: Array.isArray(rawPayload.accountBriefs)
          ? rawPayload.accountBriefs.map((b) => ({
              ...b,
              teamPageUrl: sanitizeHttpsUrl(b.teamPageUrl),
              sourceUrl: sanitizeHttpsUrl(b.sourceUrl),
              verifiedAttributes: Array.isArray(b.verifiedAttributes)
                ? b.verifiedAttributes.map((attr) => ({
                    ...attr,
                    proofUrl: sanitizeHttpsUrl(attr.proofUrl),
                  }))
                : [],
            }))
          : [],
        pilotBlueprint: Array.isArray(rawPayload.pilotBlueprint) ? rawPayload.pilotBlueprint : [],
        pilotProposal: {
          ...rawPayload.pilotProposal,
          stripePaymentUrl: sanitizeHttpsUrl(rawPayload.pilotProposal?.stripePaymentUrl),
          calendarUrl: sanitizeHttpsUrl(rawPayload.pilotProposal?.calendarUrl),
          scopeBullets:
            Array.isArray(rawPayload.pilotProposal?.scopeBullets) &&
            rawPayload.pilotProposal.scopeBullets.length > 0
              ? rawPayload.pilotProposal.scopeBullets
              : defaults.scopeBullets,
        },
        exportableAccountCount: rawFull.length || rawPayload.proofAccounts.length,
      };
    } else if (rawPayload) {
      brief = normalizeCliBriefPayload(rawPayload, String(data.token_id), rawFull.length);
    }

    if (!brief) return null;
    return {
      brief,
      fullAccounts: rawFull.length > 0 ? rawFull : proofAccountsToExportRows(brief.proofAccounts),
    };
  }

  // Legacy HMAC-SHA256 signed compact token fallback
  const verified = verifyBriefToken(trimmed);
  if (!verified) return null;
  return {
    brief: verified,
    fullAccounts: proofAccountsToExportRows(verified.proofAccounts),
  };
}

export async function resolveBriefToken(token: string): Promise<DiagnosticBriefPayload | null> {
  const resolved = await resolveBriefWithFullAccounts(token);
  return resolved ? resolved.brief : null;
}
