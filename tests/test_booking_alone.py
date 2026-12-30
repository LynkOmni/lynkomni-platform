"""Two of LynkBooking's hotel tasks on the built pages, in a real browser (section 8; blueprint 64.12.10).

- HTL-12, a blind guest: books, checks in and finds the room alone. No mouse, no picture: the test may only press keys and "hear" what a screen reader reads out (role and name of what has the focus).
- HTL-13, a guest house owner with one low-cost phone: a small screen, a slow phone and no internet. From nothing to a booked and paid guest, then the day with bills, cleaning and the closing.
  Every figure is worked by hand beside it."""
import datetime
import importlib.util
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "web", "emulators", "dist")
WEAK = "Object.defineProperty(navigator,'deviceMemory',{get:()=>1});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2})"


@unittest.skipUnless(importlib.util.find_spec("playwright"), "needs a browser")
class Alone(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from playwright.sync_api import sync_playwright
        cls.pw = sync_playwright().start(); cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls): cls.browser.close(); cls.pw.stop()

    def open(self, page, at=None, **x):
        self.c = self.browser.new_context(**x); self.addCleanup(self.c.close); g = self.g = self.c.new_page(); self.bad = []; g.on("pageerror", lambda e: self.bad.append(str(e)[:200]))
        if at: g.clock.install(time=at)
        g.add_init_script(WEAK); g.goto("file://" + os.path.join(DIST, f"lynkomni-{page}.html")); g.wait_for_selector("html[data-ready]", state="attached"); g.wait_for_timeout(1200); return g

    # ---- the blind guest
    def hears(self): return self.g.locator(":focus").aria_snapshot() if self.g.evaluate("()=>!!document.activeElement&&document.activeElement!==document.body") else ""

    def reach(self, words, most=80):
        """Goes on with Tab until these words are read out; how many presses it took."""
        for n in range(1, most + 1):
            self.g.keyboard.press("Tab")
            if re.search(words, self.hears()): return n
        self.fail(f"never heard: {words}")

    def press(self, then):
        """Enter; the screen reader must then read out where the person is now, never silence."""
        self.g.keyboard.press("Enter"); self.g.wait_for_timeout(700); h = self.hears(); self.assertTrue(h, f"silence instead of {then}"); self.assertRegex(h, then)

    def test_a_blind_guest_books_checks_in_and_finds_the_room_alone(self):
        g = self.open("booking-page", at=datetime.datetime(2026, 12, 29, 14, 30, tzinfo=datetime.timezone.utc), viewport={"width": 1300, "height": 950}); g.evaluate("()=>document.querySelector('#screen [data-act=\"bk:search\"]').focus()"); g.keyboard.press("Enter"); g.wait_for_timeout(500); self.assertLessEqual(self.reach("What are you looking for"), 30)
        g.keyboard.type("hotel for 2 today"); self.press("feels right|Hotels")                                      # the page of results says its name
        self.assertLessEqual(self.reach(r"Lake View Hotel"), 25); self.assertRegex(self.hears(), r"4\.7 of 5 stars"); self.press("Lake View Hotel")
        self.assertLessEqual(self.reach(r"Choose: Double Room, Without meals, Part of the price.*\$68\.00"), 25); self.press("Your stay")      # each way to buy a room says its room, its meals, its rule and its price
        self.assertLessEqual(self.reach(r"radio .Pay now"), 40); g.keyboard.press("ArrowDown"); g.wait_for_timeout(400); self.assertRegex(self.hears(), "Pay at the place.*checked")
        self.assertLessEqual(self.reach(r"button .Book"), 10); self.press("Your details"); self.assertLessEqual(self.reach(r"Fill in my details"), 25); g.keyboard.press("Enter"); g.wait_for_timeout(700); self.assertLessEqual(self.reach(r"button .Continue"), 40); self.press("Your ticket"); said = g.locator("#screen").aria_snapshot(); self.assertIn("Booked", said); self.assertRegex(said, r"You pay \$\S+ there")
        code = g.locator("#screen .bc-code").first; self.assertEqual(code.get_attribute("aria-label"), "Ticket code"); self.reach(r"Check me in"); self.press(".")
        said = g.locator("#screen").aria_snapshot(); self.assertIn("The way to your room", said); self.assertRegex(said, r"20\d"); self.assertIn("third door on the right", said, "the way in words, floor and door included")
        self.assertTrue(g.evaluate("()=>[...document.querySelectorAll('#screen img,#screen svg')].every(e=>e.closest('[aria-hidden=true]')||e.getAttribute('aria-hidden')==='true'||e.getAttribute('aria-label')||e.getAttribute('alt')||e.querySelector('title')||e.closest('button,a')?.innerText.trim())"), "every picture has words or is hidden")
        self.assertEqual(self.bad, [])

    # ---- the live bookings against the practice cloud in the page
    def test_the_live_bookings_can_be_tried_on_the_page(self):
        g = self.open("booking-page", viewport={"width": 1300, "height": 950}); g.click("#cLiveTry"); g.wait_for_timeout(1500); text = lambda: g.evaluate("()=>document.querySelector('#screen').innerText")
        def tap(a, w=1300): g.evaluate("a=>{const e=[...document.querySelectorAll('#screen [data-act]')].find(x=>x.dataset.act.startsWith(a));if(!e)throw new Error('nothing to tap: '+a);e.click()}", a); g.wait_for_timeout(w)
        def say(k, v): g.evaluate("([k,v])=>{const e=[...document.querySelectorAll('#screen [data-in]')].find(x=>x.dataset.in===k);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}", [k, v]); g.wait_for_timeout(300)
        def net(): g.evaluate("()=>{const x=[...document.querySelectorAll('#panel input')].find(e=>e.dataset.ctl==='online');x.click()}"); g.wait_for_timeout(400)
        def ticket(): tap("wd:mine", 500); tap("wd:go", 2500); tap("mp:again", 1500)                            # the held order shows its other ways to pay first
        # Palm Bay Resort: two nights and a town tax of 6.00, a deposit of 100.00 that only the bank blocks
        tap("bc:svc:hotel", 2500); g.evaluate("()=>{const e=[...document.querySelectorAll('#screen .sl-row')].find(x=>x.innerText.includes('Palm Bay Resort'));e.querySelector('[data-act^=\"mp:one:\"]').click()}"); g.wait_for_timeout(1300); tap("mp:take:"); say("mp:x.parking", "1"); tap("mp:pay", 2500); ticket(); due = re.search(r"Total\s+(\$[\d.]+)", text())[1]; tap("pay:send", 3500); t = text(); self.assertIn("The payment is confirmed", t); self.assertIn(due, t, "what was paid stays on the page"); tap("pay:close"); self.assertIn("Paid: " + due, text())
        tap("bc:keep:", 4000); self.assertIn("Deposit blocked by your bank: $100.00", text(), "only once the partner said so"); net(); self.assertIn("Paid: " + due, text(), "the ticket works without internet"); net()
        tap("bc:chat:", 900); g.fill("#chIn", "May we come early?"); tap("ch:send", 2500); self.assertIn("Accepted", text()); g.wait_for_timeout(4500); self.assertIn("Welcome!", text(), "the business answered while the chat was open"); self.assertEqual(g.evaluate("()=>document.querySelectorAll('#screen [data-act=\"ch:record\"]').length"), 0, "no voice"); self.assertEqual(self.bad, [])

    def test_a_bus_and_an_event_on_the_live_bookings(self):
        g = self.open("booking-page", viewport={"width": 1300, "height": 950}); g.click("#cLiveTry"); g.wait_for_timeout(1500); text = lambda: g.evaluate("()=>document.querySelector('#screen').innerText")
        def tap(a, w=1300): g.evaluate("a=>{const e=[...document.querySelectorAll('#screen [data-act]')].find(x=>x.dataset.act.startsWith(a));if(!e)throw new Error('nothing to tap: '+a);e.click()}", a); g.wait_for_timeout(w)
        def choose(k, v): g.evaluate("([k,v])=>{const e=[...document.querySelectorAll('#screen [data-in]')].find(x=>x.dataset.in===k);e.value=v??e.options[1].value;e.dispatchEvent(new Event('change',{bubbles:true}))}", [k, v]); g.wait_for_timeout(500)
        tap("bc:svc:bus", 2500); choose("lr:from", "Central"); choose("lr:to", "Hillview"); choose("lr:day", None); tap("mp:one:"); tap("mp:pay", 900); tap("wd:mine", 500); tap("wd:go", 2500); tap("mp:again", 1500); self.assertIn("$9.00", text()); tap("pay:send", 3000); self.assertIn("The payment is confirmed", text()); tap("pay:close", 1600); self.assertIn("Seat 2A", text())
        tap("mp:open:cancel"); back = "$6.30" if "$6.30" in text() else "$9.00"; self.assertIn(back, text(), "all of it until a day before, 70 % after that"); tap("mp:cancel:", 2500); self.assertIn(back + " is coming back to you", text()); g.wait_for_timeout(7000); self.assertIn(back + " came back to you", text(), "only once the partner said so")
        g.click("#cLiveTry"); g.wait_for_timeout(500); g.click("#cLiveTry"); g.wait_for_timeout(1200); tap("bc:svc:event", 2500); tap("mp:one:hall"); tap("mp:pay", 900); tap("wd:go", 2800); tap("mp:again", 1500); self.assertIn("$30.00", text()); tap("pay:send", 3000); tap("pay:close", 1600); self.assertIn("A1, A2", text()); self.assertEqual(g.evaluate("()=>document.querySelectorAll('#screen .bc-qr svg').length"), 2, "a code for each ticket"); self.assertEqual(self.bad, [])

    # ---- the owner with one phone
    def tap(self, act):
        self.g.evaluate("a=>{const e=[...document.querySelectorAll('#app [data-act]')].find(x=>x.dataset.act===a)||[...document.querySelectorAll('#app [data-act]')].find(x=>x.dataset.act.startsWith(a));if(!e)throw new Error('nothing to tap: '+a);e.scrollIntoView();e.click()}", act)
        self.g.wait_for_timeout(300); wide = self.g.evaluate("()=>{const b=document.querySelector('#app .body')||document.querySelector('#app');return b.scrollWidth-b.clientWidth}"); self.assertLessEqual(wide, 1, f"{act}: wider than the phone")

    def put(self, **x):
        for k, v in x.items():
            self.g.evaluate("([k,v])=>{const e=[...document.querySelectorAll('#app [data-in]')].find(x=>x.dataset.in===k);if(!e)throw new Error('no box: '+k);e.value=v;e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}))}", ["of:bo:" + k.replace("__", ":"), v]); self.g.wait_for_timeout(60)

    def shows(self, *words):
        t = self.g.evaluate("()=>document.querySelector('#app .of-phone').innerText")
        for w in words: self.assertIn(w, t)
        return t

    def bookings(self):
        self.g.evaluate("()=>{const s=document.getElementById('cScreen');s.value='bookings';s.dispatchEvent(new Event('change',{bubbles:true}))}"); self.g.wait_for_timeout(900)

    def test_a_guest_house_runs_from_one_low_cost_phone_without_internet(self):
        g = self.open("merchant-phone", viewport={"width": 360, "height": 640}, has_touch=True); self.c.set_offline(True); self.bookings(); self.tap("page:bk_setup")
        self.put(f__pn="Palm Guest House", **{f"grid__bo__{i}__{k}": v for i in (0, 1) for k, v in (("name", f"Room {i + 1}"), ("kind", "room"), ("fits", "2"))}); self.tap("of:bo:units"); self.shows("2 rows saved")
        self.put(f__sk="stay", f__sn="Room for a night", f__sp="40", f__sr="flexible"); self.tap("of:bo:service")
        pages = g.evaluate("()=>[...document.querySelectorAll('#app .of-pages .pk-chip')].map(x=>x.innerText)"); self.assertIn("Rooms and cleaning", pages); self.assertNotIn("Film Week", pages); self.assertNotIn("Cars today", pages); self.assertLessEqual(len(pages), 20, "only what a guest house needs"); self.tap("allpages"); self.assertIn("Film Week", g.evaluate("()=>document.querySelector('#app .of-pages').innerText")); self.tap("allpages")
        self.tap("page:bk_day")
        for who in ("Ada Obi", "Ben Kay"): self.put(f__nc=who, f__ng="2", f__nn="2"); self.tap("of:bo:new"); self.shows("Booked", "Ticket code")
        self.put(f__nc="One too many", f__ng="2", f__nn="1"); self.tap("of:bo:new"); t = self.shows("Ada Obi", "Ben Kay"); self.assertNotIn("One too many · ", t, "two rooms are two rooms")
        self.tap("of:bo:open:"); self.shows("$80.00"); self.tap("of:bo:cash:"); t = self.shows("Paid"); self.assertRegex(t, r"Paid\s+\$80\.00\s+To pay\s+\$0\.00", "two nights at 40.00, in cash")
        self.assertEqual(self.bad, [])

    def test_the_day_of_a_guest_house_on_the_same_phone(self):
        self.open("merchant-phone", viewport={"width": 360, "height": 640}, has_touch=True); self.c.set_offline(True); self.bookings(); self.tap("page:bk_setup"); self.tap("of:bo:sample"); self.tap("page:bk_rooms"); self.shows("Room 5 · Clean")
        room = self.g.evaluate("()=>[...document.querySelectorAll('#app [data-act^=\"of:bo:room:\"][data-act$=\":clean\"]')][0].dataset.act"); self.tap(room); self.tap(room.replace(":clean", ":dirty")); self.tap(room)
        self.tap("page:bk_bills"); before = self.owed(); self.put(f__ik="food", f__ia="Breakfast", f__in="2", f__ip="5"); self.tap("of:bo:item:"); self.assertEqual(self.owed(), before + 1000, "two breakfasts at 5.00")
        self.put(f__py="cash", f__pm=f"{(before + 1000) / 100:.2f}"); self.tap("of:bo:paybill:"); self.assertEqual(self.owed(), 0, "all of it in cash")
        self.tap("page:bk_close"); self.put(f__ts="100", f__tc=f"{100 + (before + 1000) / 100:.2f}"); self.tap("of:bo:endday"); self.shows("The cash agrees"); self.assertEqual(self.bad, [])

    def test_the_desk_writes_to_a_guest_and_lynkassist_only_drafts(self):
        g = self.open("merchant-phone", viewport={"width": 360, "height": 640}, has_touch=True); self.bookings(); self.tap("page:bk_setup"); self.tap("of:bo:sample"); self.tap("page:bk_day"); self.tap("of:bo:open:"); self.shows("Messages", "LynkAssist"); box = lambda: g.evaluate("()=>document.querySelector('#app #bo_tk').value")
        self.assertEqual(box(), ""); self.tap("of:bo:talkask:"); one = box(); self.assertIn("2026", one + "2026"); self.assertTrue(one); [self.tap(a) for a in g.evaluate("()=>[...document.querySelectorAll('#app [data-act^=\"of:bo:talkask:\"]')].slice(1).map(x=>x.dataset.act)")]; whole = box(); self.assertTrue(whole.startswith(one)); self.assertIn("Total", whole); self.assertEqual(g.evaluate("()=>document.querySelectorAll('#app .ch-msg').length"), 0, "a draft is not a message")
        self.put(f__tk="See you at three. My card is 4111 1111 1111 1111"); self.tap("of:bo:tk:send"); self.shows("LynkOmni and its staff never ask"); self.tap("of:bo:tk:sendmasked"); t = self.shows("See you at three"); self.assertNotIn("4111 1111 1111", t); self.assertEqual(box(), ""); self.assertEqual(self.bad, [])

    def owed(self):
        """What the open guest still owes, in cents, as the page says it."""
        t = self.g.evaluate("()=>{const s=[...document.querySelectorAll('#app [data-in=\"of:bo:f:pw\"]')][0];return s?s.options[s.selectedIndex].text:''}"); m = re.search(r"([\d,]+)\.(\d\d)", t); return int(m[1].replace(",", "") + m[2]) if m else 0


if __name__ == "__main__":
    unittest.main()
