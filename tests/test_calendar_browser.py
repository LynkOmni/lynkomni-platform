"""CALENDAR in a real browser (owner, 29 December 2026): the month and the year are chosen directly, the arrows go one month back and forward, a
period follows on the same calendar, typing counts too, and the calendar stays inside the screen in every kind of writing."""
import importlib.util
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = "file://" + os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-account-site.html")
PUT = """()=>{const s=(document.querySelector('#screen')||document.querySelector('[data-interface]'));window.__ev=[];const d=document.createElement('div');d.id='tt';d.style.cssText='padding:16px;display:grid;gap:12px;max-inline-size:420px';
d.innerHTML='<label for="t-from">First</label><input id="t-from" value="2027-01-31" min="2026-12-05" placeholder="2027-01-01"><label for="t-until">Last</label><input id="t-until" placeholder="2027-12-31"><label for="t-w">When</label><input id="t-w" data-date="when"><label for="t-m">Month</label><input id="t-m" placeholder="e.g. 2027-01"><label for="t-c">Closed</label><input id="t-c" placeholder="2027-12-25, 2028-01-01"><label for="t-b">Born</label><input id="t-b" placeholder="1994-05-30" data-year>';
document.querySelector('#tt')?.remove();s.prepend(d);s.scrollTop=0;d.addEventListener('change',e=>__ev.push(e.target.id+'='+e.target.value))}"""


@unittest.skipIf(importlib.util.find_spec("playwright") is None, "needs the browser (CI layout job)")
class CalendarBrowser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from playwright.sync_api import sync_playwright
        cls.p = sync_playwright().start(); cls.addClassCleanup(cls.p.stop)
        cls.b = cls.p.chromium.launch(); cls.addClassCleanup(cls.b.close)

    def page(self, lang="en", size=""):
        g = self.b.new_page(viewport={"width": 1300, "height": 950}); self.addCleanup(g.close); self.errors = []; g.on("pageerror", lambda e: self.errors.append(str(e)))
        g.goto(PAGE); g.wait_for_selector("#cLang", state="attached"); g.wait_for_timeout(600)
        for sel, v in (("#cLang", lang), ("#cSize", size)):
            if v: g.eval_on_selector(sel, "(e,v)=>{e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}", v); g.wait_for_timeout(500)
        g.evaluate(PUT); g.wait_for_timeout(100); return g

    def test_month_and_year_directly_arrows_and_a_period(self):
        g = self.page(); g.click(".cd-box:has(#t-from) .cd-open")
        g.click('[data-cd="months"]'); g.click('[data-cd="m:3"]'); g.click('[data-cd="years"]'); g.click('[data-cd="y:2028"]')            # March 2028
        g.click('[data-cd="next"]'); g.click('[data-cd="next"]'); g.click('[data-cd="prev"]'); g.click('[data-cd="day:2028-04-12"]')        # two on, one back: April
        self.assertEqual(g.evaluate("__ev"), ["t-from=2028-04-12"])
        g.wait_for_selector(".cd-box:has(#t-until) .cd-pop"); g.keyboard.press("ArrowDown"); g.keyboard.press("Enter")                      # the last day follows by itself: one week later
        self.assertEqual(g.evaluate("__ev"), ["t-from=2028-04-12", "t-until=2028-04-19"]); self.assertEqual(g.locator(".cd-pop").count(), 0)
        g.click(".cd-box:has(#t-from) .cd-open"); self.assertEqual(g.locator(".cd-grid td.in").count(), 8); self.assertEqual(self.errors, [])       # the 12th to the 19th are marked

    def test_a_closed_day_says_why(self):
        g = self.page(); g.fill("#t-from", "2026-12-20"); g.click(".cd-box:has(#t-from) .cd-open"); self.assertEqual(g.locator('[data-cd="prev"]').is_disabled(), True)
        g.click('[data-cd="day:2026-12-04"]', force=True); self.assertIn("12/05/2026", g.inner_text(".cd-note")); self.assertEqual(g.evaluate("document.querySelector('#t-from').value"), "2026-12-20")

    def test_typing_counts_and_half_a_date_is_told(self):
        g = self.page(); g.fill("#t-w", "5/6/2027 2:30 pm"); g.keyboard.press("Tab"); g.fill("#t-m", "3/2027"); g.keyboard.press("Tab"); g.fill("#t-b", "1961"); g.keyboard.press("Tab")
        self.assertEqual(g.evaluate("['t-w','t-m','t-b'].map(i=>document.getElementById(i).value)"), ["2027-05-06T14:30", "2027-03", "1961"]); self.assertEqual(g.locator(".cd-why").count(), 0)
        g.fill("#t-until", "31 of June"); g.keyboard.press("Tab"); self.assertEqual(g.locator(".cd-box:has(#t-until) .cd-why").count(), 1)

    def test_a_day_with_a_time_a_month_and_several_days(self):
        g = self.page(); g.fill("#t-w", "2027-05-06 09:00"); g.click(".cd-box:has(#t-w) .cd-open"); g.click('[data-cd="day:2027-05-07"]'); g.fill('[data-cd="time"]', "16:45"); g.click('[data-cd="done"]')
        g.click(".cd-box:has(#t-m) .cd-open"); g.click('[data-cd="years"]'); g.click('[data-cd="y:2029"]'); g.click('[data-cd="m:2"]')
        g.fill("#t-c", "2027-12-25"); g.click(".cd-box:has(#t-c) .cd-open"); g.click('[data-cd="day:2027-12-26"]'); g.click('[data-cd="day:2027-12-31"]'); g.click('[data-cd="day:2027-12-25"]'); g.click('[data-cd="done"]')
        self.assertEqual(g.evaluate("['t-w','t-m','t-c'].map(i=>document.getElementById(i).value)"), ["2027-05-07T16:45", "2029-02", "2027-12-26, 2027-12-31"]); self.assertEqual(self.errors, [])

    def test_buttons_alone_work_it_and_back_closes_it(self):
        """A kiosk with a buttons-only screen: OK opens the calendar on the chosen day, the arrows go through it, OK takes a day, Back closes it first."""
        g = self.b.new_page(viewport={"width": 1500, "height": 1100}); self.addCleanup(g.close); g.goto(PAGE.replace("account-site", "lynk-kiosk")); g.wait_for_selector('select[data-ctl="version"]', state="attached"); g.wait_for_timeout(500)
        g.eval_on_selector('select[data-ctl="version"]', "e=>{e.value='non_touch';e.dispatchEvent(new Event('change',{bubbles:true}))}"); g.wait_for_timeout(300); g.evaluate(PUT); g.wait_for_timeout(100)
        g.evaluate("document.querySelector('#t-from').focus()"); g.keyboard.press("Enter"); self.assertEqual(g.evaluate("document.activeElement.dataset.cd"), "day:2027-01-31")
        g.keyboard.press("ArrowUp"); self.assertEqual(g.evaluate("document.activeElement.dataset.cd"), "day:2027-01-24"); g.keyboard.press("Enter"); g.wait_for_timeout(100)
        self.assertEqual(g.evaluate("document.querySelector('#t-from').value"), "2027-01-24"); g.keyboard.press("Escape"); self.assertEqual(g.locator(".cd-pop").count(), 0)

    def test_it_stays_inside_the_screen_in_every_kind_of_writing(self):
        for lang in ("en", "ar", "ta", "de", "th", "rw", "yo", "zh-Hans"):
            for size in ("phone", ""):
                with self.subTest(lang=lang, size=size):
                    g = self.page(lang, size)
                    for box in ("t-from", "t-m", "t-c"):
                        g.click(f".cd-box:has(#{box}) .cd-open"); g.wait_for_timeout(60)
                        for view in (["years"] if box == "t-m" else ["", "months", "years"]):
                            if view: g.click(f'[data-cd="{view}"]'); g.wait_for_timeout(40)
                            bad = g.evaluate("""()=>{const p=document.querySelector('.cd-pop'),r=p.getBoundingClientRect(),s=(document.querySelector('#screen')||document.querySelector('[data-interface]')).getBoundingClientRect(),o=[];if(r.left<s.left-1||r.right>s.right+1)o.push('outside '+[r.left,r.right,s.left,s.right].map(Math.round));
                              for(const b of p.querySelectorAll('button,th'))if(b.scrollWidth>b.clientWidth+1&&b.getClientRects().length)o.push('cut '+b.textContent.slice(0,20));return o}""")
                            self.assertEqual(bad, [], f"{box} {view}")
                            if view: g.click(f'[data-cd="{view}"]')
                        g.keyboard.press("Escape")
                    self.assertEqual(self.errors, []); g.close()


if __name__ == "__main__":
    unittest.main()
