"""Continue with LynkOmni for organisations (build section 11; identity/elsewhere_work.py, core/elsewhere_work.py)."""
import base64, hashlib, json, re, zlib
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree as X

from core import elsewhere as E, elsewhere_work as W
from tests.test_sign_in_elsewhere import Base, CB, DAY, OUT, T

WHY, ACS, ENTITY, SCIM = "So your books are there on every device", "https://old.example.com/saml/acs", "https://old.example.com/meta", "https://app.example.com/scim/v2"


class Office(Base):
    def setUp(self):
        super().setUp(); self.w, self.m, self.web = self.e.work, self.e.plus, self.p.developers.web; self.org = self.a.idp.register_org("boss", "Kigali Foods")["internal"]; self.a.idp.add_member("boss", self.org, self.jo, "manager")
        self.app, self.secret = self.make("dev", "Payroll", ("name",), ()); self.secret = self.e.register(self.app, "dev", [CB], WHY, ("name",), (), "server", OUT, "fresh", T, stay=True, work="work")["client_secret"]; self.looked(self.app); self.m.allow(self.org, "boss", self.app, roles=True, now=T, token="fresh")
    def looked(self, app):
        for x in ("staff1", "staff2"): self.e.look(app, x, True, now=T)
    def work(self, now=T, scope="openid name offline_access", tok=None, **k):
        return parse_qs(urlsplit(self.e.answer(self.jo, self.tok, self.ask(self.app, scope=scope, now=now), True, (), now, org=self.org, token=tok, **k)).query)["code"][0]


class Rules(Office):
    def test_only_the_owner_sets_them_and_only_known_ones(self):
        for bad in ({"again_min": 7}, {"hours": 1}, {"countries": ["rw"]}, {"colour": 1}): self.assertRaises(ValueError, self.w.set_rules, self.org, "boss", "fresh", T, **bad)
        self.assertRaises(PermissionError, self.w.set_rules, self.org, self.jo, "fresh", T, hours=8); self.assertRaises(PermissionError, self.w.set_rules, self.org, "boss", None, T, hours=8); self.assertEqual(self.w.rules(self.org), W.rules())
    def test_a_fresh_proof_when_the_last_one_is_older(self):
        self.w.set_rules(self.org, "boss", "fresh", T, again_min=60); self.assertTrue(self.work(T + 3599)); self.assertRaises(PermissionError, self.work, T + 3600); self.assertTrue(self.work(T + 3600, tok="fresh"))
    def test_only_chosen_countries_and_an_unknown_one_is_not_chosen(self):
        self.w.set_rules(self.org, "boss", "fresh", T, countries=["RW", "KE"]); self.assertTrue(self.work(country="KE"))
        for c in ("UG", None): self.assertRaises(PermissionError, self.work, country=c)
    def test_only_a_device_the_account_knows(self):
        self.w.set_rules(self.org, "boss", "fresh", T, known_device=True); self.assertTrue(self.work()); self.a.protect.held_until = lambda person, now=None: T + DAY; self.assertRaises(PermissionError, self.work, T, tok="fresh")
    def test_one_sign_in_lasts_as_long_as_the_owner_says(self):
        """8 hours from 0:00: a refresh at 7:59 works and its token ends at 8:00; at 8:00 nothing does."""
        self.w.set_rules(self.org, "boss", "fresh", T, hours=8); r = self.swap(self.work(), T + 1, self.app, self.secret); self.assertEqual(E.read(r["id_token"], self.e.keys(T)["keys"])["session_expires_at"], T + 8 * 3600); go = lambda k, t: self.e.token(self.app, client_secret=self.secret, grant_type="refresh_token", refresh_token=k, now=t)
        r = go(r["refresh_token"], T + 8 * 3600 - 60); self.assertTrue(self.e.userinfo(r["access_token"], T + 8 * 3600 - 1)); self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 8 * 3600); self.refused("invalid_grant", go, r["refresh_token"], T + 8 * 3600)
    def test_the_owner_sees_who_changed_the_rules(self): self.w.set_rules(self.org, "boss", "fresh", T, hours=24); self.assertEqual([(c["what"], c["app"]) for c in self.m.report_for(self.org, "boss")["changes"]], [("allowed", "Payroll"), ("rules", None)])


    def test_allowing_an_app_needs_a_fresh_proof(self): self.assertRaises(PermissionError, self.m.allow, self.org, "boss", self.app)


class People(Office):
    def sent(self): out = [(u, json.loads(b)) for u, _, b in self.web.got if u.split(" ")[0] in ("POST", "PATCH") and " " in u]; self.web.got.clear(); return out
    def test_joining_changing_and_leaving_within_the_minute(self):
        self.assertRaises(PermissionError, self.w.connect, self.org, self.jo, self.app, SCIM, "s" * 20, "fresh", T); self.assertRaises(ValueError, self.w.connect, self.org, "boss", self.app, "http://10.0.0.1/", "s" * 20, "fresh", T); self.w.connect(self.org, "boss", self.app, SCIM, "s" * 20, "fresh", T)
        self.web.got.clear(); self.assertEqual(self.w.step(T + 60), 1); s = self.sent(); (_, mine), = s; self.assertEqual(mine["roles"], [{"value": "manager", "primary": True}]); self.assertEqual(set(mine), {"schemas", "externalId", "userName", "displayName", "active", "roles"}); self.assertNotIn("jo@example.com", json.dumps(s)); self.assertNotIn("Josephine Doe", json.dumps(s))
        code = self.swap(self.work(T + 61), T + 62, self.app, self.secret); self.assertEqual(E.read(code["id_token"], self.e.keys(T)["keys"])["sub"], mine["externalId"])                      # the number is the one the sign-in brings
        self.assertEqual(self.w.step(T + 120), 0); self.assertEqual(self.sent(), []); self.a.idp.remove_member("boss", self.org, self.jo); self.assertEqual(self.w.step(T + 180), 1); (u, b), = self.sent(); self.assertTrue(u.startswith(f"PATCH {SCIM}/Users/r")); self.assertEqual(b["Operations"], [{"op": "replace", "value": {"active": False}}])
        self.a.idp.add_member("boss", self.org, self.jo, "cashier"); self.w.step(T + 240); (u, b), = self.sent(); self.assertTrue(u.startswith("PATCH")); self.assertEqual((b["Operations"][0]["value"]["active"], b["Operations"][0]["value"]["roles"][0]["value"]), (True, "cashier"))
    def test_a_silent_app_is_tried_again_and_then_shown(self):
        self.w.connect(self.org, "boss", self.app, SCIM, "s" * 20, "fresh", T); self.web.answers[f"POST {SCIM}/Users"] = (500, ""); n = 1; self.web.got.clear(); [self.w.step(T + m * 60) for m in range(0, 2000)]
        self.assertEqual(len(self.sent()), n * 6); self.assertEqual(self.w.in_step(self.org, "boss")[self.app]["failed"], n); self.assertRaises(PermissionError, self.w.in_step, self.org, self.jo)
    def test_stopping_the_app_or_the_connection_closes_everyone_first(self):
        self.w.connect(self.org, "boss", self.app, SCIM, "s" * 20, "fresh", T); self.w.step(T); n = 1; self.sent(); self.w.disconnect(self.org, "boss", self.app, T); self.assertEqual(self.w.step(T + 60), n); self.assertEqual([b["Operations"][0]["value"] for _, b in self.sent()], [{"active": False}] * n); self.assertEqual(self.w.in_step(self.org, "boss"), {})
        self.w.connect(self.org, "boss", self.app, SCIM, "s" * 20, "fresh", T); self.w.step(T + 120); self.sent(); self.m.allow(self.org, "boss", self.app, on=False, now=T, token="fresh"); self.assertEqual(self.w.step(T + 180), n)
    def test_the_apps_secret_is_never_kept_readable(self):
        self.w.connect(self.org, "boss", self.app, SCIM, "very-secret-words", "fresh", T); self.assertNotIn("very-secret-words", str(self.a.db.execute("select * from el_join").fetchall()) + str(self.a.db.execute("select * from events").fetchall()))


class Older(Office):
    def setUp(self):
        super().setUp(); self.old = self.e.make_app("dev", "Old Desk", T); self.w.register_saml(self.old, "dev", ENTITY, ACS, WHY, ("openid", "name"), (), "fresh", T); self.prove(self.old, "dev"); self.looked(self.old); self.m.allow(self.org, "boss", self.old, roles=True, now=T, token="fresh")
    def req(self, i="_request1", entity=ENTITY, acs=ACS, extra="", head=""):
        raw = f'{head}<samlp:AuthnRequest xmlns:samlp="{W.SAMLP}" xmlns:saml="{W.SAML}" ID="{i}" Version="2.0" IssueInstant="2027-01-15T08:00:00Z" AssertionConsumerServiceURL="{acs}"{extra}><saml:Issuer>{entity}</saml:Issuer></samlp:AuthnRequest>'; c = zlib.compressobj(9, zlib.DEFLATED, -15); return base64.b64encode(c.compress(raw.encode()) + c.flush()).decode()
    def read(self, form):
        """What an older app does: the certificate it knows, the signed part alone, and every condition."""
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import padding
        xml = base64.b64decode(form["SAMLResponse"]).decode(); cert = re.search("<X509Certificate>(.+?)<", self.w.metadata(T)).group(1); self.assertIn(cert, xml); a = re.search("<Assertion .*</Assertion>", xml).group(0); sig = re.search("<Signature .*</Signature>", a).group(0); bare = a.replace(sig, ""); self.assertEqual(X.canonicalize(bare), bare)
        info = re.search("<SignedInfo>.*</SignedInfo>", sig).group(0).replace("<SignedInfo>", f'<SignedInfo xmlns="{W.DS}">'); x509.load_der_x509_certificate(base64.b64decode(cert)).public_key().verify(base64.b64decode(re.search("<SignatureValue>(.+?)<", sig).group(1)), info.encode(), padding.PKCS1v15(), hashes.SHA256())
        self.assertEqual(re.search("<DigestValue>(.+?)<", sig).group(1), base64.b64encode(hashlib.sha256(bare.encode()).digest()).decode()); n = {"s": W.SAML}; e = X.fromstring(a); return xml, e, {x.get("Name"): x[0].text for x in e.findall(".//s:Attribute", n)}, e.find(".//s:NameID", n).text
    def go(self, i="_request1", yes=True, now=T, **k): return self.w.answer_saml(self.jo, self.tok, self.w.ask_saml(self.req(i), "back/to?x=1&y=2", now), yes, (), now, org=self.org, **k)
    def test_the_whole_way_and_the_signature_checks(self):
        out = self.go(); self.assertEqual((out["to"], out["form"]["RelayState"]), (ACS, "back/to?x=1&y=2")); xml, e, facts, who = self.read(out["form"]); self.assertEqual((facts["org_name"], facts["org_role"]), ("Kigali Foods", "manager")); self.assertNotIn("jo@example.com", xml)
        self.assertIn('InResponseTo="_request1"', xml); self.assertIn(f"<Audience>{ENTITY}</Audience>", xml); self.assertEqual(who, self.e._sub(self.old, self.e._who(self.jo, self.org))); self.assertEqual(self.a.db.execute("select count(*) from el_tokens where app=?", (self.old,)).fetchone()[0], 0)
    def test_names_with_signs_in_them_stay_words(self):
        self.a.db.execute("update orgs set name=? where internal=?", ('A & B <"Foods">', self.org)); self.assertEqual(self.read(self.go()["form"])[2]["org_name"], 'A & B <"Foods">')
    def test_a_no_carries_nobody(self): xml = base64.b64decode(self.go(yes=False)["form"]["SAMLResponse"]).decode(); self.assertIn("RequestDenied", xml); self.assertNotIn("Assertion ", xml)
    def test_a_wrong_request_never_leaves_the_page(self):
        for bad in (self.req(acs="https://evil.example.com/acs"), self.req(entity="https://evil.example.com"), self.req("_request9", head='<!DOCTYPE x [<!ENTITY a "b">]>'), self.req("x"), "AAAA", "", base64.b64encode(zlib.compress(b"a" * 200_000)[2:-4]).decode()): self.assertIsNone(self.refused(self._why(bad), self.w.ask_saml, bad, None, T).back)
        self.go(); self.refused("invalid_request", self.w.ask_saml, self.req(), None, T)                                      # the same request twice
    def _why(self, bad):
        try: return "invalid_client" if W.saml_request(bad)["entity"] != ENTITY else "invalid_request"
        except ValueError: return "invalid_request"
    def test_the_owners_rules_hold_here_too(self):
        self.w.set_rules(self.org, "boss", "fresh", T, countries=["RW"], hours=8); self.assertRaises(PermissionError, self.go, "_request2"); self.assertIn(f'SessionNotOnOrAfter="{W._at(T + 8 * 3600)}"', self.read(self.go("_request3", country="RW")["form"])[0]); self.m.allow(self.org, "boss", self.old, on=False, token="fresh"); self.assertRaises(PermissionError, self.go, "_request4", country="RW")
    def test_a_changed_name_is_looked_at_again_and_no_two_apps_share_one(self):
        self.a.db.execute("update el_saml set entity='https://other.example.com' where app=?", (self.old,)); self.assertFalse(self.e.looked(self.old)); self.a.db.execute("update el_saml set entity=? where app=?", (ENTITY, self.old)); two = self.e.make_app("dev", "Copy", T); self.assertRaises(ValueError, self.w.register_saml, two, "dev", ENTITY, ACS, WHY, token="fresh", now=T)
    def test_a_new_certificate_takes_two_people_and_both_are_shown(self):
        one = self.w.metadata(T); self.assertRaises(PermissionError, self.w.new_certificate, T, "staff1", "staff1"); self.w.new_certificate(T + 1, "staff1", "staff2"); two = self.w.metadata(T + 1); self.assertEqual((one.count("<X509Certificate>"), two.count("<X509Certificate>")), (1, 2)); self.assertTrue(self.go("_request5", now=T + 2))
