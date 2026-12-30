"""LynkEssential's links to somebody else, and adding a bill before paying (blueprint 85). Every figure is worked by hand beside it."""
import json, unittest
from core import essential as E
import tests.test_essential as X

D, T0 = X.D, X.T0

DAY = T0 // D


class Links(unittest.TestCase):
    setUp = X.Cloud.setUp; q = X.Cloud.q; got = X.Cloud.got; state = X.Cloud.state

    def ask(self, **k): return self.k.links.ask("amina", k.get("name", "Amina"), k.get("service", "power_token"), k.get("country", "RW"), k.get("detail", "111111"), k.get("note", "Thank you"), now=k.get("now", T0))

    def test_somebody_pays_for_a_number_they_never_see_whole(self):
        code = self.ask()["code"]; x = self.k.links.open(code, now=T0)
        self.assertEqual((x["state"], x["name"], x["end"], x["note"], x["providers"]), ("open", "Amina", "•••• 111", "Thank you", ["p1"])); self.assertNotIn("111111", json.dumps(x))
        q = self.k.links.quote("ben", code, "p1", amount=5000, now=T0); self.assertEqual((q["total"], q["detail"]), (5025, "•••• 111")); r = self.k.links.buy("ben", q["id"], "k", q["must_confirm"], now=T0)          # 50.00 and the fee of 0.25
        self.assertEqual(self.k.links.open(code, now=T0), {"state": "used"}); q2 = self.k.links.quote("cleo", code, "p1", amount=5000, now=T0); self.assertEqual(q2, {"refused": "link"})
        self.k.payment_answer(r["payment"], True, T0); self.assertEqual(self.state(r["purchase"]), "delivered"); self.assertEqual(self.k.buys[r["purchase"]]["detail"], "111111"); self.assertEqual(self.k.links.buy("ben", q["id"], "k", now=T0), {"purchase": r["purchase"], "payment": r["payment"]})
        self.assertEqual([y["state"] for y in self.k.links.mine("amina", T0)], ["used"]); self.assertEqual(self.k.links.mine("ben", T0), [])

    def test_a_payment_that_fails_leaves_the_request_open_and_two_never_pay(self):
        code = self.ask()["code"]; a = self.k.links.quote("ben", code, "p1", amount=1000, now=T0); b = self.k.links.quote("cleo", code, "p1", amount=1000, now=T0); r = self.k.links.buy("ben", a["id"], "k", a["must_confirm"], now=T0)
        self.assertEqual(self.k.links.buy("cleo", b["id"], "k", b["must_confirm"], now=T0), {"refused": "link"}); self.k.payment_answer(r["payment"], False, T0); self.assertEqual(self.k.links.open(code, now=T0)["state"], "open"); self.assertIn("purchase", self.k.links.buy("cleo", b["id"], "k", b["must_confirm"], now=T0))

    def test_a_request_ends_and_is_refused_with_its_reason(self):
        code = self.ask()["code"]; self.assertEqual(self.k.links.open(code, now=T0 + 7 * D)["state"], "open"); self.assertEqual(self.k.links.open(code, now=T0 + 8 * D), {"state": "ended"}); self.assertEqual(self.k.links.open("nothing", now=T0), {"state": "ended"})
        for k, why in (({"name": " "}, "name"), ({"note": "x" * 121}, "long"), ({"detail": "999999"}, "not_known"), ({"country": "KE"}, "coming_soon"), ({"service": "transfer"}, "service"), ({"service": "voucher"}, "service")): self.assertEqual(self.ask(**k), {"refused": why})
        i = self.ask(); self.k.links.stop("amina", i["link"]); self.assertEqual(self.k.links.open(i["code"], now=T0), {"state": "ended"})
        with self.assertRaises(ValueError): self.k.links.stop("ben", i["link"])
        for _ in range(E.RULES["links"]["most_open"] - 1): self.ask()
        self.assertEqual(self.ask(), {"refused": "full"})

    def test_the_code_is_kept_only_scrambled(self):
        code = self.ask()["code"]; self.assertNotIn(code, repr((self.k.links.rows, self.k.links.by_code)))

    def test_a_voucher_as_a_present_opens_on_its_day(self):
        self.power._offers["voucher"] = [{"id": "v", "amount": 1000, "currency": "USD", "name": "Sample Gift 10"}]; self.k.providers["p1"]["services"] += ("voucher",)
        q = self.k.quote("g", "p1", "voucher", "RW", offer="v", now=T0); r = self.k.buy("g", q["id"], "v", confirmed=q["must_confirm"], now=T0); i = r["purchase"]; self.assertEqual(self.k.links.gift("g", i, "Ama", now=T0), {"refused": "service"}); self.k.payment_answer(r["payment"], True, T0)      # not before it is delivered
        self.assertEqual(self.k.links.gift("g", i, "Ama", day=DAY + 61, now=T0), {"refused": "day"}); c = self.k.links.gift("g", i, "Ama", "Happy birthday", DAY + 3, now=T0)["code"]
        self.assertEqual(self.k.links.open(c, now=T0), {"state": "waits", "kind": "gift", "name": "Ama", "service": "voucher", "day": DAY + 3}); x = self.k.links.open(c, now=T0 + 3 * D); self.assertEqual((x["note"], x["result"]), ("Happy birthday", self.k.buys[i]["result"]))
        self.assertEqual(self.k.links.gift("g", i, "Ama", now=T0), {"refused": "service"}); self.assertEqual(self.k.links.quote("ben", c, "p1", now=T0 + 3 * D), {"refused": "link"})

    def test_a_bill_is_added_before_paying_and_renamed(self):
        self.assertEqual(self.k.add_saved("g", "Home", "power_token", "p1", "RW", "999999", now=T0), {"refused": "not_known"}); r = self.k.add_saved("g", "Home", "power_token", "p1", "RW", "111111", now=T0); self.assertEqual(r["holder"], "A. S.")
        self.k.rename("g", r["saved"], " Kiosk "); self.assertEqual(self.k.saved["g"][0]["name"], "Kiosk"); self.assertEqual(len(self.k.buys), 0)

    def test_the_network_comes_only_from_the_providers(self):
        self.assertEqual(self.k.network("data", "RW", "0780", T0), []); self.power.owns = lambda service, detail: detail == "0780"; self.other.owns = lambda service, detail: None; self.assertEqual(self.k.network("data", "RW", "0780", T0), ["p1"]); self.assertEqual(self.k.network("data", "RW", "0790", T0), [])


if __name__ == "__main__": unittest.main()
