#!/usr/bin/env node
/**
 * Sales Autonomy Agency OS — Meta Daily Spend Warehouse Syncer
 *
 * Pulls ad-level daily spend/impressions/clicks from Meta Graph API v21.0 and
 * upserts cleanly into `public.meta_daily_spend` for Closed-Won MER joins.
 *
 * Usage:
 *   node agency-os/scripts/sync_meta_spend_warehouse.mjs \
 *     --client salesautonomy_self \
 *     --account act_123456789 \
 *     [--days 7] [--dry-run]
 */

import { pathToFileURL } from 'node:url';
import { loadProjectEnv } from '../../pipelines/lib/http_client.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (!tok.startsWith('--')) continue;
    const eq = tok.indexOf('=');
    if (eq !== -1) args[tok.slice(2, eq)] = tok.slice(eq + 1);
    else {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args[tok.slice(2)] = true;
      else {
        args[tok.slice(2)] = next;
        i += 1;
      }
    }
  }
  return args;
}

export function normalizeMetaInsightRow(clientId, row) {
  const actions = Array.isArray(row.actions) ? row.actions : [];
  const countAction = (types) =>
    actions
      .filter((a) => types.includes(String(a.action_type || '').toLowerCase()))
      .reduce((sum, a) => sum + Number(a.value || 0), 0);

  return {
    client_id: clientId,
    spend_date: String(row.date_start || new Date().toISOString().slice(0, 10)),
    campaign_id: String(row.campaign_id || 'unknown'),
    campaign_name: row.campaign_name ? String(row.campaign_name) : null,
    adset_id: String(row.adset_id || 'unknown'),
    adset_name: row.adset_name ? String(row.adset_name) : null,
    ad_id: String(row.ad_id || 'unknown'),
    ad_name: row.ad_name ? String(row.ad_name) : null,
    spend_usd: Number(Number(row.spend || 0).toFixed(2)),
    impressions: Number(row.impressions || 0),
    clicks: Number(row.clicks || 0),
    meta_reported_leads: countAction(['lead', 'onsite_conversion.lead_grouped']),
    meta_reported_schedules: countAction(['schedule', 'offsite_conversion.fb_pixel_schedule']),
  };
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));
  const clientId = String(args.client || 'salesautonomy_self');
  const adAccountId = String(args.account || process.env.META_AD_ACCOUNT_ID || '');
  const accessToken = String(process.env.META_ADS_ACCESS_TOKEN || '').trim();
  const days = Math.max(1, Math.min(30, Number(args.days || 7)));

  if (!adAccountId || !accessToken || args['dry-run']) {
    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: 'dry_run',
          client_id: clientId,
          note: 'Set META_ADS_ACCESS_TOKEN and --account act_... to sync live Meta insights into public.meta_daily_spend.',
          days,
        },
        null,
        2,
      ),
    );
    return;
  }

  const since = new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10);
  const until = new Date().toISOString().slice(0, 10);
  const fields = 'date_start,campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,clicks,actions';
  const url =
    `https://graph.facebook.com/v21.0/${encodeURIComponent(adAccountId)}/insights` +
    `?level=ad&time_increment=1&fields=${fields}` +
    `&time_range=${encodeURIComponent(JSON.stringify({ since, until }))}&limit=500`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Meta Graph API HTTP ${res.status}`);
  }
  const json = await res.json();
  const rows = (json.data || []).map((r) => normalizeMetaInsightRow(clientId, r));

  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (baseUrl && serviceKey && rows.length > 0) {
    const upRes = await fetch(
      `${baseUrl}/rest/v1/meta_daily_spend?on_conflict=client_id,spend_date,ad_id`,
      {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(rows),
      },
    );
    if (!upRes.ok) {
      throw new Error(`Supabase upsert HTTP ${upRes.status}`);
    }
  }

  console.log(JSON.stringify({ ok: true, client_id: clientId, synced_rows: rows.length }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
