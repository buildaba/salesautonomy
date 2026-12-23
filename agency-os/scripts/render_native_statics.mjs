#!/usr/bin/env node
/**
 * Sales Autonomy Agency OS — Moat 3: $0-Credit HTML-to-PNG Native Static Generator
 *
 * Generates high-converting native statics in 1080x1350 (4:5 Feed) and 1080x1920
 * (9:16 Stories/Reels) at $0 creative credits so promise testing happens BEFORE
 * spending Higgsfield or video production credits.
 *
 * Supported styles:
 *   - `apple-notes`       (iOS Notes native checklist/hook style)
 *   - `icp-callout-dark`  (Blunt white-on-charcoal B2B ICP callout)
 *   - `proof-card`        (Warm ivory editorial verified stat card)
 *
 * Usage:
 *   node agency-os/scripts/render_native_statics.mjs \
 *     --spec ./path/to/ads.json \
 *     --out-dir ./out/statics \
 *     [--html-only]   # Renders self-contained HTML without requiring Chromium
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderStaticHtml(ad, ratio = '4x5') {
  const width = 1080;
  const height = ratio === '9x16' ? 1920 : 1350;
  const style = ad.style || 'apple-notes';
  const headline = esc(ad.headline || 'Still getting leads that never show up?');
  const lines = Array.isArray(ad.lines) ? ad.lines.map(esc) : [];
  const footer = esc(ad.footer || '');
  const tag = esc(ad.tag || '');

  if (style === 'icp-callout-dark') {
    return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${width}px; height: ${height}px;
    background: #141312; color: #f6f4ef;
    font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif;
    display: flex; align-items: center; justify-content: center;
    padding: ${ratio === '9x16' ? '260px 96px' : '120px 96px'};
  }
  .wrap { width: 100%; }
  .tag { font-size: 28px; letter-spacing: 0.08em; text-transform: uppercase; color: #d8b796; margin-bottom: 36px; font-weight: 600; }
  h1 { font-size: 74px; line-height: 1.12; font-weight: 700; letter-spacing: -0.025em; margin-bottom: 44px; }
  .lines { list-style: none; display: flex; flex-direction: column; gap: 22px; font-size: 38px; line-height: 1.35; color: rgba(246,244,239,0.85); }
  .footer { margin-top: 56px; font-size: 30px; color: #d8b796; font-weight: 500; }
</style></head><body>
  <div class="wrap">
    ${tag ? `<div class="tag">${tag}</div>` : ''}
    <h1>${headline}</h1>
    ${lines.length ? `<ul class="lines">${lines.map((l) => `<li>&rarr; ${l}</li>`).join('')}</ul>` : ''}
    ${footer ? `<div class="footer">${footer}</div>` : ''}
  </div>
</body></html>`;
  }

  if (style === 'proof-card') {
    return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${width}px; height: ${height}px;
    background: #f6f4ef; color: #1e1c1a;
    font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif;
    display: flex; align-items: center; justify-content: center;
    padding: ${ratio === '9x16' ? '240px 84px' : '100px 84px'};
  }
  .card {
    width: 100%; background: #fcfbf8; border: 2px solid rgba(30,28,26,0.12);
    border-radius: 40px; padding: 76px; box-shadow: 0 28px 80px rgba(30,28,26,0.08);
  }
  .tag { font-size: 26px; font-weight: 600; color: #945b3a; margin-bottom: 24px; }
  h1 { font-family: Georgia, serif; font-size: 68px; line-height: 1.1; font-weight: 500; margin-bottom: 36px; }
  .lines { list-style: none; display: flex; flex-direction: column; gap: 20px; font-size: 34px; line-height: 1.38; color: #433f39; }
  .footer { margin-top: 48px; padding-top: 32px; border-top: 2px solid rgba(30,28,26,0.08); font-size: 28px; font-weight: 600; color: #945b3a; }
</style></head><body>
  <div class="card">
    ${tag ? `<div class="tag">${tag}</div>` : ''}
    <h1>${headline}</h1>
    ${lines.length ? `<ul class="lines">${lines.map((l) => `<li>&#10003; ${l}</li>`).join('')}</ul>` : ''}
    ${footer ? `<div class="footer">${footer}</div>` : ''}
  </div>
</body></html>`;
  }

  // Default: apple-notes native screenshot style
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${width}px; height: ${height}px;
    background: #fefefe; color: #1c1c1e;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
    padding: ${ratio === '9x16' ? '260px 88px' : '110px 88px'};
  }
  .topbar { display: flex; justify-content: space-between; align-items: center; color: #d99b00; font-size: 32px; font-weight: 500; margin-bottom: 52px; }
  .date { text-align: center; color: #8e8e93; font-size: 24px; margin-bottom: 40px; }
  h1 { font-size: 56px; line-height: 1.18; font-weight: 700; margin-bottom: 42px; letter-spacing: -0.02em; }
  .lines { list-style: none; display: flex; flex-direction: column; gap: 28px; font-size: 38px; line-height: 1.38; color: #2c2c2e; }
  .bullet { display: flex; align-items: flex-start; gap: 20px; }
  .circle { width: 32px; height: 32px; border: 3px solid #d99b00; border-radius: 50%; margin-top: 10px; flex-shrink: 0; }
  .footer { margin-top: 56px; font-size: 32px; color: #636366; }
</style></head><body>
  <div class="topbar"><span>&lsaquo; Notes</span><span>Done</span></div>
  <div class="date">${tag || 'Today at 8:04 AM'}</div>
  <h1>${headline}</h1>
  <ul class="lines">
    ${lines.map((l) => `<li class="bullet"><span class="circle"></span><span>${l}</span></li>`).join('')}
  </ul>
  ${footer ? `<div class="footer">${footer}</div>` : ''}
</body></html>`;
}

export async function generateNativeStatics({ ads, outDir, htmlOnly = false }) {
  fs.mkdirSync(outDir, { recursive: true });
  const outputs = [];

  let browser = null;
  if (!htmlOnly) {
    try {
      const playwright = await import('playwright');
      browser = await playwright.chromium.launch({ headless: true });
    } catch {
      // Fall back cleanly to HTML output if Chromium/playwright isn't installed in the caller's shell
      browser = null;
    }
  }

  try {
    for (let i = 0; i < ads.length; i += 1) {
      const ad = ads[i];
      const slug = String(ad.slug || `ad-${i + 1}`).replace(/[^a-z0-9-_]+/gi, '-');
      for (const ratio of ['4x5', '9x16']) {
        const html = renderStaticHtml(ad, ratio);
        const htmlPath = path.join(outDir, `${slug}-${ratio}.html`);
        fs.writeFileSync(htmlPath, html, 'utf8');

        let pngPath = null;
        if (browser) {
          const width = 1080;
          const height = ratio === '9x16' ? 1920 : 1350;
          const page = await browser.newPage({ viewport: { width, height } });
          await page.setContent(html, { waitUntil: 'load' });
          pngPath = path.join(outDir, `${slug}-${ratio}.png`);
          await page.screenshot({ path: pngPath, type: 'png' });
          await page.close();
        }
        outputs.push({ slug, ratio, style: ad.style || 'apple-notes', htmlPath, pngPath });
      }
    }
  } finally {
    if (browser) await browser.close();
  }

  return outputs;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (!tok.startsWith('--')) continue;
    const eq = tok.indexOf('=');
    if (eq !== -1) args[tok.slice(2, eq)] = tok.slice(eq + 1);
    else {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args[tok.slice(2)] = true;
      else {
        args[tok.slice(2)] = next;
        i += 1;
      }
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(String(args['out-dir'] || './out/native-statics'));
  const ads = args.spec
    ? JSON.parse(fs.readFileSync(path.resolve(String(args.spec)), 'utf8'))
    : [
        {
          slug: 'ad-1-problem',
          style: 'apple-notes',
          tag: 'B2B Acquisition Checklist',
          headline: 'Why your Meta ads book unqualified calls:',
          lines: [
            'Pixel fires on every blank form click',
            'Cold traffic lands on a generic homepage',
            'Calendar allows bookings 14 days out (40% no-show)',
          ],
          footer: 'Fix all three inside accounts you own -> salesautonomy.com/start',
        },
        {
          slug: 'ad-2-icp-callout',
          style: 'icp-callout-dark',
          tag: 'For B2B Founders & Advisors ($25k+/mo)',
          headline: 'Own the acquisition engine that books your sales calls.',
          lines: [
            'Installed in 14–21 days inside your own accounts',
            'Daily 2x tCPA guardrails + weekly A/B funnel tests',
            '1-click human approval before anything goes live',
          ],
          footer: 'Take the 60-second fit check',
        },
      ];

  const outputs = await generateNativeStatics({
    ads: Array.isArray(ads) ? ads : ads.ads || [],
    outDir,
    htmlOnly: Boolean(args['html-only']),
  });
  console.log(JSON.stringify({ ok: true, count: outputs.length, outputs }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
