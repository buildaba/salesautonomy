#!/usr/bin/env node
/**
 * Sales Autonomy — Automated DOL EFAST2 Form 5500 + Schedule A + Schedule A Part 1 Bulk Syncer (P2)
 *
 * Downloads the latest official DOL EFAST2 FOIA bulk ZIP datasets:
 *   1. F_5500_<year>_Latest.zip         (Main plan filings, audited headcount, EIN, funding codes)
 *   2. F_SCH_A_<year>_Latest.zip        (Insurance carriers & health/welfare plan flags)
 *   3. F_SCH_A_PART1_<year>_Latest.zip  (Authoritative broker/commission records: INS_BROKER_NAME)
 *
 * Extracts all three CSVs to `data/dol_form5500/` and writes `manifest.json` so
 * `ingest_benefits_form5500.mjs` can run fully hands-free in weekly CI.
 *
 * Usage:
 *   node pipelines/syncers/sync_dol_form5500.mjs [--year 2025] [--out-dir ./data/dol_form5500] [--force] [--check-only]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const execFileAsync = promisify(execFile);
const DEFAULT_OUT_DIR = path.resolve(process.cwd(), 'data/dol_form5500');
const DOL_BASE = 'https://askebsa.dol.gov/FOIA%20Files';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) args[key] = true;
    else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

export function buildDolDatasetUrls(year) {
  return {
    year,
    f5500: `${DOL_BASE}/${year}/Latest/F_5500_${year}_Latest.zip`,
    scha: `${DOL_BASE}/${year}/Latest/F_SCH_A_${year}_Latest.zip`,
    scha_part1: `${DOL_BASE}/${year}/Latest/F_SCH_A_PART1_${year}_Latest.zip`,
  };
}

async function headOk(url) {
  try {
    const { stdout } = await execFileAsync('curl', ['-sS', '-I', '-L', '--max-time', '12', '-o', '/dev/null', '-w', '%{http_code}', url]);
    const code = Number.parseInt(stdout.trim(), 10);
    return code >= 200 && code < 300;
  } catch {
    return false;
  }
}

async function downloadAndUnzipCsv(url, outDir) {
  const zipName = path.basename(new URL(url).pathname);
  const zipPath = path.join(outDir, zipName);
  await execFileAsync('curl', ['-fsSL', '--max-time', '180', '-o', zipPath, url], { maxBuffer: 8 * 1024 * 1024 });
  const { stdout: listOut } = await execFileAsync('unzip', ['-Z1', zipPath], { maxBuffer: 8 * 1024 * 1024 });
  const csvEntry = listOut
    .split(/\r?\n/)
    .map((s) => s.trim())
    .find((f) => f.toLowerCase().endsWith('.csv') && !f.toLowerCase().includes('layout'));
  if (!csvEntry) {
    throw new Error(`No CSV found inside ${zipName}`);
  }
  await execFileAsync('unzip', ['-o', '-j', zipPath, csvEntry, '-d', outDir], { maxBuffer: 8 * 1024 * 1024 });
  try {
    fs.unlinkSync(zipPath);
  } catch {
    // non-fatal
  }
  return path.join(outDir, path.basename(csvEntry));
}

export async function syncDolForm5500({
  year = null,
  outDir = DEFAULT_OUT_DIR,
  force = false,
  checkOnly = false,
} = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const manifestPath = path.join(outDir, 'manifest.json');
  const prior = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : null;

  const currentYear = new Date().getUTCFullYear();
  const candidateYears = year ? [Number(year)] : [currentYear, currentYear - 1, currentYear - 2];

  let resolved = null;
  for (const yr of candidateYears) {
    const urls = buildDolDatasetUrls(yr);
    if (await headOk(urls.f5500)) {
      resolved = urls;
      break;
    }
  }
  if (!resolved) {
    throw new Error(`No published DOL Form 5500 FOIA dataset found for years: ${candidateYears.join(', ')}`);
  }

  if (checkOnly) {
    return {
      status: 'ok',
      mode: 'check_only',
      latest_year: resolved.year,
      urls: resolved,
      cached_manifest: prior,
    };
  }

  const priorValid =
    !force &&
    prior &&
    prior.year === resolved.year &&
    prior.f5500_csv &&
    fs.existsSync(prior.f5500_csv) &&
    prior.scha_csv &&
    fs.existsSync(prior.scha_csv) &&
    prior.scha_part1_csv &&
    fs.existsSync(prior.scha_part1_csv);

  if (priorValid) {
    return { status: 'ok', cached: true, ...prior };
  }

  const f5500Csv = await downloadAndUnzipCsv(resolved.f5500, outDir);
  const schaCsv = (await headOk(resolved.scha)) ? await downloadAndUnzipCsv(resolved.scha, outDir) : null;
  const schaPart1Csv = (await headOk(resolved.scha_part1))
    ? await downloadAndUnzipCsv(resolved.scha_part1, outDir)
    : null;

  const manifest = {
    source: 'dol_efast2_form5500',
    year: resolved.year,
    urls: resolved,
    f5500_csv: f5500Csv,
    scha_csv: schaCsv,
    scha_part1_csv: schaPart1Csv,
    synced_at: new Date().toISOString(),
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return { status: 'ok', cached: false, ...manifest };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const res = await syncDolForm5500({
    year: args.year ? Number(args.year) : null,
    outDir: args['out-dir'] ? path.resolve(String(args['out-dir'])) : DEFAULT_OUT_DIR,
    force: Boolean(args.force),
    checkOnly: Boolean(args['check-only']),
  });
  console.log(JSON.stringify(res, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('DOL Form 5500 bulk sync failed:', err.message);
    process.exit(1);
  });
}
