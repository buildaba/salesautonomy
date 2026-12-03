"use client";

import React, { useState } from "react";
import {
  X,
  Copy,
  Check,
  Terminal,
  Cpu,
  Code2,
  ShieldCheck,
  Play,
  ExternalLink,
  Sparkles,
} from "lucide-react";

interface GrokbotMcpModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedEngine: string;
  stateFilter: string;
  urgencyFilter: string;
  searchQuery: string;
  creditsRemaining?: number;
}

function mapUiEngineToApiVertical(uiEngine: string): string {
  if (uiEngine === "Healthcare & Clinics") return "HEALTHCARE_NPPES";
  if (uiEngine === "Trucking & Factories") return "INDUSTRIAL_FLEET_OSHA";
  if (uiEngine === "Gov Contractors & Builders") return "PUBLIC_SECTOR_SAM";
  return "ALL";
}

export function GrokbotMcpModal({
  isOpen,
  onClose,
  selectedEngine,
  stateFilter,
  urgencyFilter,
  searchQuery,
}: GrokbotMcpModalProps) {
  const [activeTab, setActiveTab] = useState<"agent" | "mcp" | "rest">("mcp");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [liveTestOutput, setLiveTestOutput] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  if (!isOpen) return null;

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3005";

  const apiVertical = mapUiEngineToApiVertical(selectedEngine);
  const queryParams = new URLSearchParams();
  if (apiVertical !== "ALL") queryParams.set("vertical", apiVertical);
  if (stateFilter !== "ALL") queryParams.set("state", stateFilter);
  if (urgencyFilter === "0–30 Days") queryParams.set("min_score", "80");
  if (searchQuery.trim()) queryParams.set("q", searchQuery.trim());
  queryParams.set("limit", "5");

  const accountsApiUrl = `${origin}/api/v1/accounts?${queryParams.toString()}`;
  const syncChangesUrl = `${origin}/api/v1/sync/changes?after_cursor=0&limit=25`;

  const browserDemoParams = new URLSearchParams();
  if (selectedEngine !== "ALL") browserDemoParams.set("engine", selectedEngine);
  if (stateFilter !== "ALL") browserDemoParams.set("state", stateFilter);
  if (urgencyFilter !== "ALL") browserDemoParams.set("urgency", urgencyFilter);
  if (searchQuery.trim()) browserDemoParams.set("q", searchQuery.trim());
  const deterministicBrowserUrl = `${origin}/sample${
    browserDemoParams.toString() ? `?${browserDemoParams.toString()}` : ""
  }`;

  const weeklyAgentRoutine = `Every Monday at 7:00 AM:
1. Read the API specification at ${origin}/api/v1/openapi.json
2. Pull new corporate account updates using cursor polling:
   curl -s "${syncChangesUrl}" -H "x-api-key: YOUR_CLIENT_API_KEY"
3. Cross-check returned domains against our CRM with exact batch lookup:
   curl -s -X POST "${origin}/api/v1/accounts/lookup" \\
     -H "Content-Type: application/json" \\
     -H "x-api-key: YOUR_CLIENT_API_KEY" \\
     -d '{"domains":["example-clinic.com","acme-fleet.com"]}'
4. Send qualified parent accounts and target buyer titles to Clay or HubSpot.`;

  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        salesautonomy: {
          url: `${origin}/api/mcp`,
          headers: {
            "x-api-key": "YOUR_CLIENT_API_KEY",
          },
        },
      },
    },
    null,
    2
  );

  const restBatchLookupCurl = `curl -s -X POST "${origin}/api/v1/accounts/lookup" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: sa_demo_preview" \\
  -d '{
    "domains": ["example-clinic.com", "meridian-ops.com"]
  }'`;

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const runLiveEndpointTest = async (
    mode: "mcp_search" | "mcp_workspace" | "rest_accounts" | "rest_changes"
  ) => {
    setIsTesting(true);
    setLiveTestOutput(null);
    try {
      if (mode === "mcp_search") {
        const res = await fetch("/api/mcp", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": "sa_demo_preview",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: {
              name: "search_accounts",
              arguments: {
                vertical: apiVertical === "ALL" ? undefined : apiVertical,
                state: stateFilter === "ALL" ? undefined : stateFilter,
                query: searchQuery.trim() || undefined,
                limit: 3,
              },
            },
          }),
        });
        const data = await res.json();
        setLiveTestOutput(JSON.stringify(data, null, 2));
      } else if (mode === "mcp_workspace") {
        const res = await fetch("/api/mcp", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": "sa_demo_preview",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            method: "tools/call",
            params: {
              name: "list_my_workspace",
              arguments: {},
            },
          }),
        });
        const data = await res.json();
        setLiveTestOutput(JSON.stringify(data, null, 2));
      } else if (mode === "rest_accounts") {
        const res = await fetch(`/api/v1/accounts?${queryParams.toString()}`, {
          headers: { "x-api-key": "sa_demo_preview" },
        });
        const data = await res.json();
        setLiveTestOutput(JSON.stringify(data, null, 2));
      } else {
        const res = await fetch("/api/v1/sync/changes?after_cursor=0&limit=5", {
          headers: { "x-api-key": "sa_demo_preview" },
        });
        const data = await res.json();
        setLiveTestOutput(JSON.stringify(data, null, 2));
      }
    } catch (err: unknown) {
      setLiveTestOutput(
        `We could not reach the endpoint: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[160] flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl bg-[#faf9f5] text-[#141413] border border-black/12 rounded-2xl shadow-2xl overflow-hidden my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="bg-white border-b border-black/10 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#ecfdf5] border border-[#a7f3d0] text-[#2e6f40] text-xs font-medium">
                  <Sparkles className="w-3.5 h-3.5" />
                  Pure Corporate Entity API &amp; MCP Gateway
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[#f0eee6] text-xs font-medium text-[#141413]">
                  Zero Personal PII · Header Auth Only
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
                Connect Claude MCP, Cursor, Clay, or Custom Scripts
              </h2>
              <p className="text-xs sm:text-sm text-[#5c5852] mt-1">
                Commands below match your active table filters (
                <strong className="text-[#141413]">{selectedEngine}</strong> · State:{" "}
                <strong className="text-[#141413]">{stateFilter}</strong>). Every record returns
                verified company domains, source links, and buyer titles.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-black/12 bg-[#faf9f5] hover:bg-[#f0eee6] text-[#141413] cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Tab Pill Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#f0eee6] border border-black/8 mt-5">
            <button
              type="button"
              onClick={() => {
                setActiveTab("mcp");
                setLiveTestOutput(null);
              }}
              className={`py-2.5 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                activeTab === "mcp"
                  ? "bg-[#141413] text-[#faf9f5] shadow-xs"
                  : "text-[#5c5852] hover:text-[#141413]"
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              1. Remote MCP Server (/api/mcp)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("rest");
                setLiveTestOutput(null);
              }}
              className={`py-2.5 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                activeTab === "rest"
                  ? "bg-[#141413] text-[#faf9f5] shadow-xs"
                  : "text-[#5c5852] hover:text-[#141413]"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              2. REST API v1 &amp; OpenAPI
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("agent");
                setLiveTestOutput(null);
              }}
              className={`py-2.5 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                activeTab === "agent"
                  ? "bg-[#141413] text-[#faf9f5] shadow-xs"
                  : "text-[#5c5852] hover:text-[#141413]"
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              3. Monday Sync Routine
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          {activeTab === "mcp" && (
            <>
              <div className="bg-white border border-black/10 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <div className="text-xs font-medium text-[#2e6f40]">
                      JSON-RPC 2.0 Streamable HTTP · {origin}/api/mcp
                    </div>
                    <h3 className="text-base font-serif font-medium text-[#141413]">
                      Paste into Claude Desktop, Cursor (.cursor/mcp.json), or Clay MCP
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => runLiveEndpointTest("mcp_workspace")}
                      disabled={isTesting}
                      className="px-3 py-2 rounded-xl bg-[#f0eee6] hover:bg-[#e5e2d9] text-[#141413] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 text-[#2e6f40]" />
                      Test Workspace
                    </button>
                    <button
                      type="button"
                      onClick={() => runLiveEndpointTest("mcp_search")}
                      disabled={isTesting}
                      className="px-3.5 py-2 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] hover:bg-[#d1fae5] text-[#2e6f40] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {isTesting ? "Running..." : "Test search_accounts"}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText("mcp-json", mcpConfigJson)}
                      className="px-3.5 py-2 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === "mcp-json" ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#08d6a0]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy MCP Config
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <pre className="p-4 rounded-xl bg-[#faf9f5] border border-black/10 font-mono text-xs text-[#141413] overflow-x-auto leading-relaxed">
                  {mcpConfigJson}
                </pre>
              </div>

              {/* Live MCP Tools Breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  {
                    name: "list_my_workspace",
                    badge: "Scope & Health",
                    desc: "Check your allowed states, verticals, custom fit columns, and latest Monday run.",
                  },
                  {
                    name: "search_accounts",
                    badge: "SQL Search",
                    desc: "Filter parent-matched corporate accounts by state, vertical, score, status, or keyword.",
                  },
                  {
                    name: "get_account_dossier",
                    badge: "Exact Lookup",
                    desc: "Look up one company by Account ID, domain, EIN, NPI, or USDOT with recent events.",
                  },
                  {
                    name: "get_weekly_changes",
                    badge: "Cursor Feed",
                    desc: "Pull incremental Monday deltas using cursor_id so your agents never process duplicates.",
                  },
                  {
                    name: "get_sync_status",
                    badge: "Run Ledger",
                    desc: "Read QA pass counts, created and updated totals, and 7-day signed CSV download links.",
                  },
                  {
                    name: "export_filtered_csv",
                    badge: "CSV Export",
                    desc: "Get the matching row count and a ready-to-fetch CSV link for any filter set.",
                  },
                ].map((tool) => (
                  <div
                    key={tool.name}
                    className="bg-white border border-black/10 rounded-2xl p-4"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <code className="text-xs font-mono font-semibold text-[#141413]">
                        {tool.name}
                      </code>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[#f0eee6] text-[#2e6f40]">
                        {tool.badge}
                      </span>
                    </div>
                    <p className="text-xs text-[#5c5852] leading-relaxed">{tool.desc}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeTab === "rest" && (
            <>
              <div className="bg-white border border-black/10 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-[#2e6f40]">
                      REST API v1 · /api/v1/accounts, /lookup &amp; /sync/changes
                    </div>
                    <h3 className="text-base font-serif font-medium text-[#141413]">
                      Pull Corporate Accounts, Batch Lookup Domains, or Stream Monday Changes
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => runLiveEndpointTest("rest_accounts")}
                      disabled={isTesting}
                      className="px-3 py-1.5 rounded-xl bg-[#f0eee6] hover:bg-[#e5e2d9] text-[#141413] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 text-[#2e6f40]" />
                      Test /api/v1/accounts
                    </button>
                    <button
                      type="button"
                      onClick={() => runLiveEndpointTest("rest_changes")}
                      disabled={isTesting}
                      className="px-3 py-1.5 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] hover:bg-[#d1fae5] text-[#2e6f40] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Test /api/v1/sync/changes
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs text-[#5c5852] mb-1.5">
                    <span>1. Query Scoped Corporate Accounts (Keyset Pagination + ETag)</span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          "rest-get",
                          `curl -s "${accountsApiUrl}" -H "x-api-key: sa_demo_preview"`
                        )
                      }
                      className="text-[#2e6f40] font-medium hover:underline cursor-pointer"
                    >
                      {copiedId === "rest-get" ? "Copied" : "Copy cURL"}
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/10 font-mono text-xs text-[#141413] overflow-x-auto">
                    {`curl -s "${accountsApiUrl}" -H "x-api-key: sa_demo_preview"`}
                  </pre>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs text-[#5c5852] mb-1.5">
                    <span>2. Exact Batch Domain Lookup for Clay or n8n (Up to 100 Domains)</span>
                    <button
                      type="button"
                      onClick={() => copyText("rest-post", restBatchLookupCurl)}
                      className="text-[#2e6f40] font-medium hover:underline cursor-pointer"
                    >
                      {copiedId === "rest-post" ? "Copied" : "Copy cURL"}
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/10 font-mono text-xs text-[#141413] overflow-x-auto">
                    {restBatchLookupCurl}
                  </pre>
                </div>
              </div>
            </>
          )}

          {activeTab === "agent" && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-black/10 rounded-2xl p-5">
                  <div className="text-xs font-medium text-[#2e6f40] mb-1">
                    Mode A · Signed Webhooks + Cursor Sync
                  </div>
                  <h3 className="text-base font-serif font-medium text-[#141413] mb-1.5">
                    No Scraping Required
                  </h3>
                  <p className="text-xs text-[#5c5852] leading-relaxed">
                    Point your agent or Clay table at <code className="font-mono">/api/v1/sync/changes</code>{" "}
                    or register an HTTPS webhook at <code className="font-mono">/api/v1/webhooks</code>.
                    Every push is HMAC-SHA256 signed.
                  </p>
                </div>
                <div className="bg-white border border-black/10 rounded-2xl p-5">
                  <div className="text-xs font-medium text-[#2e6f40] mb-1">
                    Mode B · Filter-Synced Table URL
                  </div>
                  <h3 className="text-base font-serif font-medium text-[#141413] mb-1.5">
                    Shareable Workspace View
                  </h3>
                  <p className="text-xs text-[#5c5852] leading-relaxed mb-2.5">
                    Bookmark this URL to reopen the exact filters you have set right now:
                  </p>
                  <div className="flex items-center justify-between gap-2 bg-[#faf9f5] border border-black/10 rounded-xl px-3 py-2">
                    <code className="text-[11px] font-mono text-[#141413] truncate">
                      {deterministicBrowserUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText("browser-url", deterministicBrowserUrl)}
                      className="text-xs font-medium text-[#2e6f40] hover:underline shrink-0 cursor-pointer"
                    >
                      {copiedId === "browser-url" ? "Copied" : "Copy URL"}
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-black/10 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <div className="text-xs font-medium text-[#141413]">
                      Weekly Monday Sync Workflow Prompt
                    </div>
                    <p className="text-xs text-[#5c5852]">
                      Paste this checklist into your automation agent for weekly account updates:
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText("agent-routine", weeklyAgentRoutine)}
                    className="px-3.5 py-2 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === "agent-routine" ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#08d6a0]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Routine
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-[#faf9f5] border border-black/10 font-mono text-xs text-[#141413] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  {weeklyAgentRoutine}
                </pre>
              </div>
            </>
          )}

          {/* Live Test Output Console */}
          {liveTestOutput && (
            <div className="bg-[#141413] text-[#faf9f5] rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-[#08d6a0]">
                  ● Live Response from Sales Autonomy API
                </span>
                <button
                  type="button"
                  onClick={() => setLiveTestOutput(null)}
                  className="text-xs text-[#faf9f5]/70 hover:text-white cursor-pointer"
                >
                  Clear Output
                </button>
              </div>
              <pre className="text-xs font-mono text-[#faf9f5]/90 overflow-x-auto max-h-64 overflow-y-auto leading-relaxed">
                {liveTestOutput}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-black/10 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#5c5852]">
            <span className="inline-flex items-center gap-1.5 text-[#2e6f40] font-medium">
              <ShieldCheck className="w-4 h-4" />
              Pure Corporate Data · Zero Personal PII
            </span>
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#141413] font-medium hover:text-[#2e6f40] underline underline-offset-4"
            >
              OpenAPI 3.1 Spec
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#141413] font-medium hover:text-[#2e6f40] underline underline-offset-4"
            >
              /llms.txt
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#141413] text-[#faf9f5] text-xs font-medium hover:bg-[#2a2927] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
