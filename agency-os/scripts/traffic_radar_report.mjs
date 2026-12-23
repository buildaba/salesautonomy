#!/usr/bin/env node
/**
 * Sales Autonomy — First-Party Traffic Radar Readout CLI
 *
 * Queries `public.site_traffic_events` (service_role only) and prints a crisp
 * executive summary of human visitors, top pages, sources/UTMs, geography, and
 * `/start` quiz step drop-off.
 *
 * Usage:
 *   node agency-os/scripts/traffic_radar_report.mjs [--days 7] [--json]
 */

import fs from "node:fs";
import path from "node:path";

function loadLocalEnv() {
  const candidates = [
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(process.cwd(), "storefront/.env.local"),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const raw = fs.readFileSync(file, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

function parseArgs(argv) {
  const opts = { days: 7, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--days" && argv[i + 1]) {
      opts.days = Math.max(1, Math.min(90, Number(argv[i + 1]) || 7));
      i += 1;
    } else if (arg === "--json") {
      opts.json = true;
    }
  }
  return opts;
}

async function main() {
  loadLocalEnv();
  const opts = parseArgs(process.argv.slice(2));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(1);
  }

  const sinceIso = new Date(Date.now() - opts.days * 24 * 60 * 60 * 1000).toISOString();
  const query = new URLSearchParams({
    select:
      "event_type,path,event_name,visitor_hash,session_id,referrer_host,utm_source,utm_medium,device_type,country,region,city,occurred_at",
    is_bot: "eq.false",
    occurred_at: `gte.${sinceIso}`,
    order: "occurred_at.desc",
    limit: "10000",
  });

  const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/site_traffic_events?${query.toString()}`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    console.error("Supabase query failed:", res.status, await res.text());
    process.exit(1);
  }
  const rows = await res.json();

  const events = rows || [];
  const pageviews = events.filter((e) => e.event_type === "pageview");
  const uniqueVisitors = new Set(pageviews.map((e) => e.visitor_hash)).size;
  const uniqueSessions = new Set(pageviews.map((e) => e.session_id)).size;

  const byPath = new Map();
  const bySource = new Map();
  const byGeo = new Map();
  const quizSteps = new Map();

  for (const ev of events) {
    if (ev.event_type === "pageview") {
      byPath.set(ev.path, (byPath.get(ev.path) || 0) + 1);
      const src = ev.utm_source || ev.referrer_host || "direct";
      bySource.set(src, (bySource.get(src) || 0) + 1);
      const geo = [ev.city, ev.region, ev.country].filter(Boolean).join(", ") || "Unknown";
      byGeo.set(geo, (byGeo.get(geo) || 0) + 1);
    } else if (ev.event_type === "quiz_step" && ev.event_name) {
      if (!quizSteps.has(ev.event_name)) quizSteps.set(ev.event_name, new Set());
      quizSteps.get(ev.event_name).add(ev.session_id);
    }
  }

  const sortTop = (map, n = 10) =>
    Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([label, count]) => ({ label, count }));

  const report = {
    window_days: opts.days,
    since_iso: sinceIso,
    totals: {
      pageviews: pageviews.length,
      unique_visitors: uniqueVisitors,
      sessions: uniqueSessions,
      cta_clicks: events.filter((e) => e.event_type === "cta_click").length,
      outbound_clicks: events.filter((e) => e.event_type === "outbound_click").length,
    },
    top_pages: sortTop(byPath, 10),
    top_sources: sortTop(bySource, 10),
    top_locations: sortTop(byGeo, 10),
    quiz_funnel: Array.from(quizSteps.entries()).map(([step, set]) => ({
      step,
      sessions: set.size,
    })),
  };

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`\nSales Autonomy — First-Party Traffic Radar (Last ${opts.days} Days)`);
  console.log("=".repeat(60));
  console.log(
    `Pageviews: ${report.totals.pageviews} | Unique Visitors: ${report.totals.unique_visitors} | Sessions: ${report.totals.sessions} | CTA Clicks: ${report.totals.cta_clicks}`,
  );

  console.log("\nTop Pages:");
  for (const r of report.top_pages) console.log(`  ${String(r.count).padStart(5)}  ${r.label}`);

  console.log("\nTop Sources:");
  for (const r of report.top_sources) console.log(`  ${String(r.count).padStart(5)}  ${r.label}`);

  console.log("\nTop Locations:");
  for (const r of report.top_locations) console.log(`  ${String(r.count).padStart(5)}  ${r.label}`);

  if (report.quiz_funnel.length > 0) {
    console.log("\n/start Quiz Funnel (Unique Sessions):");
    for (const r of report.quiz_funnel) console.log(`  ${String(r.sessions).padStart(5)}  ${r.step}`);
  }
  console.log("");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
