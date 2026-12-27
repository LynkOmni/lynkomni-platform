"""Looks at the mail screens in a real browser: phone, tablet and computer, light and dark. It keeps a picture of each, and fails when something is cut off,
runs over the edge, or a button is too small to touch. Usage: python3 mail/app/shots.py [folder for the pictures]"""
import pathlib, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]; PAGE = (ROOT / "mail/dist/page/index.html").as_uri(); OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/mail-shots"); OUT.mkdir(parents=True, exist_ok=True)
SIZES = {"phone": (390, 844), "small-phone": (320, 640), "tablet": (820, 1180), "computer": (1440, 900), "wide": (1920, 1080)}
CHECK = """() => { const bad = [], W = innerWidth, H = innerHeight, seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0' && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H; }, says = (e) => `${e.className?.baseVal ?? e.className} ${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40)}`;
 if (document.documentElement.scrollWidth > W + 1) bad.push('the page scrolls sideways'); const top = document.querySelector('.pop.up') || document.querySelector('.mail');
 for (const e of top.querySelectorAll('button, input:not([type=file]):not([type=checkbox]), select, h1, h2, p, b, small, time, .chip, .note')) { if (!seen(e) || e.closest('.off')) continue; const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1) bad.push(`over the edge: ${says(e)}`);
  if (e.matches('button, select') && !e.closest('.quick') && (r.height < 24 || r.width < 24)) bad.push(`too small: ${says(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  if (e.matches('.btn, .fab, .write, .seg button, h2, legend') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) bad.push(`cut: ${says(e)}`); }
 return [...new Set(bad)]; }"""
# every picture: a name and what to do first
STEPS = [("inbox", []), ("reading", ["row"]), ("designed", ["back", "designed"]), ("fake", ["back", "fake"]), ("menu", ["back", "drawer"]), ("snooze", ["reset", "row", "more"]), ("settings", ["reset", "settings"]), ("write", ["reset", "write"]), ("team", ["reset", "sales", "row"]), ("empty", ["reset", "none"]), ("picked", ["reset", "pick"])]
def do(p, x, size):
    act = lambda js: p.evaluate(js); app = "document.querySelector('.mail')"
    if x == "row": p.locator(".list .row .see").first.click()
    elif x == "back": p.locator(".read [data-act=close]").click()
    elif x == "designed": p.locator(".row", has_text="check in is open").locator(".see").click(); p.locator("[data-act=pics]").click()
    elif x == "fake": p.locator(".row", has_text="confirm your account").locator(".see").click()
    elif x == "drawer": p.locator("[data-act=drawer]").first.click()
    elif x == "more": p.locator(".read [data-act=more]").click()
    elif x == "settings": act("document.querySelector('.top [data-act=settings]').click()")
    elif x == "write": act("document.querySelector('.fab').click()"); p.locator(".win [data-add=to]").fill("nad"); p.locator(".win [data-act=who]").first.click(); p.locator(".win [data-field=subject]").fill("The price for the labels"); p.locator(".win .area").click(); p.keyboard.type("Hello Nadia, 38 mm is no problem. I will send the new price today.")
    elif x == "sales": act("document.querySelector('.side [data-act=box][data-v=sales]').click()")
    elif x == "none": p.locator("#find").fill("zzzz"); p.keyboard.press("Enter")
    elif x == "pick": act("document.querySelectorAll('.row [data-act=pick]')[0].click()"); act("[...document.querySelectorAll('.row')][2].querySelector('[data-act=pick]').click()")
    elif x == "reset": p.goto(PAGE); p.wait_for_selector(".row")
bad = []
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for size, (w, h) in SIZES.items():
        for theme in ("light", "dark"):
            c = b.new_context(viewport={"width": w, "height": h}, color_scheme=theme, reduced_motion="reduce", has_touch=w < 1024); p = c.new_page(); p.on("pageerror", lambda e: bad.append(f"{size} {theme}: {e}")); p.goto(PAGE); p.wait_for_selector(".row")
            for name, steps in STEPS:
                try:
                    for s in steps: do(p, s, size)
                    p.wait_for_timeout(60); bad += [f"{size} {theme} {name}: {x}" for x in p.evaluate(CHECK)]
                except Exception as e: bad.append(f"{size} {theme} {name}: {str(e).splitlines()[0]}"); p.goto(PAGE)
                p.screenshot(path=str(OUT / f"{size}-{theme}-{name}.png"))
            c.close()
    b.close()
(OUT / "found.txt").write_text("\n".join(bad)); print("\n".join(bad) or "screens: ok"); sys.exit(1 if bad else 0)
