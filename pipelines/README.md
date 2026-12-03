# Sales Autonomy — Production Delivery Engine Operator Guide

Use these scripts to pull live accounts from public records, verify corporate domains and up to 5 custom columns via DataForSEO + Playwright + OpenRouter, enforce our hard pre-delivery QA gate, and sync Monday changes into Supabase, Clay, HubSpot, or Salesforce.

Every script enforces **pure corporate account data only**. Personal emails, direct phones, and individual person names are stripped automatically and hard-blocked by `qa_audit.mjs`.

---

## Architecture at a Glance

```
Live Source Ingestor (pipelines/ingestors/*)
   -> Vertical Factory (pipelines/vertical_factory.mjs)
      ├── Parent-company rollup & legal LLC dedupe
      ├── 3-Tier Domain Resolver (seed check -> DataForSEO Google Maps -> OpenRouter Sonar -> live HTTP check)
      ├── Headless Playwright Reader (pipelines/lib/playwright_fetch.py) for JS/Cloudflare sites
      ├── OpenRouter Structured Verifier (google/gemini-3.8-flash, zero-hallucination JSON)
      └── SHA-256 Monday Delta Engine (new_account, expansion, ownership_shift, updated, closed)
   -> Mandatory Pre-Delivery QA Gate (pipelines/qa_audit.mjs)
      ├── Fails build if ANY PII, duplicate domain, duplicate parent, or missing source_url exists
      └── Generates qa_report.json + 20-row human qa_spotcheck.md
   -> Client Delivery Sync
      ├── load_to_supabase.mjs (powers private REST /api/v1/accounts + /api/mcp)
      ├── deliver_clay_webhook.mjs
      ├── deliver_hubspot_upsert.mjs
      └── deliver_salesforce_upsert.mjs
```

---

## Required Local Keys (`storefront/.env.local` — Gitignored)

- `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD` (Google Maps verified corporate domain lookup)
- `OPENROUTER_API_KEY` (`perplexity/sonar` fallback search + `google/gemini-3.8-flash` structured verification)
- `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (only needed when syncing to Supabase)
- Optional CRM secrets: `HUBSPOT_ACCESS_TOKEN`, `SALESFORCE_INSTANCE_URL`, `SALESFORCE_ACCESS_TOKEN`

---

## 6 Built-In Live Vertical Ingestors (`pipelines/ingestors/`)

1. **Healthcare Multi-Site Groups (`ingest_healthcare_nppes.mjs`):** Live CMS NPPES Type-2 registry with deterministic parent-company rollup (zero officer PII saved).
2. **Commercial Trucking & Fleets (`ingest_fleets_fmcsa.mjs`):** Live U.S. DOT FMCSA active carriers with power units, driver totals, and hazmat flags.
3. **Federal / GovCon Contractors (`ingest_govcon_usaspending.mjs`):** Live USAspending.gov active contract awards by NAICS, value, agency, and end date.
4. **Commercial Construction Permits (`ingest_permits_socrata.mjs`):** Live municipal permits (Chicago, Austin, Seattle) filtered to commercial corporate contractors.
5. **K-12 & Mid-Market Web/ATS Tech (`ingest_k12_web_tech.mjs`):** 2-hop careers-page crawler fingerprinting 28+ ATS/HR platforms with clickable proof links.
6. **Employer Benefits & HR (`ingest_benefits_form5500.mjs`):** Low-memory streaming Node.js parser for DOL Form 5500 + Schedule A broker/carrier joins.

---

## One-Command End-to-End Run (48-Hour Sample or Client Build)

```bash
# Run full live build -> verify -> QA gate (dry-run does not touch CRM/Supabase)
node pipelines/run_client_pipeline.mjs \
  --config clients/example_healthcare_sample.json \
  --limit 25 \
  --dry-run
```

Outputs land in `out/<tenant_id>/<timestamp>/`:
- `accounts.csv` and `accounts.json`
- `weekly_deltas.json` and `monday_summary.md`
- `qa_report.json` and `qa_spotcheck.md` (5-minute human review table with clickable links)

When ready to deliver to Supabase / Clay / HubSpot after reviewing `qa_spotcheck.md`, add `--deliver`.

---

## Client Setup Kit & Weekly Automation

- Send `pipelines/CLIENT_SETUP_KIT.md` to every new client (covers **Clay 2-Min**, **HubSpot 3-Min**, **Salesforce 5-Min**, and **API/MCP 1-Min**).
- Share `pipelines/clay_http_lookup_template.json` for on-demand Clay HTTP API lookups.
- Automated Monday runs live in `.github/workflows/weekly_client_sync.yml` (runs every Monday at 06:00 UTC or via manual dispatch).
