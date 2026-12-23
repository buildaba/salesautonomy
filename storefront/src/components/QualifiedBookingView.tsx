"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Calendar, Check, ExternalLink, ShieldCheck } from "lucide-react";
import { trackMetaEvent } from "@/lib/meta-tracking";

interface QualifiedBookingViewProps {
  token: string;
  rid: string;
  name: string;
  email: string;
  website: string;
  model: string;
  leak: string;
  revenueBand: string;
  recommendedOffer: "acquisition-engine" | "full-revenue-engine";
  calcomBaseUrl: string;
}

export function QualifiedBookingView({
  token,
  rid,
  name,
  email,
  website,
  model,
  leak,
  revenueBand,
  recommendedOffer,
  calcomBaseUrl,
}: QualifiedBookingViewProps) {
  const [commitment, setCommitment] = useState<number>(9);
  const [booked, setBooked] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const leadFiredRef = useRef(false);
  const scheduleFiredRef = useRef(false);

  // Fire Meta Lead STRICTLY on this verified qualified route (never on submit click or unqualified route)
  useEffect(() => {
    if (leadFiredRef.current) return;
    leadFiredRef.current = true;

    const dedupeKey = `sa_meta_lead_fired_${rid}`;
    try {
      if (window.sessionStorage.getItem(dedupeKey) === "1") return;
      window.sessionStorage.setItem(dedupeKey, "1");
    } catch {
      // ignore storage restrictions
    }

    void trackMetaEvent({
      eventName: "Lead",
      value: recommendedOffer === "full-revenue-engine" ? 15000 : 7500,
      currency: "USD",
      contentName:
        recommendedOffer === "full-revenue-engine"
          ? "Qualified Full Revenue Engine Fit"
          : "Qualified Acquisition Engine Fit",
      email,
      externalId: rid,
      eventId: `lead_${rid}`,
    });
  }, [rid, email, recommendedOffer]);

  const confirmBooking = async (bookingUid?: string) => {
    if (scheduleFiredRef.current) return;
    scheduleFiredRef.current = true;
    setConfirming(true);

    void trackMetaEvent({
      eventName: "Schedule",
      value: recommendedOffer === "full-revenue-engine" ? 15000 : 7500,
      currency: "USD",
      contentName: "25-Minute Acquisition Working Session",
      email,
      externalId: rid,
      eventId: `sched_${rid}`,
    });

    try {
      await fetch("/api/quiz/booked", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          commitmentScore: commitment,
          bookingUid: bookingUid || null,
        }),
      });
    } catch {
      // non-fatal
    } finally {
      setConfirming(false);
      setBooked(true);
    }
  };

  // Listen for Cal.com iframe postMessage booking completion events
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== "https://cal.com" &&
        event.origin !== "https://app.cal.com"
      ) {
        return;
      }
      const data = event.data as Record<string, unknown> | string | null;
      if (!data) return;
      const serialized = typeof data === "string" ? data : JSON.stringify(data);
      if (/bookingSuccessful|__cal_booking_successful/i.test(serialized)) {
        const uid =
          typeof data === "object" && data && typeof data.uid === "string"
            ? data.uid
            : undefined;
        void confirmBooking(uid);
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commitment, token]);

  const calUrl = new URL(calcomBaseUrl);
  calUrl.searchParams.set("embed", "true");
  calUrl.searchParams.set("layout", "month_view");
  calUrl.searchParams.set("theme", "light");
  if (name) calUrl.searchParams.set("name", name);
  if (email) calUrl.searchParams.set("email", email);
  if (website || leak) {
    calUrl.searchParams.set(
      "notes",
      `${website ? `Site: ${website} | ` : ""}${model} (${revenueBand}) | Leak: ${leak} | Commitment: ${commitment}/10`,
    );
  }
  const embedSrc = calUrl.toString();

  const directUrl = new URL(calcomBaseUrl);
  if (name) directUrl.searchParams.set("name", name);
  if (email) directUrl.searchParams.set("email", email);

  const offerTitle =
    recommendedOffer === "full-revenue-engine"
      ? "Full B2B Revenue Engine ($15k–$25k Pilot)"
      : "Autonomous Acquisition Engine ($7.5k–$10k Setup + $3.5k–$5k/mo)";

  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pt-28 pb-24 px-5 sm:px-6 paper-grain">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#834e30] bg-[#f4ebe4] border border-[#e3cfc1] px-3 py-1 rounded-full mb-4">
            <Check className="w-3.5 h-3.5" />
            <span>You Qualify &middot; Recommended Track: {offerTitle}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.024em] leading-[1.08] text-[#1e1c1a]">
            Pick your 25-minute working session inside the next 72 hours.
          </h1>
          <p className="text-sm sm:text-base text-[#5a564f] mt-3 leading-relaxed">
            We will review <strong>{website || "your site"}</strong> ahead of time and map your
            unit economics, funnel structure, and launch timeline live. No slide decks.
          </p>
        </div>

        {booked ? (
          <div className="rounded-3xl bg-[#fcfbf8] border border-[#945b3a]/30 p-8 sm:p-10 space-y-5 shadow-[0_14px_40px_rgba(30,28,26,0.06)]">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#834e30] bg-[#f4ebe4] border border-[#e3cfc1] px-3 py-1 rounded-md">
              <Calendar className="w-3.5 h-3.5" />
              <span>Working Session Confirmed</span>
            </div>
            <h2 className="text-3xl font-serif font-medium text-[#1e1c1a]">
              You&apos;re booked, {name.split(" ")[0] || "friend"}. Check your inbox in 5 minutes.
            </h2>
            <p className="text-sm sm:text-base text-[#5a564f] leading-relaxed max-w-2xl">
              We are sending a short plain-text note to{" "}
              <strong className="text-[#1e1c1a]">{email}</strong>. Hit reply with{" "}
              <strong className="text-[#1e1c1a]">&ldquo;Yes&rdquo;</strong> so we lock your slot
              and prepare your pre-call funnel audit.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                href="/pricing"
                className="px-5 py-2.5 rounded-xl bg-[#211f1d] text-[#f6f4ef] hover:bg-[#312e2b] text-sm font-medium transition-colors"
              >
                Review Full Pricing
              </Link>
              <Link
                href="/#live-proof"
                className="px-5 py-2.5 rounded-xl bg-[#f6f4ef] border border-[#1e1c1a]/14 hover:bg-[#edeae2] text-[#1e1c1a] text-sm font-medium transition-colors"
              >
                Inspect Live Proof
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 1-10 Show-Up Commitment Selector */}
            <div className="rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.09] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-[#1e1c1a]">
                  Quick commitment check (1–10)
                </div>
                <p className="text-xs text-[#5a564f] mt-0.5">
                  How committed are you to showing up live for the slot you pick?
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[7, 8, 9, 10].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setCommitment(num)}
                    className={`w-10 h-9 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      commitment === num
                        ? "bg-[#211f1d] text-[#f6f4ef] border-[#211f1d]"
                        : "bg-[#f6f4ef] text-[#1e1c1a] border-[#1e1c1a]/12 hover:border-[#945b3a]/40"
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            {/* Embedded Cal.com 72-Hour-Capped Calendar */}
            <div className="rounded-3xl bg-white border border-[#1e1c1a]/[0.1] overflow-hidden shadow-[0_14px_40px_rgba(30,28,26,0.06)]">
              <div className="px-5 py-3.5 bg-[#edeae2]/85 border-b border-[#1e1c1a]/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#1e1c1a] inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#945b3a]" />
                  <span>25-Minute Acquisition Working Session &middot; Next 72 Hours Only</span>
                </span>
                <a
                  href={directUrl.toString()}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#945b3a] hover:text-[#1e1c1a] font-medium"
                >
                  <span>Open in new tab</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <iframe
                src={embedSrc}
                title="Book 25-Minute Acquisition Working Session"
                className="w-full min-h-[680px] border-0 bg-white"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#5a564f]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#945b3a]" />
                <span>Calendar capped to 3 rolling days so every slot stays fresh.</span>
              </span>
              <button
                type="button"
                disabled={confirming}
                onClick={() => void confirmBooking()}
                className="text-[#945b3a] hover:text-[#1e1c1a] font-medium underline underline-offset-4 cursor-pointer text-left sm:text-right"
              >
                {confirming ? "Confirming…" : "Booked in a new tab? Click here to lock prep email"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
