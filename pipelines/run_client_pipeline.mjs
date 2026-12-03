#!/usr/bin/env node
/**
 * Sales Autonomy — End-to-End Client Delivery Pipeline Orchestrator
 *
 * Runs the full verified production loop for any client vertical manifest:
 *   1. Live Source Ingestion (6 vertical ingestors or custom seed CSV)
 *   2. Vertical Factory (parent rollup, DataForSEO Maps + OpenRouter domain resolution,
 *      Playwright + Gemini 3.8 Flash custom-column verification, SHA-256 weekly delta diff)
 *   3. Mandatory Pre-Delivery QA Gate (`qa_audit.mjs` — HARD STOP on any PII, dupes, or missing proof)
 *   4. Optional Delivery Sync (Supabase private API/MCP, Clay webhook, HubSpot, Salesforce)
 *
 * Usage:
 *   node pipelines/run_client_pipeline.mjs --config clients/example_healthcare_sample.json [--limit 20] [--dry-run] [--deliver]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { loadProjectEnv } from './lib/http_client.mjs';

const execFileAsync = promisify(execFile);

const INGESTOR_MAP = {
  healthcare_nppes: 'pipelines/ingestors/ingest_healthcare_nppes.mjs',
  fleets_fmcsa: 'pipelines/ingestors/ingest_fleets_fmcsa.mjs',
  govcon_usaspending: 'pipelines/ingestors/ingest_govcon_usaspending.mjs',
  permits_socrata: 'pipelines/ingestors/ingest_permits_socrata.mjs',
  k12_web_tech: 'pipelines/ingestors/ingest_k12_web_tech.mjs',
  benefits_form5500: 'pipelines/ingestors/ingest_benefits_form5500.mjs',
};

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

async function runNodeScript(scriptRelPath, scriptArgs) {
  const absScript = path.resolve(process.cwd(), scriptRelPath);
  const { stdout, stderr } = await execFileAsync('node', [absScript, ...scriptArgs], {
    maxBuffer: 25 * 1024 * 1024,
    env: process.env,
  });
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}

function findPreviousSnapshot(tenantOutRoot, currentRunDir) {
  if (!fs.existsSync(tenantOutRoot)) return null;
  const dirs = fs
    .readdirSync(tenantOutRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(tenantOutRoot, d.name))
    .filter((full) => full !== currentRunDir && fs.existsSync(path.join(full, 'accounts.json')))
    .sort()
    .reverse();
  return dirs.length > 0 ? path.join(dirs[0], 'accounts.json') : null;
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));

  if (!args.config) {
    console.error(
      'Usage: node pipelines/run_client_pipeline.mjs --config <clients/manifest.json> [--out-dir <dir>] [--limit N] [--dry-run] [--deliver]',
    );
    process.exit(1);
  }

  const configPath = path.resolve(args.config);
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));

  const tenantId = String(cfg.tenant_id || 'sample_client').trim();
  const vertical = String(cfg.vertical || 'CUSTOM_VERTICAL').toUpperCase();
  const runStamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const tenantOutRoot = path.resolve(process.cwd(), 'out', tenantId);
  const runDir = path.resolve(args['out-dir'] || path.join(tenantOutRoot, runStamp));
  fs.mkdirSync(runDir, { recursive: true });

  const previousSnapshot = args.previous
    ? path.resolve(args.previous)
    : findPreviousSnapshot(tenantOutRoot, runDir);

  const effectiveLimit = args.limit
    ? Number.parseInt(String(args.limit), 10)
    : Number.parseInt(String(cfg.limit || '50'), 10);

  const summary = {
    tenant_id: tenantId,
    vertical,
    run_dir: runDir,
    previous_snapshot: previousSnapshot,
    steps: {},
  };

  // STEP 1: Live Source Ingestion
  let seedCsvPath = path.join(runDir, 'seed_raw.csv');
  if (cfg.seed_csv) {
    seedCsvPath = path.resolve(cfg.seed_csv);
    summary.steps.ingest = { mode: 'static_seed_csv', seed_csv: seedCsvPath };
  } else {
    const ingestorName = cfg.ingestor?.name;
    const ingestorScript = INGESTOR_MAP[ingestorName];
    if (!ingestorScript) {
      throw new Error(`Unknown ingestor "${ingestorName}". Supported: ${Object.keys(INGESTOR_MAP).join(', ')}`);
    }
    const ingestArgs = ['--out', seedCsvPath];
    const params = { ...(cfg.ingestor.args || {}) };
    if (effectiveLimit && !params.limit) {
      // Pull a small headroom buffer (1.5x) so parent rollups still hit target count
      params.limit = String(Math.min(200, Math.ceil(effectiveLimit * 1.5)));
    }
    for (const [k, v] of Object.entries(params)) {
      if (v === false || v === null || v === undefined) continue;
      ingestArgs.push(`--${k}`);
      if (v !== true) ingestArgs.push(String(v));
    }
    const ingRes = await runNodeScript(ingestorScript, ingestArgs);
    summary.steps.ingest = JSON.parse(ingRes.stdout);
  }

  // STEP 2: Vertical Factory (Parent Rollup, Domain Resolution, Playwright + OpenRouter, SHA-256 Diff)
  const factoryArgs = [
    '--input',
    seedCsvPath,
    '--out-dir',
    runDir,
    '--vertical',
    vertical,
    '--fit-rules',
    String(cfg.fit_rules || 'Active commercial fit account'),
  ];
  if (Array.isArray(cfg.target_buyer_titles) && cfg.target_buyer_titles.length > 0) {
    factoryArgs.push('--titles', cfg.target_buyer_titles.join(','));
  }
  if (Array.isArray(cfg.requested_columns) && cfg.requested_columns.length > 0) {
    factoryArgs.push('--columns', cfg.requested_columns.join(','));
  }
  if (previousSnapshot) {
    factoryArgs.push('--previous', previousSnapshot);
  }
  if (cfg.resolve_domains !== false) {
    factoryArgs.push('--resolve-domains');
  }
  if (cfg.research !== false) {
    factoryArgs.push('--research');
  }
  if (effectiveLimit > 0) {
    factoryArgs.push('--limit', String(effectiveLimit));
  }
  factoryArgs.push('--concurrency', String(cfg.concurrency || 3));

  const facRes = await runNodeScript('pipelines/vertical_factory.mjs', factoryArgs);
  summary.steps.factory = JSON.parse(facRes.stdout);

  // STEP 3: Mandatory QA Gate (HARD STOP on failure — never ships bad data)
  const accountsJsonPath = path.join(runDir, 'accounts.json');
  const deltasJsonPath = path.join(runDir, 'weekly_deltas.json');
  const qaArgs = ['--input', accountsJsonPath, '--out-dir', runDir];
  if (cfg.qa_check_live_domains) {
    qaArgs.push('--check-live-domains');
  }
  const qaRes = await runNodeScript('pipelines/qa_audit.mjs', qaArgs);
  summary.steps.qa = JSON.parse(qaRes.stdout);

  // STEP 4: Optional Delivery Sync (only when --deliver is passed and QA passed)
  const shouldDeliver = Boolean(args.deliver) && !args['dry-run'];
  summary.steps.delivery = { executed: false, mode: shouldDeliver ? 'live' : 'dry_run_only', targets: {} };

  if (cfg.delivery?.supabase && (shouldDeliver || args['dry-run'])) {
    const supaArgs = [
      '--tenant',
      tenantId,
      '--accounts',
      accountsJsonPath,
      '--deltas',
      deltasJsonPath,
    ];
    if (!shouldDeliver) supaArgs.push('--dry-run');
    const supaRes = await runNodeScript('pipelines/load_to_supabase.mjs', supaArgs);
    summary.steps.delivery.targets.supabase = JSON.parse(supaRes.stdout);
    summary.steps.delivery.executed = shouldDeliver;
  }

  if (cfg.delivery?.clay_webhook_env && process.env[cfg.delivery.clay_webhook_env]) {
    const pushFile = previousSnapshot ? deltasJsonPath : accountsJsonPath;
    const clayArgs = ['--webhook', process.env[cfg.delivery.clay_webhook_env], '--input', pushFile];
    if (!shouldDeliver) clayArgs.push('--dry-run');
    const clayRes = await runNodeScript('pipelines/deliver_clay_webhook.mjs', clayArgs);
    summary.steps.delivery.targets.clay = JSON.parse(clayRes.stdout);
    summary.steps.delivery.executed = shouldDeliver;
  }

  if (cfg.delivery?.hubspot_enabled && process.env.HUBSPOT_ACCESS_TOKEN) {
    const hsArgs = [
      '--input',
      accountsJsonPath,
      '--report',
      path.join(runDir, 'hubspot_match_report.json'),
    ];
    if (!shouldDeliver) hsArgs.push('--dry-run');
    const hsRes = await runNodeScript('pipelines/deliver_hubspot_upsert.mjs', hsArgs);
    summary.steps.delivery.targets.hubspot = JSON.parse(hsRes.stdout);
    summary.steps.delivery.executed = shouldDeliver;
  }

  summary.deliverables = {
    accounts_csv: path.join(runDir, 'accounts.csv'),
    accounts_json: accountsJsonPath,
    weekly_deltas_json: deltasJsonPath,
    monday_summary_md: path.join(runDir, 'monday_summary.md'),
    qa_report_json: path.join(runDir, 'qa_report.json'),
    qa_spotcheck_md: path.join(runDir, 'qa_spotcheck.md'),
  };

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('Client pipeline failed:', err.stderr || err.message);
  process.exit(1);
});
