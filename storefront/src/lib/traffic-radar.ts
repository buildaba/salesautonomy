"use client";

export type RadarEventType = "pageview" | "cta_click" | "quiz_step" | "outbound_click";

export interface RadarAttribution {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  ref?: string;
  campaign_id?: string;
  adset_id?: string;
  ad_id?: string;
}

const SESSION_KEY = "sa_radar_session_v1";
const ATTR_KEY = "sa_acquisition_utm_v1";
const REFERRER_KEY = "sa_radar_initial_ref_v1";

const ATTR_KEYS: Array<keyof RadarAttribution> = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "ref",
  "campaign_id",
  "adset_id",
  "ad_id",
];

function createRandomSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `ses_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  }
  return `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Returns a stable anonymous cookieless session ID persisted in sessionStorage
 * for the duration of the browser tab session.
 */
export function getOrCreateRadarSessionId(): string {
  if (typeof window === "undefined") return "ses_ssr";
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY)?.trim();
    if (existing && /^ses_[A-Za-z0-9_-]{8,40}$/.test(existing)) {
      return existing;
    }
    const created = createRandomSessionId();
    window.sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return createRandomSessionId();
  }
}

/**
 * Captures and persists UTM + Meta ad attribution parameters in sessionStorage
 * so downstream quiz submissions and events retain first-touch source data.
 */
export function getOrCaptureRadarAttribution(): RadarAttribution {
  if (typeof window === "undefined") return {};
  let stored: RadarAttribution = {};
  try {
    const raw = window.sessionStorage.getItem(ATTR_KEY);
    if (raw) stored = JSON.parse(raw) as RadarAttribution;
  } catch {
    stored = {};
  }

  try {
    const sp = new URLSearchParams(window.location.search);
    let changed = false;
    for (const key of ATTR_KEYS) {
      const val = sp.get(key)?.trim();
      if (val) {
        stored[key] = val.slice(0, 120);
        changed = true;
      }
    }
    if (changed) {
      window.sessionStorage.setItem(ATTR_KEY, JSON.stringify(stored));
    }
  } catch {
    // ignore storage / query parsing errors
  }

  return stored;
}

/**
 * Captures the external document.referrer host on first arrival in the tab session
 * and returns it on subsequent SPA route transitions.
 */
export function getInitialReferrerHost(): string {
  if (typeof window === "undefined" || typeof document === "undefined") return "direct";

  try {
    const saved = window.sessionStorage.getItem(REFERRER_KEY)?.trim();
    if (saved) return saved;
  } catch {
    // ignore
  }

  let host = "direct";
  const rawRef = document.referrer?.trim();
  if (rawRef) {
    try {
      const parsed = new URL(rawRef);
      const h = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (h && h !== "salesautonomy.com" && h !== "localhost" && h !== "127.0.0.1") {
        host = h.slice(0, 120);
      }
    } catch {
      host = "direct";
    }
  }

  try {
    window.sessionStorage.setItem(REFERRER_KEY, host);
  } catch {
    // ignore
  }
  return host;
}

/**
 * Emits a first-party, non-blocking Traffic Radar beacon to `/api/radar`.
 * Uses `navigator.sendBeacon` when available so outbound clicks never lose events.
 */
export function trackRadarEvent(params: {
  eventType: RadarEventType;
  path?: string;
  eventName?: string;
  metadata?: Record<string, string | number | boolean>;
}): void {
  if (typeof window === "undefined") return;

  const sessionId = getOrCreateRadarSessionId();
  const attribution = getOrCaptureRadarAttribution();
  const referrerHost = getInitialReferrerHost();
  const pathname = (params.path || window.location.pathname || "/").split("?")[0].slice(0, 180);

  const payload = JSON.stringify({
    eventType: params.eventType,
    path: pathname,
    eventName: params.eventName?.slice(0, 100),
    sessionId,
    referrerHost,
    viewportW: typeof window.innerWidth === "number" ? window.innerWidth : undefined,
    viewportH: typeof window.innerHeight === "number" ? window.innerHeight : undefined,
    attribution,
    metadata: params.metadata,
  });

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/radar", blob)) {
        return;
      }
    }
  } catch {
    // fallback to keepalive fetch
  }

  void fetch("/api/radar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: payload,
  }).catch(() => {
    // Never interrupt user browsing on telemetry errors
  });
}
