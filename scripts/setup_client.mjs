#!/usr/bin/env node
/**
 * Sales Autonomy — Single-Command Client Setup Glue Script (P1)
 *
 * Converts a `/kickoff` lead (from Supabase `public.leads` by `--lead-id` OR a local
 * `--manifest <file.json>`) into a fully wired client workspace in one step:
 *   1. Writes `clients/<slug>.json` pipeline manifest
 *   2. Writes `clients/<slug>_exclude_domains.txt` (zero truncation — preserves all domains)
 *   3. Upserts `public.workspaces` row in Supabase (unless `--local-only`)
 *   4. Issues a multi-provider `/connect/<token>` link via `pipelines/create_connect_link.mjs`
 *   5. Optionally provisions a tenant-slug-matched API/MCP key via `scripts/provision_client_key.mjs --tenant-id <slug>`
 *
 * Usage:
 *   node scripts/setup_client.mjs --lead-id <uuid> [--provision-key] [--weekly-sync] [--local-only]
 *   node scripts/setup_client.mjs --manifest ./kickoff_payload.json [--email founder@acme.com] [--local-only]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { curlRequest, loadProjectEnv } from '../pipelines/lib/http_client.mjs';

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

export function slugifyTenant(name) {
  return (
    String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'client_workspace'
  );
}

async function fetchKickoffLeadFromSupabase(leadId) {
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY for --lead-id lookup.');
  }
  const res = await curlRequest(
    `${baseUrl}/rest/v1/leads?id=eq.${encodeURIComponent(leadId)}&limit=1`,
    {
      method: 'GET',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    },
  );
  if (!res.ok) throw new Error(`Failed to fetch lead ${leadId} (HTTP ${res.status}): ${res.text.slice(0, 200)}`);
  const rows = JSON.parse(res.text || '[]');
  if (!Array.isArray(rows) || !rows[0]) throw new Error(`Kickoff lead ${leadId} not found in public.leads.`);
  return rows[0];
}

async function upsertWorkspaceInSupabase({ tenantId, companyName, configPath, manifest, email, weeklySync }) {
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey) return { skipped: true, reason: 'missing_supabase_env' };

  const res = await curlRequest(`${baseUrl}/rest/v1/workspaces?on_conflict=tenant_id`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify([
      {
        tenant_id: tenantId,
        organization_name: companyName,
        status: 'active',
        weekly_sync_enabled: Boolean(weeklySync),
        config_path: configPath,
        pipeline_config: manifest,
        digest_recipients: email ? [email] : [],
      },
    ]),
  });

  if (!res.ok) {
    throw new Error(`Failed upserting workspace ${tenantId} (HTTP ${res.status}): ${res.text.slice(0, 240)}`);
  }
  return { skipped: false, row: JSON.parse(res.text || '[]')[0] || null };
}

export function writeClientFiles({ rootDir = process.cwd(), tenantId, manifest, excludedDomains = [] }) {
  const clientsDir = path.resolve(rootDir, 'clients');
  fs.mkdirSync(clientsDir, { recursive: true });

  const cleanExcluded = Array.from(
    new Set(
      excludedDomains
        .map((d) => {
          let s = String(d || '').trim().toLowerCase();
          if (s.includes('@')) s = s.split('@').pop() || '';
          return s.replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0];
        })
        .filter((d) => d && d.includes('.')),
    ),
  );

  let excludeFileRel = '';
  let excludeFileAbs = null;
  if (cleanExcluded.length > 0) {
    excludeFileRel = `clients/${tenantId}_exclude_domains.txt`;
    excludeFileAbs = path.resolve(rootDir, excludeFileRel);
    fs.writeFileSync(excludeFileAbs, `${cleanExcluded.join('\n')}\n`, 'utf8');
  }

  const finalManifest = {
    ...manifest,
    tenant_id: tenantId,
    ...(excludeFileRel ? { exclude_domains_file: excludeFileRel } : {}),
  };

  const manifestRel = `clients/${tenantId}.json`;
  const manifestAbs = path.resolve(rootDir, manifestRel);
  fs.writeFileSync(manifestAbs, `${JSON.stringify(finalManifest, null, 2)}\n`, 'utf8');

  return {
    manifestRel,
    manifestAbs,
    excludeFileRel,
    excludeFileAbs,
    excludedCount: cleanExcluded.length,
    finalManifest,
  };
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));
  if (!args['lead-id'] && !args.manifest) {
    console.error(
      'Usage: node scripts/setup_client.mjs (--lead-id <uuid> | --manifest <file.json>) [--email buyer@co.com] [--weekly-sync] [--provision-key] [--local-only]',
    );
    process.exit(1);
  }

  let companyName = '';
  let contactEmail = args.email ? String(args.email).trim() : '';
  let manifest = null;
  let excludedDomains = [];

  if (args['lead-id']) {
    const lead = await fetchKickoffLeadFromSupabase(String(args['lead-id']).trim());
    companyName = String(lead.company_name || 'Client Workspace').trim();
    contactEmail = contactEmail || String(lead.contact_email || '').trim();
    const meta = lead.metadata || {};
    manifest = meta.pipeline_manifest || {};
    excludedDomains = Array.isArray(meta.excluded_domains)
      ? meta.excluded_domains
      : Array.isArray(meta.excluded_domains_sample)
        ? meta.excluded_domains_sample
        : [];
  } else {
    const raw = JSON.parse(fs.readFileSync(path.resolve(String(args.manifest)), 'utf8'));
    manifest = raw.pipeline_manifest || raw;
    companyName = String(args.company || raw.company_name || manifest.tenant_id || 'Client Workspace').trim();
    excludedDomains = Array.isArray(raw.excluded_domains)
      ? raw.excluded_domains
      : Array.isArray(manifest.excluded_domains)
        ? manifest.excluded_domains
        : [];
  }

  const tenantId = args['tenant-id']
    ? slugifyTenant(args['tenant-id'])
    : slugifyTenant(manifest.tenant_id || companyName);

  const written = writeClientFiles({
    tenantId,
    manifest: {
      ...manifest,
      weekly_sync_enabled: Boolean(args['weekly-sync'] || manifest.weekly_sync_enabled),
    },
    excludedDomains,
  });

  const out = {
    status: 'ok',
    tenant_id: tenantId,
    company_name: companyName,
    manifest_file: written.manifestRel,
    exclude_domains_file: written.excludeFileRel || null,
    excluded_domains_count: written.excludedCount,
    workspace_upserted: false,
    connect_link: null,
    api_key_provisioned: false,
  };

  if (!args['local-only']) {
    const ws = await upsertWorkspaceInSupabase({
      tenantId,
      companyName,
      configPath: written.manifestRel,
      manifest: written.finalManifest,
      email: contactEmail,
      weeklySync: Boolean(args['weekly-sync'] || manifest.weekly_sync_enabled),
    });
    out.workspace_upserted = !ws.skipped;

    // Issue multi-provider /connect link
    try {
      const connOut = execFileSync(
        process.execPath,
        [
          path.resolve(process.cwd(), 'pipelines/create_connect_link.mjs'),
          '--tenant',
          tenantId,
          '--org',
          companyName,
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
      const parsedConn = JSON.parse(connOut.trim());
      out.connect_link = parsedConn.connect_url || parsedConn.url || null;
    } catch (err) {
      out.connect_link_warning = (err.stderr || err.message || '').slice(0, 180);
    }

    if (args['provision-key'] && contactEmail) {
      try {
        const keyOut = execFileSync(
          process.execPath,
          [
            path.resolve(process.cwd(), 'scripts/provision_client_key.mjs'),
            '--company',
            companyName,
            '--email',
            contactEmail,
            '--tenant-id',
            tenantId,
            '--plan',
            args['weekly-sync'] ? 'weekly_sync' : 'custom_build',
          ],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
        );
        out.api_key_provisioned = true;
        out.api_key_output = keyOut.trim();
      } catch (err) {
        out.api_key_warning = (err.stderr || err.message || '').slice(0, 180);
      }
    }
  }

  console.log(JSON.stringify(out, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Client setup failed:', err.message);
    process.exit(1);
  });
}
