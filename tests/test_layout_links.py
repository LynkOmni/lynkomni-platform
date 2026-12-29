"""LynkLayout with everything else, and alone (services/layout_links.py, layout_automations.py, assist_layout.py; LL piece 11)."""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services.assist_layout import LayoutAssist  # noqa: E402
from services.layout_links import LINKS  # noqa: E402
from services.layouts import Refused  # noqa: E402
from services.platform import Platform  # noqa: E402

D, T = 20900, 20900 * 86400
NEED = {"people": 200, "w": 2400, "h": 1800}
HALL = {"most": 260, "w": 3000, "h": 2600, "price": 100000, "free_days": 30, "keep_bp": 3000}


class Links(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.O = self.p.layout_orders; self.L = self.p.layout_links; [self.p.shared.set_role(m, "own", "owner", "x") for m in ("hall", "chairs", "me", "plan")]
        self.hall = self.O.hall("hall", "own", "a", HALL); self.ch = self.p.supply.put("chairs", "own", {"id": "chair", "item": "chair", "name": "Chair", "have": 200, "price": 300, "gap": 1}, T)["id"]
        self.lay = self.p.saved_layouts.save("me", "own", {"kind": "wedding", "name": "W", "parts": [], "sections": [], "guests": [], "at_table": {}}, T); self.said = []; self.p.notifier.notify = lambda kind, who, key, now=None, **k: self.said.append((kind, who))
        self.parts = {"hall": {"earning": "E2", "seller": "hall", "hall": self.hall}, "chairs": {"earning": "E1h", "seller": "chairs", "things": {self.ch: 200}}}

    def refused(self, why, f, *a, **k):
        with self.assertRaises(Refused) as c: f(*a, **k)
        self.assertEqual(c.exception.why, why)

    def test_every_link_can_be_switched_off_and_the_layout_still_works_alone(self):
        for i in LINKS: self.L.set("me", "own", i, False)
        self.assertEqual(set(self.L.shown("me").values()), {False}); self.refused("off", self.O.make, "x", "ama", D + 9, NEED, "", self.parts, layout=("me", self.lay), now=T); self.assertFalse(self.p.layout_ads.may("E9", "me", "wedding"))
        x = self.p.saved_layouts.save("me", "own", {"kind": "wedding", "name": "Alone", "parts": [], "sections": [], "guests": [], "at_table": {}}, T); self.assertEqual(self.p.saved_layouts.use("me", "own", x, T)["name"], "Alone"); self.p.saved_layouts.share("me", "own", [x], T)
        self.L.set("me", "own", "sellers", True); self.O.make("x", "ama", D + 9, NEED, "", self.parts, layout=("me", self.lay), now=T); self.L.set("hall", "own", "sellers", False); self.refused("off", self.O.make, "y", "ama", D + 9, NEED, "", self.parts, now=T)
        self.p.shared.set_role("me", "st", "staff", "own"); self.refused("not_allowed", self.L.set, "me", "st", "ads", True)

    def test_a_question_in_chat_only_after_send(self):
        self.O.make("x", "ama", D + 9, NEED, "", self.parts, now=T); self.assertIsNone(self.L.ask("x", "hall", "ama")); self.O.send("x", "ama", T); c = self.L.ask("x", "hall", "ama"); self.assertTrue(c); self.assertEqual(self.L.ask("x", "hall", "ama"), c); self.refused("none", self.L.ask, "x", "hall", "leo")
        self.L.set("chairs", "own", "chat", False); self.assertIsNone(self.L.ask("x", "chairs", "ama")); self.assertNotIn("ama", str(self.p.office_chat.convs.get(c)))

    def test_it_tells_once_and_does_nothing_itself(self):
        A = self.p.layout_auto; self.O.make("x", "ama", D + 9, NEED, "", self.parts, now=T); self.O.send("x", "ama", T); self.assertEqual(A.tick(T + 3600), 0); A.tick(T + 86400); A.tick(T + 90000); self.assertEqual(sorted(self.said), sorted([("layout_answer_waits", "hall"), ("layout_answer_waits", "chairs")] + [("layout_answer_waits", "ama")] * 2))
        for x in ("hall", "chairs"): a = self.O.asked(x, "own")[0]; self.O.reply(x, "own", a["ref"], a["terms"]["share"], now=T)
        n = self.O.pay("x", "ama", 160000, T); self.O.paid("x", "p", n, T); self.said.clear(); A.tick(T + 10 * 86400); A.tick(T + 11 * 86400); self.assertEqual(self.said, [("layout_things_back", "ama")]); self.assertEqual({p["state"] for p in self.O._get("x")["order"]["parts"]}, {"booked"})
        self.said.clear(); A.free = lambda t: [["hall", "ev", D + 21, 40], ["hall", "far", D + 30, 9], ["hall", "none", D + 21, 0]]; t = (D + 21) * 86400 - 7200 - 3600; A.tick(t); A.tick(t); self.assertEqual(self.said, [("layout_fill_places", "hall")])

    def test_planner_work_waits_for_the_hosts_own_word(self):
        k = self.p.layout_sellers.planner("plan", "own", "p", 20000); self.O.make("p", "ama", D, NEED, "", {"a": {"earning": "E7", "seller": "plan", "list": k}}, now=T); self.O.send("p", "ama", T); self.O.reply("plan", "own", "p|a", 1600, now=T); self.O.pay("p", "ama", 20000, T); self.O.paid("p", "z", 20000, T); self.said.clear()
        self.p.layout_auto.tick(T + 3 * 86400); self.assertEqual(self.said, []); [self.p.layout_auto.tick(T + 4 * 86400) for _ in "ab"]; self.assertEqual(self.said, [("layout_work_good", "ama")]); self.assertEqual(self.p.layout_money.count()["USD"]["income"], 0)

    def test_the_assistant_prepares_and_the_person_presses(self):
        a = LayoutAssist(self.p.account, self.p); r = a.do("ama", "layout_find_sellers", need=NEED, day=D + 9, now=T); self.assertEqual(r["result"]["halls"], [{"id": self.hall, "price": 100000}])
        kw = dict(ref="z", day=D + 9, need=NEED, area="Lakeside", parts=self.parts, now=T); r = a.do("ama", "layout_prepare_order", **kw); self.assertFalse(r["run"]); self.assertIsNone(self.O.o.get("z")); r = a.do("ama", "layout_prepare_order", confirmed=True, **kw)
        self.assertEqual((r["result"]["total"], r["result"]["sent"], r["result"]["paid"]), (160000, False, False)); self.assertEqual(self.O.asked("hall", "own"), []); self.L.set("me", "own", "assist", False)
        with self.assertRaises(ValueError): a.do("ama", "layout_find_sellers", need=NEED, day=D + 9, layout=("me", "l"), now=T)

    def test_no_layout_action_moves_money(self):
        import json
        acts = {x["id"]: x for x in json.load(open(os.path.join(ROOT, "catalog", "assist.v1.json"), encoding="utf-8"))["actions"]}
        self.assertEqual([acts[i]["touches"] for i in ("layout_find_sellers", "layout_prepare_order", "layout_explain_bill")], [[], [], []])


if __name__ == "__main__": unittest.main()
