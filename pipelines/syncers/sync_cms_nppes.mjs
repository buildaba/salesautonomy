#!/usr/bin/env node
/**
 * Sales Autonomy — Automated CMS NPPES Monthly Bulk Dissemination Syncer (P2)
 *
 * Discovers the latest monthly CMS NPPES Full Replacement Data Dissemination ZIP
 * from `https://download.cms.gov/nppes/NPI_Files.html`, downloads it to `data/cms_nppes/`,
 * extracts the main `npidata_pfile_*.csv` file via `unzip`, and stores sync metadata so
 * weekly runs skip redundant multi-GB downloads until CMS publishes a new monthly file.
 *
 * Usage:
 *   node pipelines/syncers/sync_cms_nppes.mjs [--out-dir ./data/cms_nppes] [--force] [--check-only]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { httpText } from '../lib/http_client.mjs';

const execFileAsync = promisify(execFile);
const CMS_INDEX_URL = 'https://download.cms.gov/nppes/NPI_Files.html';
const DEFAULT_OUT_DIR = path.resolve(process.cwd(), 'data/cms_nppes');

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

export function extractLatestNppesZipUrl(html) {
  // Matches official CMS full replacement ZIP like NPPES_Data_Dissemination_November_2026_V2.zip
  const re = /href=["']([^"']*NPPES_Data_Dissemination_[A-Za-z]+_\d{4}(?:_V2)?\.zip)["']/gi;
  const matches = [];
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    const rawHref = m[1];
    const abs = rawHref.startsWith('http')
      ? rawHref
      : new URL(rawHref, CMS_INDEX_URL).toString();
    matches.push(abs);
  }
  // Prefer V2 monthly full file (excludes Weekly incremental updates)
  const v2 = matches.find((u) => /_V2\.zip$/i.test(u) && !/Weekly/i.test(u));
  const full = matches.find((u) => !/Weekly/i.test(u));
  return v2 || full || matches[0] || null;
}

export async function syncCmsNppes({ outDir = DEFAULT_OUT_DIR, force = false, checkOnly = false } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const manifestPath = path.join(outDir, 'manifest.json');
  const prior = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : null;

  const indexRes = await httpText(CMS_INDEX_URL, { timeoutSec: 20 });
  if (!indexRes.ok) {
    throw new Error(`Failed to fetch CMS NPI_Files.html (HTTP ${indexRes.status})`);
  }
  const zipUrl = extractLatestNppesZipUrl(indexRes.text);
  if (!zipUrl) {
    throw new Error('Could not find monthly NPPES_Data_Dissemination_*.zip link on CMS download page.');
  }

  if (checkOnly) {
    return {
      status: 'ok',
      mode: 'check_only',
      latest_zip_url: zipUrl,
      cached_csv: prior?.csv_path && fs.existsSync(prior.csv_path) ? prior.csv_path : null,
      up_to_date: Boolean(prior?.zip_url === zipUrl && prior?.csv_path && fs.existsSync(prior.csv_path)),
    };
  }

  if (!force && prior?.zip_url === zipUrl && prior?.csv_path && fs.existsSync(prior.csv_path)) {
    return {
      status: 'ok',
      cached: true,
      zip_url: zipUrl,
      csv_path: prior.csv_path,
      synced_at: prior.synced_at,
    };
  }

  const zipName = path.basename(new URL(zipUrl).pathname);
  const zipPath = path.join(outDir, zipName);
  await execFileAsync('curl', ['-fsSL', '-o', zipPath, zipUrl], { maxBuffer: 8 * 1024 * 1024 });

  // Inspect ZIP entries and extract ONLY the main npidata_pfile_*.csv (excluding *_fileheader.csv)
  const { stdout: listOut } = await execFileAsync('unzip', ['-Z1', zipPath], { maxBuffer: 8 * 1024 * 1024 });
  const entries = listOut.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const csvEntry = entries.find((e) => /^npidata_pfile_\d+-\d+\.csv$/i.test(path.basename(e)));
  if (!csvEntry) {
    throw new Error(`ZIP ${zipName} did not contain npidata_pfile_*.csv`);
  }

  await execFileAsync('unzip', ['-o', '-j', zipPath, csvEntry, '-d', outDir], { maxBuffer: 8 * 1024 * 1024 });
  const csvPath = path.join(outDir, path.basename(csvEntry));

  // Remove multi-GB ZIP after successful extraction to preserve disk space
  try {
    fs.unlinkSync(zipPath);
  } catch {
    // non-fatal
  }

  const manifest = {
    source: 'cms_nppes',
    zip_url: zipUrl,
    csv_path: csvPath,
    bytes: fs.existsSync(csvPath) ? fs.statSync(csvPath).size : 0,
    synced_at: new Date().toISOString(),
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return { status: 'ok', cached: false, ...manifest };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = await syncCmsNppes({
    outDir: args['out-dir'] ? path.resolve(String(args['out-dir'])) : DEFAULT_OUT_DIR,
    force: Boolean(args.force),
    checkOnly: Boolean(args['check-only']),
  });
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('CMS NPPES bulk sync failed:', err.message);
    process.exit(1);
  });
}
