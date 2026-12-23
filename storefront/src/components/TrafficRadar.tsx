"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackRadarEvent } from "@/lib/traffic-radar";

/**
 * First-Party Traffic Radar beacon.
 * Mounted once in RootLayout. Sends cookieless, ad-blocker-proof pageviews and
 * high-intent CTA clicks strictly to our own `/api/radar` endpoint.
 */
export function TrafficRadar() {
  const pathname = usePathname();
  const lastSentRef = useRef<{ path: string; ts: number } | null>(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/radar")) return;
    const now = Date.now();
    // Dedupe React StrictMode double-mounts within 800ms on the same path
    if (
      lastSentRef.current &&
      lastSentRef.current.path === pathname &&
      now - lastSentRef.current.ts < 800
    ) {
      return;
    }
    lastSentRef.current = { path: pathname, ts: now };

    trackRadarEvent({
      eventType: "pageview",
      path: pathname,
    });
  }, [pathname]);

  // Capture high-intent CTA and outbound Cal.com / scottleese.com clicks globally
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (window.location.pathname.startsWith("/radar")) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const anchor = target.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      const rawHref = anchor.getAttribute("href") || "";
      if (!rawHref || rawHref.startsWith("#")) return;

      if (rawHref.startsWith("/start")) {
        trackRadarEvent({
          eventType: "cta_click",
          eventName: "cta:start_quiz",
          metadata: { target: rawHref.slice(0, 80) },
        });
      } else if (rawHref.startsWith("/pricing")) {
        trackRadarEvent({
          eventType: "cta_click",
          eventName: "cta:pricing",
          metadata: { target: rawHref.slice(0, 80) },
        });
      } else if (/^https?:\/\/cal\.com\//i.test(rawHref)) {
        trackRadarEvent({
          eventType: "outbound_click",
          eventName: "outbound:cal_booking",
          metadata: { target: "cal.com" },
        });
      } else if (/^https?:\/\/(www\.)?scottleese\.com/i.test(rawHref)) {
        trackRadarEvent({
          eventType: "outbound_click",
          eventName: "outbound:scottleese_proof",
          metadata: { target: "scottleese.com" },
        });
      }
    };

    document.addEventListener("click", handleClick, { capture: true, passive: true });
    return () => {
      document.removeEventListener("click", handleClick, { capture: true });
    };
  }, []);

  return null;
}
