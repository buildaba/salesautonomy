/**
 * Sales Autonomy — Production Ops Alerting Utility (Slack / Webhook + Resend Email)
 *
 * Fires concise, non-PII operational alerts when:
 *   - Source row-count circuit breaker trips (>30% WoW drop)
 *   - Weekly client sync fails QA or delivery
 *   - Delivery attempts land in the dead-letter queue (`dead_lettered`)
 */

import { loadProjectEnv } from './http_client.mjs';

function sanitizeLine(str, maxLen = 300) {
  return String(str || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export async function sendOpsAlert({
  severity = 'error',
  title,
  tenantId = 'system',
  summary = '',
  details = {},
} = {}) {
  loadProjectEnv();
  const cleanTitle = sanitizeLine(title || 'Sales Autonomy Pipeline Alert', 140);
  const cleanSummary = sanitizeLine(summary, 500);
  const results = { slack: 'skipped', email: 'skipped' };

  const webhookUrl = (process.env.OPS_ALERT_WEBHOOK_URL || process.env.FOUNDER_WEBHOOK_URL || '').trim();
  if (webhookUrl && webhookUrl.startsWith('https://')) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(6000),
        body: JSON.stringify({
          text: `[${severity.toUpperCase()}] [${tenantId}] ${cleanTitle}\n${cleanSummary}`,
          severity,
          tenant_id: tenantId,
          details,
          timestamp: new Date().toISOString(),
        }),
      });
      results.slack = res.ok ? 'sent' : `http_${res.status}`;
    } catch (err) {
      results.slack = `err:${err.message.slice(0, 80)}`;
    }
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const toEmail = (process.env.OPS_ALERT_EMAIL || process.env.FOUNDER_ALERT_EMAIL || '').trim();
  if (resendKey && !resendKey.startsWith('re_mock') && toEmail) {
    const fromEmail =
      (process.env.RESEND_FROM_EMAIL || '').trim() || 'Sales Autonomy Ops <alerts@salesautonomy.com>';
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(6000),
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject: `[Sales Autonomy ${severity.toUpperCase()}] ${cleanTitle} (${tenantId})`,
          text: [
            `Severity: ${severity.toUpperCase()}`,
            `Tenant: ${tenantId}`,
            `Summary: ${cleanSummary}`,
            '',
            'Details:',
            JSON.stringify(details, null, 2),
          ].join('\n'),
        }),
      });
      results.email = res.ok ? 'sent' : `http_${res.status}`;
    } catch (err) {
      results.email = `err:${err.message.slice(0, 80)}`;
    }
  }

  return results;
}
