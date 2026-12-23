"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { ShieldCheck, X, Check } from "lucide-react";
import {
  OPEN_PRIVACY_CHOICES_EVENT,
  PRIVACY_CHANGE_EVENT,
  generateMetaEventId,
  getManualTrackingOptOut,
  isGpcActive,
  isTrackingOptedOut,
  openPrivacyChoices,
  setTrackingOptOut,
  trackMetaEvent,
} from "@/lib/meta-tracking";

const FBCLID_RE = /^[A-Za-z0-9._-]{4,256}$/;
const PIXEL_ID_RE = /^\d{5,25}$/;

type ConsentSnapshot = "ssr" | "gpc" | "manual_opt_out" | "active";

function subscribeConsent(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(PRIVACY_CHANGE_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(PRIVACY_CHANGE_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function getClientConsentSnapshot(): ConsentSnapshot {
  if (isGpcActive()) return "gpc";
  if (getManualTrackingOptOut()) return "manual_opt_out";
  return "active";
}

function getServerConsentSnapshot(): ConsentSnapshot {
  return "ssr";
}

function captureFbclidCookie(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (isTrackingOptedOut()) return;

  try {
    const params = new URLSearchParams(window.location.search);
    const fbclid = params.get("fbclid")?.trim();
    if (!fbclid || !FBCLID_RE.test(fbclid)) return;

    const fbcValue = `fb.1.${Date.now()}.${fbclid}`;
    document.cookie = `_fbc=${encodeURIComponent(fbcValue)}; path=/; max-age=7776000; SameSite=Lax`;
  } catch {
    // Ignore malformed query strings
  }
}

export function MetaPixelConsent({ nonce }: { nonce?: string }) {
  const rawPixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || "";
  const pixelId = PIXEL_ID_RE.test(rawPixelId) ? rawPixelId : "";
  const pathname = usePathname();

  const consent = useSyncExternalStore(
    subscribeConsent,
    getClientConsentSnapshot,
    getServerConsentSnapshot,
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [initialEventId] = useState<string>(() => generateMetaEventId());

  const initialCapiSentRef = useRef(false);
  const lastTrackedPathRef = useRef<string | null>(null);

  const mounted = consent !== "ssr";
  const gpcActive = consent === "gpc";
  const manualOptOut = consent === "manual_opt_out";
  const effectiveOptOut = gpcActive || manualOptOut;
  const shouldLoadPixel = mounted && Boolean(pixelId) && !effectiveOptOut;

  // Capture fbclid click ID cookie on arrival only when not opted out
  useEffect(() => {
    if (consent === "active") {
      captureFbclidCookie();
    }
  }, [consent, pathname]);

  // Listen for footer/privacy page "Your Privacy Choices" triggers
  useEffect(() => {
    const handleOpenModal = () => setModalOpen(true);
    window.addEventListener(OPEN_PRIVACY_CHOICES_EVENT, handleOpenModal);
    return () => {
      window.removeEventListener(OPEN_PRIVACY_CHOICES_EVENT, handleOpenModal);
    };
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalOpen]);

  // Send matching deduplicated server CAPI PageView for initial page load
  useEffect(() => {
    if (!shouldLoadPixel || initialCapiSentRef.current) return;
    initialCapiSentRef.current = true;
    lastTrackedPathRef.current = pathname;

    void fetch("/api/meta/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        eventName: "PageView",
        eventId: initialEventId,
        eventSourceUrl: window.location.href,
      }),
    }).catch(() => {
      // Ignore transient network errors
    });
  }, [shouldLoadPixel, pathname, initialEventId]);

  // Track subsequent client-side route changes with deduplicated pixel + CAPI PageView
  useEffect(() => {
    if (!shouldLoadPixel || !initialCapiSentRef.current) return;
    if (lastTrackedPathRef.current === pathname) return;
    lastTrackedPathRef.current = pathname;
    void trackMetaEvent({ eventName: "PageView" });
  }, [pathname, shouldLoadPixel]);

  const handleToggleOptOut = () => {
    if (gpcActive) return;
    setTrackingOptOut(!manualOptOut);
  };

  const initScriptContent = shouldLoadPixel
    ? [
        "!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?",
        "n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;",
        "n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;",
        "t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,",
        "document,'script','https://connect.facebook.net/en_US/fbevents.js');",
        `window.fbq('init','${pixelId}');`,
        `window.fbq('track','PageView',{},{eventID:'${initialEventId}'});`,
      ].join("")
    : "";

  return (
    <>
      {shouldLoadPixel && (
        <Script id="meta-pixel-init" strategy="afterInteractive" nonce={nonce}>
          {initScriptContent}
        </Script>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/55 backdrop-blur-[2px] p-4"
          onClick={() => setModalOpen(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="privacy-choices-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-[#f6f4ef] border border-[#1e1c1a]/15 text-[#1e1c1a] p-6 sm:p-8 shadow-[0_24px_64px_rgba(30,28,26,0.22)]"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#945b3a] mb-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>CPRA &amp; Global Privacy Control</span>
                </div>
                <h2
                  id="privacy-choices-title"
                  className="text-2xl font-serif font-medium tracking-tight text-[#1e1c1a]"
                >
                  Your Privacy Choices
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close privacy choices"
                className="p-2 rounded-xl text-[#5c5852] hover:text-[#141413] hover:bg-black/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[#5c5852] leading-relaxed mb-5">
              We use the Meta Pixel and server-side Conversions API to measure ad performance. We
              never sell visitor details for money. You control ad measurement below.
            </p>

            {/* GPC Status Box */}
            <div className="rounded-2xl bg-white border border-black/10 p-4 mb-4">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-[#141413]">
                  Global Privacy Control (GPC)
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                    gpcActive
                      ? "bg-[#f4ebe4] text-[#834e30] border border-[#e3cfc1]"
                      : "bg-[#edeae2] text-[#5a564f] border border-[#1e1c1a]/10"
                  }`}
                >
                  {gpcActive && <Check className="w-3 h-3 text-[#945b3a]" />}
                  <span>{gpcActive ? "Signal Detected" : "Not Detected"}</span>
                </span>
              </div>
              <p className="text-xs text-[#5c5852] leading-relaxed">
                {gpcActive
                  ? "Your browser sent a GPC opt-out signal. We honor it automatically and block all Meta Pixel and Conversions API events."
                  : "If you enable Global Privacy Control in your browser, we honor it right away on every visit."}
              </p>
            </div>

            {/* Instant Ad Measurement Opt-Out Toggle */}
            <div className="rounded-2xl bg-white border border-black/10 p-4 mb-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-[#141413]">
                    Opt Out of Cross-Context Ad Measurement
                  </div>
                  <p className="text-xs text-[#5c5852] leading-relaxed mt-1">
                    Stops Meta Pixel scripts, click-ID cookies, and server-side Conversions API
                    events on this browser.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={effectiveOptOut}
                  disabled={gpcActive}
                  onClick={handleToggleOptOut}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    effectiveOptOut ? "bg-[#945b3a]" : "bg-black/20"
                  } ${gpcActive ? "opacity-70 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  <span className="sr-only">Opt out of cross-context ad measurement</span>
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      effectiveOptOut ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
              <div className="mt-3 pt-2.5 border-t border-black/[0.07] text-[11px] font-medium text-[#945b3a]">
                {effectiveOptOut
                  ? "Status: Opted out. Zero Meta ad events fire from this browser."
                  : "Status: Standard ad measurement active."}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <Link
                  href="/privacy"
                  onClick={() => setModalOpen(false)}
                  className="text-[#945b3a] font-medium underline underline-offset-4 hover:text-[#1e1c1a]"
                >
                  Privacy Policy
                </Link>
                <Link
                  href="/privacy#opt-out"
                  onClick={() => setModalOpen(false)}
                  className="text-[#945b3a] font-medium underline underline-offset-4 hover:text-[#1e1c1a]"
                >
                  Company Domain Removal
                </Link>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs font-medium transition-colors cursor-pointer"
              >
                Save &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function PrivacyChoicesButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => openPrivacyChoices()}
      className={
        className ||
        "inline-flex items-center gap-1.5 text-left text-inherit hover:text-[#141413] transition-colors cursor-pointer"
      }
    >
      Your Privacy Choices
    </button>
  );
}
