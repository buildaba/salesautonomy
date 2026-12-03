import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/tenant-auth';
import { enforcePublicRateLimit } from '@/lib/security-guard';
import {
  assertSafeWebhookUrl,
  dispatchSignedWebhook,
  encryptSecret,
  formatWebhookBody,
  generateWebhookSecret,
  sanitizeCustomHeaders,
} from '@/lib/crypto-vault';

export const dynamic = 'force-dynamic';

type ProviderKind = 'hubspot' | 'salesforce' | 'clay_webhook' | 'webhook';
type PayloadMode = 'flat_record' | 'envelope_single' | 'envelope_batch';

interface ConnectTokenRow {
  id: string;
  tenant_id: string;
  organization_name: string;
  allowed_providers: string[];
  white_label_brand: string | null;
  white_label_prefix: string | null;
  expires_at: string;
  used_at: string | null;
  used_provider: string | null;
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw.trim()).digest('hex');
}

async function fetchActiveToken(rawToken: string): Promise<
  | { ok: true; row: ConnectTokenRow }
  | { ok: false; status: number; error: string }
> {
  const cleaned = rawToken.trim();
  if (!cleaned || cleaned.length < 16) {
    return { ok: false, status: 404, error: 'This connection link is invalid.' };
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return {
      ok: false,
      status: 503,
      error: 'Connection vault is temporarily unavailable. Try again in a moment.',
    };
  }

  const tokenHash = hashToken(cleaned);
  const { data, error } = await admin
    .from('client_connect_tokens')
    .select(
      'id, tenant_id, organization_name, allowed_providers, white_label_brand, white_label_prefix, expires_at, used_at, used_provider',
    )
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, status: 404, error: 'This connection link is invalid or was revoked.' };
  }

  if (data.used_at) {
    return {
      ok: false,
      status: 410,
      error: 'This one-time link has already been used. Ask your team for a fresh link to update credentials.',
    };
  }

  if (new Date(data.expires_at).getTime() < Date.now()) {
    return {
      ok: false,
      status: 410,
      error: 'This connection link has expired. Ask your team for a fresh link.',
    };
  }

  return { ok: true, row: data as ConnectTokenRow };
}

async function testHubSpotConnection(accessToken: string): Promise<{ ok: boolean; detail: string }> {
  const token = accessToken.trim();
  if (!token) return { ok: false, detail: 'Paste your HubSpot Private App token first.' };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch('https://api.hubapi.com/crm/v3/objects/companies?limit=1', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      redirect: 'manual',
      signal: controller.signal,
    });

    if (res.ok) {
      return {
        ok: true,
        detail: 'Connected to HubSpot Companies API. Ready for non-destructive batch sync.',
      };
    }

    if (res.status === 401) {
      return {
        ok: false,
        detail: 'HubSpot rejected that token. Copy the Private App token again from HubSpot Settings.',
      };
    }
    if (res.status === 403) {
      return {
        ok: false,
        detail:
          'Missing HubSpot scopes. Enable crm.objects.companies.read and crm.objects.companies.write on your Private App.',
      };
    }
    return { ok: false, detail: `HubSpot returned HTTP ${res.status}. Check your Private App settings.` };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? `Could not reach HubSpot: ${err.message}` : 'Could not reach HubSpot.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function testSalesforceConnection(params: {
  instanceUrl: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ ok: boolean; detail: string; normalizedInstanceUrl?: string }> {
  const { instanceUrl, clientId, clientSecret } = params;
  if (!instanceUrl.trim() || !clientId.trim() || !clientSecret.trim()) {
    return {
      ok: false,
      detail: 'Enter your Salesforce My Domain URL, Consumer Key (Client ID), and Consumer Secret.',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = await assertSafeWebhookUrl(instanceUrl.trim());
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : 'Enter a valid HTTPS Salesforce URL.',
    };
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (!host.endsWith('.salesforce.com') && !host.endsWith('.force.com')) {
    return {
      ok: false,
      detail: 'Use your official Salesforce My Domain URL (ending in .my.salesforce.com).',
    };
  }

  const baseUrl = `${parsedUrl.protocol}//${parsedUrl.host}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const form = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId.trim(),
      client_secret: clientSecret.trim(),
    });

    const tokenRes = await fetch(`${baseUrl}/services/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: form.toString(),
      redirect: 'manual',
      signal: controller.signal,
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as Record<string, unknown>;
    if (!tokenRes.ok || typeof tokenJson.access_token !== 'string') {
      const desc =
        typeof tokenJson.error_description === 'string'
          ? tokenJson.error_description
          : `HTTP ${tokenRes.status}`;
      return {
        ok: false,
        detail: `Salesforce OAuth failed (${desc}). Confirm Client Credentials Flow is enabled on your External Client App.`,
      };
    }

    const sfAccessToken = tokenJson.access_token;
    let apiBase = baseUrl;
    if (typeof tokenJson.instance_url === 'string' && tokenJson.instance_url.trim()) {
      try {
        const returnedUrl = await assertSafeWebhookUrl(tokenJson.instance_url.trim());
        const returnedHost = returnedUrl.hostname.toLowerCase();
        if (returnedHost.endsWith('.salesforce.com') || returnedHost.endsWith('.force.com')) {
          apiBase = `${returnedUrl.protocol}//${returnedUrl.host}`;
        } else {
          return {
            ok: false,
            detail: 'Salesforce returned an untrusted instance_url host outside salesforce.com.',
          };
        }
      } catch {
        return {
          ok: false,
          detail: 'Salesforce returned an invalid or private instance_url.',
        };
      }
    }

    const queryRes = await fetch(
      `${apiBase}/services/data/v61.0/query?q=${encodeURIComponent('SELECT Id FROM Account LIMIT 1')}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${sfAccessToken}`,
          Accept: 'application/json',
        },
        redirect: 'manual',
        signal: controller.signal,
      },
    );

    if (!queryRes.ok) {
      return {
        ok: false,
        detail: `OAuth succeeded, but Account query returned HTTP ${queryRes.status}. Assign the Sales Autonomy Permission Set to the Run-As integration user.`,
      };
    }

    return {
      ok: true,
      detail: 'Connected to Salesforce via OAuth 2.0 Client Credentials and verified Account access.',
      normalizedInstanceUrl: apiBase,
    };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? `Could not reach Salesforce: ${err.message}` : 'Could not reach Salesforce.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function testWebhookConnection(params: {
  targetUrl: string;
  payloadMode: PayloadMode;
  signingSecret: string;
  customAuthHeaderName?: string;
  customAuthHeaderValue?: string;
  tenantId: string;
  headerPrefix?: string;
}): Promise<{ ok: boolean; detail: string; httpStatus?: number }> {
  const {
    targetUrl,
    payloadMode,
    signingSecret,
    customAuthHeaderName,
    customAuthHeaderValue,
    tenantId,
    headerPrefix,
  } = params;

  try {
    await assertSafeWebhookUrl(targetUrl.trim());
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : 'Enter a valid public HTTPS webhook URL.',
    };
  }

  let customHeaders: Record<string, string> = {};
  if (customAuthHeaderName?.trim() && customAuthHeaderValue?.trim()) {
    const sanitized = sanitizeCustomHeaders({
      [customAuthHeaderName.trim()]: customAuthHeaderValue.trim(),
    });
    if (!sanitized.ok) {
      return { ok: false, detail: sanitized.error };
    }
    customHeaders = sanitized.headers;
  }

  const eventId = crypto.randomUUID();
  const idempotencyKey = `connect_test_${crypto.randomUUID()}`;
  const nowIso = new Date().toISOString();

  const body = formatWebhookBody(
    payloadMode,
    [
      {
        event_id: eventId,
        event_type: 'account.created',
        tenant_id: tenantId,
        idempotency_key: idempotencyKey,
        created_at: nowIso,
        test: true,
        changed_fields: {},
        payload: {
          account_id: 'sa_connect_test_001',
          parent_company: 'Midwest Dental Partners (Connection Test)',
          domain: 'midwestdentalpartners.example',
          hq_city: 'Columbus',
          hq_state: 'OH',
          location_count: 6,
          vertical: 'HEALTHCARE_CLINICS',
          record_status: 'active',
          confidence_status: 'verified',
          priority_score: 92,
          raw_fact: 'Connection test payload from Sales Autonomy encrypted setup link.',
          fit_rule_passed: 'Sample verified account schema for instant column mapping.',
          source_url: 'https://salesautonomy.com/accuracy',
          custom_fit_fields: {
            ownership_type: 'Independent Group',
            active_locations: 6,
          },
          enrichment_ready: {
            domain: 'midwestdentalpartners.example',
            team_page_url: 'https://midwestdentalpartners.example/leadership',
            target_buyer_titles: ['Practice Administrator', 'Director of Operations'],
          },
        },
      },
    ],
    { tenantId },
  );

  try {
    const result = await dispatchSignedWebhook({
      targetUrl: targetUrl.trim(),
      body,
      signingSecret,
      eventType: 'account.created',
      eventId,
      idempotencyKey,
      headerPrefix: headerPrefix || 'X-SalesAutonomy',
      customHeaders,
      timeoutMs: 10_000,
    });

    if (result.delivered) {
      return {
        ok: true,
        httpStatus: result.httpStatus ?? 200,
        detail: `Webhook accepted our signed test event (HTTP ${result.httpStatus}). Schema columns are ready.`,
      };
    }

    return {
      ok: false,
      httpStatus: result.httpStatus ?? undefined,
      detail: result.errorMessage || `Endpoint returned HTTP ${result.httpStatus || 'network error'}.`,
    };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : 'Failed to reach webhook URL.',
    };
  }
}

async function claimConnectTokenAtomically(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  tokenId: string,
  provider: ProviderKind,
  nowIso: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from('client_connect_tokens')
    .update({ used_at: nowIso, used_provider: provider })
    .eq('id', tokenId)
    .is('used_at', null)
    .select('id')
    .maybeSingle();

  return !error && Boolean(data?.id);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const rl = await enforcePublicRateLimit(req, 'connect_token_get', 25, 15 * 60_000);
  if (!rl.ok) return rl.response;

  const { token } = await context.params;
  const resolved = await fetchActiveToken(token);
  if (!resolved.ok) {
    return NextResponse.json({ status: 'error', error: resolved.error }, { status: resolved.status });
  }

  const { row } = resolved;
  const admin = getSupabaseAdmin();
  const existingProviders: string[] = [];

  if (admin) {
    const [credRes, destRes] = await Promise.all([
      admin
        .from('tenant_credentials')
        .select('provider')
        .eq('tenant_id', row.tenant_id)
        .eq('is_active', true),
      admin
        .from('delivery_destinations')
        .select('destination_type')
        .eq('tenant_id', row.tenant_id)
        .eq('is_active', true),
    ]);
    for (const c of credRes.data || []) existingProviders.push(String(c.provider));
    for (const d of destRes.data || []) existingProviders.push(String(d.destination_type));
  }

  return NextResponse.json({
    status: 'ok',
    workspace: {
      organization_name: row.organization_name,
      allowed_providers: row.allowed_providers,
      white_label_brand: row.white_label_brand,
      white_label_prefix: row.white_label_prefix,
      expires_at: row.expires_at,
      already_connected: Array.from(new Set(existingProviders)),
    },
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const rl = await enforcePublicRateLimit(req, 'connect_token_post', 20, 15 * 60_000);
  if (!rl.ok) return rl.response;

  const { token } = await context.params;
  const resolved = await fetchActiveToken(token);
  if (!resolved.ok) {
    return NextResponse.json({ status: 'error', error: resolved.error }, { status: resolved.status });
  }

  const { row } = resolved;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ status: 'error', error: 'Invalid JSON body.' }, { status: 400 });
  }

  const action = body.action === 'save' ? 'save' : 'test';
  const provider = String(body.provider || '') as ProviderKind;

  if (!['hubspot', 'salesforce', 'clay_webhook', 'webhook'].includes(provider)) {
    return NextResponse.json({ status: 'error', error: 'Unsupported provider.' }, { status: 400 });
  }
  if (!row.allowed_providers.includes(provider)) {
    return NextResponse.json(
      { status: 'error', error: `Provider "${provider}" is not enabled on this setup link.` },
      { status: 403 },
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { status: 'error', error: 'Credential vault is unavailable.' },
      { status: 503 },
    );
  }

  const headerPrefix = row.white_label_prefix ? `X-${row.white_label_prefix}` : 'X-SalesAutonomy';

  if (provider === 'hubspot') {
    const accessToken = String(body.access_token || '').trim();
    const check = await testHubSpotConnection(accessToken);
    if (!check.ok || action === 'test') {
      return NextResponse.json(
        { status: check.ok ? 'ok' : 'error', verified: check.ok, message: check.detail },
        { status: check.ok ? 200 : 400 },
      );
    }

    const encrypted = encryptSecret(JSON.stringify({ access_token: accessToken }));
    const nowIso = new Date().toISOString();

    const claimed = await claimConnectTokenAtomically(admin, row.id, 'hubspot', nowIso);
    if (!claimed) {
      return NextResponse.json(
        { status: 'error', error: 'This one-time setup link has already been used.' },
        { status: 410 },
      );
    }

    const { error: credErr } = await admin.from('tenant_credentials').upsert(
      {
        tenant_id: row.tenant_id,
        provider: 'hubspot',
        auth_mode: 'private_app_token',
        encrypted_payload: encrypted,
        key_version: 'v1',
        metadata: {
          prefix: row.white_label_prefix || 'sa',
          connected_via: 'one_time_connect_link',
        },
        is_active: true,
        last_verified_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'tenant_id,provider' },
    );
    if (credErr) {
      return NextResponse.json({ status: 'error', error: 'Could not save encrypted HubSpot credential.' }, { status: 500 });
    }

    await admin.from('delivery_destinations').insert({
      tenant_id: row.tenant_id,
      name: 'HubSpot CRM Sync',
      destination_type: 'hubspot',
      is_active: true,
      payload_mode: 'envelope_single',
      config: {
        delta_only: true,
        provision_fields: true,
        prefix: row.white_label_prefix || 'sa',
      },
    });

    await admin
      .from('client_connect_tokens')
      .update({ used_at: nowIso, used_provider: 'hubspot' })
      .eq('id', row.id);

    return NextResponse.json({
      status: 'ok',
      saved: true,
      provider: 'hubspot',
      message: 'HubSpot connected and encrypted. Your one-time setup link is now locked.',
    });
  }

  if (provider === 'salesforce') {
    const instanceUrl = String(body.instance_url || '').trim();
    const clientId = String(body.client_id || '').trim();
    const clientSecret = String(body.client_secret || '').trim();

    const check = await testSalesforceConnection({ instanceUrl, clientId, clientSecret });
    if (!check.ok || action === 'test') {
      return NextResponse.json(
        { status: check.ok ? 'ok' : 'error', verified: check.ok, message: check.detail },
        { status: check.ok ? 200 : 400 },
      );
    }

    const finalInstanceUrl = check.normalizedInstanceUrl || instanceUrl;
    const encrypted = encryptSecret(
      JSON.stringify({
        instance_url: finalInstanceUrl,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    );
    const nowIso = new Date().toISOString();

    const claimed = await claimConnectTokenAtomically(admin, row.id, 'salesforce', nowIso);
    if (!claimed) {
      return NextResponse.json(
        { status: 'error', error: 'This one-time setup link has already been used.' },
        { status: 410 },
      );
    }

    const { error: credErr } = await admin.from('tenant_credentials').upsert(
      {
        tenant_id: row.tenant_id,
        provider: 'salesforce',
        auth_mode: 'oauth2_client_credentials',
        encrypted_payload: encrypted,
        key_version: 'v1',
        metadata: {
          instance_url: finalInstanceUrl,
          prefix: row.white_label_prefix || 'SA',
          connected_via: 'one_time_connect_link',
        },
        is_active: true,
        last_verified_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'tenant_id,provider' },
    );
    if (credErr) {
      return NextResponse.json({ status: 'error', error: 'Could not save encrypted Salesforce credential.' }, { status: 500 });
    }

    await admin.from('delivery_destinations').insert({
      tenant_id: row.tenant_id,
      name: 'Salesforce CRM Sync',
      destination_type: 'salesforce',
      is_active: true,
      target_url: finalInstanceUrl,
      payload_mode: 'envelope_single',
      config: {
        delta_only: true,
        prefix: row.white_label_prefix || 'SA',
      },
    });

    await admin
      .from('client_connect_tokens')
      .update({ used_at: nowIso, used_provider: 'salesforce' })
      .eq('id', row.id);

    return NextResponse.json({
      status: 'ok',
      saved: true,
      provider: 'salesforce',
      message: 'Salesforce OAuth connected and encrypted. Your one-time setup link is now locked.',
    });
  }

  // clay_webhook or webhook
  const targetUrl = String(body.target_url || '').trim();
  const payloadMode: PayloadMode =
    body.payload_mode === 'envelope_single' || body.payload_mode === 'envelope_batch'
      ? body.payload_mode
      : 'flat_record';
  const customAuthHeaderName =
    typeof body.auth_header_name === 'string' ? body.auth_header_name.trim() : '';
  const customAuthHeaderValue =
    typeof body.auth_header_value === 'string' ? body.auth_header_value.trim() : '';
  const destinationName =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 80)
      : provider === 'clay_webhook'
        ? 'Clay Monitor Webhook'
        : 'Automated Sync Webhook';

  const signingSecret = generateWebhookSecret();
  const check = await testWebhookConnection({
    targetUrl,
    payloadMode,
    signingSecret,
    customAuthHeaderName,
    customAuthHeaderValue,
    tenantId: row.tenant_id,
    headerPrefix,
  });

  if (!check.ok || action === 'test') {
    return NextResponse.json(
      { status: check.ok ? 'ok' : 'error', verified: check.ok, message: check.detail },
      { status: check.ok ? 200 : 400 },
    );
  }

  const nowIso = new Date().toISOString();

  const claimed = await claimConnectTokenAtomically(admin, row.id, provider, nowIso);
  if (!claimed) {
    return NextResponse.json(
      { status: 'error', error: 'This one-time setup link has already been used.' },
      { status: 410 },
    );
  }

  const encryptedSecret = encryptSecret(signingSecret);
  const encryptedCustomHeaders =
    customAuthHeaderName && customAuthHeaderValue
      ? encryptSecret(JSON.stringify({ [customAuthHeaderName]: customAuthHeaderValue }))
      : null;

  const { data: destRow, error: destErr } = await admin
    .from('delivery_destinations')
    .insert({
      tenant_id: row.tenant_id,
      name: destinationName,
      destination_type: provider,
      is_active: true,
      target_url: targetUrl,
      payload_mode: payloadMode,
      signing_secret_encrypted: encryptedSecret,
      custom_headers_encrypted: encryptedCustomHeaders,
      config: {
        header_prefix: headerPrefix,
        connected_via: 'one_time_connect_link',
      },
      last_status: 'succeeded',
      last_delivered_at: nowIso,
    })
    .select('id')
    .single();

  if (destErr) {
    return NextResponse.json({ status: 'error', error: 'Could not save webhook destination.' }, { status: 500 });
  }

  await admin
    .from('client_connect_tokens')
    .update({ used_at: nowIso, used_provider: provider })
    .eq('id', row.id);

  return NextResponse.json({
    status: 'ok',
    saved: true,
    provider,
    destination_id: destRow?.id || null,
    signing_secret: signingSecret,
    message:
      'Webhook verified, encrypted, and saved. Copy your signing secret below—we will not show it again.',
  });
}
