# 3-Minute Setup: Zapier, Make, Attio, Pipedrive & Close

Push verified corporate accounts straight into your CRM using standard webhooks. You do not need a custom Zapier app or engineering help.

> [!IMPORTANT]
> Sales Autonomy sends pure corporate account records only. We never store or send personal emails, mobile phones, or individual names.

---

## Step 1: Copy Your Catch Hook URL (30 Seconds)

Pick your automation tool and create one webhook listener:

- **Zapier:** Create a new Zap. Pick **Webhooks by Zapier -> Catch Hook**. Copy the custom webhook URL.
- **Make:** Create a new scenario. Add **Webhooks -> Custom webhook -> Add**. Copy the webhook address.

Leave that browser tab open in listen mode.

---

## Step 2: Register & Send a Test Row (60 Seconds)

Register your webhook URL in `flat_record` mode. Flat JSON maps directly to columns without nested arrays.

```bash
curl -X POST https://www.salesautonomy.com/api/v1/webhooks \
  -H "x-api-key: sa_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "CRM Weekly Sync",
    "destination_type": "webhook",
    "target_url": "PASTE_YOUR_ZAPIER_OR_MAKE_URL",
    "payload_mode": "flat_record",
    "event_types": [
      "account.created",
      "account.updated",
      "account.disqualified",
      "signal.detected"
    ]
  }'
```

Save the returned `id` and `whsec_...` signing secret right away. We show the secret only once.

Now fire one signed test event so Zapier or Make learns every field automatically:

```bash
curl -X POST https://www.salesautonomy.com/api/v1/webhooks/WEBHOOK_ID/test \
  -H "x-api-key: sa_live_YOUR_KEY"
```

Click **Test trigger** in Zapier or **Redetermine data structure** in Make. Every field appears ready to map.

> [!NOTE]
> Pass your API key in header `x-api-key` or `Authorization: Bearer`. Query parameter `?api_key=` is disabled.

---

## Step 3: Map Into Your CRM (90 Seconds)

Always match on `account_id` or `domain` first so duplicates never form. Never overwrite rep notes, deal owners, or pipeline stages.

### Zapier & Make Field Map

| Incoming Flat Field | Use In Your CRM |
| :--- | :--- |
| `account_id` | Stable external ID for upserts |
| `parent_company` | Company / Organization / Lead name |
| `domain` | Corporate website domain (dedupe key) |
| `hq_city`, `hq_state` | Billing or HQ location |
| `location_count` | Custom number field (verified sites) |
| `record_status` | `active`, `acquired`, `closed`, or `out_of_fit` |
| `priority_score` | 0–100 account rank |
| `fit_rule_passed` | Qualification rule passed |
| `raw_fact` | Concrete proof line for rep research |
| `source_url` | Clickable registry or web proof link |
| `team_page_url` | Public leadership page URL |
| `target_buyer_titles` | Target roles for client-side BYOK lookup |

### Attio

1. In Zapier or Make, add **Attio -> Assert Company** (or **HTTP Request** to Attio's Company assert endpoint).
2. Set `domains` as the matching attribute using `domain`.
3. Map `parent_company` to `name` and map `raw_fact`, `source_url`, `location_count`, and `record_status` to custom company attributes.

### Pipedrive

1. Add **Pipedrive -> Find Organization** searching by `domain` (or a custom `Sales Autonomy ID` field mapped to `account_id`).
2. Check **Create Pipedrive Organization if it doesn't exist yet**.
3. Follow with **Update Organization** writing only to your dedicated custom fields so rep notes stay safe.

### Close

1. Add **Close -> Find Lead** searching by `url` (`domain`) or a custom `Sales Autonomy ID` field.
2. Create a new Lead when none matches, or update custom fields when a match exists.
3. Route `account.disqualified` events to update Lead Status to `Disqualified` and pause active workflows.

---

## Step 4: Route Every Event Cleanly

Every webhook delivery includes these four headers:

- `X-SalesAutonomy-Signature`: `t=<unix_ts>,v1=<hmac_sha256_hex>` signing `${t}.${rawBody}` with your `whsec_...` secret
- `X-SalesAutonomy-Event`: Event name (`account.created`, `account.updated`, `account.disqualified`, `signal.detected`, or `sync.weekly_digest`)
- `X-SalesAutonomy-Event-Id`: Unique event UUID
- `X-SalesAutonomy-Idempotency-Key`: Stable dedupe key for safe retries

Agencies on white-label workspaces can override the header prefix (for example, `X-Webhook-*`).

Add a **Paths** (Zapier) or **Router** (Make) step on `X-SalesAutonomy-Event` (or `event_type`):

1. **`account.created` / `account.updated`:** Upsert the corporate account in Attio, Pipedrive, or Close.
2. **`account.disqualified`:** Mark the company inactive in your CRM and suppress its domain from outbound sequences.
3. **`signal.detected`:** Post an instant Slack alert with `parent_company`, `raw_fact`, and `source_url`.
4. **`sync.weekly_digest`:** Send your Monday summary and 7-day CSV download link to `#sales-ops`.

> [!TIP]
> Want automatic cryptographic signature checks without extra Zapier steps? Import our pre-built n8n router at [monday_webhook_router.json](./n8n/monday_webhook_router.json).
