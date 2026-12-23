# Pooled Vertical Learning Log — B2B Advisors & Fractional Execs (`b2b-advisors`)

> **Rule:** Read this file before writing new ad hooks or designing Monday A/B funnel tests for any `b2b-advisors` client. Log every decided test (`ship_variant` and `keep_control` losers alike) so nothing is learned twice. Never copy one client's private metrics onto another client's page.

---

## Validated Baseline Principles (Starting Priors)

| ID | Area | Finding / Pattern | Evidence Basis | Status |
|---|---|---|---|---|
| `ADV-00` | Qualification | Replace `"What is your budget?"` with behavioral urgency + current leak proxy (`Referrals only` / `Homepage ads` / `Low show rate`). | Prevents answer cheating; raises opt-in completion. | Active Prior |
| `ADV-01` | Tracking | Split-pixel CAPI: fire `Lead` / `Schedule` strictly on verified qualified booking view (`>=$25k/mo` + active timeline); salvage early-stage leads on a zero-pixel resource route. | Prevents Meta algorithm pollution on cold traffic. | Mandatory Default |
| `ADV-02` | Show-Up Rate | Cap Cal.com booking window to `3 rolling days` (72 hours) + trigger a 5-minute plain-text `"Reply Yes"` email. | Lifts show rates from ~50% baseline toward 75–90%. | Mandatory Default |
| `ADV-03` | Creative | Validate buyer promises with `$0` Apple Notes and white-on-charcoal blunt ICP callout statics in ABO (`Advantage+` OFF) before filming founder video. Zero AI avatars. | Isolates winning promise cleanly; prevents AI-avatar trust drop. | Mandatory Default |

---

## Live Experiment Log (Chronological — Append New Decisions Below)

_No completed 14-day tests yet. Run `python3 agency-os/scripts/ab_decision.py` every Monday and append decided rows below._
