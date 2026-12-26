"""Continue with LynkOmni, the developer's half (build section 11; identity/elsewhere_build.py)."""
import base64, hashlib, json, os, re, subprocess, unittest
from urllib.parse import parse_qs, urlsplit

from core import elsewhere as E
from tests.test_sign_in_elsewhere import Base, CB, DAY, OUT, T, V

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SITE = os.path.join(ROOT, "web", "site", "developers", "signin-button")
SIG, WHY = "https://app.example.com/signals", "So your books are there on every device"


class Developer(Base):
    def setUp(self): super().setUp(); self.b = self.e.build; self.web = self.p.developers.web
    def practise(self, who, now=T, **k):
        q = {"redirect_uri": CB, "scope": "openid name email", "state": "st", "code_challenge": E.challenge(V), "nonce": "n1", **k}; u = self.b.practise(self.app, who, now=now, **q); return {a: v[0] for a, v in parse_qs(urlsplit(u).query).items()}
    def test_a_practice_sign_in_is_checked_like_a_real_one(self):
        sec = self.b.practice_secret(self.app, "dev"); got = self.practise("yes"); self.assertEqual((got["state"], got["iss"]), ("st", E.ISSUER + "/practice"))
        r = self.b.token(self.app, got["code"], CB, V, sec, T + 1); c = E.read(r["id_token"], self.b.keys()["keys"]); self.assertEqual((c["sub"], c["nonce"], c["email"], c["name"]), ("practice-yes", "n1", "grace@example.com", "Grace Sample")); self.assertEqual(self.b.userinfo(r["access_token"], T + 2)["name"], "Grace Sample")
        for bad in (lambda: self.b.token(self.app, got["code"], CB, V, sec, T + 2), lambda: self.b.token(self.app, self.practise("yes")["code"], CB, "x" * 43, sec, T + 2), lambda: self.b.token(self.app, self.practise("yes")["code"], CB, V, sec, T + 60)): self.refused("invalid_grant", bad)
        self.refused("invalid_client", self.b.token, self.app, self.practise("yes")["code"], CB, V, self.secret, T + 1); self.refused("invalid_request", self.practise, "yes", redirect_uri="https://app.example.com/bacK")
        self.assertEqual(self.practise("no")["error"], "access_denied"); self.assertTrue(self.b.token(self.app, self.practise("hides")["code"], CB, V, sec, T + 1)["id_token"])
    def test_practice_never_opens_anything_real_and_is_never_counted(self):
        sec = self.b.practice_secret(self.app, "dev"); code = self.practise("yes")["code"]; self.refused("invalid_grant", self.swap, code); r = self.b.token(self.app, code, CB, V, sec, T + 1)
        self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 2); self.assertIsNone(E.read(r["id_token"], self.e.keys(T)["keys"])); self.assertEqual(self.e.plus.figures(self.app, "dev", "2000-01-01", "2100-01-01"), {"started": 0, "yes": 0, "no": 0})
        real = self.swap(self.yes()["code"][0]); self.refused("invalid_token", self.b.userinfo, real["access_token"], T + 2)
    def test_what_the_sample_people_do_later_reaches_the_app(self):
        self.assertRaises(ValueError, self.b.happen, self.app, "dev", "stops", T); self.e.plus.set_signals(self.app, "dev", SIG, "fresh", T); self.assertTrue(self.b.happen(self.app, "dev", "stops", T)); self.assertTrue(self.b.happen(self.app, "dev", "locks", T))
        kinds = [list(E.read(body, self.b.keys()["keys"])["events"])[0] for u, _, body in self.web.got if u == SIG]; self.assertEqual(kinds, [E.REG["signals"]["sharing-stopped"], E.REG["signals"]["session-revoked"]])
        self.web.answers[SIG] = 500; self.assertFalse(self.b.happen(self.app, "dev", "locks", T)); self.assertRaises(ValueError, self.b.happen, self.app, "dev", "yes", T); self.assertRaises(PermissionError, self.b.happen, self.app, "stranger", "locks", T)
    def test_the_checker_says_what_is_left(self):
        left = lambda a: [x["id"] for x in self.b.check(a, "dev", T) if not x["done"]]; app = self.app
        self.assertEqual(left(app), ["tried"]); sec = self.b.practice_secret(app, "dev"); self.b.token(app, self.practise("yes")["code"], CB, V, sec, T + 1); self.assertEqual(left(app), [])
        new = self.e.make_app("dev", "New one", T); self.assertEqual(len(left(new)), 6)
        self.e.register(new, "dev", ["http://localhost:3000/back"], WHY, ("name",), token="fresh", now=T); self.assertEqual(left(new), ["live", "proved", "tried", "out"]); self.assertEqual([x["id"] for x in self.b.check(new, "dev", T) if not x["must"]], ["out"])
    def test_a_change_waits_and_nobody_is_locked_out(self):
        """The email address was allowed; the country is new, and one more address. Two looks are needed, since the app has the email address."""
        old = self.yes()["code"][0]; self.assertTrue(self.swap(old)); more = "https://new.example.com/back"; rec = self.b.change(self.app, "dev", "fresh", T, redirects=[CB, more], wants=("email", "country"))
        self.assertIn("_lynkomni-app.new.example.com", [r["name"] for r in rec]); self.assertTrue(self.e.looked(self.app)); self.assertTrue(self.yes(now=T + 5)["code"]); self.refused("invalid_request", self.ask, cb=more); self.refused("invalid_scope", self.ask, scope="openid country")
        self.assertRaises(PermissionError, self.b.look_next, self.app, "staff1", True, "", T + 6); self.web.records.update({r["name"]: [r["value"]] for r in rec}); self.assertFalse(self.b.look_next(self.app, "staff1", True, "", T + 6)); self.refused("invalid_scope", self.ask, scope="openid country")
        self.assertRaises(PermissionError, self.b.look_next, self.app, "dev", True, "", T + 6); self.assertTrue(self.b.look_next(self.app, "staff2", True, "", T + 7)); self.assertTrue(self.e.looked(self.app)); self.assertTrue(self.ask(scope="openid name country", cb=more, now=T + 8)); self.assertTrue(self.swap(self.yes(now=T + 9)["code"][0], T + 10)); self.assertIsNone(self.b.next(self.app))
    def test_a_refused_change_leaves_the_running_app_alone(self):
        self.b.change(self.app, "dev", "fresh", T, purpose="To read everything about you"); self.assertRaises(ValueError, self.b.look_next, self.app, "staff1", False, " ", T); self.assertFalse(self.b.look_next(self.app, "staff1", False, "Say plainly what for", T)); self.assertFalse(self.b.look_next(self.app, "staff2", True, "", T))
        x = self.b.state(self.app, "dev", T); self.assertEqual((x["state"], x["change"]["why"]), ("open", "Say plainly what for")); self.assertNotIn("staff1", json.dumps(x)); self.b.forget(self.app, "dev"); self.assertNotIn("change", self.b.state(self.app, "dev", T)); self.assertTrue(self.yes()["code"])
    def test_after_a_no_somebody_else_looks_once(self):
        app, _ = self.make("dev", "Films", needs=("name",), wants=()); self.e.look(app, "staff1", False, "The reason is not clear", T); x = self.b.state(app, "dev", T); self.assertEqual((x["state"], x["why"], x["again"], x["days"]), ("no", "The reason is not clear", True, 5))
        self.assertRaises(ValueError, self.b.ask_again, app, "dev", "short", T); self.b.ask_again(app, "dev", "It says so on the first page.", T); self.assertEqual(self.b.state(app, "dev", T)["state"], "waiting"); self.assertRaises(PermissionError, self.e.look, app, "staff1", True, now=T)
        self.e.look(app, "staff2", False, "Still not clear", T); self.assertFalse(self.b.state(app, "dev", T)["again"]); self.assertRaises(ValueError, self.b.ask_again, app, "dev", "It says so on the first page.", T)
        app2, _ = self.make("dev", "Music", needs=("name",), wants=()); self.e.look(app2, "staff1", False, "No", T); self.b.ask_again(app2, "dev", "It says so on the first page.", T); self.e.look(app2, "staff2", True, now=T); self.assertEqual(self.b.state(app2, "dev", T)["state"], "open")
    def test_a_company_leaves_with_notice(self):
        self.swap(self.yes()["code"][0]); self.assertRaises(ValueError, self.b.leave, self.app, "dev", T + 29 * DAY, "fresh", T); self.assertEqual(self.b.leave(self.app, "dev", T + 30 * DAY, "fresh", T), 1); said = self.p.c.store.of(self.jo, "ElsewhereLeaving"); self.assertEqual([x["payload"]["ends_at"] for x in said], [T + 30 * DAY])
        self.assertEqual(self.e.apps(self.jo, T + 1)[0]["leaves"], T + 30 * DAY); self.assertTrue(self.yes(now=T + 5)["code"]); self.assertEqual(self.b.state(self.app, "dev", T)["leaves"], T + 30 * DAY)
        self.e.tell(T + 29 * DAY); self.assertEqual(len(self.e.apps(self.jo, T + 29 * DAY)), 1); self.e.tell(T + 30 * DAY); self.assertEqual(self.e.apps(self.jo, T + 30 * DAY), []); self.assertFalse(self.e.looked(self.app)); self.assertEqual(self.e.stopped(self.jo, T + 30 * DAY), [])
    def test_staying_after_all(self): self.yes(); self.b.leave(self.app, "dev", T + 40 * DAY, "fresh", T); self.b.stay(self.app, "dev"); self.e.tell(T + 41 * DAY); self.assertEqual(len(self.e.apps(self.jo, T + 41 * DAY)), 1)


class Button(unittest.TestCase):
    """The ready button for other websites (sdk/signin-button)."""
    def test_it_is_current_small_and_only_a_style(self):
        self.assertEqual(subprocess.run(["node", os.path.join(ROOT, "sdk", "signin-button", "build.mjs"), "--check"], capture_output=True).returncode, 0); css = open(os.path.join(SITE, "lynk-button.css"), encoding="utf-8").read(); guide = open(os.path.join(SITE, "README.md"), encoding="utf-8").read()
        self.assertLess(len(css), 24_000); self.assertNotIn("@import", css); self.assertEqual({u[:5] for u in re.findall(r'url\("([^"]+)"', css)}, {"data:"}); self.assertIn("sha384-" + base64.b64encode(hashlib.sha384(css.encode()).digest()).decode(), guide); self.assertNotIn("<script", guide)
    def test_the_words_in_every_language(self):
        w = json.load(open(os.path.join(SITE, "words.json"), encoding="utf-8")); langs = json.load(open(os.path.join(ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8"))["languages"]; self.assertEqual(set(w), set(langs)); self.assertTrue(all("LynkOmni" in x["words"] for x in w.values())); self.assertEqual({k for k in w if w[k]["dir"] == "rtl"} >= {"ar", "he"} & set(w), True); self.assertEqual([k for k in w if k != "en" and w[k]["words"] == w["en"]["words"]], [])
