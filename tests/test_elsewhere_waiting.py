"""Continue with LynkOmni, the parts that wait on others, built and closed (build section 11): saying yes from a button phone, LynkCheck's yes-only proofs, the browser's
own window, cards in a wallet, and the review desk's list."""
import json, os
from unittest import mock
from urllib.parse import parse_qs, urlencode, urlsplit

from core import credentials as C, elsewhere as E, hub as U, storage
from tests.test_sign_in_elsewhere import Base, CB, DAY, T, V

PIN = "482615"


class Phone(Base):
    def setUp(self):
        super().setUp(); self.a.idp.enroll_pin(self.jo, PIN); self.m, self.ph = self.e.plus, self.e.phone; x = mock.patch.dict(os.environ, {"LYNK_MODE": "sandbox"}); x.start(); self.addCleanup(x.stop)
    def start(self, who="@Jo.Doe", now=T, scope="openid name email"): return self.m.device_start(self.app, self.secret, scope, "Hall TV", now, who)
    def poll(self, r, now): return self.m.device_poll(self.app, r["device_code"], self.secret, now)
    def test_the_menu_shows_who_asks_and_the_right_number_and_pin_sign_in(self):
        r = self.start(); (w,) = self.ph.waiting(self.jo, T + 1); self.assertEqual((w["app"], w["screen"], w["facts"], len(w["numbers"])), ("Book Club", "Hall TV", ["name"], 3)); self.assertIn(r["number"], w["numbers"])
        self.assertFalse(self.ph.answer(self.jo, w["id"], r["number"], True, "111222", now=T + 2)); self.refused("authorization_pending", self.poll, r, T + 5); self.assertTrue(self.ph.answer(self.jo, w["id"], r["number"], True, PIN, now=T + 6))
        got = self.poll(r, T + 11); c = E.read(got["id_token"], self.e.keys(T)["keys"]); self.assertIn("name", c); self.assertNotIn("email", c); self.assertEqual(c["auth_time"], T + 6); self.assertEqual(self.ph.waiting(self.jo, T + 12), []); self.assertFalse(self.ph.answer(self.jo, w["id"], r["number"], True, PIN, now=T + 12))
    def test_every_other_way_signs_nothing_in(self):
        for bad in (dict(number="00", yes=True, pin=PIN), dict(yes=False), dict(yes=True, pin=PIN, duress=True)):
            r = self.start(); (w,) = self.ph.waiting(self.jo, T + 1); self.assertFalse(self.ph.answer(self.jo, w["id"], bad.pop("number", r["number"]), now=T + 2, **bad)); self.refused("access_denied", self.poll, r, T + 8)
        r = self.start(); (w,) = self.ph.waiting(self.jo, T + 1); self.assertFalse(self.ph.answer("dev", w["id"], r["number"], True, PIN, now=T + 2)); self.assertEqual(self.ph.waiting(self.jo, T + 600), []); self.assertFalse(self.ph.answer(self.jo, w["id"], r["number"], True, PIN, now=T + 600)); self.refused("expired_token", self.poll, r, T + 600)
    def test_a_locked_account_and_five_wrong_pins(self):
        r = self.start(); (w,) = self.ph.waiting(self.jo, T); n = self.a.idp.LOCK_AFTER; [self.assertFalse(self.ph.answer(self.jo, w["id"], r["number"], True, "111222", now=T)) for _ in range(n)]; self.assertFalse(self.ph.answer(self.jo, w["id"], r["number"], True, PIN, now=T + 1))
        other = self.start(now=T + 2); self.a.db.execute("insert into prot_locks(person) values(?)", (self.jo,)); self.assertFalse(self.ph.answer(self.jo, self.ph.waiting(self.jo, T + 2)[0]["id"], other["number"], True, PIN, now=T + 3))
    def test_the_screen_never_learns_who_exists_and_nobody_is_worn_down(self):
        a, b = self.start(), self.start("nobody.here"); self.assertEqual(set(a), set(b)); self.assertEqual({k: a[k] for k in ("expires_in", "interval", "verification_uri")}, {k: b[k] for k in ("expires_in", "interval", "verification_uri")})
        for i in range(20): self.start(now=T + i)
        self.assertEqual(self.a.db.execute("select count(*) from el_phone where person=?", (self.jo,)).fetchone()[0], 10); self.assertEqual(len(self.ph.waiting(self.jo, T + 30)), 3)      # 10 in an hour are kept, 3 are shown
    def test_closed_until_the_gateway_is_signed(self):
        with mock.patch.dict(os.environ, {"LYNK_MODE": ""}): self.start(); self.assertEqual(self.ph.waiting(self.jo, T), []); self.assertFalse(self.ph.on("RW"))


class Proofs(Base):
    def app2(self):
        app, sec = self.make("dev", "Night Bus", ("name", "identity_checked"), ("real_person",)); [self.e.look(app, x, True, now=T) for x in ("staff1", "staff2")]; return app, sec
    def test_closed_everywhere_until_a_country_is_cleared(self):
        self.assertRaises(ValueError, self.make, "dev", "Night Bus", ("identity_checked",)); self.assertNotIn("identity_checked", json.dumps(E.discovery()))
    def test_only_yes_is_told_and_only_in_an_open_country(self):
        home = self.a.db.execute("select country from acct_signup where person=?", (self.jo,)).fetchone()[0]
        with mock.patch.dict(E.REG["proofs"], {"open_in": [home]}):
            app, sec = self.app2(); page = {f["fact"]: f["value"] for f in self.e.shown(self.jo, self.ask(app, "openid name identity_checked real_person"), T)["facts"]}; self.assertEqual((page["identity_checked"], page["real_person"]), (None, None))
            give = lambda now: E.read(self.swap(self.yes(("real_person",), now, app, scope="openid name identity_checked real_person")["code"][0], now + 1, app, sec)["id_token"], self.e.keys(T)["keys"]); c = give(T); self.assertFalse({"identity_checked", "real_person"} & set(c))
            self.a.partner_identity_answer(self.a.request_identity_check(self.jo, "app_owner", T)["lover"], True, "sandbox", T); c = give(T + 10); self.assertEqual((c["identity_checked"], c["real_person"]), (True, True)); self.assertNotIn("birth", json.dumps(c))
        with mock.patch.dict(E.REG["proofs"], {"open_in": ["ZZ"]}): self.assertFalse(self.e.proof(self.jo, "identity_checked"))


class Window(Base):
    ON = {"sec-fetch-dest": "webidentity", "origin": "https://app.example.com"}
    def setUp(self): super().setUp(); self.w = self.e.window; self.h = self.e.web.handle
    def call(self, path, value="", form=None, headers=None, now=T):
        s, h, b = self.h("POST" if form is not None else "GET", E.ISSUER + path, {"content-type": "application/x-www-form-urlencoded", "cookie": f"__Host-lynk_s=ordinary; {E.REG['window']['cookie']}={value}", **(self.ON if headers is None else headers)}, urlencode(form or {}), now=now); return s, h, json.loads(b)
    def form(self, who, **k): return {"client_id": self.app, "account_id": who, "nonce": "n1", "disclosure_text_shown": "false", "params": json.dumps({"redirect_uri": CB, "scope": "openid name email", "state": "st", "code_challenge": E.challenge(V), **k})}
    def test_closed_until_the_security_review(self):
        self.assertFalse(E.REG["window"]["open"]); self.assertRaises(PermissionError, self.w.begin, self.jo, self.tok, T)
        for p in ("/.well-known/web-identity", "/window/config.json", "/window/accounts", "/window/app"): self.assertEqual(self.call(p)[0], 404, p)
        self.assertEqual(self.call("/window/answer", form=self.form("x"))[0], 404); self.assertIn("SameSite=Lax", storage.signin_cookie("account.lynkomni.com", "a" * 32))                      # the locked cookie is as it was
    def test_opened_it_signs_in_only_who_already_said_yes(self):
        with mock.patch.dict("identity.elsewhere_window.W", {"open": True}):
            v, cookie = self.w.begin(self.jo, self.tok, T); self.assertIn("SameSite=None", cookie); self.assertNotIn(storage.COOKIE["name"], cookie); self.assertEqual(self.call("/window/config.json")[2]["accounts_endpoint"], "/window/accounts")
            s, _, b = self.call("/window/accounts", v); (me,) = b["accounts"]; self.assertEqual((s, me["username"], me["approved_clients"]), (200, "jo.doe", [])); self.assertNotIn("jo@example.com", json.dumps(b)); self.assertNotIn(self.jo, json.dumps(b))
            s, h, b = self.call("/window/answer", v, self.form(me["id"])); self.assertTrue(b["continue_on"].startswith(E.ISSUER + "/authorize?")); self.assertEqual(h["access-control-allow-origin"], "https://app.example.com"); self.assertIn("ask=", self.h("GET", b["continue_on"], now=T)[1]["location"])
            self.yes(); b = self.call("/window/answer", v, self.form(me["id"]))[2]; t = json.loads(b["token"]); c = E.read(self.swap(t["code"])["id_token"], self.e.keys(T)["keys"]); self.assertEqual((c["nonce"], c["name"] != ""), ("n1", True)); self.assertNotEqual(c["sub"], me["id"])
            for bad in (dict(value="wrong"), dict(headers={"origin": "https://app.example.com"}), dict(headers={**self.ON, "origin": "https://evil.example.org"}), dict(now=T + 12 * 3600)): self.assertEqual(self.call("/window/answer", **{"value": v, "form": self.form(me["id"]), **bad})[0], 401, bad)
            self.assertEqual(self.call("/window/answer", v, self.form("someone"))[0], 401); self.assertRaises(PermissionError, self.e._ready, self.jo, v, True, T); self.a.protect.lock_everything(self.jo, "person", True, now=T + 2); self.assertEqual(self.call("/window/accounts", v, now=T + 3)[0], 401)


class Cards(Base):
    F = {"event": "Lake Concert", "place": "Kigali Arena", "starts": "2027-02-01T19:00", "seat": "C14"}
    def setUp(self):
        super().setUp(); self.c, self.k = self.e.cards, E.new_key(); self.pub = {x: E.public(self.k)[x] for x in ("kty", "crv", "x", "y")}; self.live = {("tk1", self.jo)}; self.c.source("ticket", lambda who, ref: self.F if (ref, who) in self.live else None)
        for w in ("identity.elsewhere_cards.R",): x = mock.patch.dict(w, {"open": True}); x.start(); self.addCleanup(x.stop)
    def proof(self, nonce, key=None, aud=E.ISSUER): key = key or self.k; return E._signed(key, {"alg": "ES256", "typ": "openid4vci-proof+jwt", "jwk": {x: E.public(key)[x] for x in ("kty", "crv", "x", "y")}}, {"aud": aud, "iat": T, "nonce": nonce})
    def get(self, now=T, key=None): o, pin = self.c.offer(self.jo, self.tok, "ticket", "tk1", now); t = self.c.token(o["grants"]["urn:ietf:params:oauth:grant-type:pre-authorized_code"]["pre-authorized_code"], pin, now); return self.c.card(t["access_token"], self.proof(t["c_nonce"], key), now)
    def test_closed_until_the_review(self):
        with mock.patch.dict("identity.elsewhere_cards.R", {"open": False}): self.assertRaises(PermissionError, self.c.offer, self.jo, self.tok, "ticket", "tk1", T); self.assertEqual(self.e.web.handle("GET", E.ISSUER + "/.well-known/openid-credential-issuer")[0], 404)
    def test_a_gate_sees_the_seat_and_nothing_else(self):
        card = self.get(); self.assertEqual(C.facts(card), self.F); [self.assertNotIn(v, E.unb64(card.split(".")[1]).decode()) for v in self.F.values()]; self.assertNotIn("Josephine", card)
        q = self.c.ask(self.app, self.secret, "ticket", ["event", "seat"], T); vp = C.show(card, {"event", "seat"}, self.k, self.app, q["nonce"], T + 1); self.assertEqual(self.c.shown(q["id"], vp, T + 2), {"event": "Lake Concert", "seat": "C14"}); self.refused("access_denied", self.c.shown, q["id"], vp, T + 3)
        both = {"event", "seat"}
        for wrong in (lambda n: C.show(card, {"event"}, self.k, self.app, n, T), lambda n: C.show(card, both | {"place"}, self.k, self.app, n, T), lambda n: C.show(card, both, E.new_key(), self.app, n, T), lambda n: C.show(card, both, self.k, "other", n, T), lambda n: C.show(card, both, self.k, self.app, "x", T), lambda n: C.show(card, both, self.k, self.app, n, T - 400), lambda n: card, lambda n: "", lambda n: "a~b~c"):
            q = self.c.ask(self.app, self.secret, "ticket", ["event", "seat"], T); self.refused("access_denied", self.c.shown, q["id"], wrong(q["nonce"]), T)
    def test_a_changed_fact_or_a_borrowed_one_is_refused(self):
        card, keys = self.get(), self.c.keys(T)["keys"]; ok = C.show(card, {"seat"}, self.k, "a", "n", T); self.assertEqual(C.read(ok, keys, "a", "n", T)["facts"], {"seat": "C14"}); head, d, kb = ok.split("~"); s, n, v = json.loads(E.unb64(d)); forged = E.b64(json.dumps([s, n, "A01"], separators=(",", ":")).encode()); text = f"{head}~{forged}~"
        self.assertIsNone(C.read(text + E._signed(self.k, {"alg": "ES256", "typ": "kb+jwt"}, {"iat": T, "aud": "a", "nonce": "n", "sd_hash": C._h(text)}), keys, "a", "n", T)); self.assertIsNone(C.read(ok, keys, "a", "other", T)); self.assertIsNone(C.read(ok, keys, "a", "n", T, lambda w: True)); late = T + 30 * DAY; self.assertIsNone(C.read(C.show(card, {"seat"}, self.k, "a", "n", late), keys, "a", "n", late))
    def test_offers_work_once_with_their_code_and_only_for_what_is_yours(self):
        self.assertRaises(KeyError, self.c.offer, self.jo, self.tok, "ticket", "tk2", T); self.assertRaises(KeyError, self.c.offer, self.jo, self.tok, "membership", "tk1", T); o, pin = self.c.offer(self.jo, self.tok, "ticket", "tk1", T); code = o["grants"]["urn:ietf:params:oauth:grant-type:pre-authorized_code"]["pre-authorized_code"]
        for _ in range(3): self.refused("invalid_grant", self.c.token, code, "x", T)
        self.refused("invalid_grant", self.c.token, code, pin, T); o, pin = self.c.offer(self.jo, self.tok, "ticket", "tk1", T); code = o["grants"]["urn:ietf:params:oauth:grant-type:pre-authorized_code"]["pre-authorized_code"]; t = self.c.token(code, pin, T); self.refused("invalid_grant", self.c.token, code, pin, T)
        self.refused("invalid_proof", self.c.card, t["access_token"], self.proof("other"), T); self.refused("invalid_proof", self.c.card, t["access_token"], self.proof(t["c_nonce"], aud="x"), T); self.assertTrue(self.c.card(t["access_token"], self.proof(t["c_nonce"]), T)); self.refused("invalid_token", self.c.card, t["access_token"], self.proof(t["c_nonce"]), T); self.assertNotIn(pin, str(self.a.db.execute("select * from el_offers").fetchall()))
    def test_five_wallets_and_taking_back(self):
        cards = [self.get(T + i, E.new_key()) for i in range(5)]; self.refused("access_denied", self.get, T + 9); self.assertEqual(len(self.c.mine(self.jo)), 5); self.c.take_back(self.jo, self.c.mine(self.jo)[0]["id"], T + 10); self.assertRaises(KeyError, self.c.take_back, "dev", 2, T); self.assertTrue(self.get(T + 11))
        read = lambda now: E.read(self.c.status(0, now), self.c.keys(now)["keys"])["status_list"]; self.assertEqual([C.is_taken(read(T + 12), i) for i in range(1, 7)], [True, False, False, False, False, False]); self.assertEqual(self.c.ended("ticket", "tk1", T + 13), 5); self.assertTrue(all(C.is_taken(read(T + 14), i) for i in range(1, 7))); self.assertEqual(len(cards), 5)
    def test_a_certificate_is_still_read_years_later(self):
        """A certificate lives 3,650 days while the keys change every 90: the key of its day is still published after 9 years."""
        self.c.source("certificate", lambda who, ref: {"course": "Food Safety", "issuer": "Kigali Institute", "result": "Passed", "awarded": "2026-12-01"}); o, pin = self.c.offer(self.jo, self.tok, "certificate", "c1", T); t = self.c.token(o["grants"]["urn:ietf:params:oauth:grant-type:pre-authorized_code"]["pre-authorized_code"], pin, T); card = self.c.card(t["access_token"], self.proof(t["c_nonce"]), T)
        late = T + 9 * 365 * DAY; self.assertEqual(C.read(C.show(card, {"course"}, self.k, "a", "n", late), self.c.keys(late)["keys"], "a", "n", late)["facts"], {"course": "Food Safety"})



class Passes(Cards):
    """The business that gives passes, whoever checks one at a door, and the person who chooses what is seen."""
    def setUp(self):
        super().setUp(); q = "insert into members(org,person,role,status) values(?,?,?,'active')"; self.org = self.a.idp.db.execute("select internal from orgs limit 1").fetchone(); self.org = self.org[0] if self.org else "o1"
        if not self.a.idp.db.execute("select 1 from orgs where internal=?", (self.org,)).fetchone(): self.a.idp.db.execute("insert into orgs values(?,?,?,?,?,?,?)", (self.org, "LOOID-X", "Lake Hall", "company", "RW", None, "active"))
        for who, role in (("boss", "owner"), ("mia", "manager"), ("sam", "staff")): self.a.idp.db.execute(q, (self.org, who, role))
        self.c.source("ticket", lambda who, ref: self.F if (ref, who) in self.live else None, of=lambda ref: self.org if ref.startswith("tk") else "other"); self.c.give(self.org, "boss", "ticket", True, T)
    def test_nothing_is_given_before_the_business_says_so(self):
        self.assertRaises(PermissionError, self.c.give, self.org, "sam", "ticket", False, T); self.assertRaises(ValueError, self.c.give, self.org, "boss", "membership", True, T); card = self.get()
        self.c.give(self.org, "mia", "ticket", False, T + 1); self.refused("access_denied", self.get, T + 2); self.assertEqual([x["what"] for x in self.c.history(self.org, "boss")], ["off", "on"])
        q = self.c.check(self.org, "sam", "ticket", ["seat"], T + 3); self.c.answer(q["id"], C.show(card, {"seat"}, self.k, q["client_id"], q["nonce"], T + 4), T + 4); self.assertEqual(self.c.checked(self.org, "sam", q["id"], T + 5)["state"], "real")      # those already out go on
    def test_a_cancelled_ticket_stops_everywhere_with_a_reason_and_no_name(self):
        card = self.get(); self.get(T + 1, E.new_key()); out = self.c.out(self.org, "mia"); self.assertEqual([(x["ref"], x["phones"]) for x in out], [("tk1", 2)]); self.assertNotIn(self.jo, json.dumps(out)); self.assertRaises(PermissionError, self.c.out, self.org, "sam")
        self.assertRaises(ValueError, self.c.cancel, self.org, "mia", "ticket", "tk1", " ", T); self.assertRaises(KeyError, self.c.cancel, self.org, "mia", "ticket", "x9", "Moved", T); self.assertRaises(PermissionError, self.c.cancel, self.org, "sam", "ticket", "tk1", "Moved", T); self.assertEqual(self.c.cancel(self.org, "mia", "ticket", "tk1", "Moved", T + 2), 2); self.assertEqual(self.c.out(self.org, "mia"), [])
        q = self.c.check(self.org, "sam", "ticket", ["seat"], T + 3); self.refused("access_denied", self.c.answer, q["id"], C.show(card, {"seat"}, self.k, q["client_id"], q["nonce"], T + 4), T + 4); self.assertEqual(self.c.checked(self.org, "sam", q["id"], T + 5), {"state": "no"})
    def test_the_person_sees_who_asks_and_leaves_out_what_is_only_wished_for(self):
        card = self.get(); q = self.c.check(self.org, "sam", "ticket", ["event", "seat"], T, wants=("starts",)); name = self.a.idp.db.execute("select name from orgs where internal=?", (self.org,)).fetchone()[0]
        self.assertEqual(self.c.question(q["id"], T + 1), {"who": name, "business": True, "kind": "ticket", "needs": ["event", "seat"], "wants": ["starts"]}); self.assertEqual(q["dcql_query"]["credentials"][0]["claim_sets"], [["event", "seat", "starts"], ["event", "seat"]]); self.assertEqual(self.c.checked(self.org, "sam", q["id"], T + 1), {"state": "waiting"})
        self.c.answer(q["id"], C.show(card, {"event", "seat"}, self.k, q["client_id"], q["nonce"], T + 2), T + 2); self.assertNotIn("C14", str(self.a.db.execute("select * from el_card_asks").fetchall())); self.assertRaises(PermissionError, self.c.checked, self.org, "stranger", q["id"], T + 3)
        self.assertEqual(self.c.checked(self.org, "sam", q["id"], T + 3), {"state": "real", "facts": {"event": "Lake Concert", "seat": "C14"}}); self.refused("access_denied", self.c.checked, self.org, "sam", q["id"], T + 4); self.refused("access_denied", self.c.question, q["id"], T + 4)      # read once, then gone
        for need, may, show in ((["event", "seat"], ("starts",), {"event", "seat", "starts"}),): q = self.c.check(self.org, "sam", "ticket", need, T, wants=may); self.assertEqual(set(self.c.shown(q["id"], C.show(card, show, self.k, q["client_id"], q["nonce"], T), T)), show)
        q = self.c.check(self.org, "sam", "ticket", ["event", "seat"], T, wants=("starts",)); self.refused("access_denied", self.c.shown, q["id"], C.show(card, {"event", "seat", "place"}, self.k, q["client_id"], q["nonce"], T), T)
        q = self.c.check(self.org, "sam", "ticket", ["seat"], T); self.c.answer(q["id"], C.show(card, {"seat"}, self.k, q["client_id"], q["nonce"], T), T); self.refused("access_denied", self.c.checked, self.org, "sam", q["id"], T + 300); self.c.tick(T + 301); self.assertEqual(self.a.db.execute("select count(*) from el_card_asks").fetchone()[0], 0)
    def test_an_app_asks_and_reads_the_answer_at_the_standard_addresses(self):
        import base64
        card = self.get(); post = lambda path, form, app=True: self.e.web.handle("POST", E.ISSUER + path, {"content-type": "application/x-www-form-urlencoded", **({"authorization": "Basic " + base64.b64encode(f"{self.app}:{self.secret}".encode()).decode()} if app else {})}, urlencode(form), now=T)
        with mock.patch.dict(E.REG["cards"], {"open": False}): self.assertEqual(post("/cards/ask", {"kind": "ticket", "needs": "seat"})[0], 404)      # closed for real users
        with mock.patch.dict(E.REG["cards"], {"open": True}):
            s, _, b = post("/cards/ask", {"kind": "ticket", "needs": "seat", "wants": "starts"}); q = json.loads(b); self.assertEqual((s, q["response_mode"], q["response_uri"]), (201, "direct_post", E.ISSUER + "/cards/answer"))
            self.assertEqual(json.loads(self.e.web.handle("GET", f"{E.ISSUER}/cards/ask?id={q['id']}", now=T)[2])["who"], "Book Club"); self.assertEqual(json.loads(post("/cards/result", {"id": q["id"]})[2]), {"state": "waiting"})
            self.assertEqual(post("/cards/answer", {"state": q["state"], "vp_token": json.dumps({"ticket": [C.show(card, {"seat"}, self.k, self.app, q["nonce"], T)]})}, False)[0], 200); self.assertEqual(json.loads(post("/cards/result", {"id": q["id"]})[2]), {"state": "real", "facts": {"seat": "C14"}}); self.assertNotEqual(post("/cards/result", {"id": q["id"]}, False)[0], 200)


class Desk(Base):
    def test_only_what_waits_and_never_who_reported(self):
        d = self.e.plus.desk; self.assertRaises(PermissionError, d, "dev"); self.assertEqual(d("staff1"), []); app, _ = self.make("dev", "Garden", ("name", "email")); (x,) = d("staff1"); self.assertEqual((x["name"], x["looks"], x["of"], x["blocks"], x["needs"]), ("Garden", 0, 2, [], ["name", "email"]))
        self.e.look(app, "staff1", True, now=T); x = d("staff1")[0]; self.assertEqual((x["looks"], x["mine"]), (1, True)); self.assertFalse(d("staff2")[0]["mine"]); self.e.look(app, "staff2", True, now=T); self.assertEqual(d("staff1"), [])
        self.e.report(self.jo, app, list(U.H["reports"])[0], "words", T); self.e.plus.pause(app, "staff1", True, "Three reports", T); x = d("staff2")[0]; self.assertEqual((x["stopped"]["by"], x["stopped"]["why"]), ("staff1", "Three reports")); self.assertNotIn(self.jo, json.dumps(d("staff2")))
        self.assertRaises(PermissionError, self.e.plus.pause, app, "staff1", False, "ok", T); self.e.plus.pause(app, "staff2", False, "Fixed", T); self.assertEqual(d("staff1"), []); bad, _ = self.make("dev", "LynkOmni Pay", ("name",)); self.assertIn("name", d("staff1")[0]["blocks"])
