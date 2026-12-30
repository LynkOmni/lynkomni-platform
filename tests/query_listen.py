"""LynkQuery for people who use only keys, listen to the screen, or spread the letters out: every page of the emulator in a real browser.
It runs with tests/test_storage_browser.py, in the CI job that has a browser."""
import importlib.util
import json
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
        self.pg.fill('#qin-words', 'rye bread'); self.pg.locator('#screen [data-qy="follow"], #screen [data-qy="clean"]').first.focus(); self.pg.keyboard.press("Enter"); self.pg.wait_for_timeout(100); self.assertIn(self.focus(), ("follow", "clean"))

    def test_nothing_goes_out_while_something_is_missing(self):
        """READY TO SEND (owner 2026-12-29): every button that sends, pressed with its boxes empty."""
        n = 0
        for s in ("home", "site", "words_open", "ranks_open", "links", "answers_open", "tools_open", "setup"):
            self.open(s)
            for i in self.pg.evaluate("[...document.querySelectorAll('#screen [data-send]')].map(e=>e.id)"):
                self.open(s)
                r = self.pg.evaluate("""(i)=>{document.querySelectorAll('#screen details').forEach(d=>d.open=true);const b=document.getElementById(i),f=b.closest('[data-form]'),m=[...f.querySelectorAll('[data-must]')];for(const x of m){x.value='';x.dispatchEvent(new Event('input',{bubbles:true}))}b.click();
                    return {must:m.length,said:f.querySelectorAll('.sf-note').length,list:!!f.querySelector('.sf-list'),at:document.activeElement===m[0],marked:m.every(x=>x.closest('label').querySelector('.sf-req')),sent:!!document.querySelector('.qv-said')}}""", i)
                n += 1; self.assertEqual(r, {"must": r["must"], "said": r["must"], "list": r["must"] > 1, "at": True, "marked": True, "sent": False}, f"{s} {i}"); self.assertGreater(r["must"], 0)
        self.assertGreaterEqual(n, 38)
        self.open("setup"); self.pg.fill("#qin-site", "not an address"); self.pg.click("#qs-site"); self.pg.wait_for_timeout(100)
        self.assertEqual((self.focus(), self.pg.input_value("#qin-site"), self.pg.locator("#screen .qv-said [data-level=error]").count()), ("qin-site", "not an address", 1), "a wrong address stays typed, and the cursor stands in it")

    def test_what_cannot_be_undone_is_asked_once_more(self):
        self.open("setup"); self.pg.evaluate("document.querySelectorAll('#screen details').forEach(d=>d.open=true)"); b = '#screen [data-qy="sure:historyout:0"]'
        n = self.pg.locator('#screen [data-qy^="sure:historyout"]').count(); self.pg.click(b); self.assertIn("cannot be undone", self.pg.inner_text("#screen .qv-sure")); self.assertEqual(self.pg.locator('#screen [data-qy^="sure:historyout"]').count(), n - 1)
        self.pg.click('#screen .qv-sure [data-qy="sure:"]'); self.assertEqual(self.pg.locator('#screen [data-qy^="sure:historyout"]').count(), n, "No keeps it")
        self.pg.click(b); self.pg.click('#screen .qv-sure [data-qy="historyout:0"]'); self.pg.wait_for_timeout(100); self.assertEqual(self.pg.locator('#screen [data-qy^="sure:historyout"]').count(), n - 1)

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

    def test_the_website_script_sends_only_kinds_and_a_clean_name(self):
        """web/query/lynk.js on a made-up shop: a call, a file, another website and a form, each once; never the number, the file or the text."""
        with open(os.path.join(ROOT, "web", "query", "lynk.js"), encoding="utf-8") as f: script = f.read()
        shop = """<a id=t href="tel:+250788000000">call</a><a href="/menu.pdf"><b id=f>menu</b></a><a id=o href="https://other.example/x">o</a><a id=i href="/rye">i</a><form role=search><input type=search><button id=q>s</button></form><form method=post><input name=n value="Ama"><button id=c>send</button></form><script defer src="https://l.example/lynk.js" data-to="https://l.example/KEYKEYKEYKEY" data-count></script>"""
        ctx = self.b.new_context(); self.addCleanup(ctx.close); pg = ctx.new_page(); faults = []; pg.on("pageerror", lambda e: faults.append(str(e)))
        pg.add_init_script("Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false});window.sent=[];Navigator.prototype.sendBeacon=(u,x)=>{window.sent.push([u.split('/').pop(),JSON.parse(x)]);return true};for(const k of ['click','submit'])document.addEventListener(k,e=>{if(k==='submit'||e.target.closest('a'))e.preventDefault()})")
        ctx.route("**/*", lambda r: r.fulfill(body=script, content_type="text/javascript") if r.request.url.endswith("lynk.js") else r.fulfill(body=shop, content_type="text/html"))
        pg.goto("https://shop.example/order?utm_campaign=Spring_Market&x=1"); pg.wait_for_function("window.sent.length>0")
        for x in "ttfoiqcc": pg.click("#" + x)
        got = pg.evaluate("window.sent"); self.assertEqual(faults, []); self.assertEqual(ctx.cookies(), []); self.assertEqual((got[0][0], got[0][1]["page"], got[0][1]["name"]), ("count", "/order", "spring market")); self.assertIn("zone", got[0][1]); self.assertEqual(got[0][1]["language"], "en")
        self.assertEqual([x for x in got[1:] if x[0] != "speed"], [["done", {"page": "/order", "kind": k}] for k in ("call", "file", "away", "form")])

    def test_the_second_script_puts_approved_changes_in(self):
        """web/query/lynk-fix.js on a made-up shop: a sentence with a bold word, one behind blanks, one that goes, one across a link that stays, a link and a title; nothing on a version of the page a business left out, nothing without data-fix."""
        files = {n: open(os.path.join(ROOT, "web", "query", n), encoding="utf-8").read() for n in ("lynk.js", "lynk-fix.js")}; asked = []
        fixes = {"/rye": {"title": "Rye bread in Kigali", "text": json.dumps([["We bake at five every day.", "We bake at four every day."], ["Open until six.", "Open until seven."], ["Closed in May.", ""], ["Call us now or write.", "Never."], ["Not on the page.", "x"], ["Two parts", "x"], ["Order it", "Buy it"]]), "link": json.dumps([["oat bread", "https://shop.example/oats"]])}, "?": ["colour", "size*"]}
        shop = """<title>Rye</title><p id=a>Good day. We bake at <b>five</b> every day. Come by.</p><p id=b>Open   until
          six.</p><p id=c>Closed in May. Thanks.</p><p id=d>Call us <a href=/x>now or</a> write.</p><p id=e>Two</p><p id=g>parts</p><script id=h type=x>Closed in May.</script><p id=i>Try our oat bread too.</p><button id=j>Order it</button><script defer src="https://l.example/lynk.js" data-to="https://l.example/KEYKEYKEYKEY" DATA></script>"""
        ctx = self.b.new_context(); self.addCleanup(ctx.close); pg = ctx.new_page(); faults = []; pg.on("pageerror", lambda e: faults.append(str(e))); more = {"DATA": "data-fix"}
        def give(r):
            n = r.request.url.split("/")[-1]; asked.append(n)
            if n in files: r.fulfill(body=files[n], content_type="text/javascript")
            elif n == "fixes.json": r.fulfill(body=json.dumps(fixes), content_type="application/json", headers={"access-control-allow-origin": "*"})
            else: r.fulfill(body=shop.replace("DATA", more["DATA"]), content_type="text/html")
        ctx.route("**/*", give); read = lambda: pg.evaluate("Object.fromEntries([...'abcdeghij'].map(x=>[x,document.getElementById(x).textContent.replace(/\\s+/g,' ').trim()]))")
        pg.goto("https://shop.example/rye?utm_source=x"); pg.wait_for_function("document.title!=='Rye'"); pg.wait_for_timeout(50); got = read()
        self.assertEqual(got, {"a": "Good day. We bake at four every day. Come by.", "b": "Open until seven.", "c": "Thanks.", "d": "Call us now or write.", "e": "Two", "g": "parts", "h": "Closed in May.", "i": "Try our oat bread too.", "j": "Buy it"}); self.assertEqual(pg.title(), "Rye bread in Kigali"); self.assertEqual(pg.get_attribute("#i a", "href"), "https://shop.example/oats")
        for at in ("?colour=red", "?size_eu=40"): pg.goto(f"https://shop.example/rye{at}"); pg.wait_for_timeout(150); self.assertEqual((pg.title(), read()["b"]), ("Rye", "Open until six."), at)
        asked.clear(); more["DATA"] = "data-count"; pg.goto("https://shop.example/rye"); pg.wait_for_timeout(150); self.assertFalse({"lynk-fix.js", "fixes.json"} & set(asked), "a website that only counts never asks for it"); self.assertEqual((faults, ctx.cookies()), ([], []))


if __name__ == "__main__": unittest.main()
