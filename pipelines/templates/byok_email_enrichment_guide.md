# Client-Side BYOK Email Enrichment Guide

Turn verified corporate accounts into contact lists using your own **Apollo**, **Prospeo**, or **Findymail** API key. Every contact lookup runs inside your own workspace.

> [!IMPORTANT]
> Zero personal emails, mobile numbers, or individual names ever touch Sales Autonomy servers. We deliver pure corporate records with `enrichment_ready` hints so your own tools find contacts directly.

---

## What Sales Autonomy Hands Your Workflow

Every account from `/api/v1/accounts/lookup`, `/api/v1/accounts`, or our webhooks includes an `enrichment_ready` block:

```json
{
  "account_id": "sa_f0ffd8c79217",
  "record_status": "active",
  "priority_score": 92,
  "enrichment_ready": {
    "domain": "midwestdental.com",
    "team_page_url": "https://midwestdental.com/about",
    "target_buyer_titles": [
      "Practice Administrator",
      "Director of Operations",
      "Managing Partner"
    ]
  }
}
```

In `flat_record` webhook mode, those same fields arrive at the top level as `domain`, `team_page_url`, and `target_buyer_titles`.

### Always Gate Before Spending Credits

Run contact enrichment **only** when:
1. `record_status` equals `"active"`.
2. `domain` is not empty.
3. Optional: `priority_score >= 70` for high-cost phone lookups.

When Monday sync fires `account.disqualified`, suppress that domain instead of enriching it.

---

## Option 1: Clay Waterfall (Apollo, Prospeo, Findymail)

Use this waterfall with zero Clay data credits.

1. Seed your table via **Monitor Webhook** (`flat_record`) or add an **HTTP API** column calling `GET https://www.salesautonomy.com/api/v1/accounts/lookup?domain={{Domain}}` (see [clay_http_lookup_template.json](../clay_http_lookup_template.json)).
2. Add your own **Apollo**, **Prospeo**, and **Findymail** keys under **Clay Settings -> Connections**.
3. Add **Find People (Apollo BYOK)** using `account.enrichment_ready.domain` and `account.enrichment_ready.target_buyer_titles`.
4. Set **Only run if** on that column:
   ```js
   {{Sales Autonomy Lookup.found}} == true && {{Sales Autonomy Lookup.account.record_status}} == "active" && !!{{Sales Autonomy Lookup.account.enrichment_ready.domain}}
   ```
5. Chain **Prospeo Work Email** as step 1 of your email waterfall using buyer name + `domain`.
6. Chain **Findymail Email Finder** as step 2 with **Only run if** `Prospeo` returned blank.
7. Push verified contacts alongside `raw_fact` and `source_url` into your sequencer or CRM.

> [!TIP]
> Prefer LeadMagic instead of Apollo/Prospeo? Follow [CLAY_LEADMAGIC_WATERFALL_BLUEPRINT.md](../CLAY_LEADMAGIC_WATERFALL_BLUEPRINT.md).

---

## Option 2: n8n Workflow (Apollo / Prospeo / Findymail)

Extend [monday_webhook_router.json](./n8n/monday_webhook_router.json) or [cursor_sync_poller.json](./n8n/cursor_sync_poller.json) in four nodes:

1. **IF Node (Active Gate):** Keep only items where `{{ $json.record_status }}` equals `active` and `{{ $json.domain }}` is not empty.
2. **HTTP Request (People Search via Apollo BYOK):**
   - Method: `POST` to Apollo's People Search endpoint with your own Apollo API key in header `x-api-key`.
   - Body: Pass `q_organization_domains: [$json.domain]` and `person_titles: $json.target_buyer_titles`.
3. **HTTP Request (Email Lookup via Prospeo or Findymail BYOK):**
   - Pass each matched person's name + `{{ $json.domain }}` using your Prospeo or Findymail API key stored in n8n Credentials.
   - Use `team_page_url` as a backup research link when a small business has sparse LinkedIn data.
4. **Push to CRM or Sequencer:** Send verified contacts + `raw_fact` + `source_url` directly from n8n to HubSpot, Salesforce, Smartlead, or Instantly.

Your contact data stays inside your n8n instance and your CRM.

---

## Option 3: Make Scenario

Attach BYOK contact lookup straight to your `flat_record` webhook scenario:

1. Start with **Webhooks -> Custom webhook** configured with `payload_mode: "flat_record"` (see [zapier_make_guide.md](./zapier_make_guide.md)).
2. Add a **Filter** right after the trigger: `record_status` **Equal to** `active` AND `domain` **Exists**.
3. Add **HTTP -> Make a request** calling your own **Apollo** or **Prospeo Domain Search** endpoint with `domain` and `target_buyer_titles`.
4. Add an **Iterator** over matched decision-makers, then call **Findymail** (or **Prospeo Email Finder**) only when an email is missing.
5. Add your CRM or sequencer module to create the contact and attach `raw_fact` and `source_url` as personalization variables.

---

## Option 4: HubSpot Workflow (Operations Hub / Custom Code)

Trigger client-side contact discovery automatically whenever Sales Autonomy syncs a new active Company into HubSpot:

1. Create a **Company-based Workflow** in HubSpot.
2. Set enrollment trigger:
   - `sa_record_status` is equal to `active`
   - AND `domain` is known
   - AND `sa_target_buyer_titles` is known
   - AND **Number of Associated Contacts** is equal to `0`
3. Add a **Custom Code** action (or **Send a webhook** action to your Make/n8n scenario).
4. Inside the Custom Code action, store your own `APOLLO_API_KEY`, `PROSPEO_API_KEY`, or `FINDYMAIL_API_KEY` as a HubSpot workflow secret.
5. Query your provider using `domain` and `sa_target_buyer_titles` (split by comma).
6. Create verified **Contacts** via the HubSpot CRM API and associate them with the Company record.

Sales Autonomy updates only Company fields (`sa_*`). Your HubSpot workflow owns every Contact record end to end.
