"""Lists of people who said yes (LynkAds; build section 12). Worked by hand."""
import hashlib, json, unittest

from core.ad_formats import R
from services.ad_lists import mark
from services.control import COMPANY
from tests.test_ad_automations import BRIEF, T0, World as Base, ran

DAY = 86400


class Lists(Base):
    def setUp(self):
        super().setUp(); self.l, self.m = self.x.lists, self.x.world["meta"]; crm = self.p.crm; self.least, R["lists"]["least"] = R["lists"]["least"], 3; self.addCleanup(lambda: R["lists"].update(least=self.least))
        self.people = [crm.create("m1", "server", "customer", name=f"P{n}", email=f"P{n}@Mail.example ", phone="+250 788 000 00" + str(n) if n == 0 else None) for n in range(5)]
        for r in self.people[:4]: self.l.say("m1", r, ["meta"], words="v1", now=T0)
    def make(self, kind="show", about="L1", rids=None): return self.l.make("una", "Buyers", "meta", kind, self.people if rids is None else rids, about, T0)

    def test_the_mark_is_the_sum_the_platforms_match_on(self):
        self.assertEqual(mark("email", " Ana@Mail.Example "), hashlib.sha256(b"ana@mail.example").hexdigest()); self.assertEqual(mark("phone", "+250 788-123 456"), hashlib.sha256(b"250788123456").hexdigest())

    def test_only_a_yes_to_exactly_this_platform(self):
        i, n = self.make(); self.assertEqual(n, {"on": 4, "no_yes": 1}); there = next(iter(self.m.lists.values())); self.assertEqual(len(there), 5)          # four emails and one number
        self.assertTrue(all(len(x) == 64 for x in there)); self.assertEqual(self.l.make("una", "G", "google", "show", self.people, now=T0)[1], {"on": 0, "no_yes": 5})
        with self.assertRaises(ValueError): self.l.say("m1", self.people[4], ["lynkomni"], words="v1")
        with self.assertRaises(ValueError): self.l.say("m1", self.people[4], ["meta"])                 # a yes without the words it was given to is no yes
        log = json.dumps([e["payload"] for e in self.p.c.store.of(COMPANY, "adlist.made", "adlist.said")]); self.assertNotIn(self.people[0], log); self.assertNotIn("Buyers", log)
        self.assertNotIn(self.people[0], json.dumps(self.l.rows("una")))

    def test_a_no_in_lynkcrm_leaves_every_list_and_is_asked_until_confirmed(self):
        i, _ = self.make(); r = self.people[0]; self.tick(at=T0); self.m.down = True; self.p.crm.consent("m1", r, "email", False)
        got = ran(self.tick(at=T0 + 3600), "ads-yes-withdrawn"); self.assertEqual(got["people"], 1); self.assertEqual(len(next(iter(self.m.lists.values()))), 5); self.assertIsNone(self.l.off[0]["done"]); self.assertEqual(self.l.rows("una")[0]["waits"], 1)
        self.m.down = False; self.tick(at=T0 + 7200); self.assertEqual(len(next(iter(self.m.lists.values()))), 3); self.assertEqual(self.l.off[0]["done"], T0 + 7200); self.assertNotIn("rid", self.l.off[0])
        self.assertEqual(self.l.make("una", "Again", "meta", "show", [r], now=T0)[1], {"on": 0, "no_yes": 1})

    def test_who_just_bought_is_left_out(self):
        show, _ = self.make(); leave, _ = self.make("leave", rids=[]); self.l.say("m1", self.people[1], ["meta"], words="v1", account="buyer-1", now=T0); self.p.flow.set_on("m1", "ads-just-bought", True)
        self.p.market.orders["o1"] = {"id": "o1", "buyer": "buyer-1", "lines": [{"listing": "L1"}]}; ev = lambda n: self.p.flow.on_event("m1", {"id": f"e{n}", "type": "MarketOrderPlaced", "payload": {"order_id": "o1"}}, now=T0)  # noqa: E731
        self.assertEqual(ran(ev(1), "ads-just-bought")["lists"], [show]); self.assertEqual([r["on"] for r in self.l.rows("una")], [3, 1]); self.assertIsNone(ran(ev(2), "ads-just-bought"))
        self.assertEqual({k: len(v) for k, v in self.m.lists.items()}, {"people-1": 4, "people-2": 1})

    def test_a_campaign_uses_a_list_only_where_it_may(self):
        i, _ = self.make(); d = T0 // DAY
        go = lambda fm, lst, **k: self.x.campaign("una", {"name": "B", "goal": "visits", "total": 5000, "start": d, "end": d + 6, "groups": [{"formats": fm, "weight": 1, "hours": [], "who": {"countries": ["RW"], "lists": [lst]}}]}, {**BRIEF, "files": [{"w": 1600, "h": 1600}]}, today=d, **k)  # noqa: E731
        self.assertEqual(go(["google_search"], i)[1], [[0, "who", "choice", "google", "lists", "list"]]); self.assertEqual(go(["lynk_words"], i)[1], [[0, "who", "choice", "lynkomni", "lists", "platform"]]); self.assertEqual(go(["meta_feed"], "nope")[1], [[0, "who", "list"]])
        few, _ = self.make(rids=self.people[:2]); self.assertEqual(go(["meta_feed"], few)[1], [[0, "who", "list_few"]])
        c, bad, left = go(["meta_feed"], i); self.assertEqual((bad, left), ([], {})); self.assertEqual(self.m.camps[self.x.camps[c]["refs"]["meta"]]["sent"][0]["who"]["lists"], [{"ref": "people-1", "kind": "show"}])

    def test_leaving_a_platform_takes_everybody_off_first(self):
        self.make(); self.m.down = True; self.assertEqual(self.x.leave("una", "meta"), "running"); self.m.down = False; self.assertEqual(self.x.leave("una", "meta"), ""); self.assertEqual(self.m.lists["people-1"], set()); self.assertEqual(self.l.rows("una"), [])


if __name__ == "__main__": unittest.main()
