"""The licensed crypto exchange's door (services/crypto_partners.py): made-up answers in the published shape, never run against the exchange yet."""
import hashlib
import hmac
import json
import os
import sys
import unittest
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from providers import connect
from services.crypto_partners import ConnectedCryptoExchange, SandboxCryptoExchange, signed_link

ORDER = "a1b2c3d4e5f6"


class Exchange(unittest.TestCase):
    def door(self, said, status=200):
        store = connect.MemorySecrets(); refs = {}
        for n in connect.key_names("moonpay"):
            refs[n] = connect.secret_ref("moonpay", "test", n); store.put(refs[n], f"value-of-{n}")
        self.sent = []
        def transport(method, url, headers, body, timeout=20): self.sent.append((method, url, headers, body)); return status, {}, said.encode() if isinstance(said, str) else json.dumps(said).encode()
        return ConnectedCryptoExchange(connect.Connector("moonpay", "test", refs, store, transport))

    # by hand: 288.37 + 3.99 + 0 + 7.64 = 300.00; the fees are 3.99 + 7.64 = 11.63
    PRICE = '{"baseCurrencyAmount":288.37,"feeAmount":3.99,"extraFeeAmount":0,"networkFeeAmount":7.64,"totalAmount":300,"quoteCurrencyAmount":0.00550000000000000001,"quoteCurrencyPrice":52474.5036,"expiresAt":"2026-12-29T09:00:00Z"}'

    def test_the_price_is_told_with_every_fee_exactly(self):
        q = self.door(self.PRICE).quote("btc", "USD", 28837); self.assertTrue(q["ok"])
        self.assertEqual((q["fees_minor"], q["total_minor"], q["coin_amount"], q["price"]), (1163, 30000, "0.00550000000000000001", "52474.5036"))
        self.assertIn("/v3/currencies/btc/buy_quote?apiKey=value-of-publishable_key&baseCurrencyCode=usd&baseCurrencyAmount=288.37", self.sent[0][1]); self.assertNotIn("secret", self.sent[0][1])

    def test_a_price_that_does_not_add_up_is_not_shown(self):
        for said in (self.PRICE.replace("300", "301"), self.PRICE.replace("3.99", "3.995"), self.PRICE.replace("288.37", "288.38")):
            self.assertEqual(self.door(said).quote("btc", "USD", 28837)["reason"], "price_does_not_add_up")
        self.assertEqual(self.door({}, 503).quote("btc", "USD", 100)["reason"], "partner_down"); self.assertEqual(self.door({}, 404).quote("btc", "USD", 100)["reason"], "not_sold_here")
        d = self.door({})
        for bad in (("btc?x=1", "USD", 100), ("btc", "ZZZ", 100), ("btc", "USD", 1.5), ("btc", "USD", 0), ("btc", "USD", True)): self.assertEqual(d.quote(*bad)["reason"], "not_asked_right")
        self.assertEqual(self.sent, [])

    def test_the_link_is_signed_the_way_the_exchange_publishes(self):
        url = signed_link("https://buy-sandbox.moonpay.com/", {"apiKey": "pk_test_DocsVector00", "currencyCode": "eth", "walletAddress": "0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe"}, "sk_test_DocsVector00")      # its own example
        self.assertTrue(url.endswith("&signature=oIJxSghyzll%2FBLhUFdQZhkxf7DAS8REFaWr%2FibO%2BK8Q%3D"), url)

    def test_the_link_carries_no_person_and_no_secret(self):
        url = self.door({}).hand_over(ORDER, "eth", "RWF", 50000, "fr")["url"]; q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(url).query))
        self.assertEqual(set(q), {"apiKey", "currencyCode", "baseCurrencyCode", "baseCurrencyAmount", "lockAmount", "externalTransactionId", "language", "signature"}); self.assertEqual(q["baseCurrencyAmount"], "50000"); self.assertNotIn("value-of-secret_key", url)
        self.assertFalse(self.door({}).hand_over("short", "eth", "USD", 100)["ok"])

    def test_only_the_exchange_says_how_it_ended(self):
        one = lambda s, o=ORDER: {"status": s, "externalTransactionId": o}
        for said, want in (([], "pending"), ([one("pending")], "pending"), ([one("failed")], "failed"), ([one("failed"), one("completed")], "completed"), ([one("failed"), one("waitingPayment")], "pending"), ([one("completed", "someone-else")], "pending"), ({"no": 1}, None)):
            self.assertEqual(self.door(said).result(ORDER), want, said)
        self.assertIsNone(self.door([], 500).result(ORDER)); self.assertEqual(SandboxCryptoExchange().result(ORDER), "pending")

    def test_a_notice_is_checked(self):
        body, now = b'{"type":"transaction_updated"}', 1_800_000_000; c = self.door({}).c; c.clock = lambda: now
        sign = lambda t: f"t={t},s=" + hmac.new(b"value-of-webhook_key", f"{t}.".encode() + body, hashlib.sha256).hexdigest()
        self.assertTrue(c.verify_notice({"Moonpay-Signature-V2": sign(now)}, body))
        for bad in (sign(now - 900), sign(now)[:-1] + "x", "", "t=soon,s=1"): self.assertFalse(c.verify_notice({"Moonpay-Signature-V2": bad}, body), bad)

    def test_the_referral_brings_the_page_only_after_every_check(self):
        from tests.test_services import T as Services
        t = Services(); t.setUp(); s = t.p.services; s.crypto = self.door({}); os.environ["LYNK_MODE"] = "sandbox"; buy = {"coin": "eth", "currency": "USD", "amount_minor": 10000}
        s.accept_terms("m1", "crypto_exchange")
        with self.assertRaises(ValueError): s.refer_crypto("m1", "exchangeA", stepup=t.tok(), buy=buy)
        t.p.rights.grant("m1", "exchangeA"); r = s.refer_crypto("m1", "exchangeA", True, stepup=t.tok(), buy=buy)
        self.assertIn(r["order_id"], r["url"]); self.assertEqual(r["custody"], "none")
        self.assertEqual(s.refer_crypto("m1", "exchangeA", True, stepup=t.tok(), buy={**buy, "amount_minor": 0})["status"], "not_referred")


if __name__ == "__main__":
    unittest.main()
