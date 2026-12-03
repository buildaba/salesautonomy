# sales autonomy — 5-Minute Client Setup Guide

No new dashboards to learn and no manual field mapping required. Pick where you want your account data to land below.

---

## Option 1: Clay (2 Minutes)

### Path A — Automatic Weekly Push (Recommended)
1. Open Clay and create a blank table.
2. Click **Add Source → Monitor Webhook** and copy the Webhook URL (plus optional secret token).
3. Send us that Webhook URL.
4. **Zero mapping needed:** Our first push sends clean, flat JSON fields (`parent_company`, `domain`, `location_count`, `target_buyer_titles`, `raw_fact`, `source_url`, and your custom columns). Clay builds every column automatically.
5. **Credit-safe updates:** On Day 14 we send your verified accounts. Every Monday after that, we push **only new and changed accounts** so you stay far below Clay's 50,000-row webhook cap.

### Path B — Pull On Demand Into Any Existing Table
1. Add an **HTTP API** column to any Clay table that has a `Domain` column.
2. Set Method to `GET` and URL to:
   `https://www.salesautonomy.com/api/v1/accounts?q={{Domain}}&limit=1`
3. Add header `x-api-key: YOUR_CLIENT_API_KEY`.
4. Run 5 test rows and click any field inside `accounts[0]` to pin it as a column (see `clay_http_lookup_template.json` for exact field paths).

---

## Option 2: HubSpot (3 Minutes)

**You do not need to create custom fields by hand.** Our connector creates a clean, dedicated **`Sales Autonomy Account Data`** section automatically and never overwrites your reps' notes or owners.

1. In HubSpot, go to **Settings → Integrations → Private Apps → Create a private app**.
2. Name it **`sales autonomy`**.
3. Under **Scopes → CRM**, check **3 boxes**:
   - `crm.objects.companies.read` *(lets us check existing companies first so we create zero duplicates)*
   - `crm.objects.companies.write` *(lets us update our dedicated fields and add net-new accounts)*
   - `crm.schemas.companies.write` *(lets us auto-create the `Sales Autonomy Account Data` property group once—you can uncheck this right after setup)*
4. Click **Create app**, copy the Access Token, and share it securely via 1Password or your preferred vault.

**Our CRM Safety Guarantee:**
- We match against your existing HubSpot domains first and tag `already_in_crm` vs. `net_new`.
- We write **only** to our dedicated `sa_*` fields (plus blank `city`, `state`, or `website` fields).
- We **never** touch rep notes, deal owners, or lifecycle stage.

---

## Option 3: Salesforce (5 Minutes)

1. We send your Salesforce Admin our ready-to-deploy `sf_metadata/` bundle containing:
   - `Sales_Autonomy_ID__c` (unique External ID on `Account` for duplicate-free syncs)
   - Dedicated `SA_*__c` custom fields (`SA_Location_Count__c`, `SA_Observed_Fact__c`, `SA_Source_URL__c`, plus your custom fields)
   - A clean **`Sales Autonomy Sync Access`** Permission Set.
2. Your Admin deploys the bundle (`sf project deploy start --source-dir sf_metadata`) and assigns the Permission Set to a scoped integration user.
3. Share your instance URL and scoped access token securely.
4. We read existing `Account` domains via SOQL first so zero duplicates are created, and write **only** to `SA_*__c` fields—never touching `OwnerId`, `Description`, or rep-owned fields.

---

## Option 4: Private API & AI Assistants (1 Minute)

Every build includes a private `sa_live_...` API key:
- **REST API (JSON or CSV):** `GET https://www.salesautonomy.com/api/v1/accounts` with header `x-api-key: YOUR_CLIENT_API_KEY` (add `&format=csv` for spreadsheet download).
- **Claude & ChatGPT (MCP):** Connect `https://www.salesautonomy.com/api/mcp` with header `x-api-key: YOUR_CLIENT_API_KEY` to query your database in plain English.
