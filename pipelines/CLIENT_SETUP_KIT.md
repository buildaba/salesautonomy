# Sales Autonomy — 5-Minute Client Setup Handbook

No new dashboards to learn. No manual field mapping needed. Pick where your verified corporate account data should land below.

> [!IMPORTANT]
> Sales Autonomy delivers pure corporate account records only. We never store or send personal emails, mobile numbers, or individual names.

---

## Surface 1: Webhooks & No-Code (Clay, Zapier, Make, n8n)

Send net-new accounts, Monday updates, disqualifications, and signals directly to your tools in real time.

### Register & Test Any Webhook (2 Minutes)

1. Register your destination URL via `POST https://www.salesautonomy.com/api/v1/webhooks` using header `x-api-key: sa_live_YOUR_KEY`.
2. Choose your `payload_mode`:
   - `flat_record`: One flat JSON object per event. Best for **Clay**, **Zapier**, and **Make**.
   - `envelope_single`: Structured event wrapper with metadata + `account` object. Best for custom apps and **n8n**.
   - `envelope_batch`: Batched event array for high-volume listeners.
3. Save the returned `whsec_...` signing secret right away. We show it only once.
4. Call `POST https://www.salesautonomy.com/api/v1/webhooks/:id/test` to send one instant signed event so your tool captures every column automatically.

### Webhook Security & Routing Headers

Every webhook delivery carries four headers:

- `X-SalesAutonomy-Signature`: `t=<unix_ts>,v1=<hmac_sha256_hex>` where HMAC-SHA256 signs `${t}.${rawBody}` using your `whsec_...` secret
- `X-SalesAutonomy-Event`: `account.created`, `account.updated`, `account.disqualified`, `signal.detected`, or `sync.weekly_digest`
- `X-SalesAutonomy-Event-Id`: Unique event UUID
- `X-SalesAutonomy-Idempotency-Key`: Deterministic dedupe key for safe retries

Agencies can override the header prefix (for example, `X-Webhook-*`) for white-label delivery.

### Tool-Specific Quickstarts

- **Clay (Monitor Webhook + On-Demand Lookup):**
  - **Weekly Push:** Create a blank table, click **Add Source -> Monitor Webhook**, register it in `flat_record` mode, and fire `/test`. Clay builds every column automatically.
  - **On-Demand Lookup:** Add an **HTTP API** column calling `GET https://www.salesautonomy.com/api/v1/accounts/lookup?domain={{Domain}}` with header `x-api-key: sa_live_YOUR_KEY`.
  - **Batch Lookup:** Call `POST https://www.salesautonomy.com/api/v1/accounts/lookup` with `{"domains": ["acme.com", ...]}` (up to 100 domains per call).
  - Copy exact response paths (`account.account_id`, `account.parent_company`, `account.raw_fact`, `account.enrichment_ready.target_buyer_titles`) from [clay_http_lookup_template.json](./clay_http_lookup_template.json).
- **n8n (Import & Go):**
  - Real-time push router with HMAC + 5-minute replay check: [monday_webhook_router.json](./templates/n8n/monday_webhook_router.json).
  - Monday 7:00 AM incremental cursor poller: [cursor_sync_poller.json](./templates/n8n/cursor_sync_poller.json).
- **Zapier, Make, Attio, Pipedrive & Close (3 Minutes):**
  - Follow our zero-code Catch Hook walkthrough in [zapier_make_guide.md](./templates/zapier_make_guide.md).

---

## Surface 2: Native CRM Sync (HubSpot & Salesforce)

We match your existing CRM domains first so zero duplicates form. We write **only** to dedicated account fields and never overwrite rep notes, owners, or stages.

### HubSpot Batch Sync & White-Label Mode (3 Minutes)

You do not need to create custom properties by hand. Our connector builds a dedicated **`Sales Autonomy Account Data`** group automatically.

1. In HubSpot, open **Settings -> Integrations -> Private Apps -> Create a private app**.
2. Name it **`Sales Autonomy`** (or your agency brand name).
3. Under **Scopes -> CRM**, check **3 boxes**:
   - `crm.objects.companies.read` *(reads existing companies first to prevent duplicates)*
   - `crm.objects.companies.write` *(runs batch upserts on dedicated properties and net-new accounts)*
   - `crm.schemas.companies.write` *(creates the dedicated property group once; uncheck right after setup)*
4. Click **Create app** and share the Private App token via your secure vault. We encrypt and store it per workspace.

**Agency White-Label Option:** Running client workspaces as an agency? Set a custom CRM field prefix (for example, `partner_*` instead of `sa_*`) and custom property group label in your workspace config.

### Salesforce OAuth2 Client Credentials + SFDX (5 Minutes)

No expiring personal admin tokens. Connect cleanly using Salesforce's machine-to-machine OAuth2 Client Credentials flow.

1. We send your Salesforce Admin our `sf_metadata/` SFDX bundle containing:
   - `Sales_Autonomy_ID__c` (unique External ID on `Account` for clean upserts)
   - Dedicated `SA_*__c` custom fields (`SA_Location_Count__c`, `SA_Observed_Fact__c`, `SA_Source_URL__c`, plus your custom fit fields)
   - Scoped **`Sales Autonomy Sync Access`** Permission Set
2. Your Admin deploys the bundle in one command:
   ```bash
   sf project deploy start --source-dir sf_metadata
   ```
3. Your Admin assigns **`Sales Autonomy Sync Access`** to a dedicated integration user.
4. Create a Salesforce **External Client App** (or Connected App) with **Enable Client Credentials Flow** checked, run-as set to that integration user, and API scopes enabled.
5. Share your `instance_url`, `client_id`, and `client_secret` via your secure vault.
6. Our sync reads existing `Account` domains via SOQL first, writes only `SA_*__c` fields, and never touches `OwnerId`, `Description`, or rep-owned fields.

---

## Surface 3: Private REST API, OpenAPI 3.1 & Google Sheets

Every workspace includes a private `sa_live_...` API key.

> [!NOTE]
> Auth is header-only: pass `x-api-key: sa_live_YOUR_KEY` or `Authorization: Bearer sa_live_YOUR_KEY`. Query parameter `?api_key=` is disabled.

### REST API Base URL: `https://www.salesautonomy.com/api/v1`

| Endpoint | Purpose |
| :--- | :--- |
| `GET /accounts?vertical=&state=&q=&min_score=&updated_since=&cursor=&limit=250&format=json\|csv` | List or export verified corporate accounts with cursor paging |
| `GET /accounts/lookup?domain={{Domain}}` | Look up one account by `domain`, `ein`, `npi`, `usdot`, or `external_account_id` |
| `POST /accounts/lookup` | Batch lookup up to 100 domains (`{"domains": ["acme.com", ...]}`) |
| `GET /accounts/:id` | Fetch full dossier for one corporate account |
| `GET /sync/changes?since=&after_cursor=&event_type=&limit=100&format=json\|csv` | Pull Monday deltas incrementally using `next_cursor` and `has_more` |
| `GET /runs` | Fetch recent Monday sync runs and 7-day signed CSV/Digest URLs |
| `POST /webhooks` | Register a signed webhook destination (`whsec_...` returned once) |
| `POST /webhooks/:id/test` | Send one instant signed test event to capture schema |
| `GET /openapi.json` | Download the OpenAPI 3.1 spec for Postman, SDKs, or custom apps |

### Google Sheets Sync (2 Minutes)

Keep a live Monday spreadsheet without wiping rep notes.

1. Open Google Sheets and click **Extensions -> Apps Script**.
2. Paste [SalesAutonomySync.gs](./templates/sheets/SalesAutonomySync.gs) and save.
3. Open **Project Settings -> Script Properties** and add `SA_API_KEY` = `sa_live_YOUR_KEY`. Never hardcode your key in the script.
4. Reload your Sheet. Click **Sales Autonomy -> Sync Now** for the initial load.
5. Click **Sales Autonomy -> Install Monday Trigger** to pull incremental changes every Monday at 7:00 AM.

The script upserts rows by `account_id` in Column A and writes only columns A–N. Your reps can add notes, owners, and call outcomes in Column O and right safely.

---

## Surface 4: Private MCP Server (Claude & AI Assistants)

Query your verified corporate database in plain English inside Claude Desktop, Cursor, or any MCP client.

- **MCP Endpoint:** `https://www.salesautonomy.com/api/mcp`
- **Auth Header:** `x-api-key: sa_live_YOUR_KEY`

### Available MCP Tools

1. `list_my_workspace` — View workspace verticals, active counts, and sync schedule.
2. `search_accounts` — Filter accounts by state, vertical, score, or keyword.
3. `get_account_dossier` — Pull full verified facts, custom fit fields, and proof links for one company.
4. `get_weekly_changes` — Review net-new, expanded, or disqualified companies since last Monday.
5. `get_sync_status` — Inspect recent Monday sync runs and destination delivery health.
6. `export_filtered_csv` — Generate a clean CSV export matching your filters.

Example MCP client config:

```json
{
  "mcpServers": {
    "sales-autonomy": {
      "url": "https://www.salesautonomy.com/api/mcp",
      "headers": {
        "x-api-key": "sa_live_YOUR_KEY"
      }
    }
  }
}
```

---

## Client-Side BYOK Email Enrichment (Zero PII on Our Servers)

Every verified account includes `enrichment_ready.domain`, `enrichment_ready.team_page_url`, and `enrichment_ready.target_buyer_titles`.

Plug those fields straight into your own **Apollo**, **Prospeo**, **Findymail**, or **LeadMagic** key inside Clay, n8n, Make, or HubSpot. You keep full ownership of every contact record and spend zero credits on closed or disqualified accounts.

- Multi-tool BYOK guide (Clay, n8n, Make, HubSpot): [byok_email_enrichment_guide.md](./templates/byok_email_enrichment_guide.md)
- Clay + LeadMagic specific waterfall: [CLAY_LEADMAGIC_WATERFALL_BLUEPRINT.md](./CLAY_LEADMAGIC_WATERFALL_BLUEPRINT.md)
