#!/usr/bin/env node
/**
 * Sales Autonomy Agency OS — Daily 8:00 AM Guardrailed Ad Check (Suggest-Only)
 *
 * Joins `public.meta_daily_spend` + `public.funnel_attribution_events` via Supabase
 * `v_client_ad_mer_daily` so every morning check optimizes on Cost-per-Qualified-Show
 * and Closed-Won MER — NEVER vanity CPL.
 *
 * Safety invariant: NEVER auto-pauses, raises budgets, or switches ads live.
 * Outputs a concise human-approval brief for 1-click action.
 */

import { pathToFileURL } from 'node:url';
import { loadProjectEnv } from '../../pipelines/lib/http_client.mjs';

export function evaluateAdGuardrails(rows, { targetShowCostUsd = 325, targetMer = 4.0 } = {}) {
  const suggestPause = [];
  const winners = [];
  const watchList = [];
  const underspenders = [];
  const killCeiling = targetShowCostUsd * 2;

  for (const row of rows) {
    const spend = Number(row.total_spend_usd || 0);
    const qualifiedLeads = Number(row.qualified_leads || 0);
    const shows = Number(row.calls_showed || 0);
    const booked = Number(row.calls_booked || 0);
    const costPerShow = row.cost_per_qualified_show_usd !== null && row.cost_per_qualified_show_usd !== undefined
      ? Number(row.cost_per_qualified_show_usd)
      : null;
    const mer = row.mer !== null && row.mer !== undefined ? Number(row.mer) : null;

    if (spend >= killCeiling && shows === 0 && booked === 0) {
      suggestPause.push({
        ad_id: row.ad_id,
        ad_name: row.ad_name,
        spend_usd: spend,
        reason: `Spent $${spend.toFixed(0)} (>= 2x $${targetShowCostUsd} ceiling) with 0 bookings/shows.`,
      });
    } else if (
      (costPerShow !== null && costPerShow <= targetShowCostUsd && shows >= 2) ||
      (mer !== null && mer >= targetMer && spend >= targetShowCostUsd)
    ) {
      winners.push({
        ad_id: row.ad_id,
        ad_name: row.ad_name,
        spend_usd: spend,
        shows,
        cost_per_show_usd: costPerShow,
        mer,
      });
    } else if (spend > 0 && spend < targetShowCostUsd * 0.25 && qualifiedLeads >= 1) {
      underspenders.push({
        ad_id: row.ad_id,
        ad_name: row.ad_name,
        spend_usd: spend,
        qualified_leads: qualifiedLeads,
        recommendation: 'Candidate for Underspenders recovery ad set.',
      });
    } else {
      watchList.push({
        ad_id: row.ad_id,
        ad_name: row.ad_name,
        spend_usd: spend,
        qualified_leads: qualifiedLeads,
        booked,
        shows,
      });
    }
  }

  return {
    mode: 'SUGGEST_ONLY_HUMAN_APPROVAL_REQUIRED',
    target_show_cost_usd: targetShowCostUsd,
    kill_ceiling_2x_usd: killCeiling,
    suggest_pause: suggestPause,
    winners,
    underspenders,
    watch_list: watchList,
  };
}

async function main() {
  loadProjectEnv();
  const clientArg = process.argv.find((a) => a.startsWith('--client='))?.split('=')[1] || 'salesautonomy_self';
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!baseUrl || !serviceKey || baseUrl.includes('localhost:54321')) {
    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: 'offline_dry_run',
          note: 'Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to query v_client_ad_mer_daily.',
          sample_verdict: evaluateAdGuardrails(
            [
              { ad_id: 'ad_01', ad_name: 'Angle 01 Apple Notes', total_spend_usd: 480, qualified_leads: 5, calls_booked: 4, calls_showed: 3, cost_per_qualified_show_usd: 160, mer: 6.2 },
              { ad_id: 'ad_02', ad_name: 'Angle 02 Generic Copy', total_spend_usd: 680, qualified_leads: 1, calls_booked: 0, calls_showed: 0, cost_per_qualified_show_usd: null, mer: 0 },
              { ad_id: 'ad_03', ad_name: 'Angle 03 Starved Hook', total_spend_usd: 34, qualified_leads: 1, calls_booked: 1, calls_showed: 0, cost_per_qualified_show_usd: null, mer: 0 },
            ],
            { targetShowCostUsd: 325, targetMer: 4.0 },
          ),
        },
        null,
        2,
      ),
    );
    return;
  }

  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  const clientRes = await fetch(
    `${baseUrl}/rest/v1/agency_clients?client_id=eq.${encodeURIComponent(clientArg)}&select=*`,
    { headers },
  );
  const clients = clientRes.ok ? await clientRes.json() : [];
  const client = clients[0] || { target_show_cost_usd: 325, target_mer: 4.0 };

  const merRes = await fetch(
    `${baseUrl}/rest/v1/v_client_ad_mer_daily?client_id=eq.${encodeURIComponent(clientArg)}`,
    { headers },
  );
  const rows = merRes.ok ? await merRes.json() : [];

  const verdict = evaluateAdGuardrails(rows, {
    targetShowCostUsd: Number(client.target_show_cost_usd || 325),
    targetMer: Number(client.target_mer || 4.0),
  });
  console.log(JSON.stringify({ ok: true, client_id: clientArg, ...verdict }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
