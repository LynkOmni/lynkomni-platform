"""The one door between LynkLayout's pages and the cloud (services/layout_door.py; section 8)."""
import copy
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services.platform import Platform  # noqa: E402
from tools.layouts_vectors import BOOKS  # noqa: E402

T, D, M = 1769817600, 86400, "m1"


class Door(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); self.p = Platform(); self.L = self.p.layout_door
        for who, role in (("own", "owner"), ("man", "manager"), ("ser", "staff")): self.p.shared.set_role(M, who, role, "x")
        self.p.shared.set_role("other", "else", "owner", "x"); self.hall = {**copy.deepcopy(BOOKS[0]), "guests": [], "at_table": {}}

    def ask(self, op, who="own", m=M, now=T, **a): return self.L.call(who, m, op, a, now)

    def test_vectors_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "layout_door_vectors.py"), "--check"], capture_output=True).returncode, 0)

    def test_what_only_the_partner_or_a_person_at_lynkomni_says_has_no_way_in(self):
        for op in ("paid", "given_back", "decide", "not_paid", "tick", "lapsed", "fail", "done", "arrive", "call", "_save"): self.assertEqual(self.ask(op, ok=True), {"ok": False, "why": "none"}, op)
        self.assertEqual(self.L.call("own", M, "list", [1], T)["why"], "none"); self.assertEqual(self.ask("save", key="a", book=5)["ok"], False); self.assertEqual(self.ask("use", id="L1", at="x")["ok"], False)

    def test_a_save_sent_twice_is_one_layout_and_nobody_reaches_anothers(self):
        a = self.ask("save", key="k", book=self.hall)["id"]; self.assertEqual(self.ask("save", key="k", book=self.hall)["id"], a); self.assertEqual(len(self.ask("list")["layouts"]), 1)
        for op, x in (("open", {"id": a}), ("drop", {"id": a}), ("file", {"id": a, "folder": "x"}), ("save", {"key": "z", "id": a, "book": self.hall}), ("list", {})):
            self.assertEqual(self.L.call("else", M, op, x, T), {"ok": False, "why": "not_allowed"} if op != "save" else self.L.call("else", M, op, x, T)); self.assertFalse(self.L.call("else", M, op, x, T)["ok"]); self.assertFalse(self.L.call("ser", M, op, x, T)["ok"])
        self.assertEqual(self.L.call("else", "other", "open", {"id": a}, T), {"ok": False, "why": "none"}); self.assertEqual(self.ask("save", "ama", "ama", key="k", book=self.hall)["id"], "L1")          # a private party belongs to the person

    def test_an_old_use_from_a_device_brings_back_but_never_counts_later_than_now(self):
        i = self.ask("save", key="k", book=self.hall)["id"]; self.ask("drop", id=i, now=T + 5 * D); self.ask("use", id=i, at=T + 4 * D, now=T + 6 * D); l = self.ask("list", now=T + 6 * D)["layouts"][0]
        self.assertEqual((l["last"], "gone" in l), (T + 4 * D, False)); self.ask("use", id=i, at=T + 900 * D, now=T + 7 * D); self.assertEqual(self.ask("list", now=T + 7 * D)["layouts"][0]["last"], T + 7 * D)

    def test_choosing_again_only_ones_own_only_free_places_and_a_wheelchair_place_only_for_who_had_one(self):
        b = {**copy.deepcopy(BOOKS[1]), "guests": [], "at_table": {}}; b["parts"][0]["marks"] = {"0-1": "wheelchair"}; b["parts"][1]["marks"] = {"0-1": "wheelchair"}; from core import layouts as LY
        names = [n for n in LY.names(b, T).values()]; self.p.layouts.arrive(M, "event", "e", "hall", b, now=T); less = copy.deepcopy(b); less["parts"] = less["parts"][1:]; less = LY.keep_names(b, less)
        lost = [n for n in names if n not in LY.names(less, T).values()]; left = sorted(LY.names(less, T).values()); chair = next(n for n in lost if n in self.p.layouts._chairs(b, T)); plain = next(n for n in lost if n not in self.p.layouts._chairs(b, T))
        self.p.layouts.arrive(M, "event", "e", "hall", less, sold=[chair, plain], now=T, holders={chair: "ama", plain: "leo"}); a = self.ask("lost", "ama", "ama")["lost"]; self.assertEqual((len(a), a[0]["places"], "guests" in str(a[0]["shown"]["layout"].get("guests") or "")), (1, [chair], False))
        k = next(iter(self.p.layouts._chairs(less, T))); seat = next(n for n in left if n != k); self.assertEqual(self.ask("choose", "leo", "leo", id=a[0]["id"], places=[k])["why"], "none")
        self.assertEqual(self.ask("choose", "ama", "ama", id=a[0]["id"], places=[seat])["why"], "chair"); self.assertEqual(self.ask("choose", "ama", "ama", id=a[0]["id"], places=[k]), {"ok": True, "state": "moved", "to": [k]})
        z = self.ask("lost", "leo", "leo")["lost"][0]; self.assertEqual(z["taken"], [k]); self.assertEqual(self.ask("choose", "leo", "leo", id=z["id"], places=[k])["why"], "taken"); self.assertEqual(self.ask("choose", "leo", "leo", id=z["id"])["state"], "refund_due"); self.assertEqual(self.ask("lost", "leo", "leo")["lost"], [])

    def test_an_order_is_the_hosts_own_and_where_a_customer_came_from_is_never_the_pages_to_say(self):
        O = self.p.layout_orders; self.p.shared.set_role("hall", "h", "owner", "x"); h = O.hall("hall", "h", "a", {"most": 260, "w": 3000, "h": 2600, "price": 100000, "free_days": 30, "keep_bp": 3000}); day = T // D + 60; need = {"people": 100, "w": 900, "h": 900}
        self.assertEqual([x["id"] for x in self.ask("offers", "ama", "ama", need=need, day=day, cur="USD")["offers"]["hall"]], [h]); r = self.ask("make", "ama", "ama", key="q", day=day, need=need, area="Lakeside", cur="USD", parts={"hall": {"earning": "E2", "seller": "hall", "hall": h, "source": "own_link"}}); ref = r["order"]["ref"]
        self.assertEqual(self.ask("make", "ama", "ama", key="q", day=day, need=need, cur="USD", parts={"hall": {"earning": "E2", "seller": "hall", "hall": h}})["order"]["ref"], ref); self.assertNotIn("source", O._get(ref)["extra"]["hall"])
        self.assertEqual(self.ask("send", "leo", "leo", ref=ref)["why"], "none"); self.assertTrue(self.ask("send", "ama", "ama", ref=ref)["ok"]); q = self.L.call("h", "hall", "asked", {}, T)["asked"][0]; self.assertTrue(q["terms"]["share"]); self.assertNotIn("ama", str(q).replace("Lakeside", ""))
        self.assertTrue(self.L.call("h", "hall", "reply", {"ref": q["ref"], "share": q["terms"]["share"], "yes": True}, T)["ok"]); self.assertEqual(self.ask("pay", "ama", "ama", ref=ref, seen=1)["why"], "changed"); self.assertEqual(self.ask("pay", "ama", "ama", ref=ref, seen=100000)["due"], 100000); self.assertEqual(self.ask("see", "ama", "ama", ref=ref)["order"]["parts"][0]["state"], "waiting")

    def test_a_business_earns_only_with_its_own_layout_and_its_own_prices(self):
        b = {**copy.deepcopy(BOOKS[1]), "guests": [], "at_table": {}}; b["sections"] = [{**x, "price": 1000 * (n + 1)} for n, x in enumerate(b["sections"])]; i = self.ask("save", key="e", book=b)["id"]; L = self.p.layout_sellers
        self.assertEqual(self.ask("earning", id=i)["on"], {}); self.assertEqual(self.ask("earn", "ser", id=i, way="stalls", day=T // D + 9)["why"], "not_allowed"); self.assertEqual(self.L.call("else", "other", "earn", {"id": i, "way": "stalls", "day": T // D + 9}, T)["why"], "none")
        self.assertEqual(self.ask("earn", id=i, way="stalls", day=T // D + 9)["on"], {"stalls": 0}); f = L.free(f"{M}|{i}.stalls", T); from core import layouts as LY
        self.assertEqual((len(f), set(f.values())), (LY.capacity(b, T), {1000, 2000})); self.assertEqual(self.ask("earn", id=i, way="fill", until=0, keep=1)["why"], "late"); self.assertEqual(self.ask("earn", id=i, way="fill", until=1439, keep=1)["on"], {"stalls": 0, "fill": 0})
        h = dict(price=50000, free_days=7, keep_bp=2500, w=900, h=700); self.assertEqual(self.ask("earn", id=i, way="hall", **{**h, "price": 0})["why"], "number"); self.assertEqual(self.ask("earn", id=i, way="hall", **h)["on"]["hall"], 0); self.assertEqual(self.p.layout_orders.h.get(f"{M}|{i}")["most"], LY.capacity(b, T))
        self.assertEqual(set(self.ask("earn", id=i, way="tmpl", price=1200)["on"]), {"stalls", "fill", "hall", "tmpl"}); self.assertEqual(set(self.ask("earn_off", id=i, way="hall")["on"]), {"stalls", "fill", "tmpl"}); self.assertEqual(L.free(f"{M}|{i}.stalls", T), f); self.ask("earn_off", id=i, way="stalls"); self.assertEqual(L.free(f"{M}|{i}.stalls", T), {})

    def test_the_suppliers_calendar_the_links_and_the_familys_votes(self):
        x = {"id": "chair", "item": "chair", "name": "Chair", "have": 40, "price": 300}; r = self.ask("thing", thing=x); self.assertEqual((r["short"], r["things"][0]["id"], self.ask("month", id="chair", **{"from": T // D})["days"][:2]), ([], "chair", [40, 40])); self.assertFalse(self.ask("things", "ser")["ok"])
        self.assertEqual(self.ask("link", link="ads", on=False)["off"], ["ads"]); self.assertEqual(self.ask("links")["off"], ["ads"]); self.assertEqual(self.ask("link", link="ads", on=True)["off"], []); self.assertFalse(self.ask("link", link="nothing", on=True)["ok"])
        a, b = (self.ask("save", key=k, book={**self.hall, "name": k})["id"] for k in ("one", "two")); c = self.ask("share", ids=[a, b])["code"]; self.p.saved_layouts.vote(c, "w" * 20, 1, T); self.assertEqual(self.ask("votes", code=c)["votes"], [0, 1]); r = self.L.public("vote", {"code": c, "who": "v" * 20, "n": 0}, T); self.assertEqual((r["votes"], len(r["layouts"]), "Ama" in str(r)), ([1, 1], 2, False)); self.assertEqual(self.L.public("list", {"code": c}, T)["why"], "none"); self.assertFalse(self.L.public("vote", {"code": c, "who": "short", "n": 0}, T)["ok"]); self.assertTrue(self.ask("end", code=c)["ok"]); self.assertEqual(self.ask("votes", code=c)["why"], "none")


if __name__ == "__main__":
    unittest.main()
