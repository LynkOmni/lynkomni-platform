"""Continue with LynkOmni walked the way the official OpenID tests do (build section 11): over its own addresses, in the standards' words and status codes.
Each check names the point of the official plans it stands for (OpenID Connect Basic and Config; FAPI 2.0 with a signed key and DPoP). The official run itself needs a public address and
CruxOmni Group's paid application; nothing here is a certificate."""
import base64, json
from urllib.parse import parse_qs, quote, urlencode, urlsplit

from core import elsewhere as E
from tests.test_sign_in_elsewhere import Base, CB, DAY, OUT, T, V

FORM = {"content-type": "application/x-www-form-urlencoded"}


class Walk(Base):
    def setUp(self): super().setUp(); self.w = self.e.web
    def get(self, path, headers=None, now=T, **k): s, h, b = self.w.handle("GET", E.ISSUER + path, headers, now=now, **k); return s, h, json.loads(b) if b[:1] in "{[" and b else b
    def post(self, path, doc, headers=None, now=T, basic=True):
        a = {"authorization": "Basic " + base64.b64encode(f"{quote(self.app)}:{quote(self.secret)}".encode()).decode()} if basic else {}
        s, h, b = self.w.handle("POST", E.ISSUER + path, {**FORM, **a, **(headers or {})}, urlencode(doc), now=now); return s, h, json.loads(b) if b[:1] == "{" else b
    def query(self, **k): return {x: v for x, v in {"client_id": self.app, "redirect_uri": CB, "response_type": "code", "scope": "openid name email", "state": "st", "nonce": "n1", "code_challenge": E.challenge(V), "code_challenge_method": "S256", **k}.items() if v is not None}
    def go(self, now=T, **k): s, h, _ = self.get("/authorize?" + urlencode(self.query(**{x: v for x, v in k.items() if x not in ("person", "session")})), now=now, **{x: k[x] for x in ("person", "session") if x in k}); return s, h.get("location")
    def back(self, url): u = urlsplit(url); self.assertEqual(f"{u.scheme}://{u.netloc}{u.path}", CB); return {k: v[0] for k, v in parse_qs(u.query).items()}
    def code(self, now=T, facts=("email",), **k):
        s, to = self.go(now, **k); self.assertEqual(s, 303); ask = parse_qs(urlsplit(to).query)["ask"][0]; self.assertEqual(self.get(f"/authorize?ask={ask}")[2], {"page": "yes", "ask": ask}); return self.back(self.e.answer(self.jo, self.tok, ask, True, facts, now))["code"]
    def swap2(self, code, now=T + 1, **k): return self.post("/token", {"grant_type": "authorization_code", "code": code, "redirect_uri": CB, "code_verifier": V, **k}, now=now)


class Config(Walk):
    def test_discovery_says_what_the_standard_requires(self):
        """oidcc-discovery-issuer, -endpoint-verification, -jwks-uri-keys."""
        s, h, d = self.get("/.well-known/openid-configuration"); self.assertEqual((s, h["content-type"].split(";")[0], h["access-control-allow-origin"]), (200, "application/json", "*")); self.assertEqual(d["issuer"], E.ISSUER)
        for k in ("authorization_endpoint", "token_endpoint", "jwks_uri", "response_types_supported", "subject_types_supported", "id_token_signing_alg_values_supported", "scopes_supported", "claims_supported", "userinfo_endpoint"): self.assertTrue(d[k], k)
        self.assertIn("RS256", d["id_token_signing_alg_values_supported"]); self.assertEqual(d["subject_types_supported"], ["pairwise"])
        for k in ("token_endpoint", "jwks_uri", "userinfo_endpoint", "revocation_endpoint", "device_authorization_endpoint", "pushed_authorization_request_endpoint", "authorization_endpoint"): self.assertNotEqual(self.w.handle("GET", d[k])[0], 404, k)
        keys = self.get("/keys")[2]["keys"]; self.assertEqual({(k["kty"], k["alg"], k["use"]) for k in keys}, {("EC", "ES256", "sig"), ("RSA", "RS256", "sig")}); self.assertFalse(any(x in k for k in keys for x in ("d", "p", "q"))); self.assertEqual(len({k["kid"] for k in keys}), len(keys))


class Basic(Walk):
    def test_the_whole_way_and_a_reused_code(self):
        """oidcc-server, -codereuse, -userinfo-get, -post-header, -idtoken-signature: 200 with no-store; the code twice is invalid_grant and its token stops."""
        c = self.code(); s, h, r = self.swap2(c); self.assertEqual((s, h["cache-control"], h["pragma"], r["token_type"]), (200, "no-store", "no-cache", "Bearer")); i = E.read(r["id_token"], self.get("/keys")[2]["keys"]); self.assertEqual((i["aud"], i["nonce"], i["iss"]), (self.app, "n1", E.ISSUER))
        b = {"authorization": "Bearer " + r["access_token"]}; u = self.get("/userinfo", b)[2]; self.assertEqual((u["sub"], u["email"]), (i["sub"], "jo@example.com")); self.assertEqual(self.post("/userinfo", {}, b, basic=False)[2], u)
        s, _, x = self.swap2(c, T + 2); self.assertEqual((s, x["error"]), (400, "invalid_grant")); s, h, x = self.get("/userinfo", b, T + 3); self.assertEqual((s, h["www-authenticate"]), (401, 'Bearer error="invalid_token"')); self.assertEqual(self.get("/userinfo")[0], 401)
    def test_a_library_that_only_knows_rs256(self):
        self.assertRaises(PermissionError, self.e.set_alg, self.app, "dev", "RS256"); self.assertRaises(ValueError, self.e.set_alg, self.app, "dev", "HS256", "fresh"); self.e.set_alg(self.app, "dev", "RS256", "fresh"); t = self.swap2(self.code())[2]["id_token"]; keys = self.get("/keys")[2]["keys"]
        self.assertEqual(json.loads(E.unb64(t.split(".")[0]))["alg"], "RS256"); self.assertEqual(E.read(t, keys)["aud"], self.app); a, b, c = t.split("."); self.assertIsNone(E.read(f"{a}.{E.b64(E.unb64(b).replace(b'n1', b'n2'))}.{c}", keys)); self.assertIsNone(E.read(t, [k for k in keys if k["kty"] == "EC"]))
    def test_the_word_profile_means_only_what_the_app_registered(self):
        """oidcc-scope-profile: name was registered, username, picture and language were not, so only name is asked."""
        q = parse_qs(urlsplit(self.go(scope="openid profile")[1]).query)["ask"][0]; self.assertEqual([f["fact"] for f in self.e.shown(self.jo, q, T)["facts"]], ["name"])
    def test_what_goes_back_to_the_app_and_what_never_does(self):
        """oidcc-ensure-registered-redirect-uri, -response-type-missing, -request-object: a wrong address stays on LynkOmni's own page (400, no location); other mistakes go back with state and iss."""
        for bad in ({"redirect_uri": CB + "x"}, {"redirect_uri": None}, {"client_id": "nobody"}): s, to = self.go(**bad); self.assertEqual((s, to), (400, None), bad)
        for bad, why in (({"response_type": None}, "invalid_request"), ({"response_type": "id_token"}, "unsupported_response_type"), ({"scope": "openid phone"}, "invalid_scope"), ({"code_challenge": None}, "invalid_request"), ({"code_challenge_method": None}, "invalid_request"), ({"request": "x"}, "request_not_supported")):
            s, to = self.go(**bad); b = self.back(to); self.assertEqual((s, b["error"], b["state"], b["iss"]), (303, why, "st", E.ISSUER), bad)
    def test_words_nobody_knows_are_passed_over_and_twice_is_refused(self):
        """oidcc-ensure-other-scope-order, -display-page, -ui-locales, -login-hint, -unknown parameters."""
        self.assertEqual(self.get("/authorize?" + urlencode({**self.query(scope="email openid name"), "display": "page", "ui_locales": "se", "login_hint": "x", "acr_values": "1 2", "extra": "foobar"}))[0], 303)
        self.assertEqual(self.get("/authorize?" + urlencode(self.query()) + "&state=other")[0], 400); s, h, _ = self.w.handle("POST", E.ISSUER + "/authorize", FORM, urlencode(self.query()), now=T); self.assertEqual((s, "ask=" in h["location"]), (303, True))
    def test_prompt_none(self):
        """oidcc-prompt-none-not-logged-in, -logged-in: never a page, never a new fact, and only where the person let the app keep them signed in."""
        self.secret = self.e.register(self.app, "dev", [CB], "So your books are there on every device", ("name",), ("email",), "server", OUT, "fresh", T, stay=True)["client_secret"]; [self.e.look(self.app, x, True, now=T) for x in ("staff1", "staff2")]
        no = lambda **k: self.back(self.go(prompt="none", **k)[1]).get("error"); me = {"person": self.jo, "session": self.tok}; self.assertEqual((no(), no(**me)), ("login_required", "consent_required"))
        first = self.swap2(self.code())[2]; self.assertEqual(no(**me), "consent_required"); old = self.swap2(self.code(scope="openid name email offline_access"))[2]; b = self.back(self.go(prompt="none", **me)[1]); self.assertEqual(set(b), {"code", "state", "iss"}); new = self.swap2(b["code"])[2]; keys = self.get("/keys")[2]["keys"]
        self.assertEqual(len({E.read(x["id_token"], keys)["sub"] for x in (first, old, new)}), 1); self.assertEqual(E.read(new["id_token"], keys)["auth_time"], E.read(old["id_token"], keys)["auth_time"]); self.e.stop(self.jo, self.app, now=T + 5); self.assertEqual(no(now=T + 6, **me), "consent_required")
    def test_max_age_and_prompt_login(self):
        """oidcc-max-age-1, -prompt-login: a fresh proof is asked; auth_time is then the new one."""
        ask = parse_qs(urlsplit(self.go(T + 100, max_age="1")[1]).query)["ask"][0]; self.assertTrue(self.e.shown(self.jo, ask, T + 100)["check_again"]); self.assertRaises(PermissionError, self.e.answer, self.jo, self.tok, ask, True, (), T + 100)
        c = self.back(self.e.answer(self.jo, self.tok, ask, True, (), T + 100, "fresh"))["code"]; self.assertEqual(E.read(self.swap2(c, T + 101)[2]["id_token"], self.get("/keys")[2]["keys"])["auth_time"], T + 100)
    def test_the_app_proves_itself_one_way(self):
        c = self.code(); bad = lambda doc, h=None, basic=True: (lambda r: (r[0], r[2]["error"]))(self.post("/token", {"grant_type": "authorization_code", "code": c, "redirect_uri": CB, "code_verifier": V, **doc}, h, T + 1, basic))
        self.assertEqual(bad({"client_secret": self.secret}), (400, "invalid_request")); self.assertEqual(bad({}, {"authorization": "Basic !!"}), (401, "invalid_client")); self.assertEqual(bad({"client_id": self.app}, basic=False), (401, "invalid_client")); self.assertEqual(bad({"client_id": self.app, "client_secret": self.secret}, basic=False), (401, "invalid_client")); self.assertEqual(bad({"client_id": "other"}), (400, "invalid_request"))
        s, h, _ = self.post("/token", {}, {"authorization": "Basic " + base64.b64encode(f"{self.app}:wrong".encode()).decode()}); self.assertEqual((s, h["www-authenticate"][:5]), (401, "Basic")); self.assertEqual(self.post("/token", {"grant_type": "password"})[2]["error"], "unsupported_grant_type"); self.assertEqual(self.swap2(c)[0], 200)
    def test_addresses_and_methods(self):
        self.assertEqual(self.w.handle("GET", E.ISSUER + "/token")[:2], (405, {**self.w.handle("GET", E.ISSUER + "/token")[1], "allow": "POST"})); self.assertEqual(self.get("/nothing")[0], 404); self.assertEqual(self.w.handle("POST", E.ISSUER + "/token", {"content-type": "application/json"}, "{}", now=T)[0], 400)
        s, h, b = self.w.handle("HEAD", E.ISSUER + "/keys", now=T); self.assertEqual((s, b), (200, "")); self.assertEqual(self.post("/revoke", {"token": "unknown"})[0], 200)
    def test_another_screen_over_its_address(self):
        r = self.post("/device", {"scope": "openid name", "screen": "TV"})[2]; ask = {"grant_type": "urn:ietf:params:oauth:grant-type:device_code", "device_code": r["device_code"]}; self.assertEqual(self.post("/token", ask)[2]["error"], "authorization_pending"); self.assertEqual(self.post("/token", ask, now=T + 1)[2]["error"], "slow_down")


class High(Walk):
    def test_the_high_level_of_fapi_two(self):
        """fapi2-security-profile: signed with the app's own key, sent first, DPoP on the token and on every use; anything less is refused."""
        k, d = E.new_key(), E.new_key(); self.e.plus.set_own_key(self.app, "dev", {x: E.public(k)[x] for x in ("kty", "crv", "x", "y")}, "fresh", T); n = iter(range(100))
        def post(path, doc, dpop=True, now=T): return self.post(path, {"client_assertion_type": "urn:ietf:params:oauth:client-assertion-type:jwt-bearer", "client_assertion": E.assertion(k, self.app, now, f"assert-{next(n):04d}"), **doc}, {"dpop": E.proof(d, "POST", E.ISSUER + path, now)} if dpop else {}, now, False)
        self.assertEqual(self.go()[0], 400); p = post("/par", {x: v for x, v in self.query().items() if x != "client_id"}); self.assertEqual((p[0], p[2]["expires_in"]), (201, 60))
        to = self.get("/authorize?" + urlencode({"client_id": self.app, "request_uri": p[2]["request_uri"]}))[1]["location"]; self.assertEqual(self.get("/authorize?" + urlencode({"client_id": self.app, "request_uri": p[2]["request_uri"]}))[0], 400); c = self.back(self.e.answer(self.jo, self.tok, parse_qs(urlsplit(to).query)["ask"][0], True, ("email",), T))["code"]
        doc = {"grant_type": "authorization_code", "code": c, "redirect_uri": CB, "code_verifier": V}; self.assertEqual(post("/token", doc, False)[2]["error"], "invalid_dpop_proof"); r = post("/token", doc)[2]; self.assertEqual(r["token_type"], "DPoP"); me = E.ISSUER + "/userinfo"
        self.assertEqual(self.get("/userinfo", {"authorization": "DPoP " + r["access_token"], "dpop": E.proof(d, "GET", me, T, r["access_token"])})[0], 200); s, h, _ = self.get("/userinfo", {"authorization": "DPoP " + r["access_token"], "dpop": E.proof(E.new_key(), "GET", me, T, r["access_token"])}); self.assertEqual((s, h["www-authenticate"][:4]), (401, "DPoP"))
