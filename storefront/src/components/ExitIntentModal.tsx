"use client";

import { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, X } from "lucide-react";

const STORAGE_KEY = "sa_exit_modal_seen_v2";
const COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;
const MIN_DWELL_MS = 25_000;
const BLOCKED_PATHS = [
  "/start",
  "/pilot",
  "/kickoff",
  "/brief",
  "/terms",
  "/privacy",
  "/trust",
  "/legal",
  "/dashboard",
  "/connect",
  "/login",
  "/signup",
];

export function ExitIntentModal() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const isBlockedRoute = BLOCKED_PATHS.some((p) => pathname?.startsWith(p));

  const dismiss = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || isBlockedRoute) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get("previewExitModal") === "1") {
      setOpen(true);
      return;
    }

    if (window.innerWidth < 1024) return;

    try {
      const lastSeen = Number(window.localStorage.getItem(STORAGE_KEY) || "0");
      if (lastSeen && Date.now() - lastSeen < COOLDOWN_MS) return;
    } catch {
      // continue if storage unavailable
    }

    let dwellReady = false;
    let scrollReady = false;
    let triggered = false;

    const timer = window.setTimeout(() => {
      dwellReady = true;
    }, MIN_DWELL_MS);

    const onScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0 || window.scrollY / scrollable >= 0.3) {
        scrollReady = true;
      }
    };

    const onMouseLeave = (e: MouseEvent) => {
      if (triggered || !dwellReady || !scrollReady) return;
      if (e.clientY <= 8) {
        triggered = true;
        setOpen(true);
        try {
          window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
        } catch {
          // ignore
        }
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mouseout", onMouseLeave);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseout", onMouseLeave);
    };
  }, [isBlockedRoute]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, dismiss]);

  if (!open || isBlockedRoute) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-modal-title"
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 bg-[#1e1c1a]/55 backdrop-blur-[3px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="w-full max-w-lg bg-[#f6f4ef] text-[#1e1c1a] border border-[#1e1c1a]/[0.14] rounded-3xl shadow-[0_28px_72px_rgba(30,28,26,0.28)] p-7 sm:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#945b3a] tracking-[0.02em] mb-1.5">
              Before you go
            </p>
            <h2
              id="exit-modal-title"
              className="text-2xl sm:text-3xl font-serif font-medium tracking-[-0.02em] text-[#1e1c1a]"
            >
              See where your acquisition funnel leaks buyers.
            </h2>
            <p className="text-sm text-[#5a564f] mt-2 leading-relaxed">
              Take our 60-second fit check. We map your offer math and show whether paid
              acquisition can put qualified calls on your calendar in 14–21 days.
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close modal"
            className="p-2 rounded-xl text-[#78736a] hover:text-[#1e1c1a] hover:bg-[#edeae2] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              dismiss();
              router.push("/start");
            }}
            className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#211f1d] hover:bg-[#312e2b] text-[#f6f4ef] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Start 60-Second Fit Check</span>
            <ArrowRight className="w-4 h-4 text-[#d8b796]" />
          </button>
          <button
            type="button"
            onClick={() => {
              dismiss();
              router.push("/pricing");
            }}
            className="min-h-[48px] px-5 py-3 rounded-xl bg-[#fcfbf8] border border-[#1e1c1a]/14 hover:bg-[#edeae2] text-[#1e1c1a] text-sm font-medium cursor-pointer transition-colors"
          >
            View Pricing
          </button>
        </div>
      </div>
    </div>
  );
}
