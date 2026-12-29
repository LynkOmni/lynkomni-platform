"""READY TO SEND (owner, 29 December 2026): no main button is ever silent. On every screen of every page, in a real browser, each main button that has an
empty box beside it is pressed as it stands: something must change on the screen (what to fill in, a card, the result). A main button that cannot be
pressed says why. Staff screens are opened with the sample PIN. CI layout job: each part takes its share of the pages (LAYOUT_SHARD)."""
import os
import re
import unittest

from tests.staff_pin import sign_in

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "web", "emulators", "dist")
_K, _N = (int(x) for x in os.environ.get("LAYOUT_SHARD", "1/1").split("/"))
ONLY = [x for x in os.environ.get("SILENT_ONLY", "").split(",") if x]
# (page, action): why the empty box beside this button has nothing to do with it.
NOT_ITS_BOX = {
    ("lynk-kiosk", "at:idcn"): "typed on the kiosk's own number pad; the line above the pad says what is still needed",
    ("owner-web", "of:acc:lock"): "asks to lock a month; what still stands in the way is listed right above it",
}
FIND = """()=>{const S=document.querySelector('#screen')||document.body,on=e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1&&getComputedStyle(e).visibility!=='hidden'};
const box=[...S.querySelectorAll('input:not([type=search],[type=checkbox],[type=radio],[type=hidden],[type=range],[type=color],[type=file]),input[type=search]:not(.mo-find),textarea,select')].filter(e=>(on(e)||e.tagName==='SELECT')&&!e.value&&!e.disabled&&!e.closest('footer,[role=dialog]'));
if(!box.length)return[];const out=[];for(const b of S.querySelectorAll('button[data-act]')){if(!on(b)||!/(^|[\\s-])(primary|main|go)(\\s|$)/.test(b.className)||b.closest('footer'))continue;
let p=b.parentElement,near=false;for(let n=0;p&&n<5&&p!==S&&!near;n++,p=p.parentElement){if(p.querySelector('input:not([type=checkbox],[type=radio],[type=hidden]),textarea,select')){near=box.some(x=>p.contains(x)&&(x.compareDocumentPosition(b)&4));break}}
if(near)out.push({act:b.dataset.act,off:b.disabled||b.getAttribute('aria-disabled')==='true',why:!!b.dataset.why||['needsPhone','needsEmail'].some(k=>k in b.dataset)||!!b.closest('[data-why]')})}return out}"""
LOOK = """()=>{const S=document.querySelector('#screen')||document.body;let n=0;for(const e of S.querySelectorAll('*'))n+=e.getBoundingClientRect().width>0?1:0;return S.innerText+'|'+n+'|'+document.querySelectorAll('[role=dialog],dialog[open],[aria-invalid=true]').length+'|'+(document.querySelector('#address')?.textContent||'')}"""
SAID = "()=>[...document.querySelectorAll('.lo-note,[role=alert]')].some(e=>e.getBoundingClientRect().height>1&&/error|danger|alert/i.test(e.className+e.getAttribute('role')+(e.dataset.level||'')))"
PRESS = "a=>[...(document.querySelector('#screen')||document.body).querySelectorAll('button[data-act]')].find(b=>b.dataset.act===a&&b.getBoundingClientRect().width>1)?.click()"


@unittest.skipUnless(sync_playwright, "Playwright with Chromium is needed")
class NoSilentButton(unittest.TestCase):
    def test_every_main_button_answers(self):
        pages = [f for i, f in enumerate(sorted(f for f in os.listdir(DIST) if f.endswith(".html"))) if (f[9:-5] in ONLY if ONLY else i % _N == _K - 1)]
        bad = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            for name in pages:
                page = name[9:-5]; g = b.new_page(viewport={"width": 1500, "height": 1000}); g.set_default_timeout(20000); seen = set()
                g.goto("file://" + os.path.join(DIST, name)); g.wait_for_selector("html[data-ready]", state="attached")
                def go(st):
                    if st: g.evaluate("s=>[...document.querySelectorAll('[data-state]')].find(e=>e.dataset.state===s&&!e.closest('#screen'))?.click()", st)
                    g.wait_for_timeout(60)
                    if st: sign_in(g, page, st); g.wait_for_timeout(60)
                for st in [""] + g.evaluate("()=>[...document.querySelectorAll('[data-state]')].filter(e=>!e.closest('#screen')).map(e=>e.dataset.state)"):
                    try: go(st)
                    except Exception as e: bad.append((page, st, "the screen did not open", str(e)[:80])); break
                    for f in g.evaluate(FIND):
                        k = re.sub(r"\d+", "#", f["act"])
                        if k in seen or (page, k) in NOT_ITS_BOX: continue
                        seen.add(k)
                        if f["off"]:
                            if not f["why"]: bad.append((page, st, f["act"], "cannot be pressed and does not say why"))
                            continue
                        was = g.evaluate(LOOK); g.evaluate(PRESS, f["act"]); g.wait_for_timeout(120)
                        if g.evaluate(LOOK) == was:
                            g.wait_for_timeout(600)
                            if g.evaluate(LOOK) == was and not g.evaluate(SAID): bad.append((page, st, f["act"], "silent"))
                        go(st)
                g.close()
            b.close()
        for x in bad: print(*x)
        self.assertEqual(bad, [], "a main button that says nothing: the shared net of ts/src/sendcheck.ts did not catch it, or the empty box is not its own (NOT_ITS_BOX, with why)")


if __name__ == "__main__":
    unittest.main()
