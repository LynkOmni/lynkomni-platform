"""Buying from a provider in another country (services/essential_abroad.py; build table 67.17, section 10). Every figure is worked by hand."""
import json, os, unittest
from unittest import mock
from services.essential_partners import SandboxEssential
from tests.test_exchange_office import ON, SignedPartner

T0 = 1_800_000_000


class Partner(SignedPartner):
    exact, partner_id = True, "signed-1"
    def __init__(self): super().__init__(); self.said, self.takes, self.seconds = [], True, 30
    def quote(self, *a): return {**super().quote(*a), "seconds": self.seconds}
    def place(self, i, q, payer, payee): self.said.append(("place", i, q, payer)); return {"ok": self.takes}
    def carry_out(self, i): self.said.append(("carry_out", i))
    def give_back(self, i): self.said.append(("give_back", i))


class Abroad(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        from services.essential import Essential
        from tests._signup import confirm_contacts
        self.p = Platform(); self.k = Essential(self.p, ready=lambda slot, country: country == "RW"); self.x = self.p.exchange_office.partner = Partner(); a = self.p.account
        self.who = a.begin_sign_up("ola.k", "en", T0, adult_confirmed=True, country="US")["person"]; self.ref = self.p.vault.put(self.who, "legal_name", "Ola Kareem"); confirm_contacts(a, self.who, T0, "Ola Kareem", self.ref)
        a.finish_sign_up(self.who, "pk-1", "Ola's phone", self.ref, "pii_2", password="river stones under moonlight", now=T0)
        self.net = SandboxEssential({}, {"airtime": {"digits": True, "lengths": [6], "least": 100, "most": 10_000_000, "fee": 0}}, {"078000": None}); self.k.add("p", "Sample Mobile", ("airtime",), ("RW",), self.net, "RWF")
        m = mock.patch("providers.availability", return_value=ON); m.start(); self.addCleanup(m.stop)

    def q(self, who=None, mine="USD", t=T0): return self.k.quote(who or self.who, "p", "airtime", "RW", "078000", amount=100_000, mine=mine, now=t)
    def buy(self, key="a", pays=True):
        q = self.q(); r = self.k.buy(self.who, q["id"], key, confirmed=q["must_confirm"], now=T0); self.k.payment_answer(r["payment"], pays, T0); return self.k.buys[r["purchase"]]

    def test_one_full_price_for_the_exact_amount(self):
        q = self.q()                                                                    # one cent buys 1,350 x 0.995 = 1,343.25 of the smallest unit; LynkOmni's part is 0.50%: 100,000 / (1,343.25 x 0.995) = 74.82 cents
        self.assertEqual((q["pay"], q["currency"], q["until"], q["rate"]["part_bps"], q["rate"]["mid"]), (75, "USD", T0 + 30, 50, [1, 1350]))
        self.assertEqual(self.k.buy(self.who, q["id"], "late", confirmed=q["must_confirm"], now=T0 + 30), {"refused": "rate_ended"}); self.x.seconds = 3600; self.assertEqual(self.q()["until"], T0 + 600, "never longer than ten minutes")

    def test_without_a_partner_a_name_or_a_price_it_stays_in_the_providers_money(self):
        plain = lambda **k: (self.q(**k)["currency"], self.q(**k)["pay"], self.q(**k)["rate"]); same = ("RWF", 100_000, None)
        self.assertEqual(plain(who="nobody"), same); self.assertEqual(plain(mine="CHF"), same); self.assertEqual(plain(mine="RWF"), same)
        with mock.patch("providers.availability", return_value={**ON, "state": "coming_soon"}): self.assertEqual(plain(), same)
        self.x.exact = False; self.assertEqual(plain(), same)
        from services.exchange_partners import SandboxExchangePartner
        self.p.exchange_office.partner = SandboxExchangePartner(); self.assertEqual(plain(), same, "a practice rate is never a price")

    def test_the_partner_takes_the_order_before_the_provider_is_asked(self):
        with mock.patch.object(self.net, "buy", side_effect=lambda *a: (self.assertEqual([x[0] for x in self.x.said], ["place"]), {"state": "delivered", "result": {"kind": "receipt", "text": "ok"}})[1]): b = self.buy()
        what, i, q, payer = self.x.said[0]; self.assertEqual((b["state"], i, q["amount"], q["to_amount"], q["fixed"], payer), ("delivered", b["id"], 75, 100_000, "to", "vault:" + self.ref)); self.assertEqual([x[0] for x in self.x.said], ["place", "carry_out"])
        self.assertEqual([r[0] for r in self.p.account.db.execute("select use from acct_legal_went")], ["exchange"]); self.assertNotIn("Kareem", json.dumps(self.x.said))

    def test_a_partner_that_says_no_or_a_provider_that_fails_gives_everything_back(self):
        self.x.takes = False; b = self.buy("a"); self.assertEqual((b["state"], b["why"], b["total"], self.net.calls), ("refund_asked", "rate", 75, 0))
        self.x.takes, self.net.plan = True, ["failed"]; b = self.buy("b"); self.assertEqual((b["state"], [x[0] for x in self.x.said]), ("refund_asked", ["place", "place", "give_back"]))
        self.x.said.clear(); self.buy("c", pays=False); self.assertEqual(self.x.said, [], "nothing is asked of the partner before the payment is confirmed")

    def test_an_answer_that_comes_later_ends_it_once(self):
        self.net.plan = ["unknown"]; b = self.buy(); self.assertEqual((b["state"], [x[0] for x in self.x.said]), ("asking", ["place"]))
        self.net.settle(b["id"], "delivered"); self.k.tick(T0 + 31); self.k.tick(T0 + 200); self.assertEqual((b["state"], [x[0] for x in self.x.said]), ("delivered", ["place", "carry_out"]))


if __name__ == "__main__":
    unittest.main()
