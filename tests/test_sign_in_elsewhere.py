"""Continue with LynkOmni: another company's app signs a person in, played from both sides (build section 11). The app here is a stand-in that reads
the answers only with LynkOmni's public keys, as a real one would."""
import json, unittest
from urllib.parse import parse_qs, urlsplit

from core import elsewhere as E
from identity.elsewhere import Refused
from services.platform import Platform
from tests._signup import confirm_contacts

T, DAY = 1_800_000_000, 86400
CB, OUT, V = "https://app.example.com/back", "https://app.example.com/out", "v" * 43


class Base(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.a = self.p.account; self.e = self.a.elsewhere; self.a.ways.step_up_valid = lambda token, action, now=None, person=None: token == "fresh"
        self.p.developers.hub.staff = lambda x: x.startswith("staff"); self.jo, self.tok = self.person("jo.doe", "jo@example.com"); self.app, self.secret = self.make()
        self.a.partner_identity_answer(self.a.request_identity_check("dev", "app_owner", T)["lover"], True, "sandbox", T)
        for x in ("staff1", "staff2"): self.e.look(self.app, x, True, now=T)
    def person(self, name, mail):
        who = self.a.begin_sign_up(name, now=T, adult_confirmed=True); who = who["person"] if isinstance(who, dict) else who; confirm_contacts(self.a, who, T, legal_name="Josephine Doe", legal_ref=self.p.vault.put(who, "legal", "Josephine Doe") if hasattr(self.p.vault, "put") else "pii")
        ref = lambda k, v: self.p.vault.put(who, k, v); self.a.finish_sign_up(who, "pk", "Phone", ref("phone", "+250788000001" if name == "jo.doe" else "+250788000002"), ref("email", mail), now=T, password="river stones under moonlight")
        return who, self.a.sign_in(who, "account", "Phone", "Kigali", T)
    def make(self, owner="dev", name="Book Club", needs=("name",), wants=("email", "adult"), kind="server", cb=(CB,)):
        app = self.e.make_app(owner, name, T); r = self.e.register(app, owner, list(cb), "So your books are there on every device", needs, wants, kind, OUT, "fresh", T); return app, r["client_secret"]
    def ask(self, app=None, scope="openid name email", now=T, **k): return self.e.ask(app or self.app, k.pop("cb", CB), scope, "st", E.challenge(V), nonce="n1", now=now, **k)
    def yes(self, facts=("email",), now=T, app=None, who=None, **k): return parse_qs(urlsplit(self.e.answer(who or self.jo, k.pop("tok", self.tok), self.ask(app, now=now, **k), True, facts, now)).query)
    def swap(self, code, now=T + 1, app=None, secret=0, **k): return self.e.token(app or self.app, code, k.get("cb", CB), k.get("v", V), self.secret if secret == 0 else secret, now=now)
    def refused(self, code, fn, *a, **k):
        with self.assertRaises(Refused) as x: fn(*a, **k)
        self.assertEqual(x.exception.code, code); return x.exception


class Flow(Base):
    def test_the_whole_way(self):
        q = self.ask(); page = self.e.shown(self.jo, q, T); self.assertEqual((page["app"], page["goes_to"], page["agreed_before"], [(f["fact"], f["needed"]) for f in page["facts"]]), ("Book Club", "app.example.com", False, [("name", True), ("email", False)]))
        b = parse_qs(urlsplit(self.e.answer(self.jo, self.tok, q, True, ["email"], T)).query); self.assertEqual((b["state"], b["iss"]), (["st"], [E.ISSUER])); r = self.swap(b["code"][0]); c = E.read(r["id_token"], self.e.keys(T)["keys"])
        self.assertEqual((c["aud"], c["nonce"], c["email"], c["email_verified"], c["exp"] - c["iat"]), (self.app, "n1", "jo@example.com", True, 600)); self.assertEqual(set(c), {"iss", "aud", "sub", "iat", "exp", "auth_time", "nonce", "name", "email", "email_verified"})
        self.assertEqual(self.e.userinfo(r["access_token"], T + 2)["sub"], c["sub"]); self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 3601)
        self.assertTrue(self.e.shown(self.jo, self.ask(now=T + 5), T + 5)["agreed_before"])
        self.assertIsNone(E.read(r["id_token"][:-4] + "AAAA", self.e.keys(T)["keys"])); h, m, g = r["id_token"].split("."); none = E.b64(b'{"alg":"none","kid":"x"}'); self.assertIsNone(E.read(f"{none}.{m}.", self.e.keys(T)["keys"]))
    def test_what_the_person_leaves_out_is_never_given(self):
        r = self.swap(self.yes(facts=())["code"][0]); self.assertEqual(r["scope"], "openid name"); self.assertNotIn("email", E.read(r["id_token"], self.e.keys(T)["keys"])); self.assertNotIn("email", self.e.userinfo(r["access_token"], T + 2))
        r = self.swap(self.yes(facts=(), scope="openid name email adult", now=T + 9)["code"][0], T + 10); self.assertNotIn("adult", r["scope"])
    def test_no_is_no(self):
        u = self.e.answer(self.jo, self.tok, self.ask(), False, now=T); self.assertIn("error=access_denied", u); self.assertNotIn("code=", u); self.assertEqual(self.e.apps(self.jo, T), [])
    def test_a_code_works_once_for_one_minute_one_app_and_one_address(self):
        c = self.yes()["code"][0]; r = self.swap(c); self.refused("invalid_grant", self.swap, c); self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 2)              # used twice: what it gave stops too
        self.refused("invalid_grant", self.swap, self.yes()["code"][0], T + 60); self.assertTrue(self.swap(self.yes()["code"][0], T + 59)); self.refused("invalid_grant", self.swap, self.yes()["code"][0], v="w" * 43); self.refused("invalid_grant", self.swap, self.yes()["code"][0], cb=OUT)
        other, sec = self.make("dev", "Other"); self.refused("invalid_grant", self.swap, self.yes()["code"][0], app=other, secret=sec)
    def test_the_browser_only_goes_to_the_exact_address(self):
        for cb in (CB + "/", CB + "?x=1", CB.replace("https", "http"), "https://app.example.com.evil.example/back", CB.upper()): self.assertIsNone(self.refused("invalid_request", self.ask, cb=cb).back)
        self.assertIsNone(self.refused("invalid_client", self.ask, app="nobody").back)
        x = self.refused("invalid_scope", self.ask, scope="openid phone"); self.assertTrue(x.back.startswith(CB + "?error=invalid_scope")); self.refused("invalid_scope", self.ask, scope="openid username"); self.refused("invalid_scope", self.ask, scope="name")
        self.refused("unsupported_response_type", self.ask, response_type="token"); self.refused("invalid_request", self.ask, code_challenge_method="plain")
        for bad in ("http://app.example.com/x", "https://localhost/x", "https://10.0.0.1/x", "https://a.example.com/#x", "https://u:p@a.example.com/", "javascript:alert(1)", "https://*.example.com/"): self.assertIsNotNone(E.redirect_problem(bad), bad)
        self.assertIsNone(E.redirect_problem("http://localhost:3000/back", test=True)); self.assertIsNotNone(E.redirect_problem("http://localhost:3000/back"))
    def test_two_companies_can_never_compare_people(self):
        sub = lambda app, sec: E.read(self.swap(self.yes(app=app)["code"][0], app=app, secret=sec)["id_token"], self.e.keys(T)["keys"])["sub"]; mine = sub(self.app, self.secret); self.a.partner_identity_answer(self.a.request_identity_check("rival", "app_owner", T)["lover"], True, "sandbox", T)
        same, s1 = self.make("dev", "Book Club for phones"); rival, s2 = self.make("rival", "Rival")
        for app in (same, rival): [self.e.look(app, x, True, now=T) for x in ("staff1", "staff2")]
        self.assertEqual(sub(same, s1), mine); self.assertNotEqual(sub(rival, s2), mine)
    def test_nothing_of_the_person_is_written_down(self):
        c = self.yes()["code"][0]; r = self.swap(c); sub = E.read(r["id_token"], self.e.keys(T)["keys"])["sub"]; kept = " ".join(str(x) for t in ("events", *(n for (n,) in self.a.db.execute("select name from sqlite_master where name like 'el!_%' escape '!'").fetchall() if n != "sqlite")) for x in self._rows(t))
        for w in ("jo@example.com", c, r["access_token"], self.secret, sub, "Josephine"): self.assertNotIn(w, kept)
    def _rows(self, t):
        try: return self.a.db.execute(f"select * from {t}").fetchall()
        except Exception: return []


class Looked(Base):
    def test_only_the_team_before_it_is_looked_at_and_again_after_a_change(self):
        app, sec = self.make("dev", "New one"); q = self.ask(app); self.refused("access_denied", self.e.shown, self.jo, q, T); self.refused("access_denied", self.e.answer, self.jo, self.tok, q, True, (), T); self.assertTrue(self.e.shown("dev", q, T)["team_only"] if self.a._lynkid("dev") else True)
        self.assertFalse(self.e.look(app, "staff1", True, now=T)); self.assertTrue(self.e.look(app, "staff2", True, now=T)); self.e.shown(self.jo, q, T)                                # an email address: two people
        self.e.register(app, "dev", [CB, "https://new.example.com/b"], "So your books are there on every device", ("name",), ("email", "adult"), "server", OUT, "fresh", T); self.assertFalse(self.e.looked(app)); self.refused("access_denied", self.e.shown, self.jo, q, T)
        with self.assertRaises(PermissionError): self.e.look(app, "jo", True)
        with self.assertRaises(ValueError): self.e.look(app, "staff1", False)
        with self.assertRaises(PermissionError): self.e.register(app, "dev", [CB], "So your books are there", token="old", now=T)
    def test_wrong_secrets_wait(self):
        for _ in range(10): self.refused("invalid_client", self.swap, "x", secret="lks_wrong")
        self.refused("slow_down", self.swap, "x"); self.refused("invalid_grant", self.swap, "x", T + 700)
        app, sec = self.make("dev", "Phone app", kind="device"); self.assertIsNone(sec)


class Stopping(Base):
    def test_stop_ends_it_at_once_and_the_app_is_told_until_it_answers(self):
        r = self.swap(self.yes()["code"][0]); sent = []; answers = [500, 200]; web = self.p.developers.web; web.post = lambda url, h, body, s: (sent.append((url, body)), answers.pop(0))[1]
        self.assertEqual([(x["name"], x["facts"]) for x in self.e.apps(self.jo, T)], [("Book Club", ["name", "email"])]); self.e.stop(self.jo, self.app, now=T + 5); self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 6)
        self.assertEqual((self.e.tell(T + 6), self.e.tell(T + 7), self.e.tell(T + 70), self.e.tell(T + 9000)), (0, 0, 1, 0)); self.assertEqual([u for u, _ in sent], [OUT, OUT])
        c = E.read(sent[1][1].split("=", 1)[1], self.e.keys(T)["keys"]); self.assertEqual((c["aud"], "nonce" in c, list(c["events"])), (self.app, False, ["http://schemas.openid.net/event/backchannel-logout"])); self.assertEqual(self.e.apps(self.jo, T + 9), [])
    def test_sign_out_everywhere_lock_and_a_yes_taken_back_elsewhere(self):
        r = self.swap(self.yes()["code"][0]); self.a.sign_out_everywhere(self.jo, T + 5); self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 6); self.assertEqual(len(self.e.apps(self.jo, T + 6)), 1)          # the yes stays; the next sign-in asks nothing new
        with self.assertRaises(PermissionError): self.yes(now=T + 7)                                                                                                       # signed out of LynkOmni too
        tok = self.a.sign_in(self.jo, "account", "Phone", "Kigali", T + 8); r = self.swap(self.yes(now=T + 8, tok=tok)["code"][0], T + 9); self.a.withdraw_consent(self.jo, self.a.consents(self.jo, T + 9)[0]["locns"], now=T + 10)
        self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 11); self.e.tell(T + 12); self.assertEqual(self.a.db.execute("select count(*) from el_out").fetchone()[0], 2)
        self.a.protect.lock_everything(self.jo, "person", True, T + 20); tok = self.a.sign_in(self.jo, "account", "Phone", "Kigali", T + 21)
        with self.assertRaises(PermissionError): self.yes(now=T + 22, tok=tok)
    def test_a_yes_ends_after_a_year(self):
        self.yes(); self.assertEqual(len(self.e.apps(self.jo, T + 365 * DAY - 1)), 1); self.assertEqual(self.e.apps(self.jo, T + 365 * DAY + 1), [])
    def test_the_next_key_is_known_a_week_before_it_signs(self):
        first = self.e.keys(T)["keys"]; self.assertEqual(len(first), 1); two = self.e.keys(T + 83 * DAY)["keys"]; self.assertEqual((len(two), two[0]), (2, first[0]))                       # 90 - 7 = 83
        kid = lambda t: E.public(self.e._key(t))["kid"]; self.assertEqual((kid(T + 89 * DAY), kid(T + 90 * DAY)), (first[0]["kid"], two[1]["kid"])); self.assertEqual(len(self.e.keys(T + 92 * DAY)["keys"]), 1)
    def test_discovery_names_only_what_exists(self):
        d = E.discovery(); self.assertEqual(d["scopes_supported"], list(E.FACTS)); self.assertNotIn("phone", json.dumps(d)); self.assertTrue(all(d[k].startswith(E.ISSUER) for k in d if k.endswith(("endpoint", "uri"))))


if __name__ == "__main__": unittest.main()
