import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function readAllMigrations() {
  const dir = path.join(REPO_ROOT, 'supabase/migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  return files.map((file) => ({
    file,
    sql: fs.readFileSync(path.join(dir, file), 'utf8'),
  }));
}

test('every private sync, vault, connect-token, and privacy table enables RLS and revokes anon/authenticated', () => {
  const migrations = readAllMigrations();
  const combinedSql = migrations.map((m) => m.sql).join('\n');

  const requiredPrivateTables = [
    'workspaces',
    'sync_runs',
    'sync_events',
    'delivery_destinations',
    'delivery_attempts',
    'tenant_credentials',
    'client_connect_tokens',
    'privacy_requests',
    'domain_suppressions',
  ];

  for (const tbl of requiredPrivateTables) {
    const rlsRe = new RegExp(`alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:public\\.)?${tbl}\\s+enable\\s+row\\s+level\\s+security`, 'i');
    assert.match(combinedSql, rlsRe, `Table public.${tbl} is missing ENABLE ROW LEVEL SECURITY`);

    const revokeBlockRe = new RegExp(`revoke\\s+all\\s+on\\s+table[\\s\\S]{0,600}\\b${tbl}\\b[\\s\\S]{0,300}from\\s+(?:public,\\s*)?anon,\\s*authenticated`, 'i');
    assert.match(combinedSql, revokeBlockRe, `Table public.${tbl} is missing REVOKE ALL FROM anon, authenticated`);
  }
});

test('legacy SECURITY DEFINER views and PII contact views are dropped and refresh_daily_signal_urgency is hardened', () => {
  const combinedSql = readAllMigrations().map((m) => m.sql).join('\n');

  assert.match(combinedSql, /drop\s+view\s+if\s+exists\s+public\.candidate_os_fluency/i);
  assert.match(combinedSql, /drop\s+view\s+if\s+exists\s+public\.ghost_pipeline_stats/i);
  assert.match(
    combinedSql,
    /revoke\s+all\s+on\s+table\s+public\.v_client_compliance_feed\s+from\s+public,\s*anon,\s*authenticated/i,
  );

  assert.match(
    combinedSql,
    /ALTER\s+FUNCTION\s+public\.refresh_daily_signal_urgency\(\)\s+SET\s+search_path\s*=\s*public,\s*pg_temp/i,
    'refresh_daily_signal_urgency() must lock search_path',
  );
  assert.match(
    combinedSql,
    /REVOKE\s+EXECUTE\s+ON\s+FUNCTION\s+public\.refresh_daily_signal_urgency\(\)\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i,
    'refresh_daily_signal_urgency() must revoke execute from PUBLIC, anon, authenticated',
  );
  assert.match(
    combinedSql,
    /REVOKE\s+ALL\s+ON\s+TABLE\s+public\.%I\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i,
    'Migration must revoke anon/authenticated across all legacy public tables',
  );
  assert.match(
    combinedSql,
    /ALTER\s+DEFAULT\s+PRIVILEGES\s+IN\s+SCHEMA\s+public[\s\S]{0,80}REVOKE\s+ALL\s+ON\s+TABLES\s+FROM\s+anon,\s*authenticated/i,
    'Default privileges must block future anon/authenticated exposure',
  );
});

test('client-deliverables Supabase Storage bucket is private (public = false)', () => {
  const combinedSql = readAllMigrations().map((m) => m.sql).join('\n');
  assert.match(combinedSql, /'client-deliverables'[\s\S]{0,120}\bfalse\b/i);
});

test('storefront live-tenant query layer scopes every query by tenant_id and refuses sandbox fallback', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'storefront/src/lib/client-accounts.ts'), 'utf8');
  const tenantEqMatches = src.match(/\.eq\(\s*['"]tenant_id['"]\s*,\s*tenant\.tenantId\s*\)/g) || [];
  assert.ok(
    tenantEqMatches.length >= 4,
    `Expected >=4 strict tenant_id RLS query filters in client-accounts.ts, found ${tenantEqMatches.length}`,
  );
  assert.match(src, /!tenant\.isSandbox/);
});
