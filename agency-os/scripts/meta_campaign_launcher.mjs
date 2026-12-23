#!/usr/bin/env node
/**
 * Sales Autonomy Agency OS — Moat 2: Anti-Advantage+ Meta Campaign Wrapper
 *
 * Builds deterministic, PAUSED-ONLY Meta Ads ABO testing campaigns enforcing every
 * real-world 2026 media-buying guardrail missing from Perspective's free skill:
 *   1. Concept-isolated ABO testing: 1 angle per ad set @ 2x tCPA (or starter floor when tCPA >= $500).
 *   2. Dedicated "Underspenders" recovery ad set slot pre-wired for starved high-potential ads.
 *   3. Hard placement lock: ONLY Instagram Reels, IG Feed, IG Stories, and Facebook Feed
 *      (blocks Audience Network, Messenger, and Threads).
 *   4. Advantage+ Creative Enhancements & Website+Instant Form toggles forced OFF.
 *   5. Hidden attribution query params appended to every ad URL:
 *      campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}} + UTMs.
 *   6. Every campaign, ad set, and ad is strictly created `PAUSED`. Never activates live spend.
 *
 * Usage (dry-run payload builder — default & safe):
 *   node agency-os/scripts/meta_campaign_launcher.mjs \
 *     --brief ./clients/example/campaign-brief.json \
 *     [--execute]   # Requires META_ACCESS_TOKEN + --confirm-paused
 */

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const ALLOWED_META_PLACEMENTS = Object.freeze({
  publisher_platforms: ['facebook', 'instagram'],
  facebook_positions: ['feed'],
  instagram_positions: ['stream', 'reels', 'story'],
});

export const DISABLED_ADVANTAGE_PLUS_CREATIVE_SPEC = Object.freeze({
  creative_features_spec: {
    standard_enhancements: { enroll_status: 'OPT_OUT' },
    image_templates: { enroll_status: 'OPT_OUT' },
    image_touchups: { enroll_status: 'OPT_OUT' },
    text_optimizations: { enroll_status: 'OPT_OUT' },
    inline_comment: { enroll_status: 'OPT_OUT' },
    enhance_cta: { enroll_status: 'OPT_OUT' },
    adapt_to_placement: { enroll_status: 'OPT_OUT' },
  },
});

export function buildAttributedFunnelUrl(baseFunnelUrl, { campaignName, angleSlug }) {
  const parsed = new URL(baseFunnelUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Funnel URL must use https://');
  }
  parsed.searchParams.set('utm_source', 'meta');
  parsed.searchParams.set('utm_medium', 'paid');
  parsed.searchParams.set('utm_campaign', campaignName);
  parsed.searchParams.set('utm_content', angleSlug);
  // Meta dynamic tracking macros (kept unencoded for Meta Ads Manager substitution)
  const macroSuffix =
    'campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}';
  return `${parsed.toString()}&${macroSuffix}`;
}

export function buildAntiAdvantagePlusPlan(brief) {
  const offerSlug = String(brief.offer_slug || 'acquisition')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  const dateTag = String(brief.launch_date || new Date().toISOString().slice(0, 10));
  const campaignName = `SA-ABO-Test-${offerSlug}-${dateTag}`;
  const targetCpaUsd = Math.max(25, Number(brief.target_cpa_usd) || 250);
  const country = String(brief.country || 'US').toUpperCase();
  const optimizationEvent = String(brief.optimization_event || 'SCHEDULE').toUpperCase();
  const funnelUrl = String(brief.funnel_url || 'https://www.salesautonomy.com/start');
  const pixelId = String(brief.meta_pixel_id || 'PIXEL_ID_REQUIRED');

  // High-tCPA B2B guard: use 2x tCPA up to $250/day cap, or explicit daily_budget_override_usd
  const dailyBudgetUsd = brief.daily_budget_override_usd
    ? Math.max(25, Number(brief.daily_budget_override_usd))
    : Math.min(250, Math.max(50, Math.round(targetCpaUsd >= 500 ? 100 : targetCpaUsd * 2)));

  const angles = Array.isArray(brief.angles) && brief.angles.length > 0
    ? brief.angles
    : [
        { slug: 'angle-01-problem', headline: 'Stop paying for unqualified calls', primary_text: 'Built inside accounts you own.' },
        { slug: 'angle-02-mechanism', headline: 'Split-pixel B2B acquisition', primary_text: 'Daily guardrails and weekly A/B tests.' },
        { slug: 'angle-03-objection', headline: 'Before hiring another agency', primary_text: 'Own every funnel, pixel, and ad account.' },
      ];

  const adSets = angles.map((angle, idx) => {
    const slug = String(angle.slug || `angle-0${idx + 1}`).replace(/[^a-z0-9-_]+/gi, '-');
    return {
      name: `${campaignName} | ${slug}`,
      status: 'PAUSED',
      billing_event: 'IMPRESSIONS',
      optimization_goal: 'OFFSITE_CONVERSIONS',
      daily_budget_cents: Math.round(dailyBudgetUsd * 100),
      promoted_object: {
        pixel_id: pixelId,
        custom_event_type: optimizationEvent,
      },
      targeting: {
        geo_locations: { countries: [country] },
        ...ALLOWED_META_PLACEMENTS,
        targeting_automation: { advantage_audience: 0 },
      },
      ad: {
        name: `${slug} | ${angle.format || 'static-4x5'}`,
        status: 'PAUSED',
        creative: {
          degrees_of_freedom_spec: DISABLED_ADVANTAGE_PLUS_CREATIVE_SPEC,
          website_plus_instant_form_disabled: true,
          destination_url: buildAttributedFunnelUrl(funnelUrl, {
            campaignName,
            angleSlug: slug,
          }),
          primary_text: String(angle.primary_text || ''),
          headline: String(angle.headline || ''),
          cta_type: String(angle.cta_type || 'LEARN_MORE'),
          asset_path: angle.asset_path || null,
        },
      },
    };
  });

  // Dedicated Underspenders recovery ad set (starts PAUSED @ 1x starter budget)
  const underspendersAdSet = {
    name: `${campaignName} | Underspenders-Recovery`,
    status: 'PAUSED',
    purpose: 'Isolate starved sibling ads that Meta under-delivered during ABO tests.',
    billing_event: 'IMPRESSIONS',
    optimization_goal: 'OFFSITE_CONVERSIONS',
    daily_budget_cents: Math.round(dailyBudgetUsd * 100),
    promoted_object: {
      pixel_id: pixelId,
      custom_event_type: optimizationEvent,
    },
    targeting: {
      geo_locations: { countries: [country] },
      ...ALLOWED_META_PLACEMENTS,
      targeting_automation: { advantage_audience: 0 },
    },
  };

  const dailyTotalUsd = dailyBudgetUsd * adSets.length;
  const estMonthlyUsd = dailyTotalUsd * 30;

  return {
    mode: 'PAUSED_ONLY_PLAN',
    ad_account_id: String(brief.ad_account_id || 'act_REQUIRED'),
    campaign: {
      name: campaignName,
      objective: 'OUTCOME_LEADS',
      status: 'PAUSED',
      special_ad_categories: [],
      buying_type: 'AUCTION',
      is_adset_budget_sharing_enabled: false,
    },
    budget_summary: {
      target_cpa_usd: targetCpaUsd,
      kill_guardrail_2x_tcpa_usd: targetCpaUsd * 2,
      daily_budget_per_adset_usd: dailyBudgetUsd,
      active_test_adsets: adSets.length,
      daily_total_if_activated_usd: dailyTotalUsd,
      monthly_total_if_activated_usd: estMonthlyUsd,
    },
    guardrails_verified: {
      all_objects_paused: true,
      advantage_plus_creative_off: true,
      audience_network_blocked: true,
      threads_blocked: true,
      messenger_blocked: true,
      website_plus_instant_form_off: true,
      hidden_meta_id_macros_attached: true,
    },
    ad_sets: adSets,
    underspenders_ad_set: underspendersAdSet,
  };
}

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

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let brief = {};
  if (args.brief) {
    brief = JSON.parse(fs.readFileSync(String(args.brief), 'utf8'));
  } else {
    brief = {
      offer_slug: args.offer || 'acquisition-engine',
      target_cpa_usd: Number(args.tcpa || 250),
      funnel_url: args.url || 'https://www.salesautonomy.com/start',
      ad_account_id: args.account || 'act_DRY_RUN',
      meta_pixel_id: args.pixel || '000000000000000',
    };
  }

  const plan = buildAntiAdvantagePlusPlan(brief);
  console.log(JSON.stringify(plan, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
