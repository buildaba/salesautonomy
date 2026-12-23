# n8n-nodes-salesautonomy

Official n8n community nodes for Sales Autonomy. Enrich companies, search verified vertical accounts, and trigger workflows on weekly account changes.

> [!IMPORTANT]
> Sales Autonomy returns verified corporate data only. Responses contain zero personal emails, phone numbers, or personal PII. Enrich misses cost 0 credits.

## What You Get

- **Sales Autonomy (Action Node)**
  - **Enrich Company (`POST /api/v1/accounts/enrich`)**: Match one company by `domain`, `company_name`, `npi`, `usdot`, or `ein`. Misses return HTTP 200 and charge 0 credits.
  - **Search Vertical Accounts (`GET /api/v1/accounts`)**: Filter verified accounts by `vertical`, `state`, `query`, `domain`, `min_score`, `limit`, and `offset`.
  - **Pull Weekly Changes (`GET /api/v1/sync/changes`)**: Pull incremental Monday account changes with `after_cursor`, `since`, `event_type`, `state`, and `limit`.
  - **Check Credit Usage (`GET /api/v1/usage`)**: Check your monthly credit limit, remaining credits, and reset date for 0 credits.
- **Sales Autonomy Trigger (Polling Node)**
  - Polls `GET /api/v1/sync/changes` and stores your `lastCursor` in n8n static data.
  - Returns `null` when no new changes exist, so workflows never run empty.
  - Supports manual test runs without advancing your saved cursor.

## Install in n8n

### Option 1: n8n Community Nodes UI

1. Open **Settings > Community Nodes** in your n8n workspace.
2. Click **Install a community node**.
3. Enter `n8n-nodes-salesautonomy` and click **Install**.

### Option 2: Self-Hosted n8n (npm)

```bash
cd ~/.n8n/nodes
npm install n8n-nodes-salesautonomy
```

Restart your n8n instance after installing.

## Connect and Test Credentials

1. Open **Credentials > Add Credential** and pick **Sales Autonomy API**.
2. Paste your API key from [www.salesautonomy.com/dashboard](https://www.salesautonomy.com/dashboard).
3. Keep `https://www.salesautonomy.com` as the **Base URL** unless you point to staging.
4. Click **Test**.

The connection test sends `X-API-Key` to `GET /api/v1/usage`. It checks your key live and charges 0 credits.

> [!TIP]
> Want to test before adding a live key? Enter `sa_demo_preview` to pull live-shaped sandbox records.

## Outbound Pattern: Sales Autonomy -> LeadMagic BYOK -> Instantly or Smartlead

Sales Autonomy gives you verified company facts, clean root domains, and target buyer titles. Pair it with your own email finder key and sequencer.

```text
[Sales Autonomy Trigger]
   └─ New weekly changes (account.created / signal.detected)
        │
        ▼
[IF Node]
   └─ Check payload.domain is not empty
        │
        ▼
[LeadMagic HTTP Request (BYOK)]
   └─ Send company domain + target_buyer_titles with your LeadMagic API key
        │
        ▼
[Instantly or Smartlead Node]
   └─ Push verified buyer email + raw_fact + fit_rule_passed into your campaign
```

### Step-by-Step Setup

1. Add **Sales Autonomy Trigger** and set **Event Type** to `Account Created (account.created)` or `Signal Detected (signal.detected)`.
2. Filter by a two-letter **State** code if your reps own regional territories.
3. Add an **IF** node to skip records where `{{$json.payload.domain}}` is blank.
4. Add an **HTTP Request** node pointing to LeadMagic with your own LeadMagic API key. Pass `{{$json.payload.domain}}` and your buyer title (for example `{{$json.payload.enrichment_ready?.target_buyer_titles?.[0]}}`) to find the right buyer.
5. Add **Instantly** or **Smartlead** to add the verified contact to your sequence. Map `{{$json.payload.raw_fact}}` and `{{$json.payload.fit_rule_passed}}` into custom variables for first-line copy.

### Safe Bulk Loops

Add **Sales Autonomy > Check Credit Usage** before large enrich loops. Branch on `{{$json.credits_remaining}}` so your workflow stops cleanly before hitting your monthly cap.

Turn on **Continue On Fail** in node settings when enriching large batches. Bad rows pass an `error` object instead of halting the whole run.

## Endpoint Reference

| Node & Operation | Endpoint | Credits | Notes |
| --- | --- | --- | --- |
| Enrich Company | `POST /api/v1/accounts/enrich` | 1 on match, 0 on miss | Returns a flat corporate record |
| Search Vertical Accounts | `GET /api/v1/accounts` | 0 | Splits accounts into n8n items by default |
| Pull Weekly Changes | `GET /api/v1/sync/changes` | 0 | Supports `after_cursor` incremental sync |
| Check Credit Usage | `GET /api/v1/usage` | 0 | Also powers credential Test Connection |
| Sales Autonomy Trigger | `GET /api/v1/sync/changes` | 0 | Advances `lastCursor` only on live polls |

## Local Development and n8n Linking

Build, typecheck, and run the mock-server test suite inside this package:

```bash
npm install
npm run typecheck
npm run build
npm test
```

Link this local build into a local n8n instance:

```bash
# 1. Build and register the package globally
npm run build
npm link

# 2. Link it inside your n8n custom extensions folder
mkdir -p ~/.n8n/custom
cd ~/.n8n/custom
npm init -y
npm link n8n-nodes-salesautonomy

# 3. Start n8n with your custom folder enabled
N8N_CUSTOM_EXTENSIONS="$HOME/.n8n/custom" n8n start
```

Open n8n and search for **Sales Autonomy** or **Sales Autonomy Trigger** in the node picker.

## License

MIT
