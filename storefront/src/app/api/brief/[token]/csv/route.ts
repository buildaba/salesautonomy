import { NextRequest, NextResponse } from "next/server";
import { resolveBriefWithFullAccounts } from "@/lib/brief-token";
import { enforcePublicRateLimit } from "@/lib/security-guard";

export const dynamic = "force-dynamic";

function escapeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  let s = Array.isArray(raw)
    ? raw.join("; ")
    : typeof raw === "object"
      ? JSON.stringify(raw)
      : String(raw);
  s = s.replace(/\r\n/g, " ").replace(/[\r\n]/g, " ");
  // Neutralize spreadsheet formula injection (=, +, -, @, leading tab/CR)
  if (/^[\s\t\r]*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function safeFilenameSlug(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "diagnostic-accounts"
  );
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const rl = await enforcePublicRateLimit(req, "brief_csv", 20, 60_000);
  if (!rl.ok) return rl.response;

  const { token } = await context.params;
  const resolved = await resolveBriefWithFullAccounts(token);
  if (!resolved) {
    return NextResponse.json(
      { ok: false, error: "Diagnostic brief link not found or expired." },
      { status: 404 },
    );
  }

  const { brief, fullAccounts } = resolved;

  const fitKeysSet = new Set<string>();
  const evidenceKeysSet = new Set<string>();
  for (const acc of fullAccounts) {
    if (acc.custom_fit_fields && typeof acc.custom_fit_fields === "object") {
      for (const k of Object.keys(acc.custom_fit_fields)) {
        if (k) fitKeysSet.add(k);
      }
    }
    if (acc.custom_fit_evidence && typeof acc.custom_fit_evidence === "object") {
      for (const k of Object.keys(acc.custom_fit_evidence)) {
        if (k) evidenceKeysSet.add(k);
      }
    }
  }
  const fitKeys = Array.from(fitKeysSet).sort();

  const headers = [
    "account_id",
    "parent_company",
    "domain",
    "hq_city",
    "hq_state",
    "operating_states",
    "location_count",
    "specialty",
    "priority_score",
    "signal_events",
    "raw_fact",
    "fit_rule_passed",
    "target_buyer_titles",
    "team_page_url",
    "source_url",
    "confidence_status",
    "record_status",
    ...fitKeys.flatMap((k) =>
      evidenceKeysSet.has(k) ? [`fit_${k}`, `fit_${k}_proof_url`] : [`fit_${k}`],
    ),
  ];

  const rows = [headers.map(escapeCsvCell).join(",")];

  for (const acc of fullAccounts) {
    const fit = (acc.custom_fit_fields || {}) as Record<string, unknown>;
    const evidence = (acc.custom_fit_evidence || {}) as Record<
      string,
      { value?: unknown; proof_url?: string | null }
    >;

    const baseCols: unknown[] = [
      acc.external_account_id || "",
      acc.parent_company || "",
      acc.domain || "",
      acc.hq_city || "",
      acc.hq_state || "",
      Array.isArray(acc.operating_states) ? acc.operating_states.join("; ") : "",
      acc.location_count ?? 1,
      acc.specialty || "",
      acc.priority_score ?? 80,
      Array.isArray(acc.signal_events) ? acc.signal_events.join("; ") : "",
      acc.raw_fact || "",
      acc.fit_rule_passed || "",
      Array.isArray(acc.target_buyer_titles) ? acc.target_buyer_titles.join("; ") : "",
      acc.team_page_url || "",
      acc.source_url || "",
      acc.confidence_status || "verified",
      acc.record_status || "active",
    ];

    for (const k of fitKeys) {
      const rawVal = fit[k];
      const scalarVal =
        rawVal && typeof rawVal === "object" && "value" in (rawVal as Record<string, unknown>)
          ? (rawVal as Record<string, unknown>).value
          : rawVal;
      baseCols.push(scalarVal ?? "");
      if (evidenceKeysSet.has(k)) {
        baseCols.push(evidence[k]?.proof_url || "");
      }
    }

    rows.push(baseCols.map(escapeCsvCell).join(","));
  }

  const csvBody = `${rows.join("\n")}\n`;
  const safeDate = safeFilenameSlug(brief.diagnosticDate || "brief");
  const filename = `${safeFilenameSlug(brief.clientName)}-${safeDate}-accounts.csv`;

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
