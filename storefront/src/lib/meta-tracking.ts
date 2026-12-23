export const PRIVACY_OPT_OUT_KEY = "sa_privacy_opt_out";
export const PRIVACY_CHANGE_EVENT = "sa:privacy-change";
export const OPEN_PRIVACY_CHOICES_EVENT = "sa:open-privacy-choices";

export type MetaStandardEventName =
  | "PageView"
  | "ViewContent"
  | "InitiateCheckout"
  | "Lead"
  | "Schedule"
  | "Purchase";

export interface TrackMetaEventInput {
  eventName: MetaStandardEventName;
  value?: number;
  currency?: string;
  contentName?: string;
  email?: string;
  externalId?: string;
  eventId?: string;
}

type FbqFn = (
  command: "init" | "track" | "trackCustom",
  eventOrPixelId: string,
  params?: Record<string, unknown>,
  options?: { eventID?: string },
) => void;

declare global {
  interface Window {
    fbq?: FbqFn;
  }
}

function readBrowserCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function isGpcActive(): boolean {
  if (typeof navigator === "undefined") return false;
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

export function getManualTrackingOptOut(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.localStorage.getItem(PRIVACY_OPT_OUT_KEY) === "1") {
      return true;
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }
  return readBrowserCookie(PRIVACY_OPT_OUT_KEY) === "1";
}

export function isTrackingOptedOut(): boolean {
  if (typeof window === "undefined") return false;
  if (isGpcActive()) return true;
  return getManualTrackingOptOut();
}

export function setTrackingOptOut(optOut: boolean): void {
  if (typeof window === "undefined") return;

  try {
    if (optOut) {
      window.localStorage.setItem(PRIVACY_OPT_OUT_KEY, "1");
    } else {
      window.localStorage.removeItem(PRIVACY_OPT_OUT_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }

  if (typeof document !== "undefined") {
    if (optOut) {
      document.cookie = `${PRIVACY_OPT_OUT_KEY}=1; path=/; max-age=31536000; SameSite=Lax`;
      // Clear click-ID cookie when the visitor opts out
      document.cookie = "_fbc=; path=/; max-age=0; SameSite=Lax";
    } else {
      document.cookie = `${PRIVACY_OPT_OUT_KEY}=0; path=/; max-age=0; SameSite=Lax`;
    }
  }

  window.dispatchEvent(new CustomEvent(PRIVACY_CHANGE_EVENT, { detail: { optOut } }));
}

export function openPrivacyChoices(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_PRIVACY_CHOICES_EVENT));
}

export function generateMetaEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sa_${Date.now()}_${Math.random().toString(16).slice(2, 12)}`;
}

export async function trackMetaEvent(input: TrackMetaEventInput): Promise<string | null> {
  if (typeof window === "undefined" || isTrackingOptedOut()) {
    return null;
  }

  const eventId = input.eventId || generateMetaEventId();

  const pixelParams: Record<string, unknown> = {};
  if (typeof input.value === "number" && Number.isFinite(input.value)) {
    pixelParams.value = input.value;
    pixelParams.currency = (input.currency || "USD").toUpperCase();
  } else if (input.currency) {
    pixelParams.currency = input.currency.toUpperCase();
  }
  if (input.contentName) {
    pixelParams.content_name = input.contentName;
  }

  try {
    if (typeof window.fbq === "function") {
      window.fbq("track", input.eventName, pixelParams, { eventID: eventId });
    }
  } catch {
    // Never let ad-blocker or pixel errors affect user actions
  }

  try {
    void fetch("/api/meta/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        eventName: input.eventName,
        eventId,
        value: input.value,
        currency: input.currency,
        contentName: input.contentName,
        email: input.email,
        externalId: input.externalId,
        eventSourceUrl: window.location.href,
      }),
    }).catch(() => {
      // Fire-and-forget CAPI ping
    });
  } catch {
    // Never block UI interactions on network telemetry errors
  }

  return eventId;
}
