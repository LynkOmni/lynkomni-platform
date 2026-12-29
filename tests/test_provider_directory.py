"""Provider directory, ready-made connectors and Partner Hub connections (master blueprint section 105)."""
import base64, hashlib, hmac, json, os, sys, unittest, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import providers
from providers import check, connect, directory
from services.partner_connections import PartnerConnections


class Fake:
    """A pretend network: records every call and answers from a table of (method, url start) to (status, body)."""
    def __init__(self, answers=None):
        self.calls, self.answers = [], answers or {}
    def __call__(self, method, url, headers, body, timeout=20):
        self.calls.append({"method": method, "url": url, "headers": headers, "body": body})
        for (m, start), (status, data) in self.answers.items():
            if m == method and url.startswith(start):
                return status, {}, json.dumps(data).encode()
        return 200, {}, b"{}"


def conn(cid, env="test", values=None, answers=None, clock=None):
    secrets = connect.MemorySecrets()
    refs = {}
    for name in connect.key_names(cid):
        ref = connect.secret_ref(cid, env, name)
        secrets.put(ref, (values or {}).get(name, f"value-of-{name}"))
        refs[name] = ref
    t = Fake(answers)
    return connect.Connector(cid, env, refs, secrets, transport=t, clock=clock or (lambda: 1_800_000_000)), t


class Directory(unittest.TestCase):
    def test_register_is_clean(self):
        self.assertEqual(check.directory_problems(), [])
        self.assertEqual(check.connector_problems(), [])

    def test_every_slot_has_a_provider_or_authority(self):
        d = directory.directory()
        for sid in directory.slots():
            self.assertTrue(any(sid in p["slots"] for p in d["providers"]) or d["authorities"].get(sid), sid)

    def test_most_pairs_are_named_and_every_gap_has_a_reason(self):
        t = directory.tally()
        total = sum(t.values())
        self.assertGreater(t["provider"] / total, 0.745)         # 0.75 until 29 December 2026: fuel suppliers and other companies' fuel cards are local by nature (LynkStation), and a country is named only where a source says so
        for rows in directory.coverage().values():
            for v in rows.values():
                self.assertTrue(v in ("provider", "authority") or v[4:] in directory.directory()["gap_reasons"], v)

    def test_payments_and_messages_reach_every_open_country(self):
        g = directory.directory()["groups"]
        closed = set(g["SANCTIONED"]) | set(g["RESTRICTED"])
        for c in g["ALL"]:
            if c in closed:
                continue
            for slot in ("card_acquirer", "sms_otp", "bank_transfer", "age_id_check"):
                self.assertTrue(directory.candidates(slot, c), f"{slot} {c}")

    def test_wider_coverage_comes_first(self):
        found = directory.candidates("momo_mtn", "RW")
        sizes = [len(directory.countries_of(p)) for p in found]
        self.assertEqual(sizes, sorted(sizes, reverse=True))
        self.assertIn("mtn_momo", [p["id"] for p in found])

    def test_sanctioned_and_empty_places_are_gaps_by_rule(self):
        self.assertEqual(directory.gap_reason("card_acquirer", "KP"), "sanctions")
        self.assertEqual(directory.gap_reason("card_acquirer", "AQ"), "no_residents")
        self.assertEqual(directory.candidates("card_acquirer", "KP"), [])

    def test_request_pack_is_ready_to_send_and_carries_no_key(self):
        pack = directory.request_pack("pawapay", "momo_mtn", "RW")
        self.assertEqual(pack["connector"], "pawapay")
        self.assertTrue(pack["ask_for"])
        self.assertIn("pawaPay", pack["message"])
        self.assertNotIn("secret://", pack["message"])
        with self.assertRaises(ValueError):
            directory.request_pack("pawapay", "momo_mtn", "FR")

    def test_no_whatsapp_partner(self):
        self.assertNotIn("whatsapp", json.dumps(directory.directory()).lower())

    def test_closed_self_service_is_not_offered(self):
        ids = {p["id"] for p in directory.directory()["providers"]}
        self.assertNotIn("amadeus_self_service", ids)
        self.assertIn("Enterprise", directory.provider("amadeus_enterprise")["notes"])


class Amounts(unittest.TestCase):
    def test_major_units_are_exact_whole_number_maths(self):
        self.assertEqual(connect.major_string(1050, "USD"), "10.50")
        self.assertEqual(connect.major_string(5, "USD"), "0.05")
        self.assertEqual(connect.major_string(500, "RWF"), "500")
        self.assertEqual(connect.major_string(-1050, "USD"), "-10.50")
        self.assertEqual(connect.major_whole(10000, "KES"), 100)
        with self.assertRaises(ValueError):
            connect.major_whole(10050, "KES")
        with self.assertRaises(TypeError):
            connect.major_string(10.5, "USD")


class Connectors(unittest.TestCase):
    def test_every_connector_builds_its_test_call_without_leaking_keys(self):
        for cid in connect.connectors():
            c, t = conn(cid, answers={("POST", ""): (200, {"access_token": "tok", "expires_in": 3600})})
            r = c.health()
            self.assertIn("ok", r, cid)
            self.assertNotIn("value-of-", json.dumps(r), cid)

    def test_stripe_charge_is_idempotent_form_in_minor_units(self):
        c, t = conn("stripe")
        r = c.run("charge", amount_minor=1050, currency="USD", key="sale-1")
        call = t.calls[-1]
        self.assertEqual(r["state"], "sent")
        self.assertEqual(call["headers"]["Idempotency-Key"], "lynk-stripe-sale-1")
        body = urllib.parse.parse_qs(call["body"].decode())
        self.assertEqual(body["amount"], ["1050"])
        self.assertEqual(body["currency"], ["usd"])
        self.assertEqual(call["headers"]["Authorization"], "Bearer value-of-secret_key")

    def test_mtn_request_to_pay_uses_major_string_and_a_stable_reference(self):
        c, t = conn("mtn_momo", answers={("POST", "https://sandbox.momodeveloper.mtn.com/collection/token/"): (200, {"access_token": "tok", "expires_in": 3600})})
        r1 = c.run("charge", amount_minor=500, currency="RWF", key="k1", msisdn="250780000000", statement="Sale")
        ref1 = t.calls[-1]["headers"]["X-Reference-Id"]
        c.run("charge", amount_minor=500, currency="RWF", key="k1", msisdn="250780000000", statement="Sale")
        self.assertEqual(ref1, t.calls[-1]["headers"]["X-Reference-Id"])
        self.assertEqual(r1["ref"], ref1)
        self.assertEqual(json.loads(t.calls[-1]["body"])["amount"], "500")
        self.assertEqual(t.calls[-1]["headers"]["Authorization"], "Bearer tok")

    def test_daraja_password_is_shortcode_passkey_and_time(self):
        c, t = conn("mpesa_daraja", values={"short_code": "174379", "passkey": "pk"}, answers={("GET", "https://sandbox.safaricom.co.ke/oauth"): (200, {"access_token": "tok", "expires_in": "3599"})})
        c.run("charge", amount_minor=10000, currency="KES", key="k", msisdn="254700000000", statement="Sale", callback_url="https://example.invalid/cb")
        body = json.loads(t.calls[-1]["body"])
        self.assertEqual(body["Amount"], 100)
        self.assertEqual(base64.b64decode(body["Password"]).decode(), "174379pk" + body["Timestamp"])

    def test_currency_partners_sign_in_quote_and_convert_and_a_repeat_is_never_told_as_failed(self):
        c, t = conn("currencycloud", answers={("POST", "https://devapi.currencycloud.com/v2/authenticate/api"): (200, {"auth_token": "tok"}), ("GET", "https://devapi.currencycloud.com/v2/rates/detailed"): (200, {"client_buy_amount": "8059.00"}),
                                              ("POST", "https://devapi.currencycloud.com/v2/conversions/create"): (200, {"id": "conv-1", "status": "awaiting_funds"}), ("GET", "https://devapi.currencycloud.com/v2/conversions/conv-1"): (200, {"status": "trade_settled"})})
        q = c.run("quote", amount_minor=1000000, currency="USD", target_currency="EUR", key="q1")
        self.assertEqual((q["state"], q["answer"]), ("sent", "8059.00")); self.assertIn("amount=10000.00", t.calls[-1]["url"]); self.assertEqual(t.calls[-1]["headers"]["X-Auth-Token"], "tok")
        a, b = (c.run("order", amount_minor=1000000, currency="USD", target_currency="EUR", key="o1") and urllib.parse.parse_qs(t.calls[-1]["body"].decode()) for _ in range(2))
        self.assertEqual(a["unique_request_id"], b["unique_request_id"]); self.assertEqual(a["amount"], ["10000.00"])
        self.assertEqual(c.status("conv-1")["state"], "confirmed")
        self.assertEqual(sum(x["url"].endswith("/authenticate/api") for x in t.calls), 1)          # one sign-in serves all of it
        d, _ = conn("airwallex", answers={("POST", "https://api.sandbox.airwallex.com/api/v1/authentication/login"): (201, {"token": "tok"}), ("POST", "https://api.sandbox.airwallex.com/api/v1/fx/conversions/create"): (400, {"code": "duplicate_request"})})
        r = d.run("order", amount_minor=500, currency="USD", target_currency="EUR", key="o1", quote_ref="q"); self.assertEqual((r["state"], r["detail"]), ("sent", "asked_before"))

    def test_a_notice_signed_with_its_time_is_checked_and_an_old_one_refused(self):
        import hashlib, hmac, time
        c, _ = conn("airwallex"); now = str(int(c.clock() * 1000)); sig = hmac.new(b"value-of-webhook_secret", now.encode() + b"{}", hashlib.sha256).hexdigest()
        self.assertTrue(c.verify_notice({"X-Timestamp": now, "x-signature": sig}, b"{}")); self.assertFalse(c.verify_notice({"x-timestamp": now, "x-signature": sig}, b"{ }"))
        old = str(int(now) - 900_000); self.assertFalse(c.verify_notice({"x-timestamp": old, "x-signature": hmac.new(b"value-of-webhook_secret", old.encode() + b"{}", hashlib.sha256).hexdigest()}, b"{}"))

    def test_a_card_is_active_only_when_the_issuer_says_so(self):
        c, t = conn("marqeta", answers={("POST", "https://sandbox-api.marqeta.com/v3/cards"): (201, {"token": "card-1", "state": "UNACTIVATED"}), ("GET", "https://sandbox-api.marqeta.com/v3/cards/card-1"): (200, {"state": "SUSPENDED"})})
        self.assertEqual(c.run("order", key="k", holder_ref="h1", product_ref="p1")["ref"], "card-1"); self.assertNotIn("pan", t.calls[-1]["body"].decode().lower())
        self.assertEqual(c.status("card-1")["state"], "accepted")

    def test_a_list_that_does_not_answer_is_never_clear(self):
        from services.sourcing_partners import ListScreening
        yes = {"responses": {"q": {"results": [{"id": "x", "score": 0.4, "match": False}, {"id": "y", "score": 0.9, "match": True}]}}}
        for said, want in ((yes, "possible_match"), ({"responses": {"q": {"results": []}}}, "clear")):
            c, t = conn("opensanctions", answers={("POST", "https://api.opensanctions.org/match/default"): (200, said)}); s = ListScreening(c, lambda f: "Sample Trading")
            self.assertEqual(s.start("r1", "KE", "f" * 64)["state"], "pending"); self.assertEqual(t.calls[-1]["headers"]["Authorization"], "ApiKey value-of-api_key"); self.assertEqual(s.answer("r1"), want); self.assertIsNone(s.answer("r1")); self.assertNotIn("Sample", json.dumps(vars(s), default=str))
        c, _ = conn("opensanctions", answers={("POST", "https://api.opensanctions.org/match/default"): (500, {})}); s = ListScreening(c, lambda f: "Sample Trading")
        self.assertEqual(s.start("r1", "KE", "f" * 64), {"ok": False, "reason": "partner_down"}); self.assertIsNone(s.answer("r1"))

    def test_status_alone_decides_confirmed(self):
        c, t = conn("paystack", answers={("GET", "https://api.paystack.co/transaction/verify/"): (200, {"data": {"status": "success"}})})
        self.assertEqual(c.status("ref", key="abc")["state"], "confirmed")
        c2, _ = conn("paystack", answers={("GET", "https://api.paystack.co/transaction/verify/"): (200, {"data": {"status": "ongoing"}})})
        self.assertEqual(c2.status("ref", key="abc")["state"], "accepted")
        c3, _ = conn("paystack", answers={("GET", "https://api.paystack.co/transaction/verify/"): (200, {"data": {"status": "failed"}})})
        self.assertEqual(c3.status("ref", key="abc")["state"], "failed")

    def test_connected_provider_never_claims_success_on_charge(self):
        c, t = conn("paystack", answers={("POST", "https://api.paystack.co/transaction/initialize"): (200, {"data": {"reference": "R1"}}),
                                         ("GET", "https://api.paystack.co/transaction/verify/"): (200, {"data": {"status": "success"}})})
        p = connect.ConnectedProvider(c, extra={"customer_email": "buyer@example.invalid", "return_url": "https://example.invalid/r"})
        r = p.charge(2500, "NGN", "card", "key-9")
        self.assertIsNone(r["ok"])
        self.assertEqual(r["state"], "sent")
        n = len(t.calls)
        p.charge(2500, "NGN", "card", "key-9")
        self.assertEqual(len(t.calls), n, "the same key never charges twice")
        self.assertTrue(p.confirm("key-9")["ok"])


class Notices(unittest.TestCase):
    def test_stripe_style_signatures_check_time_and_body(self):
        c, _ = conn("stripe", values={"webhook_secret": "whsec"})
        body = b'{"id":"evt"}'
        t = "1800000000"
        sig = hmac.new(b"whsec", t.encode() + b"." + body, hashlib.sha256).hexdigest()
        self.assertTrue(c.verify_notice({"Stripe-Signature": f"t={t},v1={sig}"}, body))
        self.assertFalse(c.verify_notice({"Stripe-Signature": f"t={t},v1={sig}"}, body + b" "))
        old = "1799990000"
        sig_old = hmac.new(b"whsec", old.encode() + b"." + body, hashlib.sha256).hexdigest()
        self.assertFalse(c.verify_notice({"Stripe-Signature": f"t={old},v1={sig_old}"}, body))

    def test_paystack_sha512(self):
        c, _ = conn("paystack", values={"secret_key": "sk"})
        body = b'{"event":"charge.success"}'
        good = hmac.new(b"sk", body, hashlib.sha512).hexdigest()
        self.assertTrue(c.verify_notice({"x-paystack-signature": good}, body))
        self.assertFalse(c.verify_notice({"x-paystack-signature": "0" * 128}, body))

    def test_twilio_signature(self):
        c, _ = conn("twilio", values={"auth_token": "tok"})
        url, params = "https://hooks.example.invalid/sms", {"From": "+1", "Body": "Hi"}
        data = url + "BodyHiFrom+1"
        sig = base64.b64encode(hmac.new(b"tok", data.encode(), hashlib.sha1).digest()).decode()
        self.assertTrue(c.verify_notice({"X-Twilio-Signature": sig}, b"", url=url, params=params))

    def test_adyen_hmac(self):
        key = "44782DEF547AAA06C910C43932B1EB0C71FC68D9D0C057550C48EC2ACF6BA056"
        c, _ = conn("adyen", values={"hmac_key": key})
        item = {"pspReference": "7914073381342284", "originalReference": "", "merchantAccountCode": "TestMerchant", "merchantReference": "TestPayment-1407325143704",
                "amount": {"value": 1130, "currency": "EUR"}, "eventCode": "AUTHORISATION", "success": "true"}
        data = ":".join(["7914073381342284", "", "TestMerchant", "TestPayment-1407325143704", "1130", "EUR", "AUTHORISATION", "true"])
        item["additionalData"] = {"hmacSignature": base64.b64encode(hmac.new(bytes.fromhex(key), data.encode(), hashlib.sha256).digest()).decode()}
        body = json.dumps({"notificationItems": [{"NotificationRequestItem": item}]}).encode()
        self.assertTrue(c.verify_notice({}, body))
        item["amount"]["value"] = 1131
        self.assertFalse(c.verify_notice({}, json.dumps({"notificationItems": [{"NotificationRequestItem": item}]}).encode()))

    def test_unsigned_notices_must_be_looked_up(self):
        c, _ = conn("mtn_momo")
        self.assertEqual(c.verify_notice({}, b"{}"), "lookup")


class PartnerHub(unittest.TestCase):
    def setUp(self):
        self.t = Fake({("POST", ""): (200, {"access_token": "tok", "expires_in": 3600})})
        self.hub = PartnerConnections(transport=self.t, ledger=True)

    def tearDown(self):
        providers.set_live_lookup(None)

    def keys(self, cid):
        return {n: f"v-{n}" for n in connect.key_names(cid)}

    def test_full_flow_two_people_then_live(self):
        s = self.hub.start("ana", "partner_manager", "pawapay", "momo_mtn", "RW")
        cid = s["connection"]
        self.assertEqual(s["keys_needed"], ["api_token"])
        with self.assertRaises(ValueError):
            self.hub.add_keys("ana", "partner_manager", cid, "test", {"made_up_key": "x"})
        self.hub.add_keys("ana", "partner_manager", cid, "test", self.keys("pawapay"))
        with self.assertRaises(ValueError):
            self.hub.approve("ana", "partner_manager", cid)
        self.assertTrue(self.hub.test("ana", "partner_manager", cid)["ok"])
        self.hub.contract("ana", "partner_manager", cid, "LODOC-SAMPLE")
        self.hub.add_keys("ana", "partner_manager", cid, "live", self.keys("pawapay"))
        with self.assertRaises(ValueError):
            self.hub.approve("ana", "partner_manager", cid)
        self.assertTrue(self.hub.test("ana", "partner_manager", cid, env="live")["ok"])
        self.assertEqual(self.hub.approve("ana", "partner_manager", cid)["step"], "contract_signed")
        with self.assertRaises(PermissionError):
            self.hub.approve("ana", "partner_manager", cid)
        self.assertFalse(providers.ready("momo_mtn", "RW")[0] and self.hub.is_live("momo_mtn", "RW"))
        self.assertEqual(self.hub.approve("ben", "security_reviewer", cid)["step"], "live")
        self.assertEqual(providers.item_status({"id": "momo_mtn", "status": "sandbox"}, "RW"), "live")
        view = json.dumps(self.hub.view(cid)) + json.dumps(self.hub.audit(cid))
        self.assertNotIn("v-api_token", view)
        out = self.hub.unplug("ben", "security_reviewer", cid, "contract ended")
        self.assertTrue(out["revoke"])
        self.assertFalse(self.hub.is_live("momo_mtn", "RW"))

    def test_only_partner_hub_staff(self):
        with self.assertRaises(PermissionError):
            self.hub.start("x", "cashier", "pawapay", "momo_mtn", "RW")

    def test_provider_without_a_ready_connector_is_connected_by_its_own_way(self):
        r = self.hub.start("ana", "partner_manager", "wave", "momo_mtn", "SN")
        self.assertEqual(r["keys_needed"], ["base_url", "test_path", "secret_key"])
        self.assertEqual(self.hub.test("ana", "partner_manager", r["connection"]), {"ok": False, "detail": "keys_missing", "missing": r["keys_needed"]})


if __name__ == "__main__":
    unittest.main()


class RequesterTest(unittest.TestCase):
    """Owner, 2026-12-01: a request to a provider comes from CruxOmni Group, the registered company, for its product LynkOmni,
    and the Python and TypeScript messages agree on who asks."""

    def test_the_registered_company_asks_for_its_product(self):
        import re
        from providers import directory as D
        who = D.directory()["requester"]
        footer = open(os.path.join(ROOT, "ts", "src", "footer.ts"), encoding="utf-8").read()
        self.assertIn(f"LynkOmni is a product of {who['company']}.", footer)
        ts = open(os.path.join(ROOT, "ts", "src", "partnerhub.ts"), encoding="utf-8").read()
        self.assertIn(f'REQUESTER = {{ company: "{who["company"]}", product: "{who["product"]}" }}', ts)
        pid = D.directory()["providers"][0]["id"]
        p = D.provider(pid); slot = p["slots"][0]; country = sorted(D.countries_of(p))[0]
        msg = D.request_pack(pid, slot, country)["message"]
        self.assertTrue(msg.startswith(f"Subject: {who['company']} integration request: {who['product']} with "))
        self.assertIn(f"{who['company']} would like to connect its product {who['product']} to ", msg)
        self.assertNotRegex(msg, re.compile(r"^We ", re.M))
