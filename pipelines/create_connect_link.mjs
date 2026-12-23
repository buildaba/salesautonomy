#!/usr/bin/env node
/**
 * Sales Autonomy — Issue One-Time Encrypted Client Setup Link (/connect/<token>)
 *
 * Generates a single-use expiring connection link so a client can drop their
 * HubSpot token, Salesforce OAuth Client App credentials, Clay Webhook, or
 * Zapier/Make/n8n Webhook with live verification and zero login.
 *
 * Only the SHA-256 hash is stored in public.client_connect_tokens.
 *
 * Usage:
 *   node pipelines/create_connect_link.mjs \
 *     --tenant acme_health \
 *     --org "Acme Health" \
 *     [--providers hubspot,clay_webhook,salesforce,webhook] \
 *     [--white-label "Partner Intel"] \
 *     [--prefix partner] \
 *     [--expires-hours 168] \
 *     [--base-url https://www.salesautonomy.com] \
 *     [--dry-run]
 */

import crypto from 'node:crypto';
import { curlRequest, loadProjectEnv } from './lib/http_client.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));

  if (!args.tenant || !args.org) {
    console.error(
      'Usage: node pipelines/create_connect_link.mjs --tenant <tenant_id> --org "<Org Name>" [--providers hubspot,clay_webhook,salesforce,webhook] [--white-label "<Brand>"] [--prefix <sa>] [--expires-hours 168] [--dry-run]',
    );
    process.exit(1);
  }

  const tenantId = String(args.tenant).trim();
  const organizationName = String(args.org).trim();
  const allowedProviders = String(
    args.providers || 'hubspot,salesforce,clay_webhook,webhook',
  )
    .split(',')
    .map((p) => p.trim())
    .filter((p) => ['hubspot', 'salesforce', 'clay_webhook', 'webhook'].includes(p));

  if (allowedProviders.length === 0) {
    throw new Error('Provide at least one valid provider: hubspot, salesforce, clay_webhook, webhook.');
  }

  const expiresHours = Math.max(1, Number.parseInt(String(args['expires-hours'] || '168'), 10) || 168);
  const expiresAt = new Date(Date.now() + expiresHours * 3600 * 1000).toISOString();
  const baseUrl = String(args['base-url'] || process.env.NEXT_PUBLIC_SITE_URL || 'https://www.salesautonomy.com').replace(
    /\/+$/,
    '',
  );

  const rawToken = `sac_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const connectUrl = `${baseUrl}/connect/${rawToken}`;

  const row = {
    tenant_id: tenantId,
    organization_name: organizationName,
    token_hash: tokenHash,
    allowed_providers: allowedProviders,
    white_label_brand: args['white-label'] ? String(args['white-label']).trim() : null,
    white_label_prefix: args.prefix ? String(args.prefix).trim() : null,
    expires_at: expiresAt,
    created_by: String(args['created-by'] || 'ops_cli'),
  };

  if (args['dry-run']) {
    console.log(
      JSON.stringify(
        {
          mode: 'dry_run',
          tenant_id: tenantId,
          organization_name: organizationName,
          allowed_providers: allowedProviders,
          expires_at: expiresAt,
          connect_url: connectUrl,
          token_hash_prefix: tokenHash.slice(0, 12),
        },
        null,
        2,
      ),
    );
    return;
  }

  const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supaUrl || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  }

  const endpoint = `${supaUrl.replace(/\/+$/, '')}/rest/v1/client_connect_tokens`;
  const reqHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };

  let ok = false;
  let status = 0;
  let text = '';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify(row),
    });
    ok = res.ok;
    status = res.status;
    text = await res.text();
  } catch {
    const fallback = await curlRequest(endpoint, {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify(row),
    });
    ok = fallback.ok;
    status = fallback.status;
    text = fallback.text;
  }

  if (!ok) {
    throw new Error(`Supabase insert failed (${status}): ${text}`);
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        tenant_id: tenantId,
        organization_name: organizationName,
        allowed_providers: allowedProviders,
        expires_at: expiresAt,
        connect_url: connectUrl,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Failed to issue connect link:', err.message);
  process.exit(1);
});
