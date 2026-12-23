#!/usr/bin/env python3
"""
Sales Autonomy — Pooled Headless Playwright Page Reader

Supports two execution modes:
  1. Single URL CLI:
       python3 pipelines/lib/playwright_fetch.py https://example.com
  2. Persistent Pooled Worker (`--worker`):
       Reads NDJSON requests from stdin: {"id": "1", "url": "https://...", "timeout_ms": 14000}
       Writes NDJSON responses to stdout reusing ONE Chromium browser + isolated
       `browser.new_context()` instances (5-10x faster, <500MB RAM, auto-recycles).

Features:
  - Stealth navigator.webdriver masking + realistic Accept-Language/headers
  - Optional `SA_PROXY_URL` proxy retry when blocked by Cloudflare / WAF (403/503/challenge)
  - Rejects non-leadership paths (/accessibility, /newsroom, /privacy, /terms, /press, etc.)
  - Preserves off-domain hosted ATS / careers and EHR / patient portal URLs
  - Returns raw asset/link signatures (`asset_urls`, `external_links`) for deterministic tech detection
"""
import json
import os
import re
import sys
from urllib.parse import urljoin, urlparse
from playwright.sync_api import sync_playwright

REJECT_PATH_RE = re.compile(
    r"/(accessibility|newsroom|news|press|media|blog|blogs|article|articles|resource|resources|"
    r"privacy|privacy-policy|terms|terms-of-use|terms-of-service|cookie|cookies|legal|"
    r"disclaimer|sitemap|nondiscrimination|non-discrimination|patient-rights|hipaa|"
    r"notice-of-privacy|events|webinars|faq|faqs|login|signin|sign-in|search|tag|category)(/|$)",
    re.IGNORECASE,
)

TEAM_PATH_RE = re.compile(
    r"^/(leadership|our-leadership|executive-team|executives|management-team|our-team|team|"
    r"about-us|about|who-we-are|our-company|company|our-story|providers|clinical-team|doctors)(/|$)",
    re.IGNORECASE,
)

TEAM_LABEL_RE = re.compile(
    r"\b(leadership|our team|meet the team|about us|executive team|who we are|our story|our company)\b",
    re.IGNORECASE,
)

LOCATIONS_PATH_RE = re.compile(
    r"/(locations?|clinics?|offices?|centers?|find-a-location|service-areas?|branches?|terminals?)(/|$)",
    re.IGNORECASE,
)

LOCATIONS_LABEL_RE = re.compile(
    r"\b(locations|our clinics|find a location|our offices|find a clinic|centers|branches|terminals)\b",
    re.IGNORECASE,
)

CAREERS_PATH_RE = re.compile(
    r"/(careers?|jobs?|employment|join-our-team|open-positions|work-with-us|hiring|human-resources)(/|$)",
    re.IGNORECASE,
)

CAREERS_LABEL_RE = re.compile(
    r"\b(careers|jobs|join our team|employment|open positions|work with us|now hiring|human resources)\b",
    re.IGNORECASE,
)

SERVICES_PATH_RE = re.compile(
    r"/(services?|specialties|treatments?|solutions?|capabilities|what-we-do|commercial|programs?)(/|$)",
    re.IGNORECASE,
)

HOSTED_ATS_RE = re.compile(
    r"(applitrack\.com|frontlineeducation\.com|tedk12\.com|powerschool\.com|teamtailor\.com|"
    r"governmentjobs\.com|neogov\.com|myworkdayjobs\.com|myworkday\.com|greenhouse\.io|"
    r"jobs\.lever\.co|ashbyhq\.com|schoolspring\.com|redrover\.com|olas\.org|recruitfront\.com|"
    r"icims\.com|paycomonline\.net|workforcenow\.adp\.com|bamboohr\.com|smartrecruiters\.com|"
    r"k12jobspot\.com|applytojob\.com|edjoin\.org|hireology\.com|applicantpro\.com|jobvite\.com|"
    r"ultipro\.com|ukg\.net|paylocity\.com|taleo\.net|talentreef\.com|breezy\.hr|workable\.com|"
    r"recruitee\.com|rippling\.com/careers|gusto\.com/jobs|pinpointhq\.com|dayforcehcm\.com)",
    re.IGNORECASE,
)

HOSTED_PORTAL_RE = re.compile(
    r"(mychart|athenahealth\.com|athena\.io|modmed\.com|ema\.md|eclinicalworks|healow\.com|"
    r"nextgen\.com|nextmd\.com|simplepractice\.com|kareo\.com|tebra\.com|drchrono\.com|"
    r"patientfusion\.com|dentrix|opendental|curvehero\.com|phreesia\.com|klara\.com|"
    r"janeapp\.com|webpt\.com|promptemr\.com|centralreach\.com|rethinkbehavioralhealth\.com|"
    r"therapynotes\.com|valant\.io|patientportal|portal\.|myhealthrecord|followmyhealth|"
    r"servicetitan\.com|housecallpro\.com|jobber\.com|toasttab\.com|olo\.com|clover\.com|squareup\.com)",
    re.IGNORECASE,
)

CLOUDFLARE_CHALLENGE_RE = re.compile(
    r"(just a moment|checking your browser|attention required|cf-browser-verification|verify you are human)",
    re.IGNORECASE,
)

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)


def classify_links(final_url: str, raw_links: list) -> tuple:
    base_host = urlparse(final_url).netloc.lower().replace("www.", "")
    discovered = {}
    external_links = []
    seen_ext = set()

    for link in raw_links or []:
        href = (link.get("href") or "").strip()
        text = (link.get("text") or "").strip()
        if not href or href.startswith(("#", "mailto:", "tel:", "javascript:")):
            continue
        try:
            abs_url = urljoin(final_url, href)
            parsed = urlparse(abs_url)
        except Exception:
            continue
        if parsed.scheme not in ("http", "https"):
            continue
        host = parsed.netloc.lower().replace("www.", "")
        path_lower = parsed.path.lower()
        text_lower = text.lower()

        if host != base_host:
            is_ats = bool(HOSTED_ATS_RE.search(abs_url))
            is_portal = bool(HOSTED_PORTAL_RE.search(abs_url))
            if is_ats or is_portal or CAREERS_LABEL_RE.search(text_lower):
                if abs_url not in seen_ext and len(external_links) < 40:
                    seen_ext.add(abs_url)
                    external_links.append({"url": abs_url, "text": text[:80], "kind": "ats" if is_ats else ("portal" if is_portal else "careers")})
                if is_ats and "careers_url" not in discovered:
                    discovered["careers_url"] = abs_url
                if is_portal and "portal_url" not in discovered:
                    discovered["portal_url"] = abs_url
            continue

        # Same-origin links: skip rejected utility/legal/news/accessibility paths
        if REJECT_PATH_RE.search(path_lower):
            continue

        # Strictly require clean top-level or explicit leadership/about path (never /about-us/accessibility)
        if "team_page_url" not in discovered:
            path_segments = [seg for seg in path_lower.split("/") if seg]
            is_clean_team_path = bool(TEAM_PATH_RE.search(path_lower)) and len(path_segments) <= 2
            is_clean_team_label = bool(TEAM_LABEL_RE.search(text_lower)) and len(path_segments) <= 2 and not re.search(
                r"(accessibility|news|press|privacy|terms|contact|careers|jobs|blog|faq)",
                path_lower,
            )
            if is_clean_team_path or is_clean_team_label:
                discovered["team_page_url"] = abs_url

        if "locations_url" not in discovered and (
            LOCATIONS_PATH_RE.search(path_lower) or LOCATIONS_LABEL_RE.search(text_lower)
        ):
            discovered["locations_url"] = abs_url

        if "careers_url" not in discovered and (
            CAREERS_PATH_RE.search(path_lower) or CAREERS_LABEL_RE.search(text_lower)
        ):
            discovered["careers_url"] = abs_url

        if "services_url" not in discovered and SERVICES_PATH_RE.search(path_lower):
            discovered["services_url"] = abs_url

        if "portal_url" not in discovered and HOSTED_PORTAL_RE.search(abs_url):
            discovered["portal_url"] = abs_url

    return discovered, external_links


def fetch_with_browser(browser, url: str, timeout_ms: int = 14000, proxy_cfg=None) -> dict:
    context_kwargs = {
        "user_agent": USER_AGENT,
        "ignore_https_errors": True,
        "viewport": {"width": 1366, "height": 900},
        "locale": "en-US",
        "extra_http_headers": {
            "Accept-Language": "en-US,en;q=0.9",
            "Upgrade-Insecure-Requests": "1",
        },
    }
    if proxy_cfg:
        context_kwargs["proxy"] = proxy_cfg

    context = browser.new_context(**context_kwargs)
    context.add_init_script(
        "Object.defineProperty(navigator, 'webdriver', { get: () => undefined });"
    )
    page = context.new_page()

    # Block heavy assets so headless renders finish in ~1-2 seconds
    page.route(
        "**/*",
        lambda route: route.abort()
        if route.request.resource_type in ("image", "media", "font", "stylesheet")
        else route.continue_(),
    )

    try:
        resp = page.goto(url, wait_until="domcontentloaded", timeout=timeout_ms)
        page.wait_for_timeout(1200)
        status = resp.status if resp else 0
        final_url = page.url
        title = page.title() or ""
        body_text = page.evaluate(
            "() => (document.body ? document.body.innerText : '').replace(/\\s+/g, ' ').trim().slice(0, 10000)"
        )
        raw_links = page.evaluate(
            """() => Array.from(document.querySelectorAll('a[href]')).slice(0, 180).map(a => ({
                href: a.getAttribute('href') || '',
                text: (a.innerText || '').trim().slice(0, 80)
            }))"""
        )
        asset_urls = page.evaluate(
            """() => {
                const out = [];
                for (const el of document.querySelectorAll('script[src], iframe[src], link[href], form[action]')) {
                    const u = el.getAttribute('src') || el.getAttribute('href') || el.getAttribute('action') || '';
                    if (u && out.length < 120) out.push(u);
                }
                const gen = document.querySelector('meta[name="generator"]');
                if (gen && gen.getAttribute('content')) out.push('generator:' + gen.getAttribute('content'));
                return out;
            }"""
        )
    finally:
        context.close()

    discovered, external_links = classify_links(final_url, raw_links)
    blocked = status in (403, 503) or bool(CLOUDFLARE_CHALLENGE_RE.search(f"{title} {body_text[:400]}"))

    return {
        "ok": 200 <= status < 400 and len(body_text) > 40 and not blocked,
        "blocked": blocked,
        "status": status,
        "final_url": final_url,
        "title": title,
        "text": body_text,
        "discovered_links": discovered,
        "external_links": external_links,
        "asset_urls": asset_urls or [],
    }


def parse_proxy_config(proxy_url: str):
    cleaned = (proxy_url or "").strip()
    if not cleaned:
        return None
    try:
        parsed = urlparse(cleaned)
        if not parsed.scheme or not parsed.hostname:
            return {"server": cleaned}
        port_part = f":{parsed.port}" if parsed.port else ""
        cfg = {"server": f"{parsed.scheme}://{parsed.hostname}{port_part}"}
        if parsed.username:
            cfg["username"] = parsed.username
        if parsed.password:
            cfg["password"] = parsed.password
        return cfg
    except Exception:
        return {"server": cleaned}


def fetch_with_optional_proxy(browser, url: str, timeout_ms: int = 14000) -> dict:
    result = fetch_with_browser(browser, url, timeout_ms=timeout_ms)
    proxy_cfg = parse_proxy_config(os.environ.get("SA_PROXY_URL") or "")
    if proxy_cfg and (not result.get("ok") or result.get("blocked")):
        try:
            proxy_result = fetch_with_browser(
                browser, url, timeout_ms=timeout_ms + 4000, proxy_cfg=proxy_cfg
            )
            if proxy_result.get("ok") and len(proxy_result.get("text", "")) > len(result.get("text", "")):
                proxy_result["used_proxy"] = True
                return proxy_result
        except Exception:
            pass
    return result


def fetch_page(url: str, timeout_ms: int = 14000) -> dict:
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled", "--no-sandbox"],
        )
        try:
            return fetch_with_optional_proxy(browser, url, timeout_ms=timeout_ms)
        finally:
            browser.close()


def run_worker_loop():
    """Persistent pooled Chromium worker reading NDJSON requests from stdin."""
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled", "--no-sandbox"],
        )
        handled = 0
        try:
            for raw_line in sys.stdin:
                line = raw_line.strip()
                if not line:
                    continue
                try:
                    req = json.loads(line)
                except Exception as exc:
                    sys.stdout.write(json.dumps({"id": None, "ok": False, "error": f"bad_json:{exc}"}) + "\n")
                    sys.stdout.flush()
                    continue

                if req.get("cmd") == "shutdown":
                    sys.stdout.write(json.dumps({"id": req.get("id"), "ok": True, "shutdown": True}) + "\n")
                    sys.stdout.flush()
                    break

                req_id = req.get("id")
                target_url = req.get("url") or ""
                timeout_ms = int(req.get("timeout_ms") or 14000)

                # Recycle browser every 50 pages to keep resident memory flat
                if handled > 0 and handled % 50 == 0:
                    try:
                        browser.close()
                    except Exception:
                        pass
                    browser = p.chromium.launch(
                        headless=True,
                        args=["--disable-blink-features=AutomationControlled", "--no-sandbox"],
                    )

                try:
                    res = fetch_with_optional_proxy(browser, target_url, timeout_ms=timeout_ms)
                    res["id"] = req_id
                    handled += 1
                except Exception as exc:
                    res = {
                        "id": req_id,
                        "ok": False,
                        "status": 0,
                        "final_url": target_url,
                        "text": "",
                        "discovered_links": {},
                        "external_links": [],
                        "asset_urls": [],
                        "error": str(exc)[:220],
                    }

                sys.stdout.write(json.dumps(res) + "\n")
                sys.stdout.flush()
        finally:
            try:
                browser.close()
            except Exception:
                pass


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "--worker":
        run_worker_loop()
        sys.exit(0)

    if len(sys.argv) < 2:
        print(json.dumps({"ok": False, "error": "Missing URL argument"}))
        sys.exit(1)

    target = sys.argv[1]
    try:
        out = fetch_page(target)
        print(json.dumps(out))
    except Exception as exc:
        print(json.dumps({"ok": False, "status": 0, "final_url": target, "error": str(exc)[:220]}))
        sys.exit(0)
