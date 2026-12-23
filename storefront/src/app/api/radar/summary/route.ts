import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/tenant-auth";
import { isRadarAuthenticated } from "@/lib/radar-auth";
import { getRestrictedCorsHeaders } from "@/lib/security-guard";

export const dynamic = "force-dynamic";

interface TrafficRow {
  event_type: string;
  path: string;
  event_name: string | null;
  visitor_hash: string;
  session_id: string;
  referrer_host: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  device_type: string;
  browser: string;
  country: string | null;
  region: string | null;
  city: string | null;
  occurred_at: string;
}

interface FunnelRow {
  event_type: string;
  session_id: string;
  qualified: boolean;
  occurred_at: string;
}

const QUIZ_STEP_ORDER: Array<{ key: string; label: string }> = [
  { key: "step:opener", label: "1. Opener" },
  { key: "step:model", label: "2. Business Model" },
  { key: "step:leak", label: "3. Main Leak" },
  { key: "step:fit", label: "4. Revenue & Timing" },
  { key: "step:analyzing", label: "5. Analyzing" },
  { key: "step:optin", label: "6. Contact Opt-In" },
];

function toCentralDateKey(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export async function GET(req: NextRequest) {
  const headers = getRestrictedCorsHeaders(req, { "Cache-Control": "no-store" });

  if (!isRadarAuthenticated(req)) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401, headers });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Supabase warehouse is not configured." },
      { status: 503, headers },
    );
  }

  const rawDays = Number(req.nextUrl.searchParams.get("days") || "7");
  const days = rawDays === 1 ? 1 : rawDays === 30 ? 30 : 7;
  const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const [trafficRes, funnelRes] = await Promise.all([
    admin
      .from("site_traffic_events")
      .select(
        "event_type, path, event_name, visitor_hash, session_id, referrer_host, utm_source, utm_medium, utm_campaign, device_type, browser, country, region, city, occurred_at",
      )
      .eq("is_bot", false)
      .gte("occurred_at", sinceIso)
      .order("occurred_at", { ascending: false })
      .limit(10000),
    admin
      .from("funnel_attribution_events")
      .select("event_type, session_id, qualified, occurred_at")
      .eq("client_id", "salesautonomy_self")
      .gte("occurred_at", sinceIso)
      .order("occurred_at", { ascending: false })
      .limit(5000),
  ]);

  if (trafficRes.error) {
    return NextResponse.json(
      { ok: false, error: "Failed to read traffic radar events." },
      { status: 500, headers },
    );
  }

  const events = (trafficRes.data || []) as TrafficRow[];
  const funnelEvents = (funnelRes.data || []) as FunnelRow[];

  const pageviews = events.filter((e) => e.event_type === "pageview");
  const uniqueVisitorSet = new Set(pageviews.map((e) => e.visitor_hash));
  const sessionSet = new Set(pageviews.map((e) => e.session_id));
  const quizEntrySessions = new Set(
    pageviews.filter((e) => e.path === "/start").map((e) => e.session_id),
  );
  const ctaClicks = events.filter((e) => e.event_type === "cta_click").length;
  const outboundClicks = events.filter((e) => e.event_type === "outbound_click").length;

  const qualifiedSessions = new Set(
    funnelEvents
      .filter((e) => e.event_type === "qualified_thank_you" && e.qualified)
      .map((e) => e.session_id),
  );
  const bookedSessions = new Set(
    funnelEvents.filter((e) => e.event_type === "call_booked").map((e) => e.session_id),
  );

  // Daily series (filled across the selected window)
  const dailyMap = new Map<
    string,
    { date: string; pageviews: number; visitors: Set<string>; quizEntries: Set<string> }
  >();
  for (let i = days - 1; i >= 0; i -= 1) {
    const key = toCentralDateKey(new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString());
    dailyMap.set(key, { date: key, pageviews: 0, visitors: new Set(), quizEntries: new Set() });
  }
  for (const pv of pageviews) {
    const key = toCentralDateKey(pv.occurred_at);
    const bucket = dailyMap.get(key) || {
      date: key,
      pageviews: 0,
      visitors: new Set<string>(),
      quizEntries: new Set<string>(),
    };
    bucket.pageviews += 1;
    bucket.visitors.add(pv.visitor_hash);
    if (pv.path === "/start") bucket.quizEntries.add(pv.session_id);
    dailyMap.set(key, bucket);
  }

  const dailySeries = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      pageviews: d.pageviews,
      uniqueVisitors: d.visitors.size,
      quizEntries: d.quizEntries.size,
    }));

  // Pages, Sources, Geo, Device, Browser, Quiz steps
  const pageStats = new Map<string, { pageviews: number; visitors: Set<string> }>();
  const sourceStats = new Map<
    string,
    { source: string; medium: string; pageviews: number; visitors: Set<string>; quizEntries: Set<string> }
  >();
  const geoStats = new Map<string, { label: string; visitors: Set<string>; pageviews: number }>();
  const deviceStats = new Map<string, number>();
  const browserStats = new Map<string, number>();
  const quizStepSets = new Map<string, Set<string>>();

  for (const ev of events) {
    if (ev.event_type === "pageview") {
      const p = pageStats.get(ev.path) || { pageviews: 0, visitors: new Set() };
      p.pageviews += 1;
      p.visitors.add(ev.visitor_hash);
      pageStats.set(ev.path, p);

      const src = ev.utm_source || ev.referrer_host || "direct";
      const med = ev.utm_medium || (ev.utm_source ? "paid" : src === "direct" ? "direct" : "referral");
      const srcKey = `${src}|${med}`;
      const s = sourceStats.get(srcKey) || {
        source: src,
        medium: med,
        pageviews: 0,
        visitors: new Set(),
        quizEntries: new Set(),
      };
      s.pageviews += 1;
      s.visitors.add(ev.visitor_hash);
      if (ev.path === "/start") s.quizEntries.add(ev.session_id);
      sourceStats.set(srcKey, s);

      const geoLabel = [ev.city, ev.region, ev.country].filter(Boolean).join(", ") || "Unknown";
      const g = geoStats.get(geoLabel) || { label: geoLabel, visitors: new Set(), pageviews: 0 };
      g.pageviews += 1;
      g.visitors.add(ev.visitor_hash);
      geoStats.set(geoLabel, g);

      deviceStats.set(ev.device_type, (deviceStats.get(ev.device_type) || 0) + 1);
      browserStats.set(ev.browser, (browserStats.get(ev.browser) || 0) + 1);
    } else if (ev.event_type === "quiz_step" && ev.event_name) {
      const set = quizStepSets.get(ev.event_name) || new Set<string>();
      set.add(ev.session_id);
      quizStepSets.set(ev.event_name, set);
    }
  }

  const topPages = Array.from(pageStats.entries())
    .map(([path, stat]) => ({
      path,
      pageviews: stat.pageviews,
      uniqueVisitors: stat.visitors.size,
    }))
    .sort((a, b) => b.pageviews - a.pageviews)
    .slice(0, 12);

  const topSources = Array.from(sourceStats.values())
    .map((s) => ({
      source: s.source,
      medium: s.medium,
      pageviews: s.pageviews,
      uniqueVisitors: s.visitors.size,
      quizEntries: s.quizEntries.size,
    }))
    .sort((a, b) => b.uniqueVisitors - a.uniqueVisitors || b.pageviews - a.pageviews)
    .slice(0, 10);

  const topLocations = Array.from(geoStats.values())
    .map((g) => ({
      location: g.label,
      uniqueVisitors: g.visitors.size,
      pageviews: g.pageviews,
    }))
    .sort((a, b) => b.uniqueVisitors - a.uniqueVisitors || b.pageviews - a.pageviews)
    .slice(0, 10);

  const devices = Array.from(deviceStats.entries())
    .map(([device, count]) => ({ device, count }))
    .sort((a, b) => b.count - a.count);

  const browsers = Array.from(browserStats.entries())
    .map(([browser, count]) => ({ browser, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const quizFunnel = [
    ...QUIZ_STEP_ORDER.map((step) => ({
      key: step.key,
      label: step.label,
      sessions: quizStepSets.get(step.key)?.size || 0,
    })),
    { key: "qualified", label: "7. Qualified Lead", sessions: qualifiedSessions.size },
    { key: "call_booked", label: "8. Call Booked", sessions: bookedSessions.size },
  ];

  const recentActivity = events.slice(0, 25).map((e) => ({
    eventType: e.event_type,
    path: e.path,
    eventName: e.event_name,
    source: e.utm_source || e.referrer_host || "direct",
    campaign: e.utm_campaign || null,
    location: [e.city, e.region, e.country].filter(Boolean).join(", ") || "Unknown",
    device: e.device_type,
    browser: e.browser,
    occurredAt: e.occurred_at,
  }));

  return NextResponse.json(
    {
      ok: true,
      windowDays: days,
      generatedAt: new Date().toISOString(),
      totals: {
        pageviews: pageviews.length,
        uniqueVisitors: uniqueVisitorSet.size,
        sessions: sessionSet.size,
        quizEntries: quizEntrySessions.size,
        ctaClicks,
        outboundClicks,
        qualifiedLeads: qualifiedSessions.size,
        callsBooked: bookedSessions.size,
      },
      dailySeries,
      topPages,
      topSources,
      topLocations,
      devices,
      browsers,
      quizFunnel,
      recentActivity,
    },
    { status: 200, headers },
  );
}
