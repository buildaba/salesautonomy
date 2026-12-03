#!/usr/bin/env python3
"""
Sales Autonomy — Headless Playwright Page Reader
Renders JS/React company websites cleanly, strips media/fonts for speed,
and returns visible text plus discovered about/team/leadership/locations/careers URLs.
"""
import json
import re
import sys
from urllib.parse import urljoin, urlparse
from playwright.sync_api import sync_playwright

INTERESTING_HREF_RE = re.compile(
    r"(about|team|leadership|executive|locations|offices|clinics|careers|jobs|employment|services)",
    re.IGNORECASE,
)


def fetch_page(url: str, timeout_ms: int = 12000) -> dict:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            ignore_https_errors=True,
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
                "() => (document.body ? document.body.innerText : '').replace(/\\s+/g, ' ').trim().slice(0, 8000)"
            )
            raw_links = page.evaluate(
                """() => Array.from(document.querySelectorAll('a[href]')).slice(0, 120).map(a => ({
                    href: a.getAttribute('href') || '',
                    text: (a.innerText || '').trim().slice(0, 80)
                }))"""
            )
        finally:
            browser.close()

    base_host = urlparse(final_url).netloc.lower().replace("www.", "")
    discovered = {}
    for link in raw_links:
        href = link.get("href", "").strip()
        text = link.get("text", "")
        if not href or href.startswith(("#", "mailto:", "tel:", "javascript:")):
            continue
        abs_url = urljoin(final_url, href)
        parsed = urlparse(abs_url)
        host = parsed.netloc.lower().replace("www.", "")
        if host != base_host:
            continue
        path_lower = parsed.path.lower()
        if any(skip in path_lower for skip in ("/blog/", "/resource/", "/resources/", "/news/", "/article/")):
            continue
        text_lower = text.lower()
        if "team_page_url" not in discovered and (
            re.search(r"/(leadership|our-team|team|about-us|about|who-we-are|company|executives)(/|$)", path_lower)
            or any(k in text_lower for k in ("leadership", "our team", "about us", "meet the team"))
        ):
            discovered["team_page_url"] = abs_url
        if "locations_url" not in discovered and (
            re.search(r"/(locations?|clinics?|offices?|centers?|service-areas?)(/|$)", path_lower)
            or any(k in text_lower for k in ("locations", "our clinics", "find a location", "offices"))
        ):
            discovered["locations_url"] = abs_url
        if "careers_url" not in discovered and (
            re.search(r"/(careers?|jobs?|employment|join-our-team)(/|$)", path_lower)
            or any(k in text_lower for k in ("careers", "jobs", "join our team", "employment"))
        ):
            discovered["careers_url"] = abs_url

    return {
        "ok": 200 <= status < 400 and len(body_text) > 40,
        "status": status,
        "final_url": final_url,
        "title": title,
        "text": body_text,
        "discovered_links": discovered,
    }


if __name__ == "__main__":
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
