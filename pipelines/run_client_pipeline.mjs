#!/usr/bin/env node
/**
 * Sales Autonomy — End-to-End Client Delivery Pipeline Orchestrator
 *
 * Runs the full verified production loop for a single client manifest OR across
 * all active Monday `weekly_sync` workspaces (`--all-active`):
 *   1. Live Source Ingestion (6 vertical ingestors or static seed CSV)
 *   1b. Live Supabase Prior-Snapshot Export (`load_to_supabase.mjs --export-snapshot`)
 *       so ephemeral CI runners diff against live Supabase instead of empty disk
 *   2. Vertical Factory (parent rollup, domain resolution, Playwright + OpenRouter,
 *       SHA-256 delta diff with `changed_fields` + `weekly_deltas.csv`)
 *   3. Mandatory Pre-Delivery QA Gate (`qa_audit.mjs` — HARD STOP on PII, dupes, or missing proof)
 *   4. Canonical Outbox Load + Delivery Dispatch:
 *      - Supabase outbox (`client_accounts`, `sync_runs`, `client_weekly_deltas`, `sync_events`, Storage)
 *      - DB-configured `delivery_destinations` (`dispatch_deliveries.mjs`)
 *      - Direct manifest fallbacks (Clay webhook, HubSpot Batch v3 `--provision-fields`,
 *        Salesforce Composite OAuth, Monday Resend Digest)
 *
 * Usage:
 *   node pipelines/run_client_pipeline.mjs --config clients/example_healthcare_sample.json [--limit 20] [--dry-run] [--deliver]
 *   node pipelines/run_client_pipeline.mjs --all-active --deliver [--out-dir ./out/ci_run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { loadProjectEnv } from './lib/http_client.mjs';
import { sendOpsAlert } from './lib/ops_alert.mjs';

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

function hasSupabaseEnv() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function hasSalesforceEnv() {
  return Boolean(
    (process.env.SALESFORCE_CLIENT_ID && process.env.SALESFORCE_REFRESH_TOKEN) ||
      (process.env.SALESFORCE_CLIENT_ID &&
        process.env.SALESFORCE_CLIENT_SECRET &&
        process.env.SALESFORCE_INSTANCE_URL) ||
      (process.env.SALESFORCE_ACCESS_TOKEN && process.env.SALESFORCE_INSTANCE_URL),
  );
}

async function runNodeScript(scriptRelPath, scriptArgs, extraEnv = null) {
  const absScript = path.resolve(process.cwd(), scriptRelPath);
  const { stdout, stderr } = await execFileAsync('node', [absScript, ...scriptArgs], {
    maxBuffer: 25 * 1024 * 1024,
    env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
  });
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}

function findPreviousSnapshotOnDisk(tenantOutRoot, currentRunDir) {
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

async function resolvePreviousSnapshot({ explicitPrevious, tenantId, tenantOutRoot, runDir }) {
  if (explicitPrevious) {
    return { path: path.resolve(explicitPrevious), source: 'cli_flag', warning: null };
  }

  // Prefer live Supabase snapshot so CI runners diff reliably across stateless runs
  if (hasSupabaseEnv()) {
    const snapshotPath = path.join(runDir, 'prior_snapshot.json');
    try {
      const expRes = await runNodeScript('pipelines/load_to_supabase.mjs', [
        '--tenant',
        tenantId,
        '--export-snapshot',
        snapshotPath,
      ]);
      const parsed = JSON.parse(expRes.stdout);
      if (Number(parsed.accounts_exported || 0) > 0 && fs.existsSync(snapshotPath)) {
        return {
          path: snapshotPath,
          source: 'supabase_live',
          accounts_exported: parsed.accounts_exported,
          warning: null,
        };
      }
      // Clean empty snapshot file so local fallback can take over
      if (fs.existsSync(snapshotPath)) fs.unlinkSync(snapshotPath);
    } catch (err) {
      const localPath = findPreviousSnapshotOnDisk(tenantOutRoot, runDir);
      return {
        path: localPath,
        source: localPath ? 'local_disk_fallback' : 'none_initial_build',
        warning: `Supabase snapshot export skipped: ${(err.stderr || err.message || '').slice(0, 180)}`,
      };
    }
  }

  const localPath = findPreviousSnapshotOnDisk(tenantOutRoot, runDir);
  return {
    path: localPath,
    source: localPath ? 'local_disk' : 'none_initial_build',
    warning: null,
  };
}

async function discoverActiveWorkspaces() {
  const discovered = [];

  // 1. Primary source: Supabase public.workspaces registry
  if (hasSupabaseEnv()) {
    const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, '');
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
      const res = await fetch(
        `${baseUrl}/rest/v1/workspaces?weekly_sync_enabled=eq.true&status=eq.active&order=tenant_id.asc`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          signal: AbortSignal.timeout(20_000),
        },
      );
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length > 0) {
          for (const ws of rows) {
            let baseCfg = {};
            if (ws.config_path) {
              const absCfg = path.resolve(process.cwd(), ws.config_path);
              if (fs.existsSync(absCfg)) {
                baseCfg = JSON.parse(fs.readFileSync(absCfg, 'utf8'));
              }
            }
            const merged = {
              ...baseCfg,
              ...(ws.pipeline_config || {}),
              tenant_id: ws.tenant_id,
              weekly_sync_enabled: true,
              white_label: {
                ...(baseCfg.white_label || {}),
                ...(ws.white_label_config || {}),
              },
              delivery: {
                supabase: true,
                use_db_destinations: true,
                ...(baseCfg.delivery || {}),
                ...(ws.pipeline_config?.delivery || {}),
                digest_recipients:
                  Array.isArray(ws.digest_recipients) && ws.digest_recipients.length > 0
                    ? ws.digest_recipients
                    : baseCfg.delivery?.digest_recipients || [],
              },
            };
            discovered.push({
              source: 'supabase_workspaces',
              tenant_id: ws.tenant_id,
              config: merged,
            });
          }
          return discovered;
        }
      }
    } catch {
      // Fall through to local clients/*.json discovery
    }
  }

  // 2. Local fallback: clients/*.json where weekly_sync_enabled === true
  const clientsDir = path.resolve(process.cwd(), 'clients');
  if (fs.existsSync(clientsDir)) {
    const files = fs
      .readdirSync(clientsDir)
      .filter((f) => f.endsWith('.json'))
      .sort();
    for (const file of files) {
      const absPath = path.join(clientsDir, file);
      try {
        const cfg = JSON.parse(fs.readFileSync(absPath, 'utf8'));
        if (cfg.weekly_sync_enabled === true) {
          discovered.push({
            source: `local_manifest:${file}`,
            tenant_id: String(cfg.tenant_id || path.basename(file, '.json')).trim(),
            config: cfg,
          });
        }
      } catch {
        // ignore invalid json files in clients/
      }
    }
  }

  return discovered;
}

async function downloadStorageSnapshot(tenantId, localTargetPath) {
  if (!hasSupabaseEnv()) return false;
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const objectPath = `${encodeURIComponent(tenantId)}/snapshots/nppes_rollup_snapshot.json`;
  try {
    const res = await fetch(`${baseUrl}/storage/v1/object/client-deliverables/${objectPath}`, {
      method: 'GET',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return false;
    const text = await res.text();
    JSON.parse(text); // validate JSON
    fs.mkdirSync(path.dirname(localTargetPath), { recursive: true });
    fs.writeFileSync(localTargetPath, text, 'utf8');
    return true;
  } catch {
    return false;
  }
}

async function uploadStorageSnapshot(tenantId, localSnapshotPath) {
  if (!hasSupabaseEnv() || !fs.existsSync(localSnapshotPath)) return false;
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const objectPath = `${encodeURIComponent(tenantId)}/snapshots/nppes_rollup_snapshot.json`;
  try {
    const buf = fs.readFileSync(localSnapshotPath);
    const res = await fetch(`${baseUrl}/storage/v1/object/client-deliverables/${objectPath}`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        'x-upsert': 'true',
      },
      body: buf,
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function runSingleClientPipeline(cfg, args, { perTenantOutDir = null } = {}) {
  const tenantId = String(cfg.tenant_id || 'sample_client').trim();
  const vertical = String(cfg.vertical || 'CUSTOM_VERTICAL').toUpperCase();
  const runStamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const tenantOutRoot = path.resolve(process.cwd(), 'out', tenantId);
  const runDir = path.resolve(perTenantOutDir || args['out-dir'] || path.join(tenantOutRoot, runStamp));
  fs.mkdirSync(runDir, { recursive: true });

  const whiteLabel = cfg.white_label || {};
  const effectiveLimit = args.limit
    ? Number.parseInt(String(args.limit), 10)
    : Number.parseInt(String(cfg.limit || '50'), 10);

  const summary = {
    tenant_id: tenantId,
    vertical,
    run_dir: runDir,
    previous_snapshot: null,
    previous_snapshot_source: null,
    run_mode: null,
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
      throw new Error(
        `Unknown ingestor "${ingestorName}" for tenant "${tenantId}". Supported: ${Object.keys(INGESTOR_MAP).join(', ')}`,
      );
    }
    const ingestArgs = ['--out', seedCsvPath];
    const params = { ...(cfg.ingestor.args || {}) };
    if (effectiveLimit && !params.limit) {
      // P1 fix: remove silent 200-row cap so 500-2,000+ account pilots ingest full headroom
      params.limit = String(Math.ceil(effectiveLimit * 1.5));
    }

    // P1 fix: wire --prior-snapshot & --save-snapshot for healthcare_nppes (backed by Supabase Storage + local fallback)
    let savedNppesSnapshotPath = null;
    if (ingestorName === 'healthcare_nppes') {
      const localSnapDir = path.join(tenantOutRoot, 'snapshots');
      const localLatestSnap = path.join(localSnapDir, 'nppes_rollup_snapshot.json');
      const runPriorSnap = path.join(runDir, 'nppes_prior_snapshot.json');
      savedNppesSnapshotPath = path.join(runDir, 'nppes_curr_snapshot.json');

      if (!params['prior-snapshot']) {
        const downloaded = await downloadStorageSnapshot(tenantId, runPriorSnap);
        if (downloaded) {
          params['prior-snapshot'] = runPriorSnap;
        } else if (fs.existsSync(localLatestSnap)) {
          params['prior-snapshot'] = localLatestSnap;
        }
      }
      if (!params['save-snapshot']) {
        params['save-snapshot'] = savedNppesSnapshotPath;
      }
    }

    for (const [k, v] of Object.entries(params)) {
      if (v === false || v === null || v === undefined) continue;
      ingestArgs.push(`--${k}`);
      if (v !== true) ingestArgs.push(String(v));
    }
    const ingRes = await runNodeScript(ingestorScript, ingestArgs);
    summary.steps.ingest = JSON.parse(ingRes.stdout);

    if (savedNppesSnapshotPath && fs.existsSync(savedNppesSnapshotPath)) {
      const localLatestSnap = path.join(tenantOutRoot, 'snapshots', 'nppes_rollup_snapshot.json');
      fs.mkdirSync(path.dirname(localLatestSnap), { recursive: true });
      fs.copyFileSync(savedNppesSnapshotPath, localLatestSnap);
      if (args.deliver && !args['dry-run']) {
        summary.steps.ingest.snapshot_uploaded_to_storage = await uploadStorageSnapshot(
          tenantId,
          savedNppesSnapshotPath,
        );
      }
    }
  }

  // STEP 1b: Resolve prior snapshot (live Supabase first, then local disk)
  const snapshotInfo = await resolvePreviousSnapshot({
    explicitPrevious: args.previous,
    tenantId,
    tenantOutRoot,
    runDir,
  });
  const previousSnapshot = snapshotInfo.path;
  const isIncremental = Boolean(previousSnapshot);
  const runMode = args['run-mode'] || (isIncremental ? 'weekly_sync' : 'initial_build');
  summary.previous_snapshot = previousSnapshot;
  summary.previous_snapshot_source = snapshotInfo.source;
  summary.run_mode = runMode;
  if (snapshotInfo.warning) {
    summary.steps.snapshot_warning = snapshotInfo.warning;
  }

  // STEP 2: Vertical Factory (Parent Rollup, Domain Resolution, Playwright + OpenRouter, SHA-256 Diff)
  const factoryArgs = [
    '--input',
    seedCsvPath,
    '--out-dir',
    runDir,
    '--tenant',
    tenantId,
    '--vertical',
    vertical,
    '--fit-rules',
    String(cfg.fit_rules || 'Active commercial fit account'),
  ];
  if (args['allow-row-drop'] || cfg.allow_row_drop) {
    factoryArgs.push('--allow-row-drop');
  }
  if (args['no-cache'] || cfg.no_cache) {
    factoryArgs.push('--no-cache');
  }
  if (Array.isArray(cfg.target_buyer_titles) && cfg.target_buyer_titles.length > 0) {
    factoryArgs.push('--titles', cfg.target_buyer_titles.join(','));
  }
  if (Array.isArray(cfg.requested_columns) && cfg.requested_columns.length > 0) {
    factoryArgs.push('--columns', cfg.requested_columns.join(','));
  }
  if (previousSnapshot) {
    factoryArgs.push('--previous', previousSnapshot);
  }
  let resolvedExcludePath = null;
  if (args['exclude-domains']) {
    resolvedExcludePath = path.resolve(String(args['exclude-domains']));
  } else if (cfg.exclude_domains_file) {
    const candidate = path.resolve(process.cwd(), String(cfg.exclude_domains_file));
    if (fs.existsSync(candidate)) {
      resolvedExcludePath = candidate;
    }
  } else if (Array.isArray(cfg.excluded_domains) && cfg.excluded_domains.length > 0) {
    resolvedExcludePath = path.join(runDir, 'excluded_domains.txt');
    fs.writeFileSync(resolvedExcludePath, `${cfg.excluded_domains.join('\n')}\n`);
  }
  if (resolvedExcludePath) {
    factoryArgs.push('--exclude-domains', resolvedExcludePath);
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
  const mondaySummaryPath = path.join(runDir, 'monday_summary.md');
  const qaReportPath = path.join(runDir, 'qa_report.json');
  const qaArgs = ['--input', accountsJsonPath, '--out-dir', runDir];
  if (cfg.qa_check_live_domains) {
    qaArgs.push('--check-live-domains', '--live-concurrency', String(cfg.qa_live_concurrency || 10));
  }
  const qaRes = await runNodeScript('pipelines/qa_audit.mjs', qaArgs);
  summary.steps.qa = JSON.parse(qaRes.stdout);

  // STEP 4: Canonical Outbox Load + Delivery Dispatch (only after QA passes)
  const shouldDeliver = Boolean(args.deliver) && !args['dry-run'];
  const previewDelivery = shouldDeliver || Boolean(args['dry-run']);
  summary.steps.delivery = {
    executed: false,
    mode: shouldDeliver ? 'live' : 'dry_run_only',
    incremental_deltas_only: isIncremental,
    targets: {},
  };

  let supabaseRunId = null;
  const dbDispatchedTypes = new Set();

  // 4A. Supabase Outbox + Private Storage Archival
  if (cfg.delivery?.supabase && previewDelivery) {
    const supaArgs = [
      '--tenant',
      tenantId,
      '--accounts',
      accountsJsonPath,
      '--deltas',
      deltasJsonPath,
      '--summary',
      mondaySummaryPath,
      '--qa',
      qaReportPath,
      '--run-mode',
      runMode,
      '--vertical',
      vertical,
    ];
    if (!shouldDeliver) supaArgs.push('--dry-run');
    const supaRes = await runNodeScript('pipelines/load_to_supabase.mjs', supaArgs);
    const supaParsed = JSON.parse(supaRes.stdout);
    summary.steps.delivery.targets.supabase = supaParsed;
    supabaseRunId = supaParsed.run_id || null;
    summary.steps.delivery.executed = shouldDeliver;
  }

  // 4B. Universal DB Destinations Dispatcher (signed webhooks, per-tenant HubSpot/SF, Resend digest)
  if (cfg.delivery?.use_db_destinations !== false && hasSupabaseEnv() && previewDelivery) {
    const dispatchArgs = ['--tenant', tenantId, '--run-dir', runDir];
    if (supabaseRunId && shouldDeliver) {
      dispatchArgs.push('--run-id', supabaseRunId);
    }
    if (!shouldDeliver) dispatchArgs.push('--dry-run');
    try {
      const dispRes = await runNodeScript('pipelines/dispatch_deliveries.mjs', dispatchArgs);
      const dispParsed = JSON.parse(dispRes.stdout);
      summary.steps.delivery.targets.db_destinations = dispParsed;
      for (const r of dispParsed.results || []) {
        if (r.type && r.status !== 'failed') dbDispatchedTypes.add(r.type);
      }
      if (shouldDeliver && (dispParsed.destinations_dispatched || 0) > 0) {
        summary.steps.delivery.executed = true;
      }
    } catch (err) {
      summary.steps.delivery.targets.db_destinations = {
        status: 'error',
        error: (err.stderr || err.message || 'Dispatch failed').slice(0, 300),
      };
      if (shouldDeliver) throw err;
    }
  }

  // 4C. Direct Manifest Fallbacks (Clay Webhook, HubSpot, Salesforce, Monday Digest)
  if (cfg.delivery?.clay_webhook_env && process.env[cfg.delivery.clay_webhook_env] && previewDelivery) {
    const pushFile = isIncremental ? deltasJsonPath : accountsJsonPath;
    const clayArgs = [
      '--webhook',
      process.env[cfg.delivery.clay_webhook_env],
      '--input',
      pushFile,
      '--tenant',
      tenantId,
    ];
    if (cfg.delivery.clay_payload_mode) clayArgs.push('--mode', cfg.delivery.clay_payload_mode);
    if (whiteLabel.source_tag) clayArgs.push('--source-tag', whiteLabel.source_tag);
    if (whiteLabel.header_prefix) clayArgs.push('--header-prefix', whiteLabel.header_prefix);
    if (!shouldDeliver) clayArgs.push('--dry-run');
    const clayRes = await runNodeScript('pipelines/deliver_clay_webhook.mjs', clayArgs);
    summary.steps.delivery.targets.clay = JSON.parse(clayRes.stdout);
    summary.steps.delivery.executed = shouldDeliver;
  }

  if (
    cfg.delivery?.hubspot_enabled &&
    !dbDispatchedTypes.has('hubspot') &&
    (process.env.HUBSPOT_ACCESS_TOKEN || !shouldDeliver) &&
    previewDelivery
  ) {
    const hsArgs = [
      '--input',
      accountsJsonPath,
      '--report',
      path.join(runDir, 'hubspot_match_report.json'),
      '--diff-out',
      path.join(runDir, 'hubspot_dry_run_diff.json'),
    ];
    if (cfg.delivery.hubspot_provision_fields !== false) hsArgs.push('--provision-fields');
    if (Array.isArray(cfg.requested_columns) && cfg.requested_columns.length > 0) {
      hsArgs.push('--requested-columns', cfg.requested_columns.join(','));
    }
    if (isIncremental) hsArgs.push('--deltas-only', '--deltas', deltasJsonPath);
    if (whiteLabel.hubspot_prefix) hsArgs.push('--prefix', whiteLabel.hubspot_prefix);
    if (whiteLabel.hubspot_group_label) hsArgs.push('--group-label', whiteLabel.hubspot_group_label);
    if (!shouldDeliver) hsArgs.push('--dry-run');
    const hsRes = await runNodeScript('pipelines/deliver_hubspot_upsert.mjs', hsArgs);
    summary.steps.delivery.targets.hubspot = JSON.parse(hsRes.stdout);
    summary.steps.delivery.executed = shouldDeliver;
  }

  if (
    cfg.delivery?.salesforce_enabled &&
    !dbDispatchedTypes.has('salesforce') &&
    (hasSalesforceEnv() || !shouldDeliver) &&
    previewDelivery
  ) {
    const sfArgs = [
      '--input',
      accountsJsonPath,
      '--report',
      path.join(runDir, 'salesforce_match_report.json'),
      '--diff-out',
      path.join(runDir, 'salesforce_dry_run_diff.json'),
    ];
    if (Array.isArray(cfg.requested_columns) && cfg.requested_columns.length > 0) {
      sfArgs.push('--requested-columns', cfg.requested_columns.join(','));
    }
    if (isIncremental) sfArgs.push('--deltas-only', '--deltas', deltasJsonPath);
    if (whiteLabel.salesforce_prefix) sfArgs.push('--prefix', whiteLabel.salesforce_prefix);
    if (whiteLabel.salesforce_external_id_field) {
      sfArgs.push('--external-id-field', whiteLabel.salesforce_external_id_field);
    }
    if (!shouldDeliver) sfArgs.push('--dry-run');
    const sfRes = await runNodeScript('pipelines/deliver_salesforce_upsert.mjs', sfArgs);
    summary.steps.delivery.targets.salesforce = JSON.parse(sfRes.stdout);
    summary.steps.delivery.executed = shouldDeliver;
  }

  const digestRecipients = Array.isArray(cfg.delivery?.digest_recipients)
    ? cfg.delivery.digest_recipients.filter(Boolean)
    : [];
  if (
    digestRecipients.length > 0 &&
    !dbDispatchedTypes.has('email_digest') &&
    (process.env.RESEND_API_KEY || !shouldDeliver) &&
    previewDelivery
  ) {
    const digestArgs = [
      '--to',
      digestRecipients.join(','),
      '--summary',
      mondaySummaryPath,
      '--deltas',
      deltasJsonPath,
      '--vertical',
      vertical,
    ];
    if (whiteLabel.brand_name) digestArgs.push('--brand-name', whiteLabel.brand_name);
    if (whiteLabel.digest_from) digestArgs.push('--from', whiteLabel.digest_from);
    if (!shouldDeliver) digestArgs.push('--dry-run');
    const digRes = await runNodeScript('pipelines/deliver_monday_digest.mjs', digestArgs);
    summary.steps.delivery.targets.monday_digest = JSON.parse(digRes.stdout);
    summary.steps.delivery.executed = shouldDeliver;
  }

  summary.deliverables = {
    accounts_csv: path.join(runDir, 'accounts.csv'),
    accounts_json: accountsJsonPath,
    weekly_deltas_json: deltasJsonPath,
    weekly_deltas_csv: path.join(runDir, 'weekly_deltas.csv'),
    monday_summary_md: mondaySummaryPath,
    qa_report_json: qaReportPath,
    qa_spotcheck_md: path.join(runDir, 'qa_spotcheck.md'),
  };

  return summary;
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));

  // Matrix discovery helper for GitHub Actions per-tenant fan-out (P2)
  if (args['list-workspaces-json']) {
    const workspaces = await discoverActiveWorkspaces();
    const list = workspaces.map((ws) => ({
      tenant_id: ws.tenant_id,
      vertical: String(ws.config.vertical || 'CUSTOM_VERTICAL'),
      source: ws.source,
    }));
    console.log(JSON.stringify(list));
    return;
  }

  // Single-tenant execution by discovered workspace slug (for CI matrix jobs)
  if (args.tenant && !args.config) {
    const targetTenant = String(args.tenant).trim();
    const workspaces = await discoverActiveWorkspaces();
    const match = workspaces.find((ws) => ws.tenant_id === targetTenant);
    if (!match) {
      throw new Error(`Active workspace "${targetTenant}" not found in Supabase or clients/*.json.`);
    }
    const baseOutDir = args['out-dir'] ? path.resolve(args['out-dir']) : null;
    const tenantOutDir = baseOutDir ? path.join(baseOutDir, match.tenant_id) : null;
    try {
      const summary = await runSingleClientPipeline(match.config, args, {
        perTenantOutDir: tenantOutDir,
      });
      console.log(JSON.stringify(summary, null, 2));
      return;
    } catch (err) {
      await sendOpsAlert({
        severity: 'error',
        title: `Weekly Sync Failed for ${targetTenant}`,
        tenantId: targetTenant,
        summary: (err.stderr || err.message || 'Pipeline failed').slice(0, 400),
      }).catch(() => {});
      throw err;
    }
  }

  // Multi-tenant Monday cron mode: isolate each workspace in try/catch
  if (args['all-active']) {
    const workspaces = await discoverActiveWorkspaces();
    const baseOutDir = args['out-dir'] ? path.resolve(args['out-dir']) : null;
    const results = [];
    let succeeded = 0;
    let failed = 0;

    for (const ws of workspaces) {
      const tenantOutDir = baseOutDir ? path.join(baseOutDir, ws.tenant_id) : null;
      try {
        const res = await runSingleClientPipeline(ws.config, args, {
          perTenantOutDir: tenantOutDir,
        });
        succeeded += 1;
        results.push({
          tenant_id: ws.tenant_id,
          source: ws.source,
          status: 'ok',
          run_mode: res.run_mode,
          accounts: res.steps.factory?.deduplicated_parent_accounts ?? 0,
          deltas: res.steps.factory?.weekly_deltas_detected ?? 0,
          qa_passed: Boolean(res.steps.qa?.passed),
          run_dir: res.run_dir,
        });
      } catch (err) {
        failed += 1;
        const errMsg = (err.stderr || err.message || 'Pipeline failed').slice(0, 400);
        await sendOpsAlert({
          severity: 'error',
          title: `Weekly Sync Failed for ${ws.tenant_id}`,
          tenantId: ws.tenant_id,
          summary: errMsg,
        }).catch(() => {});
        results.push({
          tenant_id: ws.tenant_id,
          source: ws.source,
          status: 'failed',
          error: errMsg,
        });
      }
    }

    console.log(
      JSON.stringify(
        {
          mode: 'all_active',
          discovered: workspaces.length,
          succeeded,
          failed,
          message:
            workspaces.length === 0
              ? 'No active weekly_sync workspaces found in Supabase or clients/*.json.'
              : undefined,
          results,
        },
        null,
        2,
      ),
    );
    if (failed > 0) process.exit(1);
    return;
  }

  if (!args.config) {
    console.error(
      'Usage: node pipelines/run_client_pipeline.mjs --config <clients/manifest.json> [--out-dir <dir>] [--limit N] [--previous <accounts.json>] [--dry-run] [--deliver]\n' +
        '       node pipelines/run_client_pipeline.mjs --all-active [--out-dir <dir>] [--dry-run] [--deliver]',
    );
    process.exit(1);
  }

  const configPath = path.resolve(args.config);
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const summary = await runSingleClientPipeline(cfg, args);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('Client pipeline failed:', err.stderr || err.message);
  process.exit(1);
});
