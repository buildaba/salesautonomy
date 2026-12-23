import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  auditPageTextHygiene,
  evaluateSplitPixelRules,
} from '../../agency-os/scripts/qa_mobile_pixel_check.mjs';
import {
  ALLOWED_META_PLACEMENTS,
  buildAntiAdvantagePlusPlan,
} from '../../agency-os/scripts/meta_campaign_launcher.mjs';
import { generateNativeStatics } from '../../agency-os/scripts/render_native_statics.mjs';
import { evaluateAdGuardrails } from '../../agency-os/scripts/morning_ad_guardrail.mjs';
import { buildAcquisitionProofBriefPayload } from '../../agency-os/scripts/generate_proof_brief.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

test('Moat 1 (QA): split-pixel evaluator blocks landing/unqualified fires and text audit catches slop & fake proof', () => {
  const polluted = evaluateSplitPixelRules({
    landingEvents: [{ transport: 'pixel', eventName: 'PageView' }],
    unqualifiedEvents: [{ transport: 'capi', eventName: 'Lead' }],
    qualifiedEvents: [{ transport: 'capi', eventName: 'Lead' }],
    requireQualifiedConversion: true,
  });
  assert.equal(polluted.passed, false);
  assert.match(polluted.failures[0], /Unqualified\/salvage route polluted/);

  const clean = evaluateSplitPixelRules({
    landingEvents: [{ transport: 'pixel', eventName: 'PageView' }],
    unqualifiedEvents: [{ transport: 'pixel', eventName: 'PageView' }],
    qualifiedEvents: [{ transport: 'capi', eventName: 'Lead' }],
    requireQualifiedConversion: true,
  });
  assert.equal(clean.passed, true);

  const sloppy = auditPageTextHygiene(
    'Leverage our best-in-class synergy for [Client Name]!',
    ['Real verified quote here.'],
  );
  assert.equal(sloppy.passed, false);
  assert.ok(sloppy.placeholderHits.length >= 1);
  assert.ok(sloppy.fluffHits.includes('leverage'));
  assert.ok(sloppy.fluffHits.includes('synergy'));
});

test('Moat 2 (Meta Anti-Advantage+): creates PAUSED-only ABO plan, blocks bad placements, attaches hidden macros', () => {
  const plan = buildAntiAdvantagePlusPlan({
    offer_slug: 'acquisition-engine',
    target_cpa_usd: 250,
    funnel_url: 'https://www.salesautonomy.com/start',
    ad_account_id: 'act_12345',
    meta_pixel_id: '9876543210',
  });

  assert.equal(plan.campaign.status, 'PAUSED');
  assert.equal(plan.campaign.is_adset_budget_sharing_enabled, false);
  assert.equal(plan.guardrails_verified.all_objects_paused, true);
  assert.equal(plan.guardrails_verified.advantage_plus_creative_off, true);
  assert.ok(plan.underspenders_ad_set.name.includes('Underspenders-Recovery'));
  assert.equal(plan.underspenders_ad_set.status, 'PAUSED');

  for (const adSet of plan.ad_sets) {
    assert.equal(adSet.status, 'PAUSED');
    assert.equal(adSet.ad.status, 'PAUSED');
    assert.deepEqual(adSet.targeting.publisher_platforms, ALLOWED_META_PLACEMENTS.publisher_platforms);
    assert.deepEqual(adSet.targeting.facebook_positions, ['feed']);
    assert.deepEqual(adSet.targeting.instagram_positions, ['stream', 'reels', 'story']);
    assert.equal(
      adSet.ad.creative.degrees_of_freedom_spec.creative_features_spec.standard_enhancements.enroll_status,
      'OPT_OUT',
    );
    assert.equal(adSet.ad.creative.website_plus_instant_form_disabled, true);
    assert.match(adSet.ad.creative.destination_url, /campaign_id=\{\{campaign\.id\}\}/);
    assert.match(adSet.ad.creative.destination_url, /adset_id=\{\{adset\.id\}\}/);
    assert.match(adSet.ad.creative.destination_url, /ad_id=\{\{ad\.id\}\}/);
  }
});

test('Moat 3 ($0 Native Statics): generates 4:5 and 9:16 HTML assets across all three native formats', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-statics-'));
  try {
    const outputs = await generateNativeStatics({
      ads: [
        { slug: 'notes-test', style: 'apple-notes', headline: 'Test 1', lines: ['Point A'] },
        { slug: 'dark-test', style: 'icp-callout-dark', headline: 'Test 2', lines: ['Point B'] },
        { slug: 'proof-test', style: 'proof-card', headline: 'Test 3', lines: ['Point C'] },
      ],
      outDir: tmpDir,
      htmlOnly: true,
    });
    assert.equal(outputs.length, 6);
    for (const out of outputs) {
      assert.ok(fs.existsSync(out.htmlPath));
      const html = fs.readFileSync(out.htmlPath, 'utf8');
      assert.match(html, out.ratio === '9x16' ? /height: 1920px/ : /height: 1350px/);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Moat 4 & 5 (CRO Math + Morning Guardrail + Proof Brief): ab_decision.py, MER guardrails, and zero-PII proof brief work cleanly', () => {
  // 1. ab_decision.py: proven 95% winner
  const winJson = execFileSync(
    'python3',
    [
      path.join(REPO_ROOT, 'agency-os/scripts/ab_decision.py'),
      '--control-n', '400', '--control-conv', '60',
      '--variant-n', '405', '--variant-conv', '95',
      '--days-elapsed', '14', '--planned-days', '14',
    ],
    { encoding: 'utf8' },
  );
  const win = JSON.parse(winJson);
  assert.equal(win.verdict, 'ship_variant');
  assert.equal(win.metrics.srm_passed, true);

  // 2. ab_decision.py: SRM failure catches broken traffic split
  let srmExit = 0;
  let srmOut = '';
  try {
    srmOut = execFileSync(
      'python3',
      [
        path.join(REPO_ROOT, 'agency-os/scripts/ab_decision.py'),
        '--control-n', '700', '--control-conv', '100',
        '--variant-n', '300', '--variant-conv', '70',
      ],
      { encoding: 'utf8' },
    );
  } catch (err) {
    srmExit = err.status;
    srmOut = err.stdout;
  }
  assert.equal(srmExit, 2);
  assert.equal(JSON.parse(srmOut).verdict, 'srm_invalid');

  // 3. Morning guardrail suggest-only rules
  const guard = evaluateAdGuardrails(
    [
      { ad_id: 'a1', ad_name: 'Winner', total_spend_usd: 400, qualified_leads: 4, calls_booked: 3, calls_showed: 3, cost_per_qualified_show_usd: 133, mer: 7.5 },
      { ad_id: 'a2', ad_name: 'Loser', total_spend_usd: 700, qualified_leads: 0, calls_booked: 0, calls_showed: 0, cost_per_qualified_show_usd: null, mer: 0 },
      { ad_id: 'a3', ad_name: 'Starved', total_spend_usd: 35, qualified_leads: 1, calls_booked: 1, calls_showed: 0, cost_per_qualified_show_usd: null, mer: 0 },
    ],
    { targetShowCostUsd: 325, targetMer: 4.0 },
  );
  assert.equal(guard.mode, 'SUGGEST_ONLY_HUMAN_APPROVAL_REQUIRED');
  assert.equal(guard.suggest_pause.length, 1);
  assert.equal(guard.winners.length, 1);
  assert.equal(guard.underspenders.length, 1);

  // 4. 10-minute Acquisition Proof Brief zero-PII builder
  const brief = buildAcquisitionProofBriefPayload({
    companyName: 'Apex Advisory Group',
    domain: 'apexadvisory.example',
    url: 'https://apexadvisory.example',
    category: 'fractional CFO advisory',
    siteAudit: {
      domain: 'apexadvisory.example',
      hasMetaPixel: false,
      hasQuizFunnel: false,
      hasBookingWidget: false,
      hasLinktreeLeak: false,
      hasLlmsTxt: false,
    },
    ltvUsd: 40_000,
    closeRate: 0.25,
  });
  assert.equal(brief.briefKind, 'acquisition_proof_brief');
  assert.ok(brief.acquisitionProof.singleBiggestLeak.monthlyLeakUsd > 0);
  assert.equal(brief.acquisitionProof.funnelPreview.questions.length, 3);
});

test('Storefront split-pixel, Cal.com CSP, and Warehouse RLS invariants hold end-to-end', () => {
  // 1. AdaptiveQuizFunnel NEVER fires Meta conversion pixel on submit click
  const quizSrc = readRepoFile('storefront/src/components/AdaptiveQuizFunnel.tsx');
  assert.equal(quizSrc.includes('trackMetaEvent'), false, 'AdaptiveQuizFunnel must never fire Meta conversion pixel on submit');

  // 2. Unqualified/salvage route NEVER fires Meta conversion pixel
  const resourcesSrc = readRepoFile('storefront/src/app/start/resources/page.tsx');
  assert.equal(resourcesSrc.includes('trackMetaEvent'), false, '/start/resources salvage route must never fire Meta conversion pixel');

  // 3. Qualified /start/book route enforces signed verifyQuizToken before rendering QualifiedBookingView
  const bookPageSrc = readRepoFile('storefront/src/app/start/book/page.tsx');
  assert.match(bookPageSrc, /verifyQuizToken/);
  assert.match(bookPageSrc, /!verified\.qualified/);

  // 4. proxy.ts allows cal.com in frame-src while preserving strict nonce script-src
  const proxySrc = readRepoFile('storefront/src/proxy.ts');
  assert.match(proxySrc, /https:\/\/cal\.com https:\/\/app\.cal\.com/);

  // 5. Attribution warehouse migration enforces strict service_role-only RLS on all 4 tables & view
  const sql = readRepoFile('supabase/migrations/20261224000000_closed_won_attribution_warehouse.sql');
  for (const tbl of ['agency_clients', 'meta_daily_spend', 'funnel_attribution_events', 'ab_experiment_runs']) {
    assert.ok(sql.includes(`'${tbl}'`), `Missing RLS table lock for ${tbl}`);
  }
  assert.match(sql, /REVOKE ALL ON TABLE public\.v_client_ad_mer_daily FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /security_invoker = true/i);

  // 6. First-Party Traffic Radar enforces strict origin guard, daily salted visitor hashing (zero raw IP), and service_role-only RLS
  const radarRoute = readRepoFile('storefront/src/app/api/radar/route.ts');
  assert.match(radarRoute, /isAllowedOrigin/);
  assert.match(radarRoute, /buildDailyVisitorHash/);
  assert.match(radarRoute, /createHmac\("sha256"/);
  assert.match(radarRoute, /checkBoundedRateLimit/);
  assert.match(radarRoute, /\/brief\/\[signed\]/);

  const radarSql = readRepoFile('supabase/migrations/20261224010000_first_party_traffic_radar.sql');
  assert.match(radarSql, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(radarSql, /REVOKE ALL ON TABLE public\.site_traffic_events FROM PUBLIC, anon, authenticated/i);
  assert.equal(/\bip_address\b/i.test(radarSql), false, 'Traffic Radar schema must never store raw ip_address');

  const layoutSrc = readRepoFile('storefront/src/app/layout.tsx');
  assert.match(layoutSrc, /<TrafficRadar \/>/);

  // 7. Private /radar founder dashboard enforces signed session auth, rate limiting, and noindex/robots disallow
  const radarAuthLib = readRepoFile('storefront/src/lib/radar-auth.ts');
  assert.match(radarAuthLib, /timingSafeEqual/);
  assert.match(radarAuthLib, /salesautonomy:\$\{purpose\}/);
  const radarAuthRoute = readRepoFile('storefront/src/app/api/radar/auth/route.ts');
  assert.match(radarAuthRoute, /enforcePublicRateLimit/);
  const radarSummaryRoute = readRepoFile('storefront/src/app/api/radar/summary/route.ts');
  assert.match(radarSummaryRoute, /isRadarAuthenticated\(req\)/);
  assert.match(radarSummaryRoute, /status:\s*401/);
  const robotsSrc = readRepoFile('storefront/src/app/robots.ts');
  assert.match(robotsSrc, /\/radar/);
});
