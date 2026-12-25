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
        app = self.e.make_app(owner, name, T); r = self.e.register(app, owner, list(cb), "So your books are there on every device", needs, wants, kind, OUT, "fresh", T); self.prove(app, owner); return app, r["client_secret"]
    def prove(self, app, owner="dev"):
        for x in self.e.plus.prove(app, owner): self.p.developers.web.records.setdefault(x["name"], []).append(x["value"])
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


class Keys(Base):
    """The app's own key, requests sent first from its server, and refresh keys (points 24, 25 and 27)."""
    def stay_app(self, **k):
        app = self.e.make_app("dev", "Stays", T); sec = self.e.register(app, "dev", [CB], "So your books are there on every device", ("name",), ("email",), "server", OUT, "fresh", T, stay=True, **k)["client_secret"]; self.prove(app)
        for x in ("staff1", "staff2"): self.e.look(app, x, True, now=T)
        return app, sec
    def test_a_stolen_token_opens_nothing_without_the_apps_own_key(self):
        mine, thief = E.new_key(), E.new_key(); pf = lambda k, m, path, t, a=None, **x: E.proof(k, m, E.ISSUER + path, t, a, **x)
        r = self.e.token(self.app, self.yes()["code"][0], CB, V, self.secret, now=T + 1, dpop=pf(mine, "POST", "/token", T + 1)); a = r["access_token"]; self.assertEqual(r["token_type"], "DPoP")
        self.assertTrue(self.e.userinfo(a, T + 2, pf(mine, "GET", "/userinfo", T + 2, a))["sub"]); self.refused("invalid_token", self.e.userinfo, a, T + 2); self.refused("invalid_token", self.e.userinfo, a, T + 2, pf(thief, "GET", "/userinfo", T + 2, a))
        once = pf(mine, "GET", "/userinfo", T + 3, a); self.e.userinfo(a, T + 3, once); self.refused("invalid_dpop_proof", self.e.userinfo, a, T + 3, once)                       # the thief copied a whole request
        for bad in (pf(mine, "POST", "/userinfo", T + 4, a), pf(mine, "GET", "/token", T + 4, a), pf(mine, "GET", "/userinfo", T - 57, a), pf(mine, "GET", "/userinfo", T + 4), pf(mine, "GET", "/userinfo", T + 4, "other"), "x.y.z", ""): self.refused("invalid_dpop_proof", self.e.userinfo, a, T + 4, bad)      # 61 seconds old is over the 60
    def test_a_request_sent_first_cannot_be_changed_and_works_once(self):
        app, sec = self.stay_app(pushed_only=True); q = dict(redirect_uri=CB, scope="openid name", state="st", code_challenge=E.challenge(V)); self.refused("invalid_request", self.e.ask, app, **q, now=T)
        self.refused("invalid_client", self.e.push, app, "lks_wrong", T, **q); u = self.e.push(app, sec, T, **q); self.assertEqual(u["expires_in"], 60); self.refused("invalid_request_uri", self.e.ask_pushed, self.app, u["request_uri"], T)
        u = self.e.push(app, sec, T, **q)["request_uri"]; self.assertTrue(self.e.ask_pushed(app, u, T + 59)); self.refused("invalid_request_uri", self.e.ask_pushed, app, u, T + 59); u = self.e.push(app, sec, T, **q)["request_uri"]; self.refused("invalid_request_uri", self.e.ask_pushed, app, u, T + 60)
        self.refused("invalid_scope", self.e.push, app, sec, T, **{**q, "scope": "openid phone"}); self.refused("invalid_request", self.e.push, app, sec, T, **q, admin="1")
    def test_a_refresh_key_changes_each_time_and_one_used_twice_ends_the_session(self):
        app, sec = self.stay_app(); again = lambda k, t: self.e.token(app, client_secret=sec, grant_type="refresh_token", refresh_token=k, now=t)
        self.refused("invalid_scope", self.ask, scope="openid offline_access"); one = self.swap(self.yes(app=app, scope="openid name offline_access")["code"][0], app=app, secret=sec); self.assertEqual(one["scope"], "openid name offline_access")
        two = again(one["refresh_token"], T + 4000); self.assertNotEqual(two["refresh_token"], one["refresh_token"]); self.assertEqual(E.read(two["id_token"], self.e.keys(T)["keys"])["auth_time"], T); self.assertTrue(self.e.userinfo(two["access_token"], T + 4001))
        self.refused("invalid_grant", again, one["refresh_token"], T + 4002); self.refused("invalid_grant", again, two["refresh_token"], T + 4003); self.refused("invalid_token", self.e.userinfo, two["access_token"], T + 4003); self.assertEqual(self.a.db.execute("select count(*) from el_out").fetchone()[0], 1)          # the app is told once
        r = self.swap(self.yes(app=app, scope="openid name offline_access", now=T + 5000)["code"][0], T + 5001, app, sec); self.refused("invalid_grant", again, r["refresh_token"], T + 5001 + 90 * DAY)
        r = self.swap(self.yes(app=app, scope="openid name offline_access", now=T + 6000)["code"][0], T + 6001, app, sec); self.e.revoke(app, r["refresh_token"], sec, T + 6002); self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 6003)
    def test_a_refresh_key_belongs_to_the_device_that_got_it(self):
        app, sec = self.stay_app(); mine, thief = E.new_key(), E.new_key(); pf = lambda k, t: E.proof(k, "POST", E.ISSUER + "/token", t)
        r = self.e.token(app, self.yes(app=app, scope="openid name offline_access")["code"][0], CB, V, sec, now=T + 1, dpop=pf(mine, T + 1)); go = lambda k, t, p: self.e.token(app, client_secret=sec, grant_type="refresh_token", refresh_token=k, now=t, dpop=p)
        self.refused("invalid_dpop_proof", go, r["refresh_token"], T + 9, None); self.refused("invalid_dpop_proof", go, r["refresh_token"], T + 9, pf(thief, T + 9)); self.assertTrue(go(r["refresh_token"], T + 10, pf(mine, T + 10))["refresh_token"])


class Worn(Base):
    """Nobody is worn down into a yes, and a new device proves itself first (point 32)."""
    def test_forty_requests_in_a_row_are_stopped_and_the_person_is_told_once(self):
        seen = 0
        for i in range(40):
            try: self.e.shown(self.jo, self.ask(now=T + i), T + i); seen += 1
            except Refused as x: self.assertEqual(x.code, "access_denied")
        self.assertEqual(seen, 10); self.assertEqual(len(self.p.c.store.of(self.jo, "ElsewhereAskedTooOften")), 1); self.assertTrue(self.e.shown(self.jo, self.ask(now=T + 10 + 3600), T + 10 + 3600))
    def test_ordinary_use_is_never_stopped(self):
        for i in range(30): self.yes(now=T + i)
    def test_a_yes_on_a_new_device_needs_a_fresh_check(self):
        tok = self.a.sign_in(self.jo, "account", "New laptop", "Kigali", T + 5); q = self.ask(now=T + 6)
        with self.assertRaisesRegex(PermissionError, "new"): self.e.answer(self.jo, tok, q, True, (), T + 6)
        self.assertIn("code=", self.e.answer(self.jo, tok, q, True, (), T + 7, token="fresh"))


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


class Mine(Base):
    """The person's side: a picture and a country, a workspace, apps nobody uses, and what stopped apps say (points 1 to 15 and 21)."""
    WHY = "So your books are there on every device"
    def app2(self, needs=("name",), wants=(), **k):
        app = self.e.make_app("dev", "Second", T); sec = self.e.register(app, "dev", [CB], self.WHY, needs, wants, "server", OUT, "fresh", T, **k)["client_secret"]; self.prove(app)
        for x in ("staff1", "staff2"): self.e.look(app, x, True, now=T)
        return app, sec
    def claims(self, r): return E.read(r["id_token"], self.e.keys(T)["keys"])
    def test_the_picture_shows_only_while_the_yes_stands_and_never_carries_the_number(self):
        app, sec = self.app2(wants=("picture", "country")); show = ["pic1"]; self.p.images.shown = lambda owner, kind, for_id=None, viewer="anyone": list(show) if (owner, kind) == (self.jo, "avatar") else []
        c = self.claims(self.swap(self.yes(("picture",), app=app, scope="openid name picture country")["code"][0], T + 1, app, sec)); ref = c["picture"].rsplit("/", 1)[1]; self.assertNotIn("country", c); self.assertNotIn(c["sub"], c["picture"])
        self.assertEqual(self.e.picture(ref, T + 2), "pic1"); self.assertIsNone(self.e.picture("x", T)); show.clear(); self.assertIsNone(self.e.picture(ref, T + 3)); show.append("pic2"); self.assertEqual(self.e.picture(ref, T + 4), "pic2")
        self.e.stop(self.jo, app, now=T + 5); self.assertIsNone(self.e.picture(ref, T + 6))
        again = self.claims(self.swap(self.yes(("picture",), app=app, scope="openid name picture", now=T + 7)["code"][0], T + 8, app, sec))["picture"]; self.assertNotEqual(again, c["picture"])
    def test_a_workspace_has_a_number_of_its_own_and_ends_when_the_person_leaves(self):
        app, sec = self.app2(company="Second Ltd", work="either"); org = self.p.idp.register_org(self.jo, "Mama Shop", country="XX")["internal"]; page = self.e.shown(self.jo, self.ask(app, "openid name"), T); self.assertEqual((page["company"], [w["name"] for w in page["workspaces"]]), ("Second Ltd", ["Mama Shop"]))
        def go(o, t): c = parse_qs(urlsplit(self.e.answer(self.jo, self.tok, self.ask(app, "openid name", t), True, (), t, org=o)).query)["code"][0]; return self.swap(c, t + 1, app, sec)
        me, shop = self.claims(go(None, T)), go(org, T + 9); c = self.claims(shop); self.assertNotEqual(me["sub"], c["sub"]); self.assertEqual(c["org_name"], "Mama Shop"); self.assertNotIn("org_name", me); self.assertNotIn(org, json.dumps(c)); self.assertEqual(len(self.e.apps(self.jo, T + 10)), 2)
        with self.assertRaises(PermissionError): go("someone-elses", T + 20)
        self.p.idp.role_of = lambda person, o: None; self.refused("invalid_token", self.e.userinfo, shop["access_token"], T + 30); self.assertEqual([a["org"] for a in self.e.apps(self.jo, T + 30)], [None])
        only, _ = self.app2(work="work")
        with self.assertRaisesRegex(PermissionError, "businesses"): self.e.answer(self.jo, self.tok, self.ask(only, "openid name", T + 40), True, (), T + 40)
        with self.assertRaises(PermissionError): self.e.answer(self.jo, self.tok, self.ask(now=T + 41), True, (), T + 41, org=org)                                              # this app is only for people
    def test_an_unused_app_is_told_once_at_six_months_and_ends_after_a_year(self):
        # 183 days: told once. 365 days: over. Kept: neither. One the person used again counts from that day.
        self.yes(); kept, _ = self.app2(); self.yes((), app=kept, scope="openid name"); self.e.keep(self.jo, kept); tick = lambda d: self.p.flow.tick("daily", [self.jo], T + d * DAY)
        said = lambda: len(self.p.c.store.of(self.jo, "ElsewhereUnused")); tick(182); self.assertEqual(said(), 0); tick(183); self.assertEqual(said(), 1); tick(184); self.assertEqual(said(), 1); a = {x["app"]: x for x in self.e.apps(self.jo, T + 184 * DAY)}; self.assertEqual((a[self.app]["unused"], a[self.app]["ends"], a[kept]["ends"]), (True, T + 365 * DAY, None))
        self.assertEqual(self.p.c.store.of(self.jo, "ElsewhereUnused")[0]["payload"]["ends_at"], T + 365 * DAY); tick(365); self.assertNotIn(self.app, [x["app"] for x in self.e.apps(self.jo, T + 364 * DAY)])
    def test_the_first_sign_in_to_an_app_is_told_and_the_next_ones_are_not(self):
        alerts = lambda: [e for e in self.p.c.store.of(self.jo, "SecurityAlertSent") if e["payload"]["kind"] == "new_app_sign_in"]; self.yes(); self.assertEqual(len(alerts()), 1); self.yes(now=T + 60); self.assertEqual(len(alerts()), 1); self.assertNotIn("Book", json.dumps(alerts()))
    def test_a_stopped_app_is_asked_to_delete_and_its_answer_is_shown(self):
        self.yes(); sent = []; self.p.developers.web.post = lambda url, h, body, s: (sent.append(body), 200)[1]; self.e.stop(self.jo, self.app, now=T + 5); self.e.tell(T + 6); d = E.read(sent[0].split("=", 1)[1], self.e.keys(T)["keys"])["delete_request"]
        self.assertEqual([x["state"] for x in self.e.stopped(self.jo, T + 6)], ["asked"]); self.assertEqual([x["state"] for x in self.e.stopped(self.jo, T + 5 + 30 * DAY)], ["no_answer"]); other, sec = self.app2()
        with self.assertRaises(KeyError): self.e.deleted(other, d, sec, T + 7)
        self.e.deleted(self.app, d, self.secret, T + 8); self.assertEqual([x["state"] for x in self.e.stopped(self.jo, T + 40 * DAY)], ["deleted"])
    def test_signed_out_there_keeps_the_yes_and_a_report_never_says_who(self):
        r = self.swap(self.yes()["code"][0]); self.e.sign_out_there(self.jo, self.app, T + 5); self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 6); self.assertTrue(self.e.shown(self.jo, self.ask(now=T + 7), T + 7)["agreed_before"]); self.assertEqual(self.e.stopped(self.jo, T + 7), [])
        from core import hub as U
        with self.assertRaises(ValueError): self.e.report(self.jo, self.app, "because", now=T)
        self.e.report(self.jo, self.app, list(U.H["reports"])[0], "It wrote to me", T); self.assertNotIn(self.jo, json.dumps([list(map(str, x)) for x in self.a.db.execute("select * from el_reports").fetchall()]))
    def test_the_page_opens_only_in_the_persons_own_browser(self):
        own = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36", "")
        inside = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148", "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36")
        self.assertEqual([E.inside_app(x) for x in own + inside], [False] * 3 + [True] * 2); self.assertTrue(E.inside_app(own[0], "iframe")); q = self.ask(); self.refused("access_denied", self.e.shown, self.jo, q, T, agent=inside[0]); self.assertTrue(self.e.shown(self.jo, q, T, agent=own[0]))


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
        new = lambda t: [k for k in self.e.keys(t)["keys"] if k["kty"] == "EC"]; first = new(T); self.assertEqual(len(first), 1); two = new(T + 83 * DAY); self.assertEqual((len(two), two[0]), (2, first[0]))                       # 90 - 7 = 83
        kid = lambda t: E.public(self.e._key(t))["kid"]; self.assertEqual((kid(T + 89 * DAY), kid(T + 90 * DAY)), (first[0]["kid"], two[1]["kid"])); self.assertEqual(len(new(T + 92 * DAY)), 1)
    def test_discovery_names_only_what_exists(self):
        d = E.discovery(); self.assertEqual(d["scopes_supported"], [*E.FACTS, "profile", "offline_access"]); self.assertNotIn("phone", json.dumps(d)); self.assertTrue(all(d[k].startswith(E.ISSUER) for k in d if k.endswith(("endpoint", "uri"))))


if __name__ == "__main__": unittest.main()
