/**
 * Sales Autonomy — Resilient HTTP & OpenRouter Client
 *
 * Uses native fetch where available and automatically falls back to `curl`
 * on macOS environments with local TLS certificate proxy quirks.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const DEFAULT_RESEARCH_MODEL = process.env.OPENROUTER_MODEL || 'google/gemini-3.8-flash';
export const DEFAULT_SEARCH_MODEL = process.env.OPENROUTER_SEARCH_MODEL || 'perplexity/sonar';

export function getDefaultResearchModel() {
  loadProjectEnv();
  return (process.env.OPENROUTER_MODEL || '').trim() || 'google/gemini-3.8-flash';
}

export function getDefaultSearchModel() {
  loadProjectEnv();
  return (process.env.OPENROUTER_SEARCH_MODEL || '').trim() || 'perplexity/sonar';
}

export function loadProjectEnv() {
  const candidates = [
    path.resolve(process.cwd(), 'storefront/.env.local'),
    path.resolve(process.cwd(), '.env.local'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

export async function curlRequest(
  url,
  { method = 'GET', headers = {}, body = null, timeoutSec = 20, proxyUrl = null } = {},
) {
  const args = [
    '-sS',
    '-L',
    '--max-time',
    String(timeoutSec),
    '-w',
    '\n__HTTP_STATUS__:%{http_code}\n__FINAL_URL__:%{url_effective}',
    '-X',
    method,
  ];

  const effectiveProxy = proxyUrl || null;
  if (effectiveProxy) {
    args.push('-x', effectiveProxy);
  }

  for (const [k, v] of Object.entries(headers)) {
    args.push('-H', `${k}: ${v}`);
  }
  if (body !== null && body !== undefined) {
    args.push('--data-binary', typeof body === 'string' ? body : JSON.stringify(body));
  }
  args.push(url);

  const { stdout } = await execFileAsync('curl', args, { maxBuffer: 16 * 1024 * 1024 });
  const markerIdx = stdout.lastIndexOf('\n__HTTP_STATUS__:');
  if (markerIdx === -1) {
    return { ok: false, status: 0, finalUrl: url, text: stdout };
  }
  const bodyText = stdout.slice(0, markerIdx);
  const meta = stdout.slice(markerIdx + 1).split('\n');
  const status = Number.parseInt((meta[0] || '').replace('__HTTP_STATUS__:', ''), 10) || 0;
  const finalUrl = (meta[1] || '').replace('__FINAL_URL__:', '').trim() || url;
  return {
    ok: status >= 200 && status < 300,
    status,
    finalUrl,
    text: bodyText,
  };
}

export async function httpText(url, opts = {}) {
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    ...(opts.headers || {}),
  };
  return curlRequest(url, { ...opts, headers });
}

export async function httpJson(url, opts = {}) {
  const res = await httpText(url, opts);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}: ${res.text.slice(0, 220)}`);
  }
  return JSON.parse(res.text);
}

export function extractJsonObject(text) {
  if (!text) return null;
  const trimmed = String(text).trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        // continue
      }
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function openRouterChat({
  model = null,
  messages,
  temperature = 0,
  maxTokens = 1600,
  jsonMode = false,
  reasoning = null,
}) {
  loadProjectEnv();
  const resolvedModel = model || getDefaultResearchModel();
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('Missing OPENROUTER_API_KEY in environment or storefront/.env.local');
  }

  const payload = {
    model: resolvedModel,
    temperature,
    max_tokens: maxTokens,
    messages,
  };
  if (jsonMode) {
    payload.response_format = { type: 'json_object' };
  }
  if (reasoning) {
    payload.reasoning = reasoning;
  }

  const res = await curlRequest('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    timeoutSec: 35,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://www.salesautonomy.com',
      'X-Title': 'Sales Autonomy Delivery Engine',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`OpenRouter HTTP ${res.status}: ${res.text.slice(0, 240)}`);
  }

  const parsed = JSON.parse(res.text);
  if (parsed.error) {
    throw new Error(`OpenRouter API error: ${JSON.stringify(parsed.error)}`);
  }
  const content = parsed?.choices?.[0]?.message?.content || '';
  return { content, usage: parsed.usage || null, raw: parsed };
}

export async function dataForSeoPost(endpoint, tasks, { timeoutSec = 25 } = {}) {
  loadProjectEnv();
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) {
    return { configured: false, ok: false, items: [], cost: 0 };
  }

  const basic = Buffer.from(`${login}:${password}`).toString('base64');
  const url = `https://api.dataforseo.com/v3/${endpoint.replace(/^\/+/, '')}`;
  const res = await curlRequest(url, {
    method: 'POST',
    timeoutSec,
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(tasks),
  });

  if (!res.ok) {
    throw new Error(`DataForSEO HTTP ${res.status}: ${res.text.slice(0, 220)}`);
  }

  const parsed = JSON.parse(res.text);
  const task = (parsed.tasks || [])[0] || {};
  const result = (task.result || [])[0] || {};
  return {
    configured: true,
    ok: parsed.status_code === 20000 && task.status_code === 20000,
    cost: Number(parsed.cost || 0),
    items: Array.isArray(result.items) ? result.items : [],
    raw: parsed,
  };
}
