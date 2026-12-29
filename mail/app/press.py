"""Presses every button of the mail screens, one after the other, in a real browser, and fails when one does nothing, breaks something, leaves a switch where it was, or brings up a word that is no word.
A button is known by what it does and where it stands; new ones that come up are pressed too, until none is left. Usage: python3 mail/app/press.py [chromium, webkit or firefox] [phone, tablet or computer]."""
import pathlib, sys, time
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]; PAGE = (ROOT / "mail/dist/page/index.html").as_uri(); INSIDE = (ROOT / "mail/app/press.js").read_text(encoding="utf-8")
ENGINE = sys.argv[1] if len(sys.argv) > 1 else "chromium"; SIZE = sys.argv[2] if len(sys.argv) > 2 else "phone"; W, H = {"phone": (360, 780), "tablet": (820, 1180), "computer": (1440, 900)}[SIZE]; LIMIT = 900
# where the walk begins: the mail, and the pages people see before they are in
STARTS = {"": 200, "#gate": 5}
bad = {}
with sync_playwright() as pw:
    b = getattr(pw, ENGINE).launch()
    for start, least in STARTS.items():
        way, pressed, left, pages, t0 = {}, set(), {}, 0, time.time(); c = p = None
        def fresh():
            global c, p, pages
            if c: c.close()
            pages += 1; c = b.new_context(viewport={"width": W, "height": H}, locale="en-GB", color_scheme="dark" if pages % 2 else "light", reduced_motion="reduce", has_touch=SIZE != "computer"); p = c.new_page(); p.set_default_timeout(8000); p.goto(PAGE + start); p.wait_for_selector(".row, .card, .signin"); p.wait_for_timeout(150); p.evaluate(INSIDE)
        def names(): return p.evaluate("__press.names()")
        def press(n, quick=False): return p.evaluate("([n, q]) => __press.press(n, q)", [n, quick])
        def learn(path):
            for n in names(): way.setdefault(n, list(path))
        fresh(); path = []; learn(path)
        for o in p.evaluate("__press.odd()"): bad[o] = "the first screen"
        while True:
            n = next((k for k in names() if k not in pressed), None)
            if n is None:
                n = next((k for k in way if k not in pressed), None)
                if n is None: break
                fresh(); path = []; ok = True
                for s in way[n]:
                    r = press(s, True)
                    if r.get("gone"):
                        p.wait_for_timeout(400); r = press(s, True)
                        if r.get("gone"): ok = False; break
                    path.append(s); p.wait_for_timeout(40)
                if ok and n not in names(): p.wait_for_timeout(500)
                if not ok or n not in names(): pressed.add(n); continue
            pressed.add(n); at = " > ".join(path[-4:])
            try: r = press(n)
            except Exception as e:                                                    # the whole page is gone: say at which button, and go on with a new one
                if "crash" not in str(e).lower(): raise
                bad[f"the page crashed: {n}"] = at; c = None; fresh(); path = []; continue
            if r.get("gone"):  # a page drawn again between looking and pressing: look once more, and a button that then really has left is met again later, at most three times
                p.wait_for_timeout(400); r = press(n)
                if r.get("gone"):
                    left[n] = left.get(n, 0) + 1
                    if left[n] < 3: pressed.discard(n); p.wait_for_timeout(300)
                    continue
            path.append(n)
            if r["nothing"] and not r["chosen"] and not r["done"]: bad[f"does nothing: {n}"] = at
            if r["stuck"]: bad[f"the switch stays: {n}"] = at
            for e in r["wrong"]: bad[f"an error: {e}"] = f"{n} after {at}"
            for o in r["odd"]: bad[o] = f"{n} after {at}"
            learn(path)
            if time.time() - t0 > LIMIT: bad[f"not finished in {LIMIT} seconds, {len(way) - len(pressed)} left"] = start; break
        if len(pressed) < least: bad[f"only {len(pressed)} buttons found from {start or 'the mail'}"] = "something hides them"
        print(f"{ENGINE} {SIZE} {start or 'mail'}: {len(pressed)} buttons pressed on {pages} pages in {time.time() - t0:.0f} seconds")
    b.close()
for k, at in bad.items(): print(f"- {k}\n    after: {at}")
sys.exit(1 if bad else 0)
