"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Globe,
  KeyRound,
  LogOut,
  Mail,
  Monitor,
  MousePointerClick,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Users,
} from "lucide-react";

interface RadarSummary {
  windowDays: number;
  generatedAt: string;
  totals: {
    pageviews: number;
    uniqueVisitors: number;
    sessions: number;
    quizEntries: number;
    ctaClicks: number;
    outboundClicks: number;
    qualifiedLeads: number;
    callsBooked: number;
  };
  dailySeries: Array<{
    date: string;
    pageviews: number;
    uniqueVisitors: number;
    quizEntries: number;
  }>;
  topPages: Array<{ path: string; pageviews: number; uniqueVisitors: number }>;
  topSources: Array<{
    source: string;
    medium: string;
    pageviews: number;
    uniqueVisitors: number;
    quizEntries: number;
  }>;
  topLocations: Array<{ location: string; uniqueVisitors: number; pageviews: number }>;
  devices: Array<{ device: string; count: number }>;
  browsers: Array<{ browser: string; count: number }>;
  quizFunnel: Array<{ key: string; label: string; sessions: number }>;
  recentActivity: Array<{
    eventType: string;
    path: string;
    eventName: string | null;
    source: string;
    campaign: string | null;
    location: string;
    device: string;
    browser: string;
    occurredAt: string;
  }>;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function formatShortDate(yyyyMmDd: string): string {
  const parts = yyyyMmDd.split("-");
  if (parts.length !== 3) return yyyyMmDd;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

export function TrafficRadarDashboard() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [emailOtpEnabled, setEmailOtpEnabled] = useState(true);
  const [passcodeEnabled, setPasscodeEnabled] = useState(false);

  const [authMode, setAuthMode] = useState<"email" | "passcode">("email");
  const [codeSent, setCodeSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [passcode, setPasscode] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [windowDays, setWindowDays] = useState<1 | 7 | 30>(7);
  const [loadingData, setLoadingData] = useState(false);
  const [summary, setSummary] = useState<RadarSummary | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  const loadSummary = useCallback(async (days: 1 | 7 | 30) => {
    setLoadingData(true);
    setDataError(null);
    try {
      const res = await fetch(`/api/radar/summary?days=${days}`, { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const json = (await res.json()) as { ok?: boolean; error?: string } & Partial<RadarSummary>;
      if (!res.ok || !json.ok) {
        setDataError(json.error || "Could not load traffic data.");
        return;
      }
      setSummary(json as RadarSummary);
    } catch {
      setDataError("Connection dropped while loading traffic data.");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/radar/auth", { cache: "no-store" });
        const data = (await res.json()) as {
          authenticated?: boolean;
          emailOtpEnabled?: boolean;
          passcodeEnabled?: boolean;
        };
        if (!active) return;
        const isAuthed = Boolean(data.authenticated);
        setAuthenticated(isAuthed);
        setEmailOtpEnabled(Boolean(data.emailOtpEnabled));
        setPasscodeEnabled(Boolean(data.passcodeEnabled));
        if (!data.emailOtpEnabled && data.passcodeEnabled) {
          setAuthMode("passcode");
        }
      } catch {
        // stay on login gate
      } finally {
        if (active) setCheckingAuth(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    void loadSummary(windowDays);
  }, [authenticated, windowDays, loadSummary]);

  const handleRequestCode = async () => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthMessage(null);
    try {
      const res = await fetch("/api/radar/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_code" }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setAuthError(data.error || "Could not send sign-in code.");
        return;
      }
      setCodeSent(true);
      setAuthMessage(data.message || "Code sent to your founder inbox.");
    } catch {
      setAuthError("Network error while sending code.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/radar/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_code", code: otpCode }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setAuthError(data.error || "Invalid or expired code.");
        return;
      }
      setAuthenticated(true);
      setOtpCode("");
    } catch {
      setAuthError("Network error while verifying code.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/radar/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_passcode", passcode }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setAuthError(data.error || "Invalid passcode.");
        return;
      }
      setAuthenticated(true);
      setPasscode("");
    } catch {
      setAuthError("Network error while signing in.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/radar/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    }).catch(() => {});
    setAuthenticated(false);
    setSummary(null);
    setCodeSent(false);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] flex items-center justify-center px-6">
        <div className="flex items-center gap-2.5 text-sm text-[#5a564f]">
          <RefreshCw className="w-4 h-4 animate-spin text-[#945b3a]" />
          <span>Checking session…</span>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] flex items-center justify-center px-5 py-16">
        <div className="w-full max-w-md rounded-3xl bg-[#fcfbf8] border border-[#1e1c1a]/12 p-7 sm:p-9 shadow-[0_18px_50px_rgba(30,28,26,0.08)]">
          <div className="flex items-center justify-between gap-3 mb-6">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#945b3a]">
              <ShieldCheck className="w-4 h-4" />
              <span>Private Founder View</span>
            </div>
            <Link
              href="/"
              className="text-xs text-[#6b665e] hover:text-[#1e1c1a] transition-colors inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Site</span>
            </Link>
          </div>

          <h1 className="font-serif text-3xl font-medium tracking-tight text-[#1e1c1a] mb-2">
            Traffic Radar
          </h1>
          <p className="text-sm text-[#5a564f] leading-relaxed mb-6">
            First-party visitors, sources, and <code className="text-xs">/start</code> quiz drop-off
            for <strong>salesautonomy.com</strong>.
          </p>

          {emailOtpEnabled && passcodeEnabled && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#edeae2] mb-5 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("email");
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  authMode === "email"
                    ? "bg-[#fcfbf8] text-[#1e1c1a] shadow-sm"
                    : "text-[#6b665e] hover:text-[#1e1c1a]"
                }`}
              >
                Email Code
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("passcode");
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  authMode === "passcode"
                    ? "bg-[#fcfbf8] text-[#1e1c1a] shadow-sm"
                    : "text-[#6b665e] hover:text-[#1e1c1a]"
                }`}
              >
                Passcode
              </button>
            </div>
          )}

          {authError && (
            <div className="mb-4 rounded-xl bg-[#fdf1ed] border border-[#d69580] px-3.5 py-2.5 text-xs text-[#8a2c17]">
              {authError}
            </div>
          )}
          {authMessage && (
            <div className="mb-4 rounded-xl bg-[#f4ebe4] border border-[#d8b796] px-3.5 py-2.5 text-xs text-[#6f4126]">
              {authMessage}
            </div>
          )}

          {authMode === "email" ? (
            <div className="space-y-4">
              {!codeSent ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleRequestCode}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1e1c1a] hover:bg-[#312e2b] disabled:opacity-60 text-[#f6f4ef] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  <span>{authBusy ? "Sending code…" : "Email Me a 6-Digit Sign-In Code"}</span>
                </button>
              ) : (
                <form onSubmit={handleVerifyCode} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="radar-otp"
                      className="block text-xs font-medium text-[#5a564f] mb-1.5"
                    >
                      6-Digit Code
                    </label>
                    <input
                      id="radar-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      className="w-full rounded-xl border border-[#1e1c1a]/18 bg-white px-4 py-3 text-center text-xl font-mono tracking-[0.25em] text-[#1e1c1a] focus:border-[#945b3a] focus:outline-none"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy || otpCode.length < 6}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#945b3a] hover:bg-[#7d4b2f] disabled:opacity-60 text-[#fcfbf8] text-sm font-medium transition-colors cursor-pointer"
                  >
                    {authBusy ? "Verifying…" : "Open Traffic Radar"}
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleRequestCode}
                    className="w-full text-xs text-[#6b665e] hover:text-[#1e1c1a] py-1 cursor-pointer"
                  >
                    Resend code
                  </button>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleVerifyPasscode} className="space-y-3.5">
              <div>
                <label
                  htmlFor="radar-passcode"
                  className="block text-xs font-medium text-[#5a564f] mb-1.5"
                >
                  Founder Passcode
                </label>
                <input
                  id="radar-passcode"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter RADAR_PASSCODE"
                  className="w-full rounded-xl border border-[#1e1c1a]/18 bg-white px-4 py-3 text-sm text-[#1e1c1a] focus:border-[#945b3a] focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={authBusy || !passcode}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1e1c1a] hover:bg-[#312e2b] disabled:opacity-60 text-[#f6f4ef] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>{authBusy ? "Checking…" : "Unlock Traffic Radar"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const maxDailyPv = Math.max(1, ...(summary?.dailySeries.map((d) => d.pageviews) || [1]));
  const maxFunnelSessions = Math.max(1, ...(summary?.quizFunnel.map((s) => s.sessions) || [1]));
  const totalDeviceCount = Math.max(
    1,
    (summary?.devices || []).reduce((acc, d) => acc + d.count, 0),
  );

  // Identify steepest step drop-off in /start quiz
  let steepestLeakLabel: string | null = null;
  if (summary && summary.quizFunnel.length >= 2) {
    let maxDrop = 0;
    for (let i = 1; i < summary.quizFunnel.length; i += 1) {
      const prev = summary.quizFunnel[i - 1].sessions;
      const curr = summary.quizFunnel[i].sessions;
      if (prev > 0 && prev - curr > maxDrop) {
        maxDrop = prev - curr;
        steepestLeakLabel = summary.quizFunnel[i].label;
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pb-20">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-[#f6f4ef]/95 backdrop-blur border-b border-[#1e1c1a]/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 rounded-xl border border-[#1e1c1a]/10 bg-[#fcfbf8] hover:border-[#945b3a]/40 text-[#5a564f] hover:text-[#1e1c1a] transition-colors"
              aria-label="Back to site"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                <h1 className="font-serif text-xl sm:text-2xl font-medium tracking-tight">
                  First-Party Traffic Radar
                </h1>
              </div>
              <p className="text-xs text-[#6b665e]">
                salesautonomy.com · Cookieless · Zero ad-blocker loss
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-[#edeae2] p-1 text-xs font-medium">
              {([1, 7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setWindowDays(d)}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    windowDays === d
                      ? "bg-[#fcfbf8] text-[#1e1c1a] shadow-sm"
                      : "text-[#6b665e] hover:text-[#1e1c1a]"
                  }`}
                >
                  {d === 1 ? "24h" : `${d}d`}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={loadingData}
              onClick={() => void loadSummary(windowDays)}
              className="p-2 rounded-xl border border-[#1e1c1a]/12 bg-[#fcfbf8] hover:border-[#945b3a]/40 text-[#5a564f] hover:text-[#1e1c1a] transition-colors cursor-pointer"
              aria-label="Refresh traffic data"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#1e1c1a]/12 bg-[#fcfbf8] hover:border-[#1e1c1a]/30 text-xs font-medium text-[#5a564f] hover:text-[#1e1c1a] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-5 sm:px-6 pt-8 space-y-6">
        {dataError && (
          <div className="rounded-2xl bg-[#fdf1ed] border border-[#d69580] px-4 py-3 text-sm text-[#8a2c17]">
            {dataError}
          </div>
        )}

        {/* KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          {[
            {
              label: "Unique Visitors",
              value: summary?.totals.uniqueVisitors ?? 0,
              sub: `${summary?.totals.sessions ?? 0} sessions`,
              icon: Users,
            },
            {
              label: "Pageviews",
              value: summary?.totals.pageviews ?? 0,
              sub:
                summary && summary.totals.sessions > 0
                  ? `${(summary.totals.pageviews / summary.totals.sessions).toFixed(1)} pages / session`
                  : "Human only",
              icon: Activity,
            },
            {
              label: "/start Quiz Entries",
              value: summary?.totals.quizEntries ?? 0,
              sub:
                summary && summary.totals.sessions > 0
                  ? `${Math.round((summary.totals.quizEntries / summary.totals.sessions) * 100)}% of sessions`
                  : "0% of sessions",
              icon: MousePointerClick,
            },
            {
              label: "Qualified Leads",
              value: summary?.totals.qualifiedLeads ?? 0,
              sub: `${summary?.totals.ctaClicks ?? 0} CTA clicks`,
              icon: TrendingUp,
            },
            {
              label: "Calls Booked",
              value: summary?.totals.callsBooked ?? 0,
              sub: `${summary?.totals.outboundClicks ?? 0} Cal clicks`,
              icon: ShieldCheck,
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/10 p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#6b665e] mb-2">
                  <span>{kpi.label}</span>
                  <Icon className="w-3.5 h-3.5 text-[#945b3a]" />
                </div>
                <div className="font-serif text-3xl font-medium tracking-tight text-[#1e1c1a]">
                  {kpi.value.toLocaleString()}
                </div>
                <div className="text-[11px] text-[#78736a] mt-1">{kpi.sub}</div>
              </div>
            );
          })}
        </section>

        {/* Daily Traffic + Quiz Funnel */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Daily Chart */}
          <div className="lg:col-span-7 rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/10 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="font-serif text-lg font-medium">Daily Human Traffic</h2>
                <p className="text-xs text-[#6b665e]">Pageviews (bronze) and unique visitors (ink)</p>
              </div>
              <span className="text-[11px] text-[#78736a]">Central Time</span>
            </div>

            <div className="h-48 flex items-end gap-1.5 sm:gap-2 pt-4 border-b border-[#1e1c1a]/10 pb-2">
              {(summary?.dailySeries || []).map((day) => {
                const pvHeight = Math.max(4, Math.round((day.pageviews / maxDailyPv) * 100));
                const uvHeight = Math.max(
                  day.uniqueVisitors > 0 ? 4 : 0,
                  Math.round((day.uniqueVisitors / maxDailyPv) * 100),
                );
                return (
                  <div
                    key={day.date}
                    className="flex-1 min-w-0 h-full flex flex-col justify-end items-center group relative"
                    title={`${day.date}: ${day.pageviews} views, ${day.uniqueVisitors} visitors, ${day.quizEntries} quiz entries`}
                  >
                    <div className="w-full max-w-[34px] h-full flex items-end justify-center gap-0.5">
                      <div
                        className="w-1/2 rounded-t bg-[#945b3a]/85 transition-all group-hover:bg-[#945b3a]"
                        style={{ height: `${pvHeight}%` }}
                      />
                      <div
                        className="w-1/2 rounded-t bg-[#1e1c1a]/80 transition-all group-hover:bg-[#1e1c1a]"
                        style={{ height: `${uvHeight}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] text-[#78736a] mt-2">
              <span>
                {summary?.dailySeries[0] ? formatShortDate(summary.dailySeries[0].date) : ""}
              </span>
              <span>
                {summary?.dailySeries.length
                  ? formatShortDate(summary.dailySeries[summary.dailySeries.length - 1].date)
                  : ""}
              </span>
            </div>
          </div>

          {/* /start Quiz Funnel */}
          <div className="lg:col-span-5 rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/10 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-serif text-lg font-medium">/start Quiz Drop-Off</h2>
                <p className="text-xs text-[#6b665e]">Unique sessions reaching each step</p>
              </div>
              {steepestLeakLabel && (
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#f4ebe4] text-[#834e30] border border-[#e3cfc1]">
                  Top drop: {steepestLeakLabel}
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {(summary?.quizFunnel || []).map((step) => {
                const widthPct =
                  step.sessions > 0
                    ? Math.max(6, Math.round((step.sessions / maxFunnelSessions) * 100))
                    : 0;
                const isHighlight = step.key === "qualified" || step.key === "call_booked";
                return (
                  <div key={step.key}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-[#3d3a35] font-medium">{step.label}</span>
                      <span className="font-mono text-[#5a564f]">{step.sessions}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#edeae2] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isHighlight ? "bg-[#945b3a]" : "bg-[#1e1c1a]/75"
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3-Column Breakdown: Pages, Sources, Geo/Devices */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Top Pages */}
          <div className="rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/10 p-5">
            <h2 className="font-serif text-lg font-medium mb-3.5">Top Pages</h2>
            {summary && summary.topPages.length > 0 ? (
              <div className="space-y-2.5">
                {summary.topPages.map((p) => (
                  <div
                    key={p.path}
                    className="flex items-center justify-between gap-3 text-xs py-1.5 border-b border-[#1e1c1a]/[0.06] last:border-0"
                  >
                    <span className="font-mono text-[#1e1c1a] truncate">{p.path}</span>
                    <span className="shrink-0 text-[#5a564f]">
                      <strong className="text-[#1e1c1a]">{p.pageviews}</strong> views ·{" "}
                      {p.uniqueVisitors} uniq
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#78736a]">No pageviews recorded in this window yet.</p>
            )}
          </div>

          {/* Top Sources */}
          <div className="rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/10 p-5">
            <h2 className="font-serif text-lg font-medium mb-3.5">Sources &amp; UTMs</h2>
            {summary && summary.topSources.length > 0 ? (
              <div className="space-y-2.5">
                {summary.topSources.map((s) => (
                  <div
                    key={`${s.source}-${s.medium}`}
                    className="flex items-center justify-between gap-3 text-xs py-1.5 border-b border-[#1e1c1a]/[0.06] last:border-0"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#1e1c1a] truncate">{s.source}</div>
                      <div className="text-[11px] text-[#78736a]">{s.medium}</div>
                    </div>
                    <span className="shrink-0 text-[#5a564f]">
                      <strong className="text-[#1e1c1a]">{s.uniqueVisitors}</strong> uniq ·{" "}
                      {s.quizEntries} quiz
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#78736a]">No traffic sources recorded yet.</p>
            )}
          </div>

          {/* Geo & Devices */}
          <div className="rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/10 p-5 space-y-5">
            <div>
              <div className="flex items-center gap-1.5 mb-3">
                <Globe className="w-4 h-4 text-[#945b3a]" />
                <h2 className="font-serif text-lg font-medium">Top Locations</h2>
              </div>
              {summary && summary.topLocations.length > 0 ? (
                <div className="space-y-2">
                  {summary.topLocations.slice(0, 6).map((loc) => (
                    <div
                      key={loc.location}
                      className="flex items-center justify-between text-xs py-1 border-b border-[#1e1c1a]/[0.06] last:border-0"
                    >
                      <span className="text-[#1e1c1a] truncate">{loc.location}</span>
                      <span className="font-mono text-[#5a564f]">{loc.uniqueVisitors}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#78736a]">Waiting for first geo events.</p>
              )}
            </div>

            <div className="pt-3 border-t border-[#1e1c1a]/10">
              <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6b665e] mb-2.5">
                Devices
              </h3>
              <div className="flex flex-wrap gap-2">
                {(summary?.devices || []).map((d) => {
                  const pct = Math.round((d.count / totalDeviceCount) * 100);
                  return (
                    <span
                      key={d.device}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#edeae2] text-xs text-[#1e1c1a]"
                    >
                      {d.device === "mobile" ? (
                        <Smartphone className="w-3.5 h-3.5 text-[#945b3a]" />
                      ) : (
                        <Monitor className="w-3.5 h-3.5 text-[#945b3a]" />
                      )}
                      <span className="capitalize">{d.device}</span>
                      <span className="font-mono text-[#5a564f]">{pct}%</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Live Activity Feed */}
        <section className="rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/10 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-serif text-lg font-medium">Recent Human Activity</h2>
            <span className="text-[11px] text-[#78736a]">Last 25 events · Zero PII</span>
          </div>

          {summary && summary.recentActivity.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1e1c1a]/10 text-[#6b665e]">
                    <th className="py-2 pr-3 font-medium">When</th>
                    <th className="py-2 pr-3 font-medium">Event</th>
                    <th className="py-2 pr-3 font-medium">Page / Step</th>
                    <th className="py-2 pr-3 font-medium">Source</th>
                    <th className="py-2 pr-3 font-medium">Location</th>
                    <th className="py-2 font-medium">Device</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.recentActivity.map((ev, idx) => (
                    <tr
                      key={`${ev.occurredAt}-${idx}`}
                      className="border-b border-[#1e1c1a]/[0.05] last:border-0"
                    >
                      <td className="py-2.5 pr-3 text-[#78736a] whitespace-nowrap">
                        {formatRelativeTime(ev.occurredAt)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-[#edeae2] text-[#1e1c1a] font-medium">
                          {ev.eventType}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#1e1c1a]">
                        {ev.eventName ? `${ev.path} (${ev.eventName})` : ev.path}
                      </td>
                      <td className="py-2.5 pr-3 text-[#5a564f]">
                        {ev.source}
                        {ev.campaign ? ` · ${ev.campaign}` : ""}
                      </td>
                      <td className="py-2.5 pr-3 text-[#5a564f] whitespace-nowrap">{ev.location}</td>
                      <td className="py-2.5 text-[#5a564f] whitespace-nowrap capitalize">
                        {ev.device} · {ev.browser}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-[#78736a]">
              No human events yet in this window. Visit any public page on{" "}
              <strong>salesautonomy.com</strong> and refresh to see it land live.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
