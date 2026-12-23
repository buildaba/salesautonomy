"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Webhook,
  AlertCircle,
} from "lucide-react";

type ProviderId = "hubspot" | "clay_webhook" | "salesforce" | "webhook";
type PayloadMode = "flat_record" | "envelope_single" | "envelope_batch";

interface WorkspaceMeta {
  organization_name: string;
  allowed_providers: ProviderId[];
  white_label_brand: string | null;
  white_label_prefix: string | null;
  expires_at: string;
  already_connected: string[];
}

const PROVIDER_TABS: Array<{ id: ProviderId; label: string; timeHint: string }> = [
  { id: "hubspot", label: "HubSpot", timeHint: "3 min · Private App" },
  { id: "clay_webhook", label: "Clay Table", timeHint: "2 min · Monitor Webhook" },
  { id: "salesforce", label: "Salesforce", timeHint: "5 min · OAuth Client" },
  { id: "webhook", label: "Zapier / Make / n8n", timeHint: "2 min · Signed Webhook" },
];

export default function ClientConnectPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : "";

  const [loading, setLoading] = useState(true);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceMeta | null>(null);
  const [provider, setProvider] = useState<ProviderId>("hubspot");

  // HubSpot fields
  const [hsToken, setHsToken] = useState("");

  // Salesforce fields
  const [sfInstanceUrl, setSfInstanceUrl] = useState("");
  const [sfClientId, setSfClientId] = useState("");
  const [sfClientSecret, setSfClientSecret] = useState("");

  // Webhook / Clay fields
  const [webhookName, setWebhookName] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [payloadMode, setPayloadMode] = useState<PayloadMode>("flat_record");
  const [authHeaderName, setAuthHeaderName] = useState("");
  const [authHeaderValue, setAuthHeaderValue] = useState("");

  // Interaction state
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [savedResult, setSavedResult] = useState<{
    message: string;
    signingSecret?: string;
    provider: ProviderId;
    linkLocked: boolean;
  } | null>(null);
  const [locking, setLocking] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      setLoading(true);
      setLinkError(null);
      try {
        const res = await fetch(`/api/connect/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!active) return;
        if (!res.ok || data.status !== "ok") {
          setLinkError(data.error || "This connection link is invalid or expired.");
        } else {
          setWorkspace(data.workspace);
          const allowed = (data.workspace.allowed_providers || []) as ProviderId[];
          if (allowed.length > 0 && !allowed.includes("hubspot")) {
            setProvider(allowed[0]);
          }
        }
      } catch {
        if (active) setLinkError("We could not verify this setup link. Check your connection and try again.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  function buildPayload(action: "test" | "save") {
    if (provider === "hubspot") {
      return { action, provider, access_token: hsToken };
    }
    if (provider === "salesforce") {
      return {
        action,
        provider,
        instance_url: sfInstanceUrl,
        client_id: sfClientId,
        client_secret: sfClientSecret,
      };
    }
    return {
      action,
      provider,
      name: webhookName || undefined,
      target_url: webhookUrl,
      payload_mode: provider === "clay_webhook" ? "flat_record" : payloadMode,
      auth_header_name: authHeaderName || undefined,
      auth_header_value: authHeaderValue || undefined,
    };
  }

  async function runAction(action: "test" | "save") {
    setTestResult(null);
    if (action === "test") setTesting(true);
    else setSaving(true);

    try {
      const res = await fetch(`/api/connect/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(action)),
      });
      const data = await res.json();

      if (action === "save" && res.ok && data.saved) {
        const nextConnected = Array.isArray(data.connected_providers)
          ? (data.connected_providers as string[])
          : [provider];
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                already_connected: Array.from(
                  new Set([...(prev.already_connected || []), ...nextConnected]),
                ),
              }
            : prev,
        );
        setSavedResult({
          message: data.message,
          signingSecret: data.signing_secret,
          provider,
          linkLocked: Boolean(data.link_locked),
        });
      } else {
        setTestResult({
          ok: Boolean(res.ok && data.verified),
          message: data.message || data.error || "Connection check failed.",
        });
      }
    } catch {
      setTestResult({
        ok: false,
        message: "We could not reach the server. Check your connection and try again.",
      });
    } finally {
      setTesting(false);
      setSaving(false);
    }
  }

  async function lockSetupLink() {
    setLocking(true);
    try {
      const res = await fetch(`/api/connect/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "lock" }),
      });
      if (res.ok) {
        setSavedResult((prev) =>
          prev
            ? { ...prev, linkLocked: true, message: "All connections saved and your setup link is locked." }
            : {
                message: "All connections saved and your setup link is locked.",
                provider,
                linkLocked: true,
              },
        );
      }
    } finally {
      setLocking(false);
    }
  }

  function copySigningSecret() {
    if (!savedResult?.signingSecret) return;
    void navigator.clipboard.writeText(savedResult.signingSecret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  }

  const brandName = workspace?.white_label_brand || "Sales Autonomy";
  const visibleTabs = workspace
    ? PROVIDER_TABS.filter((t) => workspace.allowed_providers.includes(t.id))
    : PROVIDER_TABS;

  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-24 pb-24 px-6">
      <div className="max-w-2xl mx-auto">
        <div className="mb-8 pb-6 border-b border-black/[0.09]">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#2e6f40] mb-3">
            <Lock className="w-3.5 h-3.5" />
            <span>Encrypted One-Time Setup · {brandName}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413]">
            Connect your destination in 2 minutes.
          </h1>
          <p className="text-sm sm:text-base text-[#5c5852] mt-2 leading-relaxed">
            Paste your API key below. We test the connection live, encrypt your key, and lock this
            link automatically once saved.
          </p>
        </div>

        {loading && (
          <div className="bg-white border border-black/10 rounded-2xl p-8 flex items-center gap-3 text-sm text-[#5c5852]">
            <RefreshCw className="w-4 h-4 animate-spin text-[#2e6f40]" />
            <span>Verifying your secure setup link...</span>
          </div>
        )}

        {!loading && linkError && (
          <div className="bg-white border border-[#b91c1c]/25 rounded-2xl p-7">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#b91c1c] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-medium text-[#141413] mb-1">Setup link unavailable</h2>
                <p className="text-sm text-[#5c5852] leading-relaxed">{linkError}</p>
              </div>
            </div>
          </div>
        )}

        {!loading && !linkError && savedResult && (
          <div className="bg-white border-2 border-[#2e6f40]/30 rounded-3xl p-8 shadow-[0_12px_32px_rgba(20,20,19,0.05)]">
            <div className="flex items-start gap-3 mb-4">
              <CheckCircle2 className="w-6 h-6 text-[#2e6f40] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-2xl font-serif font-medium text-[#141413]">
                  Destination connected and encrypted.
                </h2>
                <p className="text-sm text-[#5c5852] mt-1 leading-relaxed">{savedResult.message}</p>
              </div>
            </div>

            {savedResult.signingSecret && (
              <div className="mt-5 p-4 rounded-xl bg-[#faf9f5] border border-black/10">
                <div className="text-xs font-medium text-[#5c5852] mb-2">
                  Webhook Signing Secret (save this now—it won&apos;t show again)
                </div>
                <div className="flex items-center justify-between gap-3">
                  <code className="text-xs font-mono text-[#141413] break-all">
                    {savedResult.signingSecret}
                  </code>
                  <button
                    type="button"
                    onClick={copySigningSecret}
                    className="px-3 py-1.5 rounded-lg bg-[#141413] text-[#faf9f5] text-xs font-medium inline-flex items-center gap-1.5 shrink-0 hover:bg-[#2a2927]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedSecret ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>
            )}

            {!savedResult.linkLocked ? (
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSavedResult(null);
                    setTestResult(null);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                >
                  Connect Another Destination (e.g. Clay + CRM)
                </button>
                <button
                  type="button"
                  disabled={locking}
                  onClick={() => void lockSetupLink()}
                  className="px-4 py-2.5 rounded-xl bg-[#faf9f5] hover:bg-[#f0eee6] border border-black/15 text-[#141413] text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  {locking ? "Locking link..." : "Finish & Lock Setup Link"}
                </button>
              </div>
            ) : (
              <p className="text-xs text-[#6b665e] mt-6">
                You can close this tab. Your database is ready to sync automatically.
              </p>
            )}
          </div>
        )}

        {!loading && !linkError && workspace && !savedResult && (
          <div className="space-y-6">
            {/* Workspace Info */}
            <div className="bg-[#f0eee6]/80 border border-black/[0.08] rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-[#5c5852]">Workspace: </span>
                <strong className="text-[#141413] font-medium">{workspace.organization_name}</strong>
              </div>
              <div className="text-[#5c5852]">
                Link expires {new Date(workspace.expires_at).toLocaleDateString()}
              </div>
            </div>

            {/* Provider Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {visibleTabs.map((tab) => {
                const active = provider === tab.id;
                const isConnected = workspace.already_connected?.includes(tab.id);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setProvider(tab.id);
                      setTestResult(null);
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      active
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413] shadow-sm"
                        : "bg-white text-[#141413] border-black/10 hover:border-black/25"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-medium">
                      <span>{tab.label}</span>
                      {isConnected && (
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active ? "text-[#86efac]" : "text-[#2e6f40]"
                          }`}
                        />
                      )}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? "text-white/70" : "text-[#6b665e]"
                      }`}
                    >
                      {isConnected ? "Connected · Update" : tab.timeHint}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Credential Form Card */}
            <div className="bg-white border border-black/[0.11] rounded-3xl p-6 sm:p-8 shadow-[0_10px_30px_rgba(20,20,19,0.04)] space-y-5">
              {provider === "hubspot" && (
                <>
                  <div className="flex items-center gap-2 text-sm font-medium text-[#141413]">
                    <KeyRound className="w-4 h-4 text-[#2e6f40]" />
                    <span>HubSpot Private App Token</span>
                  </div>
                  <p className="text-xs text-[#5c5852] leading-relaxed">
                    In HubSpot, open <strong>Settings &rarr; Integrations &rarr; Private Apps</strong>.
                    Enable <code className="px-1 bg-[#f0eee6] rounded">crm.objects.companies.read</code>,{" "}
                    <code className="px-1 bg-[#f0eee6] rounded">crm.objects.companies.write</code>, and{" "}
                    <code className="px-1 bg-[#f0eee6] rounded">crm.schemas.companies.write</code>.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-[#141413] mb-1.5">
                      Private App Access Token
                    </label>
                    <input
                      type="password"
                      value={hsToken}
                      onChange={(e) => setHsToken(e.target.value)}
                      placeholder="pat-na1-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/15 text-sm font-mono focus:outline-none focus:border-[#2e6f40]"
                    />
                  </div>
                </>
              )}

              {provider === "salesforce" && (
                <>
                  <div className="flex items-center gap-2 text-sm font-medium text-[#141413]">
                    <KeyRound className="w-4 h-4 text-[#2e6f40]" />
                    <span>Salesforce OAuth 2.0 External Client App</span>
                  </div>
                  <p className="text-xs text-[#5c5852] leading-relaxed">
                    Enable the <strong>Client Credentials Flow</strong> on your Salesforce External
                    Client App and grant your integration user Read/Edit access to Accounts and
                    custom fields. No password needed.
                  </p>
                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#141413] mb-1.5">
                        Salesforce My Domain URL
                      </label>
                      <input
                        type="url"
                        value={sfInstanceUrl}
                        onChange={(e) => setSfInstanceUrl(e.target.value)}
                        placeholder="https://yourcompany.my.salesforce.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/15 text-sm font-mono focus:outline-none focus:border-[#2e6f40]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#141413] mb-1.5">
                        Consumer Key (Client ID)
                      </label>
                      <input
                        type="text"
                        value={sfClientId}
                        onChange={(e) => setSfClientId(e.target.value)}
                        placeholder="3MVG9..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/15 text-sm font-mono focus:outline-none focus:border-[#2e6f40]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#141413] mb-1.5">
                        Consumer Secret (Client Secret)
                      </label>
                      <input
                        type="password"
                        value={sfClientSecret}
                        onChange={(e) => setSfClientSecret(e.target.value)}
                        placeholder="••••••••••••••••"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/15 text-sm font-mono focus:outline-none focus:border-[#2e6f40]"
                      />
                    </div>
                  </div>
                </>
              )}

              {(provider === "clay_webhook" || provider === "webhook") && (
                <>
                  <div className="flex items-center gap-2 text-sm font-medium text-[#141413]">
                    <Webhook className="w-4 h-4 text-[#2e6f40]" />
                    <span>
                      {provider === "clay_webhook"
                        ? "Clay Monitor Webhook Table"
                        : "Zapier, Make, n8n, or Custom Webhook"}
                    </span>
                  </div>
                  <p className="text-xs text-[#5c5852] leading-relaxed">
                    {provider === "clay_webhook"
                      ? "Create a new Clay table using Import Data from Webhook, then paste the webhook URL below. Testing sends one sample row so Clay maps every column."
                      : "Paste your Zapier Catch Hook, Make Custom Webhook, n8n Webhook, or HTTPS endpoint. Testing sends one signed sample event so your tool captures every field."}
                  </p>
                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#141413] mb-1.5">
                        HTTPS Webhook URL
                      </label>
                      <input
                        type="url"
                        value={webhookUrl}
                        onChange={(e) => setWebhookUrl(e.target.value)}
                        placeholder="https://api.clay.com/v3/sources/webhook/..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/15 text-sm font-mono focus:outline-none focus:border-[#2e6f40]"
                      />
                    </div>

                    {provider === "webhook" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#141413] mb-1.5">
                            Label (Optional)
                          </label>
                          <input
                            type="text"
                            value={webhookName}
                            onChange={(e) => setWebhookName(e.target.value)}
                            placeholder="e.g., n8n Monday Router"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/15 text-sm focus:outline-none focus:border-[#2e6f40]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#141413] mb-1.5">
                            Payload Format
                          </label>
                          <select
                            value={payloadMode}
                            onChange={(e) => setPayloadMode(e.target.value as PayloadMode)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/15 text-sm focus:outline-none focus:border-[#2e6f40]"
                          >
                            <option value="flat_record">One Record at a Time (Zapier / Make / Clay)</option>
                            <option value="envelope_single">Single Event with Metadata (n8n)</option>
                            <option value="envelope_batch">Batch List (Custom Code)</option>
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#141413] mb-1.5">
                          Custom Auth Header Name (Optional)
                        </label>
                        <input
                          type="text"
                          value={authHeaderName}
                          onChange={(e) => setAuthHeaderName(e.target.value)}
                          placeholder="e.g., x-clay-webhook-auth"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/15 text-xs font-mono focus:outline-none focus:border-[#2e6f40]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#141413] mb-1.5">
                          Custom Auth Header Value (Optional)
                        </label>
                        <input
                          type="password"
                          value={authHeaderValue}
                          onChange={(e) => setAuthHeaderValue(e.target.value)}
                          placeholder="Optional header secret"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/15 text-xs font-mono focus:outline-none focus:border-[#2e6f40]"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {testResult && (
                <div
                  className={`p-3.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                    testResult.ok
                      ? "bg-[#2e6f40]/8 border-[#2e6f40]/25 text-[#141413]"
                      : "bg-[#b91c1c]/8 border-[#b91c1c]/25 text-[#b91c1c]"
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#b91c1c] shrink-0 mt-0.5" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  disabled={testing || saving}
                  onClick={() => void runAction("test")}
                  className="px-5 py-3 rounded-xl bg-[#faf9f5] border border-black/15 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {testing ? "Testing live..." : "Test Connection"}
                </button>
                <button
                  type="button"
                  disabled={testing || saving}
                  onClick={() => void runAction("save")}
                  className="flex-1 px-5 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Connection"}
                </button>
              </div>
            </div>

            {/* Non-destructive safety box */}
            <div className="bg-[#f5f2ea] border border-black/[0.09] rounded-2xl p-5 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#2e6f40] shrink-0 mt-0.5" />
              <div className="text-xs text-[#5c5852] leading-relaxed">
                <strong className="text-[#141413] font-medium">We Never Overwrite Your Data:</strong>{" "}
                We only fill custom fields and blank standard fields. Your rep notes, account
                owners, and deal stages stay untouched. We encrypt your keys right away so they
                never sit in email or Slack.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
