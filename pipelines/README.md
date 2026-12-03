# Sales Autonomy — Vertical Factory Operator Guide

Use these four scripts to turn any raw vertical seed file into a clean corporate account database, load it into a client's private API/MCP workspace, and push weekly Monday changes to Clay or HubSpot.

Every script enforces **pure corporate account intelligence**. Personal emails, direct phones, and individual person names are automatically blocked.

---

## One-Time Setup (Supabase)

Run `supabase/migrations/20261203000000_client_vertical_accounts.sql` once in the Supabase SQL Editor. This creates `public.client_accounts` and `public.client_weekly_deltas` with row-level security enabled.

---

## Playbook 1: 48-Hour Free 50-Account Sample (`$0` Wedge)

1. Export a seed CSV (from public registries, directories, or state license files) with columns like `company_name`, `domain`, `city`, `state`, `locations`, `source_url`, and any extra vertical columns.
2. Run the Vertical Factory:

```bash
node pipelines/vertical_factory.mjs \
  --input ./seed_50.csv \
  --out-dir ./out/prospect_sample \
  --vertical HEALTHCARE_GROUPS \
  --fit-rules "Independent multi-location clinics with 2+ sites" \
  --titles "Practice Administrator,Director of Operations,Managing Partner" \
  --check-web
```

3. Optional: add `--openrouter` (with `OPENROUTER_API_KEY` set) to check live company websites and extract custom fit columns with strict `verified | partial | not_verified` status.
4. Send `out/prospect_sample/accounts.csv` and `out/prospect_sample/monday_summary.md` straight to the prospect.

---

## Playbook 2: 14-Day Full Client Build (`$4,500`)

1. Run `vertical_factory.mjs` on the full vertical seed set into `out/<client>_v1/`.
2. Load the verified accounts into Supabase under the client's `tenant_id`:

```bash
node pipelines/load_to_supabase.mjs \
  --tenant client_acme \
  --accounts ./out/client_acme_v1/accounts.json \
  --deltas ./out/client_acme_v1/weekly_deltas.json
```

3. Provision the client's private API/MCP key:

```bash
node scripts/provision_client_key.mjs \
  --tenant client_acme \
  --email buyer@acme.com \
  --verticals ALL \
  --states ALL
```

The client's private `https://www.salesautonomy.com/api/v1/accounts` and `https://www.salesautonomy.com/api/mcp` endpoints immediately serve their live Supabase tables.

4. Optional CRM or Clay setup (test with `--dry-run` first):

```bash
# Non-destructive HubSpot Company sync (never overwrites rep notes)
HUBSPOT_ACCESS_TOKEN=pat-na1-... node pipelines/deliver_hubspot_upsert.mjs \
  --input ./out/client_acme_v1/accounts.json --dry-run

# Signed Clay webhook delivery
node pipelines/deliver_clay_webhook.mjs \
  --webhook https://api.clay.com/v3/sources/webhook/... \
  --input ./out/client_acme_v1/accounts.json --dry-run
```

---

## Playbook 3: Monday Weekly Sync (`+$1,500/mo`)

Pass the prior week's `accounts.json` to `--previous`. The SHA-256 engine compares every parent account and emits ONLY real changes (`new_account`, `expansion`, `ownership_shift`, `updated`, `closed`):

```bash
node pipelines/vertical_factory.mjs \
  --input ./seed_week_02.csv \
  --previous ./out/client_acme_v1/accounts.json \
  --out-dir ./out/client_acme_v2 \
  --vertical HEALTHCARE_GROUPS

node pipelines/load_to_supabase.mjs \
  --tenant client_acme \
  --accounts ./out/client_acme_v2/accounts.json \
  --deltas ./out/client_acme_v2/weekly_deltas.json

node pipelines/deliver_clay_webhook.mjs \
  --webhook https://api.clay.com/v3/sources/webhook/... \
  --input ./out/client_acme_v2/weekly_deltas.json
```
