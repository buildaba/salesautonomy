# Sales Autonomy — Production Delivery Engine Operator Guide

Run these scripts to ingest public records, verify corporate domains, and check custom fit fields. Every build passes a hard QA gate before Monday dispatch.

> [!IMPORTANT]
> Every script enforces **pure corporate account data only**. `qa_audit.mjs` and `load_to_supabase.mjs` hard-block personal emails, mobile phones, and individual names before delivery.

---

## Architecture at a Glance

```
Live Source Ingestor (pipelines/ingestors/*)
   -> Vertical Factory (pipelines/vertical_factory.mjs)
      ├── Parent-company rollup & legal LLC dedupe
      ├── 3-Tier Domain Resolver (seed check -> DataForSEO Google Maps -> OpenRouter Sonar -> live HTTP)
      ├── Headless Playwright Reader (pipelines/lib/playwright_fetch.py) for JS/Cloudflare sites
      ├── OpenRouter Structured Verifier (google/gemini-3.8-flash, zero-hallucination JSON)
      └── SHA-256 Monday Delta Engine (account.created, account.updated, account.disqualified, signal.detected)
   -> Mandatory Pre-Delivery QA Gate (pipelines/qa_audit.mjs)
      ├── Fails build if ANY PII, duplicate domain, duplicate parent, or missing source_url exists
      └── Generates qa_report.json + 20-row human qa_spotcheck.md
   -> Canonical Outbox & Storage (Supabase)
      ├── load_to_supabase.mjs -> upserts client_accounts + appends sync_runs & sync_events outbox
      ├── pipelines/lib/crypto_vault.mjs -> AES-256-GCM decrypt for per-tenant CRM tokens & whsec_* secrets
      ├── dispatch_deliveries.mjs -> fans out signed webhooks, Clay, HubSpot batch, & Salesforce OAuth2
      └── deliver_monday_digest.mjs -> uploads 7-day signed CSV/Digest artifacts & emails digest_recipients
```

---

## Canonical Outbox Schema (`20261204000000_sync_outbox_and_destinations.sql`)

Apply [20261204000000_sync_outbox_and_destinations.sql](../supabase/migrations/20261204000000_sync_outbox_and_destinations.sql) in Supabase before enabling automated delivery.

All six tables enforce strict `service_role`-only Row-Level Security (zero anon or public access):

| Table / Bucket | Role |
| :--- | :--- |
| `public.workspaces` | Multi-tenant registry (`plan_tier`, `status`, `weekly_sync_enabled`, `white_label_config`, `digest_recipients`, `parent_org_id`) |
| `public.sync_runs` | Canonical run ledger tracking QA gate status, delta counts, markdown summary, and 7-day signed `artifacts` URLs |
| `public.sync_events` | Immutable monotonic `cursor_id` outbox (`account.created`, `account.updated`, `account.disqualified`, `signal.detected`, `sync.weekly_digest`) feeding push webhooks, CRM sync, and `GET /api/v1/sync/changes` |
| `public.delivery_destinations` | Active targets (`webhook`, `clay_webhook`, `hubspot`, `salesforce`, `email_digest`), `payload_mode` (`flat_record`, `envelope_single`, `envelope_batch`), and `last_delivered_cursor` |
| `public.delivery_attempts` | Per-destination delivery log, exponential backoff retry queue (`pending`, `retrying`), and Dead-Letter Queue (`dead_lettered`) for safe replays |
| `public.tenant_credentials` | Per-tenant AES-256-GCM encrypted vault (`hubspot`, `salesforce`, `webhook_auth`) preventing global `.env` token collisions |
| `storage.buckets` (`client-deliverables`) | Private bucket holding signed 7-day weekly CSV, Parquet, and Monday digest files |

---

## Core Delivery & Vault Modules

- **`pipelines/lib/crypto_vault.mjs`:** Encrypts and decrypts `tenant_credentials.encrypted_payload` and `delivery_destinations.signing_secret_encrypted` with AES-256-GCM using `SA_VAULT_MASTER_KEY` (32-byte hex/base64 secret). Degrades cleanly with a clear error when `SA_VAULT_MASTER_KEY` is missing locally.
- **`pipelines/dispatch_deliveries.mjs`:** Reads new `sync_events` rows after each destination's `last_delivered_cursor`. It signs webhooks with `X-SalesAutonomy-Signature: t=<unix_ts>,v1=<hmac_sha256_hex>` over `${t}.${rawBody}` and sends event ID and idempotency headers. It also applies agency white-label prefixes, runs HubSpot batch and Salesforce OAuth2 syncs, and logs retries or dead letters in `delivery_attempts`.
- **`pipelines/deliver_monday_digest.mjs`:** Uploads `accounts.csv`, `weekly_deltas.json`, and `monday_summary.md` to the private `client-deliverables` bucket. It saves 7-day signed URLs on `sync_runs.artifacts` (served via `GET /api/v1/runs`), emits `sync.weekly_digest`, and emails `workspaces.digest_recipients` when mail keys exist.

---

## Required Environment Keys (`storefront/.env.local` — Gitignored)

- **Ingestion & Verification:** `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`, `OPENROUTER_API_KEY`
- **Supabase & Outbox:** `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- **Encrypted Credential Vault:** `SA_VAULT_MASTER_KEY` (required when reading or writing `tenant_credentials` or webhook `whsec_...` secrets)
- **Optional Monday Digest Email:** `RESEND_API_KEY`, `DIGEST_FROM_EMAIL` (skips email send gracefully when unset locally)
- **Optional Local CRM Fallback:** `HUBSPOT_ACCESS_TOKEN`, `SALESFORCE_INSTANCE_URL`, `SALESFORCE_ACCESS_TOKEN` (used only for local single-tenant CLI testing; production uses `tenant_credentials`)

---

## 6 Built-In Live Vertical Ingestors (`pipelines/ingestors/`)

1. **Healthcare Multi-Site Groups (`ingest_healthcare_nppes.mjs`):** Live CMS NPPES Type-2 registry with deterministic parent-company rollup.
2. **Commercial Trucking & Fleets (`ingest_fleets_fmcsa.mjs`):** Live U.S. DOT FMCSA active carriers with power units, driver totals, and hazmat flags.
3. **Federal / GovCon Contractors (`ingest_govcon_usaspending.mjs`):** Live USAspending.gov active contract awards by NAICS, value, agency, and end date.
4. **Commercial Construction Permits (`ingest_permits_socrata.mjs`):** Live municipal permits (Chicago, Austin, Seattle) filtered to commercial contractors.
5. **K-12 & Mid-Market Web/ATS Tech (`ingest_k12_web_tech.mjs`):** Two-hop careers-page crawler fingerprinting 28+ ATS/HR tools with clickable proof links.
6. **Employer Benefits & HR (`ingest_benefits_form5500.mjs`):** Low-memory streaming Node.js parser for DOL Form 5500 + Schedule A broker/carrier joins.

---

## Running Builds & `--all-active` Monday Cron Mode

### Single-Client Dry Run or Build

```bash
# Run ingest -> verify -> mandatory QA gate (dry-run skips Supabase and destination delivery)
node pipelines/run_client_pipeline.mjs \
  --config clients/example_healthcare_sample.json \
  --limit 25 \
  --dry-run
```

Outputs land in `out/<tenant_id>/<timestamp>/`:
- `accounts.csv` and `accounts.json`
- `weekly_deltas.json` and `monday_summary.md`
- `qa_report.json` and `qa_spotcheck.md` (5-minute human spot-check table with clickable proof URLs)

After reviewing `qa_spotcheck.md`, add `--deliver` to load Supabase, append `sync_events`, run `dispatch_deliveries.mjs`, and fire `deliver_monday_digest.mjs`.

### Multi-Tenant `--all-active` Cron Mode

```bash
# Queries public.workspaces where status = 'active' and weekly_sync_enabled = true
node pipelines/run_client_pipeline.mjs --all-active --deliver
```

Each active workspace runs independently so one tenant failure never blocks other clients. Automated Monday runs live in `.github/workflows/weekly_client_sync.yml` (Mondays at 06:00 UTC or via manual dispatch).

---

## Client Setup Kit & No-Code Templates (`pipelines/templates/`)

Share these ready-to-use client artifacts during kickoff:

| File | Audience / Use Case |
| :--- | :--- |
| [CLIENT_SETUP_KIT.md](./CLIENT_SETUP_KIT.md) | 5-minute client handbook covering Webhooks, HubSpot, Salesforce OAuth2 + SFDX, REST API, Google Sheets, MCP, and BYOK |
| [clay_http_lookup_template.json](./clay_http_lookup_template.json) | Clay HTTP API lookup (`GET /api/v1/accounts/lookup?domain={{Domain}}`), batch lookup note, and `flat_record` Monitor Webhook config |
| [templates/n8n/monday_webhook_router.json](./templates/n8n/monday_webhook_router.json) | Importable n8n workflow verifying `X-SalesAutonomy-Signature` (HMAC + 5-min replay check) and routing all 5 event types |
| [templates/n8n/cursor_sync_poller.json](./templates/n8n/cursor_sync_poller.json) | Importable Monday 7:00 AM n8n cursor poller for `GET /api/v1/sync/changes` with persistent static-data cursor |
| [templates/sheets/SalesAutonomySync.gs](./templates/sheets/SalesAutonomySync.gs) | Google Apps Script for initial full load + Monday incremental cursor sync (preserves manual rep notes in Column O+) |
| [templates/zapier_make_guide.md](./templates/zapier_make_guide.md) | 3-minute Catch Hook / Custom Webhook guide for Zapier, Make, Attio, Pipedrive, and Close (`flat_record` + `/test`) |
| [templates/byok_email_enrichment_guide.md](./templates/byok_email_enrichment_guide.md) | Client-side BYOK Apollo / Prospeo / Findymail workflows (Clay, n8n, Make, HubSpot) keeping zero PII on our servers |
| [CLAY_LEADMAGIC_WATERFALL_BLUEPRINT.md](./CLAY_LEADMAGIC_WATERFALL_BLUEPRINT.md) | Clay + LeadMagic BYOK conditional waterfall blueprint |
