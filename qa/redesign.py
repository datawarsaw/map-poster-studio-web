"""Run from the repository root with Python Playwright and its three browsers.

python3 -m http.server 4211 --bind 127.0.0.1
python3 qa/redesign.py > measurements.json
Local QA only. The study status is disabled at the HTTP boundary.
"""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4211/"
SIZES = [(360, 800), (390, 844), (430, 932), (768, 1024), (1024, 768),
         (1366, 768), (1440, 960), (1920, 1080)]
READY = """() => {
  const c = document.querySelector('#poster');
  return c && c.width > 10 && c.style.width && c.getBoundingClientRect().width > 10 &&
    !document.querySelector('#studio[aria-busy]') && document.querySelector('#loading').hidden;
}"""
METRICS = """() => {
  const p = document.getElementById('panel');
  const controls = p.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button]:not(button),[role=tab]:not(button)');
  const visible = [...controls].filter(el => {
    if (!el.getClientRects().length || el.closest('[inert]') || getComputedStyle(el).visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
    return hit && (el.contains(hit) || [...el.labels || []].some(l=>l.contains(hit)));
  });
  const scroll = p.querySelector('.panel-scroll') || p;
  return {visible:visible.length, panel:p.scrollHeight, content:scroll.scrollHeight,
          overflow:Math.max(document.documentElement.scrollWidth - innerWidth, scroll.scrollWidth - scroll.clientWidth)};
}"""


def measure(browser, product, width, height, output=None):
    context = browser.new_context(viewport={"width": width, "height": height},
                                  has_touch=width <= 768, service_workers="block")
    context.route("**/pilot/status*", lambda r: r.fulfill(json={"on": False}))
    context.route("**/pilot/answer*", lambda r: r.abort())
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    try:
        page.goto(BASE + "?pilot_qa=1")
        page.locator(".product-link." + product).click()
        page.locator(".chosen .primary").click()
        page.wait_for_function(READY)
        assert "pilot_qa=1" in page.url
        title = "City Maps" if product == "city" else "Transit Gallery"
        assert page.locator(".panel-title h1").inner_text() == title
        result = page.evaluate(METRICS)
        assert result["overflow"] == 0, result
        if output:
            page.screenshot(path=output / f"{product}-{width}.png")
        page.locator(".action-dock button:visible").click()
        assert page.locator(".formats").is_visible()
        assert page.evaluate(METRICS)["overflow"] == 0
        if output and width in [390, 1440]:
            with page.expect_download(timeout=90000) as downloaded:
                page.locator(".action-dock button:visible").click()
            downloaded.value.save_as(output / f"{product}-{width}.pdf")
        page.locator(".panel-title button").click()
        assert page.input_value("#title") == "Warszawa"
        assert not errors, errors
        return dict(width=width, product=product, **result)
    finally:
        context.close()


if __name__ == "__main__":
    measurements = []
    with sync_playwright() as pw:
        for engine in ("chromium", "firefox", "webkit"):
            browser = getattr(pw, engine).launch()
            folder = Path("qa-output") / engine
            folder.mkdir(exist_ok=True, parents=True)
            for width, height in SIZES:
                for product in ("city", "transit"):
                    row = measure(browser, product, width, height, folder)
                    measurements.append(dict(engine=engine, **row))
            browser.close()
    print(json.dumps(measurements, indent=2))
