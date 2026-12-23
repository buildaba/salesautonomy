#!/usr/bin/env node
/**
 * Provision a scoped multi-tenant client API + MCP key (`sa_live_...`) in Supabase.
 *
 * Usage:
 *   node scripts/provision_client_key.mjs \
 *     --company "Acme Dental SaaS" \
 *     --email "founder@acmedental.com" \
 *     --plan weekly_sync \
 *     --verticals "HEALTHCARE_NPPES" \
 *     --states "TX,FL,OH"
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { curlRequest } from '../pipelines/lib/http_client.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../storefront/.env.local');

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx > 0) {
      out[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
    }
  }
  return out;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[key] = val;
    }
  }
  return args;
}

async function main() {
  const env = { ...loadEnv(envPath), ...process.env };
  const args = parseArgs(process.argv.slice(2));

  if (!args.company || !args.email) {
    console.error(
      'Usage: node scripts/provision_client_key.mjs --company "Client Name" --email "buyer@client.com" [--tenant-id "acme_health"] [--plan custom_build|weekly_sync|agency_partner] [--verticals "ALL"] [--states "ALL"] [--env live|sandbox]',
    );
    process.exit(1);
  }

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in storefront/.env.local');
    process.exit(1);
  }

  const keyEnv = args.env === 'sandbox' ? 'sandbox' : 'live';
  const planTier = args.plan || 'weekly_sync';
  const allowedVerticals = (args.verticals || 'ALL')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const allowedStates = (args.states || 'ALL')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  const prefix = keyEnv === 'live' ? 'sa_live_' : 'sa_test_';
  const rawKey = `${prefix}${crypto.randomBytes(24).toString('hex')}`;
  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };

  // 1. Create or reuse customer record (creating Supabase auth.users record first so customers_id_fkey succeeds)
  const existingRes = await curlRequest(
    `${supabaseUrl}/rest/v1/customers?email=eq.${encodeURIComponent(args.email)}&select=id,company_name`,
    { method: 'GET', headers },
  );
  const existing = existingRes.ok ? JSON.parse(existingRes.text || '[]') : [];
  let customerId = Array.isArray(existing) && existing[0]?.id ? existing[0].id : null;

  if (!customerId) {
    // Ensure a matching Supabase auth user exists for customers.id -> auth.users(id)
    let authUserId = null;
    const authCreateRes = await curlRequest(`${supabaseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email: args.email,
        email_confirm: true,
        user_metadata: {
          full_name: args.name || args.company,
          company_name: args.company,
        },
      }),
    });
    const authCreateData = JSON.parse(authCreateRes.text || '{}');
    if (authCreateRes.ok && authCreateData?.id) {
      authUserId = authCreateData.id;
    } else {
      // Look up existing auth user by email if already registered
      const listRes = await curlRequest(`${supabaseUrl}/auth/v1/admin/users?page=1&per_page=200`, {
        method: 'GET',
        headers,
      });
      const listData = listRes.ok ? JSON.parse(listRes.text || '{}') : {};
      const match = (listData.users || []).find(
        (u) => String(u.email || '').toLowerCase() === String(args.email).toLowerCase(),
      );
      authUserId = match?.id || null;
    }

    if (!authUserId) {
      console.error('Failed to provision Supabase auth user:', authCreateData);
      process.exit(1);
    }

    const custRes = await curlRequest(`${supabaseUrl}/rest/v1/customers?on_conflict=id`, {
      method: 'POST',
      headers: {
        ...headers,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify([
        {
          id: authUserId,
          full_name: args.name || args.company,
          company_name: args.company,
          email: args.email,
          plan_tier: planTier,
          metadata: {
            allowed_verticals: allowedVerticals,
            allowed_states: allowedStates,
          },
        },
      ]),
    });
    const custData = JSON.parse(custRes.text || '{}');
    if (!custRes.ok || !custData[0]?.id) {
      console.error('Failed to create customer:', custData);
      process.exit(1);
    }
    customerId = custData[0].id;
  }

  const resolvedTenantId = args['tenant-id']
    ? String(args['tenant-id'])
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
    : customerId;

  // 2. Insert hashed scoped API key into `api_keys`
  const keyRes = await curlRequest(`${supabaseUrl}/rest/v1/api_keys`, {
    method: 'POST',
    headers,
    body: JSON.stringify([
      {
        customer_id: customerId,
        name: `${args.company} (${planTier})`,
        key_hash: keyHash,
        prefix: rawKey.slice(0, 12),
        scopes: {
          verticals: allowedVerticals,
          states: allowedStates,
          mcp: true,
          rest: true,
        },
        environment: keyEnv,
        is_active: true,
        rate_limit: 120,
        daily_limit: 5000,
        monthly_limit: 25000,
        metadata: {
          tenant_id: resolvedTenantId,
          customer_uuid: customerId,
          organization_name: args.company,
          plan_tier: planTier,
          allowed_verticals: allowedVerticals,
          allowed_states: allowedStates,
        },
      },
    ]),
  });

  const keyData = JSON.parse(keyRes.text || '{}');
  if (!keyRes.ok) {
    console.error('Failed to create API key:', keyData);
    process.exit(1);
  }

  console.log('\nClient API + MCP Key Provisioned (save now — raw key is never stored):');
  console.log('---------------------------------------------------------------------');
  console.log(`Client:     ${args.company} (${args.email})`);
  console.log(`Tenant ID:  ${resolvedTenantId}`);
  console.log(`Customer:   ${customerId}`);
  console.log(`Plan Tier:  ${planTier}`);
  console.log(`Verticals:  ${allowedVerticals.join(', ')}`);
  console.log(`States:     ${allowedStates.join(', ')}`);
  console.log(`API Key:    ${rawKey}`);
  console.log('\nReady-to-paste Claude / Cursor / Clay MCP Config:');
  console.log(
    JSON.stringify(
      {
        mcpServers: {
          salesautonomy: {
            url: 'https://www.salesautonomy.com/api/mcp',
            headers: {
              'x-api-key': rawKey,
            },
          },
        },
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
