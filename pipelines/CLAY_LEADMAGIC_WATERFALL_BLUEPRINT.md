# Clay + LeadMagic BYOK Waterfall Blueprint

Wire Sales Autonomy corporate account data into LeadMagic inside Clay. You pay zero Clay data credits and spend contact credits only on active, verified buyers.

> [!IMPORTANT]
> Sales Autonomy delivers pure corporate account data only. We never store or send personal emails, mobile phones, or individual names. LeadMagic handles contact lookup after an account passes your fit rules.

---

## How the 4-Step Waterfall Works

1. **Sales Autonomy** feeds verified parent companies, clean domains, proof URLs, and buyer titles.
2. **Clay Conditional Filter** blocks closed, acquired, or unmatched companies before contact lookup runs.
3. **LeadMagic BYOK** finds decision-makers, verified work emails, and mobile numbers using your own key.
4. **Sequencer or CRM** receives clean contacts paired with a verified fact and clickable proof link.

---

## Step 1: Seed or Enrich Corporate Accounts (Sales Autonomy)

Pick the path that fits your Clay workflow.

### Path A — Weekly Clay Monitor Webhook (Net-New Accounts)

Use this path when Sales Autonomy supplies your target account list.

1. Open a blank Clay table.
2. Click **Add Source -> Monitor Webhook** and copy the Webhook URL.
3. Share the URL and optional HMAC secret with Sales Autonomy.
4. On Day 14, we push your full verified account set.
5. Every Monday after that, we push only new and changed accounts.

Every webhook row arrives as flat JSON with an `X-Idempotency-Key` header. Clay creates your columns automatically on the first row and avoids duplicate sends.

### Path B — Clay HTTP API Enrich (Existing Account Table)

Use this path when you already have a Clay table of domains or company names.

1. Click **Add Column -> Add Enrichment -> HTTP API**.
2. Set Method to `POST`.
3. Set Endpoint to `https://www.salesautonomy.com/api/v1/accounts/enrich`.
4. Add these two headers:
   - `Content-Type: application/json`
   - `X-API-Key: {{SALES_AUTONOMY_API_KEY}}`
5. Paste this JSON body:

```json
{
  "domain": "{{Domain}}",
  "company_name": "{{Company Name}}"
}
```

You can also pass optional `npi`, `usdot`, or `ein` fields for exact registry matching.

> [!TIP]
> Both hits and misses return `200 OK`. A miss returns `matched: false` and charges `0` credits. Your Clay table stays free of red HTTP error cells.

Click **Save & Run** on 5 test rows, then pin these flat response fields as columns:

| Column to Pin | JSON Field | What It Gives You |
| :--- | :--- | :--- |
| Matched | `matched` | `true` on match, `false` on miss |
| Account Status | `record_status` | `active`, `acquired`, `closed`, or `out_of_fit` |
| Parent Company | `parent_company` | Rolled-up parent brand name |
| Clean Domain | `domain` | Verified live corporate domain |
| Verified Sites | `location_count` | Confirmed physical site count |
| Buyer Titles | `target_buyer_titles` | Exact roles to pass to LeadMagic |
| Leadership Page | `team_page_url` | Public team or leadership URL |
| Verified Fact | `raw_fact` | Concrete proof line for outreach |
| Qualification | `fit_rule_passed` | Fit rule this account passed |
| Proof Link | `source_url` | Clickable registry or web proof |
| Priority Score | `priority_score` | 0–100 account rank |

Copy the ready-made column config from [clay_http_lookup_template.json](./clay_http_lookup_template.json).

---

## Step 2: Block Bad Spend With a Conditional Filter

Never run contact enrichment on every row. Add a Clay **Only run if** rule to every LeadMagic column below.

**For HTTP API tables (Path B):**

```js
{{Sales Autonomy Enrich.matched}} == true && {{Sales Autonomy Enrich.record_status}} == "active" && !!{{Sales Autonomy Enrich.domain}}
```

**For Weekly Webhook tables (Path A):**

```js
{{record_status}} == "active" && !!{{domain}}
```

**Optional high-priority gate (for mobile dials):**

```js
{{Sales Autonomy Enrich.matched}} == true && {{Sales Autonomy Enrich.record_status}} == "active" && {{Sales Autonomy Enrich.priority_score}} >= 70
```

This rule protects your budget. Closed, acquired, and out-of-fit accounts stop right here at zero LeadMagic cost.

---

## Step 3: Run LeadMagic BYOK (0 Clay Data Credits)

Connect your own LeadMagic API key in Clay under **Settings -> Connections -> LeadMagic**. Running your own key uses `0` Clay data credits.

Wire three LeadMagic columns in order:

1. **LeadMagic Role Finder:**
   - **Only run if:** Step 2 rule passes.
   - **Inputs:** `domain` + `target_buyer_titles` (use `team_page_url` as a backup check).
   - **Output:** Active buyer full name, job title, and LinkedIn URL.
2. **LeadMagic Work Email Finder (1 LeadMagic credit):**
   - **Only run if:** Step 2 rule passes AND Role Finder returned a buyer name.
   - **Inputs:** Buyer full name + `domain`.
   - **Output:** Verified work email ready for outbound.
3. **LeadMagic Mobile Finder (5 LeadMagic credits — Optional):**
   - **Only run if:** Step 2 rule passes AND `priority_score >= 80` (or `location_count >= 5`).
   - **Inputs:** Buyer LinkedIn URL or name + `domain`.
   - **Output:** Direct mobile number for high-value cold calls.

### Cost Per Verified Buyer Snapshot

| Step | Provider | Cost on Match | Cost on Miss | Clay Data Credits |
| :--- | :--- | :--- | :--- | :--- |
| Account Enrich | Sales Autonomy | 1 SA credit | 0 SA credits | 0 |
| Role + Work Email | LeadMagic BYOK | 1 LM credit | 0 LM credits | 0 |
| Direct Mobile (Optional) | LeadMagic BYOK | 5 LM credits | 0 LM credits | 0 |

---

## Step 4: Push Verified Contacts to Your Sequencer or CRM

Add a final push column for **Instantly**, **Smartlead**, **HubSpot**, or **Salesforce**.

Set its **Only run if** rule so only verified contacts ship:

```js
!!{{LeadMagic Work Email.email}}
```

Map these Sales Autonomy fields alongside the LeadMagic contact:

| Destination Variable | Source Field | Why Reps Need It |
| :--- | :--- | :--- |
| `{{sa_parent_company}}` | `parent_company` | Clean brand name without LLC junk |
| `{{sa_location_count}}` | `location_count` | Proves real operating scale |
| `{{sa_fact}}` | `raw_fact` | Verified first-line email opener |
| `{{sa_proof_url}}` | `source_url` | One-click call prep before dialing |
| `{{sa_fit_rule}}` | `fit_rule_passed` | Routes leads into the right campaign |

### Sample Cold Email Opener

> Subject: 14 clinics across IN and OH
>
> Saw {{sa_parent_company}} now runs {{sa_location_count}} active clinics ({{sa_fact}}).
>
> Most ops leaders hit scheduling bottlenecks right after clinic ten. Worth a quick look this week?

---

## API Utilities & Pre-Flight Checklist

Check your setup before running a large table:

- **Check remaining credits:** `GET https://www.salesautonomy.com/api/v1/usage` with header `X-API-Key`.
- **Batch script lookups:** `POST https://www.salesautonomy.com/api/v1/accounts/batch` (up to 100 accounts per call).
- **Import OpenAPI 3.1 spec:** `GET https://www.salesautonomy.com/openapi.json` for Postman, n8n, or code generation.
- **Test 5 rows first:** Confirm `matched`, `record_status`, and `domain` populate cleanly.
- **Verify the conditional gate:** Confirm an unmatched row skips every LeadMagic column.
