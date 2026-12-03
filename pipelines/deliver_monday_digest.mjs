#!/usr/bin/env node
/**
 * Sales Autonomy — Monday Account Change Log Email Digest (Resend)
 *
 * Sends a plain-English Monday Change Log email with stat cards, top verified
 * account changes, clickable source proof links, and optional signed CSV links.
 * Strictly corporate entity intelligence — zero personal PII in payloads.
 *
 * Usage:
 *   RESEND_API_KEY=re_... node pipelines/deliver_monday_digest.mjs \
 *     --to ops@client.com,vp@client.com \
 *     --summary ./out/run_01/monday_summary.md \
 *     --deltas ./out/run_01/weekly_deltas.json \
 *     [--csv-url "https://..."] \
 *     [--deltas-csv-url "https://..."] \
 *     [--brand-name "Sales Autonomy"] \
 *     [--from "Sales Autonomy <sync@salesautonomy.com>"] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { loadProjectEnv } from './lib/http_client.mjs';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpsUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

function parseRecipients(rawTo) {
  return String(rawTo || '')
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
}

function summarizeDeltas(deltas) {
  const stats = {
    total: deltas.length,
    new_account: 0,
    expansion: 0,
    ownership_shift: 0,
    updated: 0,
    closed: 0,
    other: 0,
  };
  for (const d of deltas) {
    const t = String(d.change_type || 'updated').toLowerCase();
    if (Object.prototype.hasOwnProperty.call(stats, t)) {
      stats[t] += 1;
    } else {
      stats.other += 1;
    }
  }
  return stats;
}

function labelForChangeType(type) {
  switch (String(type || '').toLowerCase()) {
    case 'new_account':
      return 'New Fit';
    case 'expansion':
      return 'Expanded';
    case 'ownership_shift':
      return 'Ownership Shift';
    case 'closed':
      return 'Removed';
    case 'permit':
      return 'New Permit';
    case 'tech_change':
      return 'Tech Change';
    default:
      return 'Updated';
  }
}

function badgeColors(type) {
  switch (String(type || '').toLowerCase()) {
    case 'new_account':
      return { bg: '#ecfdf5', text: '#065f46' };
    case 'expansion':
      return { bg: '#eff6ff', text: '#1d4ed8' };
    case 'ownership_shift':
      return { bg: '#fffbeb', text: '#92400e' };
    case 'closed':
      return { bg: '#fef2f2', text: '#991b1b' };
    default:
      return { bg: '#f3f4f6', text: '#374151' };
  }
}

function extractVerticalFromSummary(summaryMd) {
  const match = String(summaryMd || '').match(/^#\s+Monday Account Change Log\s+[—-]\s+(.+)$/m);
  return match ? match[1].trim() : null;
}

function buildDigestContent({
  brandName,
  vertical,
  dateIso,
  deltas,
  summaryMarkdown,
  csvUrl,
  deltasCsvUrl,
}) {
  const stats = summarizeDeltas(deltas);
  const verticalSuffix = vertical ? ` (${vertical})` : '';
  const subject =
    stats.total > 0
      ? `${brandName} Monday Change Log: ${stats.total} account update${stats.total === 1 ? '' : 's'}${verticalSuffix} — ${dateIso}`
      : `${brandName} Monday Change Log: No changes this week${verticalSuffix} — ${dateIso}`;

  const safeCsvUrl = safeHttpsUrl(csvUrl);
  const safeDeltasCsvUrl = safeHttpsUrl(deltasCsvUrl);

  // Plain-text version
  const textLines = [
    `${brandName} — Monday Change Log${verticalSuffix}`,
    `Date: ${dateIso}`,
    '',
    'Here is what changed in your target account list this week.',
    '',
    `Total changes: ${stats.total}`,
    `- New accounts: ${stats.new_account}`,
    `- Expansions: ${stats.expansion}`,
    `- Ownership shifts: ${stats.ownership_shift}`,
    `- Updated attributes: ${stats.updated}`,
    `- Removed / closed: ${stats.closed}`,
    '',
  ];

  if (safeCsvUrl) textLines.push(`Download full account list (CSV): ${safeCsvUrl}`);
  if (safeDeltasCsvUrl) textLines.push(`Download weekly changes (CSV): ${safeDeltasCsvUrl}`);
  if (safeCsvUrl || safeDeltasCsvUrl) textLines.push('');

  if (deltas.length === 0) {
    textLines.push('Nothing changed since last week. Every active account stayed in fit.');
  } else {
    textLines.push('Top Changes This Week:');
    for (const d of deltas.slice(0, 25)) {
      const domainStr = d.domain ? ` (${d.domain})` : '';
      const srcStr = d.source_url ? ` | Source: ${d.source_url}` : '';
      textLines.push(
        `- [${labelForChangeType(d.change_type)}] ${d.parent_company}${domainStr}: ${d.raw_fact}${srcStr}`,
      );
    }
    if (deltas.length > 25) {
      textLines.push(`... plus ${deltas.length - 25} more changes in the weekly CSV.`);
    }
  }

  if (summaryMarkdown && deltas.length === 0) {
    textLines.push('', 'Summary Notes:', summaryMarkdown.slice(0, 1200));
  }

  textLines.push('', 'Pure corporate account records only. No personal emails or phone numbers included.');
  const text = `${textLines.join('\n')}\n`;

  // HTML version
  const statCards = [
    { label: 'New Fit', value: stats.new_account },
    { label: 'Expanded', value: stats.expansion },
    { label: 'Ownership', value: stats.ownership_shift },
    { label: 'Updated', value: stats.updated },
    { label: 'Removed', value: stats.closed },
  ]
    .map(
      (c) => `
      <td style="padding:12px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;text-align:center;width:20%;">
        <div style="font-size:20px;font-weight:700;color:#0f172a;line-height:1.2;">${c.value}</div>
        <div style="font-size:11px;color:#475569;margin-top:4px;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(c.label)}</div>
      </td>`,
    )
    .join('');

  const downloadButtons = [];
  if (safeCsvUrl) {
    downloadButtons.push(
      `<a href="${escapeHtml(safeCsvUrl)}" style="display:inline-block;padding:10px 16px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:6px;font-size:13px;font-weight:600;margin-right:8px;margin-bottom:8px;">Download Full Account List (CSV)</a>`,
    );
  }
  if (safeDeltasCsvUrl) {
    downloadButtons.push(
      `<a href="${escapeHtml(safeDeltasCsvUrl)}" style="display:inline-block;padding:10px 16px;background:#ffffff;color:#0f172a;text-decoration:none;border-radius:6px;border:1px solid #cbd5e1;font-size:13px;font-weight:600;margin-bottom:8px;">Download Weekly Changes (CSV)</a>`,
    );
  }

  const rowsHtml =
    deltas.length === 0
      ? `<p style="margin:16px 0;color:#475569;font-size:14px;">Nothing changed since last week. Every active account stayed in fit.</p>`
      : `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:16px;font-size:13px;">
        <thead>
          <tr style="border-bottom:2px solid #e2e8f0;text-align:left;color:#475569;">
            <th style="padding:8px 6px;">Account</th>
            <th style="padding:8px 6px;">Change</th>
            <th style="padding:8px 6px;">Verified Fact</th>
            <th style="padding:8px 6px;">Proof</th>
          </tr>
        </thead>
        <tbody>
          ${deltas
            .slice(0, 25)
            .map((d) => {
              const badge = badgeColors(d.change_type);
              const dom = d.domain ? `<div style="font-size:12px;color:#64748b;">${escapeHtml(d.domain)}</div>` : '';
              const safeSrc = safeHttpsUrl(d.source_url);
              const proofCell = safeSrc
                ? `<a href="${escapeHtml(safeSrc)}" style="color:#2563eb;text-decoration:none;">Source</a>`
                : '<span style="color:#94a3b8;">Registry</span>';
              return `
              <tr style="border-bottom:1px solid #f1f5f9;vertical-align:top;">
                <td style="padding:10px 6px;font-weight:600;color:#0f172a;">${escapeHtml(d.parent_company)}${dom}</td>
                <td style="padding:10px 6px;white-space:nowrap;">
                  <span style="display:inline-block;padding:3px 8px;border-radius:999px;background:${badge.bg};color:${badge.text};font-size:11px;font-weight:600;">
                    ${escapeHtml(labelForChangeType(d.change_type))}
                  </span>
                </td>
                <td style="padding:10px 6px;color:#334155;line-height:1.45;">${escapeHtml(String(d.raw_fact || '').slice(0, 220))}</td>
                <td style="padding:10px 6px;white-space:nowrap;">${proofCell}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>
      ${
        deltas.length > 25
          ? `<p style="margin-top:12px;font-size:12px;color:#64748b;">Showing the first 25 of ${deltas.length} updates. Open the weekly CSV to view all rows.</p>`
          : ''
      }`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
        <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#94a3b8;">${escapeHtml(brandName)}</div>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;line-height:1.3;">Monday Account Change Log${escapeHtml(verticalSuffix)}</h1>
        <div style="margin-top:4px;font-size:13px;color:#cbd5e1;">Run date: ${escapeHtml(dateIso)}</div>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.5;">Here is what changed in your target account list this week.</p>
        <table role="presentation" width="100%" cellspacing="6" cellpadding="0" style="border-collapse:separate;margin:0 -6px 18px;">
          <tr>${statCards}</tr>
        </table>
        ${downloadButtons.length > 0 ? `<div style="margin:16px 0 8px;">${downloadButtons.join('')}</div>` : ''}
        <h2 style="margin:20px 0 6px;font-size:15px;font-weight:700;color:#0f172a;">Verified Changes</h2>
        ${rowsHtml}
      </div>
      <div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        Pure corporate account records only. No personal emails or phone numbers included.
      </div>
    </div>
  </body>
</html>`;

  return { subject, stats, text, html };
}

async function sendViaResend({ apiKey, from, to, subject, html, text }) {
  const res = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to, subject, html, text }),
    signal: AbortSignal.timeout(20_000),
  });

  const bodyText = await res.text();
  if (!res.ok) {
    throw new Error(`Resend API error (${res.status}): ${bodyText.slice(0, 260)}`);
  }
  return bodyText ? JSON.parse(bodyText) : { ok: true };
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']);

  if (!args.to && !dryRun) {
    console.error(
      'Usage: node pipelines/deliver_monday_digest.mjs --to <email1,email2> [--summary <monday_summary.md>] [--deltas <weekly_deltas.json>] [--csv-url <url>] [--deltas-csv-url <url>] [--brand-name "Sales Autonomy"] [--from "Sales Autonomy <sync@salesautonomy.com>"] [--dry-run]',
    );
    process.exit(1);
  }

  const recipients = parseRecipients(args.to || '');
  if (recipients.length === 0 && !dryRun) {
    throw new Error('No valid recipient email addresses found in --to.');
  }

  const brandName = String(args['brand-name'] || 'Sales Autonomy').trim();
  const defaultFrom =
    process.env.DIGEST_FROM_EMAIL ||
    process.env.RESEND_FROM_EMAIL ||
    `${brandName} <sync@salesautonomy.com>`;
  const from = String(args.from || defaultFrom).trim();

  let summaryMarkdown = '';
  if (args.summary && fs.existsSync(path.resolve(args.summary))) {
    summaryMarkdown = fs.readFileSync(path.resolve(args.summary), 'utf8');
  }

  let deltas = [];
  if (args.deltas && fs.existsSync(path.resolve(args.deltas))) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(args.deltas), 'utf8'));
    deltas = Array.isArray(raw) ? raw : raw.changes || [];
  }

  const vertical = String(args.vertical || extractVerticalFromSummary(summaryMarkdown) || '').trim();
  const dateIso = deltas[0]?.detected_on || new Date().toISOString().slice(0, 10);

  const rendered = buildDigestContent({
    brandName,
    vertical,
    dateIso,
    deltas,
    summaryMarkdown,
    csvUrl: args['csv-url'] || null,
    deltasCsvUrl: args['deltas-csv-url'] || null,
  });

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          mode: 'dry_run',
          brand_name: brandName,
          from,
          to: recipients,
          subject: rendered.subject,
          stats: rendered.stats,
          has_csv_url: Boolean(safeHttpsUrl(args['csv-url'])),
          has_deltas_csv_url: Boolean(safeHttpsUrl(args['deltas-csv-url'])),
          html_bytes: Buffer.byteLength(rendered.html, 'utf8'),
          text_preview: rendered.text.slice(0, 800),
        },
        null,
        2,
      ),
    );
    return;
  }

  const apiKey = process.env.RESEND_API_KEY || '';
  if (!apiKey) {
    throw new Error('Missing RESEND_API_KEY in environment.');
  }

  const sendRes = await sendViaResend({
    apiKey,
    from,
    to: recipients,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        provider: 'resend',
        email_id: sendRes.id || null,
        from,
        to: recipients,
        subject: rendered.subject,
        stats: rendered.stats,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Monday digest delivery failed:', err.message);
  process.exit(1);
});
