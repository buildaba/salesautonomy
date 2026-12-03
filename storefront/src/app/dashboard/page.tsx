"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  Terminal,
  Webhook,
  Database,
  Building2,
  AlertCircle,
  RefreshCw,
  Play,
  Download,
  Sparkles,
  Award,
} from "lucide-react";
import { TurnstileWidget, isTurnstileClientEnabled } from "@/components/TurnstileWidget";

interface WorkspaceSummary {
  tenant_id: string;
  organization: string;
  mode: string;
  data_source: string;
  plan_tier?: string;
}

interface UsageSummary {
  tenant_id: string;
  tier: string;
  is_sandbox: boolean;
  monthly_limit: number;
  used_this_month: number;
  credits_remaining: number;
  reset_at: string;
}

interface PreviewAccount {
  account_id: string;
  parent_company: string;
  domain: string | null;
  hq_city: string | null;
  hq_state: string | null;
  location_count: number;
  priority_score: number;
  confidence_status: string;
}

interface SyncRunSummary {
  id: string;
  run_mode?: string;
  status?: string;
  qa_passed?: boolean;
  accounts_total?: number;
  accounts_created?: number;
  accounts_updated?: number;
  started_at?: string;
  completed_at?: string | null;
}

interface SandboxKeyResponse {
  api_key: string;
  key_prefix: string;
  tenant_id: string;
  tier: string;
  monthly_limit: number;
  persisted: boolean;
  notice?: string;
  snippets: {
    curl_enrich: string;
    clay_endpoint: string;
    usage_endpoint: string;
    mcp_endpoint: string;
  };
}

type SnippetTabId = "clay" | "n8n" | "curl" | "mcp";

export default function ClientAccessPage() {
  // Instant Self-Serve Sandbox Key Generator
  const [sandboxEmail, setSandboxEmail] = useState("");
  const [sandboxCompany, setSandboxCompany] = useState("");
  const [issuingKey, setIssuingKey] = useState(false);
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [issuedSandbox, setIssuedSandbox] = useState<SandboxKeyResponse | null>(null);
  const [activeSnippetTab, setActiveSnippetTab] = useState<SnippetTabId>("clay");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);

  // Live API Key Connection Tester
  const [apiKey, setApiKey] = useState("");
  const [testing, setTesting] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [accounts, setAccounts] = useState<PreviewAccount[]>([]);
  const [runs, setRuns] = useState<SyncRunSummary[]>([]);
  const [runsNote, setRunsNote] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live Clay Enrich Tester (header-only auth)
  const [enrichDomain, setEnrichDomain] = useState("");
  const [enrichCompany, setEnrichCompany] = useState("");
  const [enrichOutput, setEnrichOutput] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://www.salesautonomy.com";

  const activeKeyForSnippets =
    issuedSandbox?.api_key || apiKey.trim() || "YOUR_SANDBOX_OR_CLIENT_KEY";

  const clayHttpSnippet = `Method: POST
Endpoint: ${origin}/api/v1/accounts/enrich
Headers:
  Content-Type: application/json
  x-api-key: ${activeKeyForSnippets}
Body (JSON):
{
  "domain": "{{Domain}}"
}`;

  const n8nNodeSnippet = `# 1. Install community node in n8n (Settings -> Community Nodes)
n8n-nodes-salesautonomy

# 2. Add "Sales Autonomy API" credential
Base URL: ${origin}
API Key:  ${activeKeyForSnippets}

# 3. Pick a node action or trigger
- Sales Autonomy -> Enrich Account (domain, NPI, USDOT, or EIN)
- Sales Autonomy -> Search Accounts (state, vertical, min score)
- Sales Autonomy Trigger -> Weekly Changes (polls /api/v1/sync/changes)`;

  const curlQuickSnippet = `# Enrich one corporate account (1 credit on match, 0 on miss)
curl -s -X POST "${origin}/api/v1/accounts/enrich" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${activeKeyForSnippets}" \\
  -d '{"domain":"gdbiw.com"}'

# Check monthly credit usage
curl -s "${origin}/api/v1/usage" \\
  -H "x-api-key: ${activeKeyForSnippets}"`;

  const mcpSnippet = `{
  "mcpServers": {
    "salesautonomy": {
      "url": "${origin}/api/mcp",
      "headers": {
        "x-api-key": "${activeKeyForSnippets}"
      }
    }
  }
}`;

  const curlAccountsSnippet = `curl -s "${origin}/api/v1/accounts?limit=25" \\
  -H "x-api-key: ${activeKeyForSnippets}"`;

  const curlChangesSnippet = `curl -s "${origin}/api/v1/sync/changes?cursor=0&limit=50" \\
  -H "x-api-key: ${activeKeyForSnippets}"`;

  const curlEnrichSnippet = `curl -s -X POST "${origin}/api/v1/accounts/enrich" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${activeKeyForSnippets}" \\
  -d '{"domain":"gdbiw.com"}'`;

  const webhookSnippet = `curl -X POST "${origin}/api/v1/webhooks" \\
  -H "x-api-key: ${activeKeyForSnippets}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Clay Production Table",
    "destination_type": "clay_webhook",
    "target_url": "https://api.clay.com/v3/sources/webhook/YOUR_HOOK"
  }'`;

  const SNIPPET_TABS: Array<{ id: SnippetTabId; label: string; code: string }> = [
    { id: "clay", label: "Clay HTTP", code: clayHttpSnippet },
    { id: "n8n", label: "n8n Node (n8n-nodes-salesautonomy)", code: n8nNodeSnippet },
    { id: "curl", label: "cURL", code: curlQuickSnippet },
    { id: "mcp", label: "MCP", code: mcpSnippet },
  ];

  const activeSnippet =
    SNIPPET_TABS.find((t) => t.id === activeSnippetTab) || SNIPPET_TABS[0];

  const buildAuthHeaders = (keyOverride?: string): Record<string, string> => {
    const trimmed = (keyOverride ?? apiKey).trim();
    return trimmed ? { "x-api-key": trimmed } : {};
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
  };

  const runConnectionTest = async (keyOverride?: string) => {
    setTesting(true);
    setErrorMessage(null);
    setRunsNote(null);

    const headers = buildAuthHeaders(keyOverride);

    try {
      const [accountsResult, runsResult, usageResult] = await Promise.allSettled([
        fetch("/api/v1/accounts?limit=5", { headers }),
        fetch("/api/v1/runs?limit=5", { headers }),
        fetch("/api/v1/usage", { headers }),
      ]);

      if (accountsResult.status === "rejected") {
        setErrorMessage("We could not reach /api/v1/accounts. Check your connection and try again.");
        setWorkspace(null);
        setUsage(null);
        setAccounts([]);
        setRuns([]);
        return;
      }

      const accRes = accountsResult.value;
      const accPayload = (await accRes.json().catch(() => null)) as {
        status?: string;
        error?: string;
        workspace?: WorkspaceSummary;
        accounts?: PreviewAccount[];
      } | null;

      if (!accRes.ok || !accPayload || accPayload.status === "error") {
        setErrorMessage(
          accPayload?.error ||
            "That API key did not match an active workspace. Check your x-api-key and try again."
        );
        setWorkspace(null);
        setUsage(null);
        setAccounts([]);
        setRuns([]);
        return;
      }

      setWorkspace(accPayload.workspace || null);
      setAccounts(Array.isArray(accPayload.accounts) ? accPayload.accounts : []);

      if (usageResult.status === "fulfilled" && usageResult.value.ok) {
        const usagePayload = (await usageResult.value.json().catch(() => null)) as UsageSummary | null;
        setUsage(usagePayload);
      } else {
        setUsage(null);
      }

      if (runsResult.status === "fulfilled" && runsResult.value.ok) {
        const runsPayload = (await runsResult.value.json().catch(() => null)) as {
          runs?: SyncRunSummary[];
        } | null;
        if (runsPayload && Array.isArray(runsPayload.runs) && runsPayload.runs.length > 0) {
          setRuns(runsPayload.runs);
        } else {
          setRuns([]);
          setRunsNote(
            "No sync runs logged yet. Runs appear here after your first build or Monday sync."
          );
        }
      } else {
        setRuns([]);
        setRunsNote("Sync run history activates once your workspace completes its first delivery.");
      }
    } catch {
      setErrorMessage("We could not connect to the API. Check your network and try again.");
    } finally {
      setTesting(false);
    }
  };

  const handleGenerateSandboxKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssuingKey(true);
    setSandboxError(null);

    try {
      const res = await fetch("/api/v1/sandbox-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: sandboxEmail.trim(),
          company_name: sandboxCompany.trim() || undefined,
          "cf-turnstile-response": turnstileToken,
        }),
      });

      const data = (await res.json().catch(() => null)) as
        | (SandboxKeyResponse & { error?: string })
        | null;

      if (!res.ok || !data?.api_key) {
        setSandboxError(
          data?.error || "We could not create a sandbox key right now. Check your email and try again."
        );
        return;
      }

      setIssuedSandbox(data);
      setApiKey(data.api_key);
      if (!enrichDomain.trim()) {
        setEnrichDomain("gdbiw.com");
      }
      await runConnectionTest(data.api_key);
    } catch {
      setSandboxError("We could not connect to the sandbox key service. Check your connection and try again.");
    } finally {
      setIssuingKey(false);
      setTurnstileReset((n) => n + 1);
    }
  };

  const handleTestConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    await runConnectionTest();
  };

  const handleHeaderCsvDownload = async () => {
    setDownloadingCsv(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/v1/accounts?format=csv&limit=25", {
        headers: buildAuthHeaders(),
      });
      if (!res.ok) {
        setErrorMessage("We could not export that CSV. Verify your x-api-key and try again.");
        return;
      }
      const csvBlob = await res.blob();
      const url = URL.createObjectURL(csvBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "salesautonomy_accounts.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMessage("We could not download the CSV right now. Check your connection and try again.");
    } finally {
      setDownloadingCsv(false);
    }
  };

  const handleEnrichTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrichDomain.trim() && !enrichCompany.trim()) return;
    setEnriching(true);
    setEnrichOutput(null);
    try {
      const res = await fetch("/api/v1/accounts/enrich", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...buildAuthHeaders(),
        },
        body: JSON.stringify({
          domain: enrichDomain.trim() || undefined,
          company_name: enrichCompany.trim() || undefined,
        }),
      });
      const json = await res.json();
      setEnrichOutput(JSON.stringify(json, null, 2));
    } catch {
      setEnrichOutput(
        JSON.stringify({ error: "We could not reach /api/v1/accounts/enrich." }, null, 2)
      );
    } finally {
      setEnriching(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="pb-10 mb-10 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            No New Dashboard · Client Access &amp; Integration Quick-Start
          </p>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight text-[#141413] mb-3 leading-[1.08]">
                Connect your database straight to your stack.
              </h1>
              <p className="text-base text-[#5c5852] leading-relaxed">
                Skip the extra login. Your corporate accounts sync straight into HubSpot,
                Salesforce, Clay, n8n, REST API, and Private MCP. Grab a free sandbox key or test
                your live client key below.
              </p>
            </div>
            <Link
              href="/pilot"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shrink-0 self-start md:self-auto"
            >
              <span>Request 50 Free Accounts</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Instant Self-Serve Sandbox Key Generator */}
        <div className="bg-white border border-[#2e6f40]/25 rounded-2xl p-6 sm:p-8 mb-8 shadow-[0_10px_30px_rgba(20,20,19,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40]">
              <Sparkles className="w-4 h-4" />
              <span>Instant Self-Serve API Key · No Credit Card Required</span>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-[#ecfdf5] border border-[#a7f3d0] text-[11px] font-medium text-[#2e6f40]">
              50 Verified Lookups / Month Free
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-2">
            Get Instant Free Sandbox Key (50 Verified Lookups/Mo)
          </h2>
          <p className="text-sm text-[#5c5852] leading-relaxed mb-5 max-w-2xl">
            Enter your work email to mint a scoped sandbox key in seconds. Test corporate enrichment
            inside Clay, n8n, cURL, or MCP right away.
          </p>

          <form
            onSubmit={handleGenerateSandboxKey}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <input
              type="email"
              required
              value={sandboxEmail}
              onChange={(e) => setSandboxEmail(e.target.value)}
              placeholder="Work email (e.g. you@company.com)"
              aria-label="Work email for sandbox key"
              className="sm:col-span-5 bg-[#faf9f5] border border-black/14 rounded-xl px-4 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
            />
            <input
              type="text"
              value={sandboxCompany}
              onChange={(e) => setSandboxCompany(e.target.value)}
              placeholder="Company or agency (optional)"
              aria-label="Company name"
              className="sm:col-span-4 bg-[#faf9f5] border border-black/14 rounded-xl px-4 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
            />
            <button
              type="submit"
              disabled={issuingKey || (isTurnstileClientEnabled && !turnstileToken)}
              className="sm:col-span-3 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2e6f40] hover:bg-[#245833] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{issuingKey ? "Issuing..." : "Generate Key"}</span>
            </button>
            <TurnstileWidget
              action="sandbox_key"
              onTokenChange={setTurnstileToken}
              resetCounter={turnstileReset}
              className="sm:col-span-12"
            />
          </form>

          {sandboxError && (
            <div
              role="alert"
              className="mt-4 p-4 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-xs sm:text-sm text-[#991b1b] flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sandboxError}</span>
            </div>
          )}

          {issuedSandbox && (
            <div className="mt-6 pt-6 border-t border-black/10 space-y-5">
              <div className="bg-[#141413] text-[#faf9f5] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2e6f40] text-white text-[11px] font-medium">
                      <Check className="w-3 h-3" />
                      <span>Key Ready</span>
                    </span>
                    <span className="text-xs text-[#faf9f5]/75">
                      {issuedSandbox.monthly_limit} verified lookups / month &middot; Auto-loaded
                      below
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy("sandbox-key", issuedSandbox.api_key)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    {copiedId === "sandbox-key" ? (
                      <Check className="w-3.5 h-3.5 text-[#86efac]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === "sandbox-key" ? "Copied Key" : "Copy Key"}</span>
                  </button>
                </div>

                <div className="p-3 rounded-lg bg-black/45 border border-white/15 font-mono text-xs sm:text-sm text-[#86efac] break-all select-all">
                  {issuedSandbox.api_key}
                </div>

                <p className="text-xs text-[#faf9f5]/75 leading-relaxed">
                  {issuedSandbox.notice
                    ? issuedSandbox.notice
                    : "Save this key now. We store only a SHA-256 hash and never display the plaintext key again."}
                </p>
              </div>
            </div>
          )}

          {/* 1-Click Stack Copy Tabs (Clay HTTP, n8n Node, cURL, MCP) */}
          <div className="mt-6 pt-6 border-t border-black/10">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Integration snippets">
                {SNIPPET_TABS.map((tab) => {
                  const isActive = tab.id === activeSnippetTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveSnippetTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[#141413] text-[#faf9f5]"
                          : "bg-[#f0eee6] text-[#5c5852] hover:text-[#141413]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleCopy(`tab-${activeSnippet.id}`, activeSnippet.code)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#faf9f5] border border-black/12 hover:bg-[#f0eee6] text-xs font-medium text-[#141413] transition-colors cursor-pointer"
              >
                {copiedId === `tab-${activeSnippet.id}` ? (
                  <Check className="w-3.5 h-3.5 text-[#2e6f40]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === `tab-${activeSnippet.id}` ? "Copied" : "Copy Snippet"}</span>
              </button>
            </div>

            <pre className="p-4 rounded-xl bg-[#faf9f5] border border-black/10 text-[11px] sm:text-xs font-mono text-[#141413] overflow-x-auto leading-relaxed">
              <code>{activeSnippet.code}</code>
            </pre>
          </div>
        </div>

        {/* Live Header-Only API Key Tester */}
        <div className="bg-white border border-black/12 rounded-2xl p-6 sm:p-8 mb-8 shadow-[0_6px_22px_rgba(20,20,19,0.03)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[#2e6f40] mb-2">
            <KeyRound className="w-4 h-4" />
            Live Connection Check (Header-Only x-api-key)
          </div>
          <h2 className="text-2xl font-serif font-medium text-[#141413] mb-2">
            Test your client or sandbox key against live endpoints
          </h2>
          <p className="text-sm text-[#5c5852] leading-relaxed mb-5">
            Paste your <code className="font-mono text-xs text-[#141413]">sa_live_...</code> or{" "}
            <code className="font-mono text-xs text-[#141413]">sa_sandbox_...</code> key to check{" "}
            <code className="font-mono text-xs text-[#141413]">/api/v1/accounts</code>,{" "}
            <code className="font-mono text-xs text-[#141413]">/api/v1/runs</code>, and{" "}
            <code className="font-mono text-xs text-[#141413]">/api/v1/usage</code>. Keys travel in
            request headers only—never in URLs.
          </p>

          <form onSubmit={handleTestConnection} className="flex flex-col sm:flex-row gap-3">
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sa_live_... or sa_sandbox_... (leave blank for sandbox preview)"
              autoComplete="off"
              className="flex-1 bg-[#faf9f5] border border-black/14 rounded-xl px-4 py-2.5 text-sm font-mono text-[#141413] focus:outline-none focus:border-[#141413]"
            />
            <button
              type="submit"
              disabled={testing}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] disabled:opacity-60 text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${testing ? "animate-spin" : ""}`} />
              <span>{testing ? "Testing..." : "Test Connection"}</span>
            </button>
          </form>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 p-4 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-xs sm:text-sm text-[#991b1b] flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {workspace && (
            <div className="mt-6 space-y-5 pt-6 border-t border-black/10">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8">
                  <div className="text-[11px] text-[#6b665e] mb-0.5">Workspace</div>
                  <div className="text-sm font-medium text-[#141413] truncate">
                    {workspace.organization}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8">
                  <div className="text-[11px] text-[#6b665e] mb-0.5">Tenant ID</div>
                  <div className="text-xs font-mono font-medium text-[#141413] truncate">
                    {workspace.tenant_id}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8">
                  <div className="text-[11px] text-[#6b665e] mb-0.5">Access Mode</div>
                  <div className="text-xs font-mono font-medium text-[#2e6f40]">
                    {workspace.mode}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8">
                  <div className="text-[11px] text-[#6b665e] mb-0.5">
                    {usage ? "Monthly Quota Left" : "Sample Returned"}
                  </div>
                  <div className="text-sm font-medium text-[#141413]">
                    {usage
                      ? `${usage.credits_remaining.toLocaleString()} / ${usage.monthly_limit.toLocaleString()}`
                      : `${accounts.length} ${accounts.length === 1 ? "account" : "accounts"}`}
                  </div>
                </div>
              </div>

              {accounts.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#141413]">
                      Returned Pure Corporate Accounts (/api/v1/accounts)
                    </span>
                    <button
                      type="button"
                      onClick={handleHeaderCsvDownload}
                      disabled={downloadingCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f0eee6] hover:bg-[#e5e2d9] text-xs font-medium text-[#141413] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingCsv ? "Exporting..." : "Download CSV (Header Auth)"}</span>
                    </button>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-black/10">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#f0eee6] text-[#5c5852]">
                        <tr>
                          <th className="py-2.5 px-3.5 font-medium">Parent Company</th>
                          <th className="py-2.5 px-3.5 font-medium">Domain</th>
                          <th className="py-2.5 px-3.5 font-medium">HQ</th>
                          <th className="py-2.5 px-3.5 font-medium">Sites</th>
                          <th className="py-2.5 px-3.5 font-medium">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/8 bg-white">
                        {accounts.map((acc) => (
                          <tr key={acc.account_id}>
                            <td className="py-2.5 px-3.5 font-medium text-[#141413]">
                              {acc.parent_company}
                            </td>
                            <td className="py-2.5 px-3.5 font-mono text-[#5c5852]">
                              {acc.domain || "—"}
                            </td>
                            <td className="py-2.5 px-3.5 text-[#5c5852]">
                              {[acc.hq_city, acc.hq_state].filter(Boolean).join(", ") || "—"}
                            </td>
                            <td className="py-2.5 px-3.5 text-[#5c5852]">{acc.location_count}</td>
                            <td className="py-2.5 px-3.5 font-mono text-[#2e6f40]">
                              {acc.priority_score}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="p-4 rounded-xl bg-[#faf9f5] border border-black/8">
                <div className="text-xs font-semibold text-[#141413] mb-2">
                  Latest Sync Runs (/api/v1/runs)
                </div>
                {runs.length > 0 ? (
                  <div className="space-y-2">
                    {runs.map((run) => (
                      <div
                        key={run.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white border border-black/8 rounded-lg px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[#141413]">{run.run_mode || "sync"}</span>
                          <span className="px-2 py-0.5 rounded bg-[#ecfdf5] text-[#2e6f40] font-medium">
                            {run.status || "completed"}
                          </span>
                        </div>
                        <div className="text-[#5c5852]">
                          Total: {run.accounts_total ?? 0} &middot; Created:{" "}
                          {run.accounts_created ?? 0} &middot; Updated: {run.accounts_updated ?? 0}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#6b665e]">
                    {runsNote || "No sync runs found for this workspace yet."}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Live Clay Single-Account Enrich Tester */}
        <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7 mb-10">
          <div className="text-xs font-medium text-[#2e6f40] mb-1.5">
            Live Clay &amp; REST Enrich Test (POST /api/v1/accounts/enrich)
          </div>
          <h2 className="text-xl font-serif font-medium text-[#141413] mb-2">
            Test flat corporate lookup by domain or company name
          </h2>
          <p className="text-xs sm:text-sm text-[#5c5852] mb-4">
            Uses the same header-only <code className="font-mono">x-api-key</code> above (or public
            sandbox if blank). Returns pure corporate fields only.
          </p>
          <form onSubmit={handleEnrichTest} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              type="text"
              value={enrichDomain}
              onChange={(e) => setEnrichDomain(e.target.value)}
              placeholder="Domain (e.g. gdbiw.com or bulleyandrewsconstruction.com)"
              className="sm:col-span-5 bg-[#faf9f5] border border-black/12 rounded-xl px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
            />
            <input
              type="text"
              value={enrichCompany}
              onChange={(e) => setEnrichCompany(e.target.value)}
              placeholder="Or company name (optional)"
              className="sm:col-span-4 bg-[#faf9f5] border border-black/12 rounded-xl px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
            />
            <button
              type="submit"
              disabled={enriching}
              className="sm:col-span-3 min-h-[42px] px-4 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] disabled:opacity-60 text-[#faf9f5] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{enriching ? "Looking up..." : "Run Enrich"}</span>
            </button>
          </form>

          {enrichOutput && (
            <div className="mt-4 bg-[#141413] text-[#faf9f5] rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-mono text-[#86efac]">
                  JSON Response from POST /api/v1/accounts/enrich
                </span>
                <button
                  type="button"
                  onClick={() => setEnrichOutput(null)}
                  className="text-xs text-[#faf9f5]/70 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <pre className="text-xs font-mono overflow-x-auto max-h-64 overflow-y-auto leading-relaxed">
                {enrichOutput}
              </pre>
            </div>
          )}
        </div>

        {/* 4 Integration Quick-Start Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
          {/* Card 1: REST API, OpenAPI & Sheets */}
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40]">
                  <Database className="w-4 h-4" />
                  <span>REST API, OpenAPI &amp; Sheets</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      "rest",
                      `${curlAccountsSnippet}\n\n${curlChangesSnippet}\n\n${curlEnrichSnippet}`
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs text-[#5c5852] hover:text-[#141413] cursor-pointer"
                >
                  {copiedId === "rest" ? (
                    <Check className="w-3.5 h-3.5 text-[#2e6f40]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === "rest" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Query accounts or pull Monday deltas
              </h3>
              <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed mb-4">
                Pull JSON or CSV from <code className="font-mono">/api/v1/accounts</code>, enrich
                via <code className="font-mono">/api/v1/accounts/enrich</code> or{" "}
                <code className="font-mono">/batch</code>, or read{" "}
                <Link href="/openapi.json" className="text-[#2e6f40] underline underline-offset-2">
                  /openapi.json
                </Link>
                .
              </p>
              <pre className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8 text-[11px] font-mono text-[#141413] overflow-x-auto leading-relaxed">
                <code>{`${curlAccountsSnippet}\n\n${curlChangesSnippet}`}</code>
              </pre>
            </div>
          </div>

          {/* Card 2: Private MCP */}
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40]">
                  <Terminal className="w-4 h-4" />
                  <span>Private Multi-Tenant MCP</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy("mcp", mcpSnippet)}
                  className="inline-flex items-center gap-1 text-xs text-[#5c5852] hover:text-[#141413] cursor-pointer"
                >
                  {copiedId === "mcp" ? (
                    <Check className="w-3.5 h-3.5 text-[#2e6f40]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === "mcp" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Query inside Claude, ChatGPT &amp; Cursor
              </h3>
              <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed mb-4">
                Add this snippet to your MCP settings. Every call scopes strictly to your workspace
                and returns pure corporate records with source links.
              </p>
              <pre className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8 text-[11px] font-mono text-[#141413] overflow-x-auto leading-relaxed">
                <code>{mcpSnippet}</code>
              </pre>
            </div>
          </div>

          {/* Card 3: Webhooks / Clay / Zapier / Make / n8n */}
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40]">
                  <Webhook className="w-4 h-4" />
                  <span>Webhooks, Clay, Zapier, Make &amp; n8n</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy("webhook", webhookSnippet)}
                  className="inline-flex items-center gap-1 text-xs text-[#5c5852] hover:text-[#141413] cursor-pointer"
                >
                  {copiedId === "webhook" ? (
                    <Check className="w-3.5 h-3.5 text-[#2e6f40]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === "webhook" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Register signed Monday push webhooks
              </h3>
              <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed mb-4">
                Push flat corporate records directly into Clay, Zapier, Make, or{" "}
                <code className="font-mono">n8n-nodes-salesautonomy</code> with automatic HMAC
                signatures and dead-letter replay.
              </p>
              <pre className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8 text-[11px] font-mono text-[#141413] overflow-x-auto leading-relaxed">
                <code>{webhookSnippet}</code>
              </pre>
            </div>
          </div>

          {/* Card 4: HubSpot & Salesforce Managed Batch Sync */}
          <div className="bg-[#f0eee6] border border-black/12 rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                <Building2 className="w-4 h-4" />
                <span>HubSpot &amp; Salesforce Batch Sync</span>
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Safe CRM upserts &amp; key management
              </h3>
              <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed mb-4">
                Our engineering team wires your HubSpot Private App or Salesforce Connected App into
                your isolated AES-256-GCM vault during setup. Updates match strictly on company
                domain and never overwrite rep notes.
              </p>
              <ul className="space-y-2 text-xs sm:text-sm text-[#141413] mb-6">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>Need a new client API key, key rotation, or agency sub-tenant?</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>Want to add white-label CRM field prefixes for an agency client?</span>
                </li>
              </ul>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href="mailto:support@salesautonomy.com?subject=Client%20API%20Key%20or%20CRM%20Sync%20Request"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs font-medium inline-flex items-center justify-center transition-colors"
              >
                Email Support Team
              </a>
              <Link
                href="/llms.txt"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-black/14 hover:bg-[#faf9f5] text-[#141413] text-xs font-medium inline-flex items-center justify-center transition-colors"
              >
                Read /llms.txt Guide
              </Link>
            </div>
          </div>
        </div>

        {/* Builder Bounty & Partner Strip */}
        <div className="bg-[#f5f2ea] border border-black/12 rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-2xl">
            <div className="w-9 h-9 rounded-xl bg-white border border-black/10 flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#141413] mb-0.5">
                Building a Clay table or n8n workflow with your sandbox key?
              </div>
              <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">
                Earn $250–$500 cash or 1,000 free lookups in our Builder Bounty, or join our Agency
                Partner track for 20% recurring commission.
              </p>
            </div>
          </div>
          <Link
            href="/partners"
            className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <span>Explore Partner Tracks</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
