# Sales Autonomy — Hybrid Funnel Strategy SOP (Perspective vs. Owned Next.js)

> **Core Principle:** Sales Autonomy is a productized paid-acquisition agency, not a reseller locked into one SaaS builder. Pick the front-end track that maximizes speed and client ownership, while keeping **100% of clients** on our shared Supabase Closed-Won Attribution Warehouse and Resend 72-hour show-up backend.

---

## Decision Matrix

| Criterion | **Track P — Client-Owned Perspective Funnel** | **Track N — Owned Next.js Funnel (Cloned `scottleese.com` Architecture)** |
|---|---|---|
| **Primary Fit** | `$7,500–$10,000` Core Setup Sprints where the client already has a solid main website and wants rapid mobile quiz/VSL iteration + weekly MCP A/B testing. | Clients wanting a custom editorial website, `/links` bio hub, First-Party Traffic Radar, Social Tracker, or zero third-party SaaS lock-in (`$10k–$25k+` builds). |
| **Hard Disqualifiers for Perspective (Force Track N)** | **Do NOT use Track P if ANY apply:**<br>1. Regulated US lead-gen needing **TCPA / TrustedForm** hidden fields (Perspective strips them).<br>2. Lead volume exceeds `500–1,000/mo` (avoids `€0.25/lead` overages).<br>3. Enterprise security team requires 100% white-label with zero Perspective preview URLs/T&Cs or strict nonce CSP. | Mandatory whenever TCPA/TrustedForm, high lead volume, strict security/CSP review, or full custom site ownership is required. |
| **Account & Affiliate Economics** | Client opens their **own** Perspective `Grow (€147/mo)` account through our **30% lifetime affiliate link** (`28-day` trial for client; passive `~$55–$110/mo` recurring affiliate revenue for us even if they pause). | Deployed inside client's own Cloudflare/Railway + Supabase + GitHub accounts from Day 1. Zero per-lead SaaS overages. |
| **Distribution Bonus** | Eligible for Perspective Agency Partner & Ambassador ad-boost co-marketing when sharing real anonymized wins on LinkedIn. | 100% SalesAutonomy-owned case study proof (e.g., `scottleese.com`). |
| **Hybrid Bridge Option** | Author bespoke HTML sections in Antigravity and push into Perspective's HTML-wrapper MCP tool only when the client wants Perspective's visual UI + built-in A/B split router on top of custom layout. | Full React/Next.js + strict `proxy.ts` nonce CSP control. |

---

## Mandatory Shared Backend (Applies to BOTH Track P and Track N)

Perspective's native Metrics tab inflates traffic `~3x` with ad crawlers, and its built-in CRM lacks purchase-exit rules and reliable SMS/show-up automation. Therefore, **every client on either track** gets:

1. **Split-Pixel CAPI Discipline:** Conversion pixels (`Lead` / `Schedule`) fire strictly on verified Qualified Booking/Thank-You views—verified before launch by `agency-os/scripts/qa_mobile_pixel_check.mjs`.
2. **Hidden Meta Attribution Params:** Every ad passes `campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}` into Supabase `public.funnel_attribution_events`.
3. **72-Hour Show-Up Protocol:** Cal.com event capped to `3 rolling days` (`2-hour` min notice) + 5-minute plain-text `"Reply Yes"` Resend email + T-24h / T-2h proof notes.
4. **Closed-Won MER Reporting:** Morning guardrails (`morning_ad_guardrail.mjs`) and Friday client reports read from Supabase `v_client_ad_mer_daily`, never vanity CPL.
