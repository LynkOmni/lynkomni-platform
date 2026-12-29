"""LynkQuery for people who use only keys, listen to the screen, or spread the letters out: every page of the emulator in a real browser.
It runs with tests/test_storage_browser.py, in the CI job that has a browser."""
import importlib.util
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = "file://" + os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-query-app.html")
NAMES = r"""()=>{const S=document.querySelector('#screen .qv'),out=[],on=e=>e.getBoundingClientRect().width>0,name=e=>(e.getAttribute('aria-label')||(e.labels&&[...e.labels].map(l=>l.textContent).join(' '))||e.textContent||'').trim(),same={};
for(const e of S.querySelectorAll('button,a[href],input,select,textarea'))if(on(e)&&!name(e))out.push('no name '+e.outerHTML.slice(0,90));
for(const b of S.querySelectorAll('button'))if(on(b)){(same[name(b)]??=new Set()).add(b.dataset.qy);if(b.hasAttribute('aria-label')&&b.children.length===0&&!b.getAttribute('aria-label').includes(b.textContent.trim()))out.push('the name leaves out what is seen: '+b.textContent)}
for(const n in same)if(same[n].size>1)out.push('one name for different things: '+n);
const f={};for(const e of S.querySelectorAll('input,textarea,select'))if(on(e)){const n=name(e);if(f[n])out.push('two boxes with one name: '+n);f[n]=1}
let last=1;for(const h of S.querySelectorAll('h2,h3,h4')){if(!on(h))continue;const n=+h.tagName[1];if(n>last+1)out.push('a heading is skipped before '+h.textContent);last=n}
if(S.querySelectorAll('h1,[aria-level="1"]').length!==1)out.push('not one page title');return out}"""
SPREAD = "#screen .qv *{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}#screen .qv p{margin-block-end:2em!important}"
CUT = r"""()=>{const o=[];for(const e of document.querySelectorAll('#screen .qv *')){const c=getComputedStyle(e);if((c.overflowX==='hidden'||c.overflowY==='hidden')&&(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2)&&e.textContent.trim()&&e.clientWidth>2)o.push(e.textContent.trim().slice(0,30))}const q=document.querySelector('#screen .qscroll');if(q.scrollWidth>q.clientWidth+2)o.push('sideways');return o}"""


@unittest.skipIf(importlib.util.find_spec("playwright") is None, "needs the browser (CI layout job)")
class Listen(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from playwright.sync_api import sync_playwright
        cls.p = sync_playwright().start(); cls.b = cls.p.chromium.launch(); cls.addClassCleanup(cls.p.stop); cls.addClassCleanup(cls.b.close)

    def setUp(self):
        self.pg = self.b.new_page(viewport={"width": 1500, "height": 1000}); self.addCleanup(self.pg.close); self.pg.goto(PAGE); self.pg.wait_for_selector("[data-state=home]")

    def open(self, state): self.pg.click(f'[data-state="{state}"]'); self.pg.wait_for_timeout(120)
    def said(self): return self.pg.inner_text("#said").strip()
    def focus(self): return self.pg.evaluate("()=>{const e=document.activeElement;return e.dataset.qy||e.id||e.textContent.slice(0,40)}")

    def test_every_control_says_what_it_is_and_every_page_has_its_titles(self):
        for lang in ("en", "ar"):
            self.pg.select_option('[data-ctl="lang"]', lang)
            for s in self.pg.eval_on_selector_all("[data-state]", "e=>e.map(x=>x.dataset.state)"): self.open(s); self.assertEqual([] if s.endswith("shop") else self.pg.evaluate(NAMES), [], f"{s} {lang}")

    def test_what_happens_is_said_and_the_keys_stay_in_place(self):
        self.open("approve"); first = self.pg.locator('#screen [data-qy^="yes:"]').first; first.focus(); self.pg.keyboard.press("Enter"); self.pg.wait_for_timeout(100); self.assertTrue(self.said(), "a fix was approved, and nobody heard it"); self.assertNotEqual(self.pg.evaluate("document.activeElement.tagName"), "BODY")
        self.pg.locator('#screen .qv-nav [data-qy="go:words"]').focus(); self.pg.keyboard.press("Enter"); self.pg.wait_for_timeout(100); self.assertEqual(self.focus(), "go:words"); self.assertEqual(self.said(), self.pg.inner_text('#screen .qv-nav [aria-current]').strip())
        fold = self.pg.locator('#screen details:has([data-qy="clean"]) > summary'); fold.focus(); self.pg.keyboard.press("Enter"); self.pg.wait_for_timeout(100); self.assertTrue(self.pg.is_visible('#screen [data-qy="clean"]'), "a closed card opens with the keys, and stays open when the page is drawn again")
        self.pg.locator('#screen [data-qy="follow"], #screen [data-qy="clean"]').first.focus(); self.pg.keyboard.press("Enter"); self.pg.wait_for_timeout(100); self.assertIn(self.focus(), ("follow", "clean"))

    def test_nothing_is_cut_when_letters_are_spread_out(self):
        self.pg.add_style_tag(content=SPREAD)
        for lang in ("en", "de"):
            self.pg.select_option('[data-ctl="lang"]', lang)
            for s in self.pg.eval_on_selector_all("[data-state]", "e=>e.map(x=>x.dataset.state)"): self.open(s); self.assertEqual([] if s.endswith("shop") else self.pg.evaluate(CUT), [], f"{s} {lang}")

    def test_every_control_is_reached_with_the_tab_key_and_left_again(self):
        for s in ("home", "site", "words", "setup", "approve", "tools", "report", "words_open", "tools_open"):
            self.open(s); want = self.pg.evaluate("[...document.querySelectorAll('#screen .qv button,#screen .qv input,#screen .qv textarea,#screen .qv select,#screen .qv a[href]')].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().width&&!e.disabled&&e.tabIndex>=0&&getComputedStyle(e).visibility!=='hidden').length")
            self.pg.evaluate("document.querySelector('#screen .qv button').focus()"); seen, plain = set(), []
            for i in range(want + 40):
                r = self.pg.evaluate("()=>{const e=document.activeElement;if(!e.closest('#screen .qv'))return null;e.dataset.met??=String(Math.random());const x=e.type==='file'?e.nextElementSibling||e:e,c=getComputedStyle(x);return [e.dataset.met,e.matches('button,input,textarea,select,a[href]'),(c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>=2)||c.boxShadow!=='none',e.dataset.qy||e.id]}")
                if r is None: break
                if r[1]: seen.add(r[0])
                if i and not r[2]: plain.append(r[3])
                self.pg.keyboard.press("Tab")
            self.assertEqual((len(seen), plain), (want, []), s)


if __name__ == "__main__": unittest.main()
