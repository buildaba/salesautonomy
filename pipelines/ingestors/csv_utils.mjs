/**
 * Shared CLI & RFC-4180 CSV helpers for Sales Autonomy vertical ingestors.
 */

import fs from 'node:fs';
import path from 'node:path';

export function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      const key = token.slice(2, eqIdx);
      const value = token.slice(eqIdx + 1);
      if (key) args[key] = value;
      continue;
    }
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

export function escapeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const s = /^[\s\t\r]*[=+\-@]|^[\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function writeCanonicalCsv(outPath, headers, rows) {
  const absOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h] ?? '')).join(','));
  }
  fs.writeFileSync(absOut, `${lines.join('\n')}\n`, 'utf8');
  return absOut;
}

const ACRONYMS = new Set([
  'LLC', 'LLP', 'LP', 'PC', 'PA', 'PLLC', 'INC', 'CORP', 'DBA',
  'ABA', 'PT', 'OT', 'MD', 'DO', 'NPI', 'USA', 'US', 'ASC', 'FQHC',
  'SNF', 'RN', 'BCBA', 'DPT', 'II', 'III', 'HVAC', 'IT', 'HR',
]);

export function titleCase(raw) {
  if (!raw) return '';
  return String(raw)
    .trim()
    .replace(/\bP\.A\.?\b/gi, 'PA')
    .replace(/\bP\.C\.?\b/gi, 'PC')
    .replace(/\bL\.L\.C\.?\b/gi, 'LLC')
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => {
      if (word === '&' || word === '/' || word === '-') return word;
      const stripped = word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
      if (!stripped) return word;
      const upper = stripped.toUpperCase();
      const idx = word.indexOf(stripped);
      const prefix = word.slice(0, idx);
      const suffix = word.slice(idx + stripped.length);
      if (upper === 'INC') return `${prefix}Inc.${suffix.replace(/^\./, '')}`;
      if (upper === 'CORP') return `${prefix}Corp.${suffix.replace(/^\./, '')}`;
      if (ACRONYMS.has(upper)) return `${prefix}${upper}${suffix}`;
      const lowerWords = new Set(['of', 'and', 'the', 'for', 'in', 'at', 'to', 'by']);
      if (lowerWords.has(stripped.toLowerCase())) return `${prefix}${stripped.toLowerCase()}${suffix}`;
      return `${prefix}${stripped.charAt(0).toUpperCase()}${stripped.slice(1).toLowerCase()}${suffix}`;
    })
    .join(' ')
    .replace(/^[a-z]/, (c) => c.toUpperCase());
}

export const FREE_WEBMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'ymail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'msn.com',
  'aol.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'comcast.net',
  'verizon.net',
  'att.net',
  'sbcglobal.net',
  'bellsouth.net',
  'cox.net',
  'charter.net',
  'earthlink.net',
  'protonmail.com',
  'proton.me',
  'mail.com',
  'gmx.com',
  'zoho.com',
]);

export function extractCorporateDomainFromEmail(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) return '';
  const dom = email.trim().toLowerCase().split('@')[1]?.replace(/^www\./, '') || '';
  if (!dom || !dom.includes('.') || FREE_WEBMAIL_DOMAINS.has(dom)) return '';
  return dom;
}
