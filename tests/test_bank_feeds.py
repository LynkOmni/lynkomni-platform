"""Bank feeds (enterprise step 11, BNK-002): off in every country until a provider is signed, and never without the business's consent."""
import json
import unittest
from pathlib import Path

from core import regions
from services.bank_feed_partners import SandboxBankFeed

ROOT = Path(__file__).resolve().parents[1]
GL = json.loads((ROOT / "catalog" / "gl.v1.json").read_text(encoding="utf-8"))
LEDGER = json.loads((ROOT / "providers" / "registry.v1.json").read_text(encoding="utf-8"))


class BankFeeds(unittest.TestCase):
    def setUp(self):
        import os
        os.environ.pop("LYNK_MODE", None)          # these checks are about real users, never the sandbox (another test may have switched it on)

    def test_off_everywhere_until_a_provider_is_signed(self):
        countries = json.loads((ROOT / "contract" / "countries.v1.json").read_text(encoding="utf-8"))
        codes = [c["code"] if isinstance(c, dict) else c for c in (countries.get("countries") or countries)]
        self.assertGreater(len(codes), 100)
        for code in codes:
            with self.subTest(country=code):
                self.assertFalse(regions.enabled(code, "bank_feeds"))

    def test_the_ledger_names_the_partner_and_who_pays(self):
        item = next(i for i in LEDGER["items"] if i["id"] == "bank_feeds")
        self.assertEqual(item["who_pays"], "user")
        self.assertEqual(GL["bank_feeds"]["partner"], "bank_feeds")

    def test_the_register_keeps_consent_short_and_role_bound(self):
        f = GL["bank_feeds"]
        self.assertLessEqual(f["max_days"], 180)
        self.assertNotIn("staff", f["ask_roles"])
        self.assertEqual(set(f["states"]), {"asked", "live", "expired", "revoked", "refused"})

    def test_the_sandbox_never_claims_a_consent_and_hands_over_only_its_own_lines(self):
        bank = SandboxBankFeed()
        self.assertEqual(bank.start("req-1", "RW")["state"], "pending")
        self.assertFalse(bank.start("", "RW")["ok"])
        self.assertFalse(bank.start("req-1", "Rwanda")["ok"])
        bank.sample["ref-1"] = [{"id": "a", "date": "2026-11-02", "amount": 100}, {"id": "b", "date": "2026-11-09", "amount": -40}]
        self.assertEqual([x["id"] for x in bank.lines("ref-1", "2026-11-05")], ["b"])
        self.assertEqual(bank.lines("someone-else", "2026-01-01"), [])


class Connected(unittest.TestCase):
    """The ready-made connector, against made-up answers in the shape the provider publishes; never run against the provider yet."""
    KEY = "access-value-nobody-may-see"

    def feed(self, **over):
        from providers import connect
        store = connect.MemorySecrets(); refs = {}
        for n in connect.key_names("plaid"):
            refs[n] = connect.secret_ref("plaid", "test", n); store.put(refs[n], f"value-of-{n}")
        self.sent, row = [], lambda i, day, amount, **x: {"transaction_id": i, "account_id": "acc-1", "date": day, "amount": amount, "iso_currency_code": "USD", "pending": False, "name": f"Shop {i}", **x}
        self.rows = [row("t1", "2026-12-20", 12.3), row("t2", "2026-12-21", -1500, payment_meta={"reference_number": " INV-7 "}), row("t3", "2026-12-22", 5, pending=True), row("t4", "2026-12-22", 0.005),
                     row("t5", "2026-12-23", 9.99, account_id="acc-2"), row("t6", "2026-12-23", 80, iso_currency_code="JPY")]
        said = {"/link/token/create": {"link_token": "link-1", "hosted_link_url": "https://secure.example/hl/1"},
                "/link/token/get": {"link_token": "link-1", "link_sessions": [{"results": {"item_add_results": [{"public_token": "pub-1"}]}}]},
                "/item/public_token/exchange": {"access_token": self.KEY, "item_id": "item-1"},
                "/accounts/get": {"item": {"item_id": "item-1", "consent_expiration_time": None}, "accounts": [{"account_id": "acc-1", "name": "Business", "mask": "0001", "balances": {"iso_currency_code": "USD"}}]}, "/item/remove": {"request_id": "r"}, **over}
        def transport(method, url, headers, body, timeout=20):
            path = url.split(".com", 1)[1]; b = json.loads(body); self.sent.append((path, headers, b)); a = said.get(path)
            if path == "/transactions/get" and a is None:
                at = b["options"]["offset"]; a = {"item": {"item_id": "item-1"}, "transactions": self.rows[at:at + 4], "total_transactions": len(self.rows)}
            return (a, {}, b"{}") if isinstance(a, int) else (200, {}, json.dumps(a).encode())
        from services.bank_feed_partners import ConnectedBankFeed
        self.store = store
        return ConnectedBankFeed(connect.Connector("plaid", "test", refs, store, transport), store, lambda: "2026-12-29")

    def test_consent_is_given_on_the_banks_page_and_the_key_is_in_no_answer(self):
        f = self.feed(); a = f.start("req-1", "US"); self.assertEqual((a["state"], a["page"]), ("pending", "https://secure.example/hl/1"))
        self.assertEqual(self.sent[0][1]["PLAID-SECRET"], "value-of-secret"); self.assertNotIn("secret", self.sent[0][2])
        got = f.accounts("req-1"); self.assertEqual(got, [{"ref": "item-1/acc-1", "name": "Business", "last": "0001", "currency": "USD", "until": "2027-06-27"}])      # 29 December + 180 days
        self.assertNotIn(self.KEY, json.dumps([a, got, f.pages])); self.assertIsNone(f.accounts("req-1"))
        self.assertIsNone(self.feed(**{"/link/token/get": {"link_sessions": []}}).accounts("req-1"))

    def test_lines_are_exact_settled_only_and_never_half_read(self):
        f = self.feed(); f.start("req-1", "US"); f.accounts("req-1")
        # by hand: 12.30 out is -1230; 1,500.00 in is +150000; half a cent is no whole number; 80 yen out is -80; the waiting line and the other account stay out
        self.assertEqual([(x["id"], x["amount"], x["ref"]) for x in f.lines("item-1/acc-1", "2026-12-20")], [("t1", -1230, ""), ("t2", 150000, "INV-7"), ("t4", None, ""), ("t6", -80, "")])
        self.assertEqual([s[2]["options"]["offset"] for s in self.sent if s[0] == "/transactions/get"], [0, 4])
        g = self.feed(**{"/transactions/get": 500}); g.start("req-1", "US"); g.accounts("req-1"); self.assertIsNone(g.lines("item-1/acc-1", "2026-12-20")); self.assertIsNone(g.lines("nobody/x", "2026-12-20"))

    def test_ending_forgets_the_key_only_once_the_provider_ended_it(self):
        f = self.feed(); f.start("req-1", "US"); f.accounts("req-1"); self.assertTrue(f.end("item-1/acc-1")["ok"]); self.assertIsNone(f.lines("item-1/acc-1", "2026-12-20")); self.assertFalse(f.end("item-1/acc-1")["ok"])
        g = self.feed(**{"/item/remove": 503}); g.start("req-1", "US"); g.accounts("req-1"); self.assertEqual(g.end("item-1/acc-1"), {"ok": False, "reason": "partner_down"}); self.assertIsNotNone(g.lines("item-1/acc-1", "2026-12-20"))

    def test_an_amount_is_never_rounded(self):
        from providers.connect import minor_exact
        for text, cur, want in (("10.5", "USD", 1050), ("-0.01", "USD", -1), ("10.500", "USD", 1050), ("10.501", "USD", None), ("500", "RWF", 500), ("500.5", "RWF", None), ("1e-05", "USD", None), ("5", "XXX", None), (None, "USD", None)):
            self.assertEqual(minor_exact(text, cur), want, (text, cur))


if __name__ == "__main__":
    unittest.main()
