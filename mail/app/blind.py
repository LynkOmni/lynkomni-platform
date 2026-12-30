"""Twelve everyday jobs, done the way somebody does them who can't see the page: only with the keyboard, and only by what is said about the place it stands on (test 18). Nothing is clicked and nothing is looked for by its place.
Usage: python3 mail/app/blind.py [chromium, webkit or firefox] [phone or computer]. The jobs stand in mail/app/blind.json."""
import json, pathlib, re, sys, time
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = (HERE.parent / "dist/page/index.html").as_uri(); INSIDE = (HERE / "blind.js").read_text(encoding="utf-8"); JOBS = json.loads((HERE / "blind.json").read_text(encoding="utf-8"))
ENGINE = sys.argv[1] if len(sys.argv) > 1 else "chromium"; SIZE = sys.argv[2] if len(sys.argv) > 2 else "phone"; W, H = {"phone": (390, 844), "computer": (1440, 900)}[SIZE]; MOST = 260
bad = []
with sync_playwright() as pw:
    b = getattr(pw, ENGINE).launch()
    for start, jobs in JOBS.items():
        c = p = None
        def fresh():
            global c, p
            if c: c.close()
            c = b.new_context(viewport={"width": W, "height": H}, locale="en-GB", has_touch=SIZE == "phone", reduced_motion="reduce"); p = c.new_page(); p.set_default_timeout(8000); p.goto(PAGE + start); p.wait_for_timeout(900); p.evaluate(INSIDE)
        def here(): return p.evaluate("__blind.what()")
        def fits(v):
            w = here(); roles, _, name = v.partition(" "); return bool(w) and w["role"] in roles.split("|") and re.search(name, w["name"], re.I) is not None
        fresh()
        for name, steps in jobs:
            heard, tabs, wrong, t0 = [], 0, "", time.time()
            for s in steps:
                only, _, rest = s.partition(": ")                                     # a step that only one kind of screen needs: a phone shows one thing at a time
                if only in ("phone", "computer"):
                    if only != SIZE: continue
                    s = rest
                k, _, v = s.partition(" ")
                if k == "fresh": fresh()
                elif k == "to":                                                       # Tab, and nothing but Tab, until the right words are said; a page that sends it round in a circle never gets there
                    for n in range(MOST):
                        p.keyboard.press("Tab"); tabs += 1
                        if ENGINE == "firefox": p.evaluate("() => { __blind.round(); }")
                        if fits(v): break
                    else: wrong = f"never reached: {v}"
                elif k == "on":
                    for _ in range(40):
                        if fits(v): break
                        p.wait_for_timeout(100)
                    else: wrong = f"should stand on {v}, stands on {here()}"
                elif k == "press":
                    p.evaluate("() => { __blind.said(); }"); w = here(); p.keyboard.press("Space" if "|" in v and w and w["role"] in ("checkbox", "menuitemcheckbox", "switch") else v.split("|")[0]); p.wait_for_timeout(500); heard = []
                elif k == "type": p.keyboard.type(v); p.wait_for_timeout(150)
                elif k == "file": p.locator(":focus").set_input_files({"name": "plan.txt", "mimeType": "text/plain", "buffer": b"The plan for Friday"}); p.wait_for_timeout(500)
                elif k == "hear":
                    for _ in range(40):
                        heard += p.evaluate("__blind.said()")
                        if any(re.search(v, x, re.I) for x in heard): break
                        p.wait_for_timeout(100)
                    else: wrong = f"not told: {v}; heard {heard[:5]}"
                elif k == "read":
                    if not re.search(v, p.evaluate("__blind.page()")): wrong = f"not on the page: {v}"
                if wrong: wrong = f"{s}: {wrong}"; break
            print(f"{ENGINE} {SIZE} {name}: {'BAD ' + wrong if wrong else f'done with {tabs} tabs in {time.time() - t0:.0f} s'}")
            if wrong: bad.append(name); fresh()
        c.close()
    b.close()
sys.exit(1 if bad else 0)
