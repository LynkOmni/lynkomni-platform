"""Continue with LynkOmni: Johnny's 20 difficult tasks (claude/lynkomni-continue-with-lynkomni.md section 11; build section 11). Every figure is worked by
hand beside its check. Names, companies and figures are invented; the companies are stand-ins that read answers only with LynkOmni's public keys."""
import json
from urllib.parse import parse_qs, urlsplit

from core import elsewhere as E, hub as U
from identity.elsewhere import Refused
from tests.test_sign_in_elsewhere import Base, CB, DAY, OUT, T, V

SIG = "https://app.example.com/signals"


class Tasks(Base):
    def setUp(self):
        super().setUp(); self.m = self.e.plus; self.web = self.p.developers.web
    def keys(self, now=T): return self.e.keys(now)["keys"]
    def sub(self, code, app=None, secret=0, now=T + 1): return E.read(self.swap(code, now, app, secret)["id_token"], self.keys(now))["sub"]
    def company(self, i, **k):
        """Another company with its own checked app."""
        who = f"dev{i}"; self.a.partner_identity_answer(self.a.request_identity_check(who, "app_owner", T)["lover"], True, "sandbox", T); app, sec = self.make(who, k.pop("name", "Shop " + "".join("abcdefghkp"[int(d)] for d in f"{i:02d}")), **k)
        for x in ("staff1", "staff2"): self.e.look(app, x, True, now=T)
        return app, sec

    def test_cwl_01_fifty_companies_never_hold_the_same_number(self):
        """1 person x 50 companies = 50 different numbers. Two companies compare 50 x 49 / 2 = 1,225 pairs and find none."""
        subs = []
        for i in range(50):
            app, sec = self.company(i); now = T + i * 400; subs.append(self.sub(self.yes(app=app, now=now)["code"][0], app, sec, now + 1))
        self.assertEqual(len(set(subs)), 50); self.assertEqual(sum(a == b for i, a in enumerate(subs) for b in subs[i + 1:]), 0); self.assertEqual(len(self.e.apps(self.jo, T + 50 * 400)), 50)
    def test_cwl_02_ten_thousand_sign_ins_and_three_hundred_refuse_the_optional_facts(self):
        """10,000 sign-ins, every 33rd refuses until 300 have: 9,700 answers carry the email address, 300 do not, and all 10,000 get in."""
        with_mail = without = 0
        for i in range(10_000):
            no = i % 33 == 0 and without < 300; r = self.swap(self.yes(facts=() if no else ("email",), now=T + i * 2)["code"][0], T + i * 2 + 1); c = json.loads(E.unb64(r["id_token"].split(".")[1]))
            self.assertEqual("email" in c, not no); with_mail += "email" in c; without += "email" not in c
            if i % 500 == 0: self.a.db.execute("delete from el_tokens"); self.a.db.commit()
        self.assertEqual((with_mail, without, with_mail + without), (9_700, 300, 10_000))
    def test_cwl_03_an_address_one_letter_wrong_and_a_longer_one(self):
        for bad in ("https://app.example.com/bacK", "https://app.example.com/back/more", "https://app.example.com/back?next=x", "https://app.example.co/back"): self.assertIsNone(self.refused("invalid_request", self.ask, cb=bad).back)
    def test_cwl_04_a_code_used_twice_ends_what_the_first_gave(self):
        c = self.yes()["code"][0]; r = self.swap(c); self.assertTrue(self.e.userinfo(r["access_token"], T + 2)); self.refused("invalid_grant", self.swap, c, T + 3); self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 4)
    def test_cwl_05_a_stolen_key_opens_nothing_from_another_machine(self):
        mine, thief = E.new_key(), E.new_key(); pf = lambda k, m, p, t, a=None: E.proof(k, m, E.ISSUER + p, t, a)
        a = self.e.token(self.app, self.yes()["code"][0], CB, V, self.secret, now=T + 1, dpop=pf(mine, "POST", "/token", T + 1))["access_token"]
        self.refused("invalid_token", self.e.userinfo, a, T + 2); self.refused("invalid_token", self.e.userinfo, a, T + 2, pf(thief, "GET", "/userinfo", T + 2, a)); self.assertTrue(self.e.userinfo(a, T + 2, pf(mine, "GET", "/userinfo", T + 2, a)))
        # the high level, for banks and governments: no secret at all, the app signs each request itself
        own = E.new_key(); jwk = {k: E.public(own)[k] for k in ("kty", "crv", "x", "y")}; self.m.set_own_key(self.app, "dev", jwk, "fresh", T); q = dict(redirect_uri=CB, scope="openid name", state="st", code_challenge=E.challenge(V))
        self.refused("invalid_request", self.e.ask, self.app, **q, now=T + 5); self.refused("invalid_client", self.e.push, self.app, self.secret, T + 5, **q); signed = E.assertion(own, self.app, T + 5); u = self.e.push(self.app, signed, T + 5, **q)["request_uri"]; self.refused("invalid_client", self.e.push, self.app, signed, T + 6, **q)
        self.refused("invalid_client", self.e.push, self.app, E.assertion(thief, self.app, T + 6), T + 6, **q); code = parse_qs(urlsplit(self.e.answer(self.jo, self.tok, self.e.ask_pushed(self.app, u, T + 7), True, (), T + 7)).query)["code"][0]
        self.refused("invalid_dpop_proof", self.e.token, self.app, code, CB, V, E.assertion(own, self.app, T + 8), now=T + 8); self.assertEqual(self.e.token(self.app, code, CB, V, E.assertion(own, self.app, T + 9), now=T + 9, dpop=pf(mine, "POST", "/token", T + 9))["token_type"], "DPoP")
    def test_cwl_06_an_old_refresh_key_ends_both_sides(self):
        app, sec = self.make("dev", "Stays"); self.e.register(app, "dev", [CB], "So your books are there on every device", ("name",), (), "server", OUT, "fresh", T, stay=True); sec = self.m.new_secret(app, "dev", "fresh", T)
        for x in ("staff1", "staff2"): self.e.look(app, x, True, now=T)
        go = lambda k, t: self.e.token(app, client_secret=sec, grant_type="refresh_token", refresh_token=k, now=t); one = self.swap(self.yes(app=app, scope="openid name offline_access")["code"][0], T + 1, app, sec); two = go(one["refresh_token"], T + 100)
        self.refused("invalid_grant", go, one["refresh_token"], T + 200); self.refused("invalid_grant", go, two["refresh_token"], T + 201); self.refused("invalid_token", self.e.userinfo, two["access_token"], T + 201); self.assertEqual(self.e.tell(T + 202), 1)
    def test_cwl_07_lock_everything_with_twelve_apps_and_one_that_does_not_answer(self):
        """12 apps are told of the lock; 11 answer at once, 1 is tried 6 times (after 0, 1, 10, 60, 360 and 1,440 minutes: 1,871 in all) and shown as not told."""
        for i in range(12):
            app, sec = self.company(i); self.m.set_signals(app, f"dev{i}", f"https://c{i}.example.com/signals", "fresh", T); self.swap(self.yes(app=app, now=T + i * 400)["code"][0], T + i * 400 + 1, app, sec)
        self.web.answers["https://c7.example.com/signals"] = 500; t = T + 9000; self.a.protect.lock_everything(self.jo, "person", True, t); self.assertEqual(self.m.tick(t + 1), 11); self.web.got.clear()
        for minutes in range(1, 2000): self.m._send(t + 1 + minutes * 60)
        self.assertEqual([u for u, _, _ in self.web.got], ["https://c7.example.com/signals"] * 5); states = [s for (s,) in self.a.db.execute("select state from el_told").fetchall()]; self.assertEqual((states.count("confirmed"), states.count("failed")), (11, 1))
        h, body = self.web.got[0][1:]; self.assertEqual(h["Content-Type"], "application/secevent+jwt"); c = E.read(body, self.keys(t)); self.assertEqual(list(c["events"]), [E.REG["signals"]["session-revoked"]]); self.assertEqual(set(c), {"iss", "aud", "iat", "jti", "sub_id", "events"}); self.assertNotIn("lock", json.dumps(c))
    def test_cwl_08_a_television_code_one_second_late(self):
        app = self._tv(); d = self.m.device_start(app, screen="Living room TV", now=T); self.m.device_shown(self.jo, d["user_code"], T + 599); self.refused("access_denied", self.m.device_shown, self.jo, d["user_code"], T + 600); self.refused("expired_token", self.m.device_poll, app, d["device_code"], now=T + 600)
    def _tv(self, **k):
        app, _ = self.make("dev", "Films", needs=("name",), wants=(), kind="device"); self.e.look(app, "staff1", True, now=T); return app
    def test_cwl_09_a_strangers_request_with_the_wrong_number(self):
        app = self._tv(); d = self.m.device_start(app, screen="Living room TV", now=T); seen = self.m.device_shown(self.jo, d["user_code"].lower(), T + 1); self.assertEqual((seen["app"], seen["screen"], len(seen["numbers"])), ("Films", "Living room TV", 3)); self.assertIn(d["number"], seen["numbers"])
        wrong = next(n for n in seen["numbers"] if n != d["number"]); self.refused("access_denied", self.m.device_answer, self.jo, self.tok, d["user_code"], wrong, True, now=T + 2); self.refused("access_denied", self.m.device_answer, self.jo, self.tok, d["user_code"], d["number"], True, now=T + 3); self.refused("access_denied", self.m.device_poll, app, d["device_code"], now=T + 4); self.assertEqual(self.e.apps(self.jo, T + 5), [])
        d = self.m.device_start(app, screen="Living room TV", now=T + 10); self.refused("authorization_pending", self.m.device_poll, app, d["device_code"], now=T + 11); self.refused("slow_down", self.m.device_poll, app, d["device_code"], now=T + 13); self.assertTrue(self.m.device_answer(self.jo, self.tok, d["user_code"], d["number"], True, now=T + 14)["signed_in"])
        r = self.m.device_poll(app, d["device_code"], now=T + 19); self.assertEqual(E.read(r["id_token"], self.keys())["aud"], app); self.refused("invalid_grant", self.m.device_poll, app, d["device_code"], now=T + 25)
        for i in range(10): self.refused("access_denied" if i < 9 else "slow_down", self.m.device_shown, self.jo, "22222222", T + 30 + i)                       # 1 wrong code above (the ended one) + 9 here = 10
    def test_cwl_10_forty_requests_in_a_row(self):
        """10 pages are seen, 40 - 10 = 30 are stopped, and the person is told once."""
        seen = 0
        for i in range(40):
            try: self.e.shown(self.jo, self.ask(now=T + i), T + i); seen += 1
            except Refused: pass
        self.assertEqual((seen, 40 - seen, len(self.p.c.store.of(self.jo, "ElsewhereAskedTooOften"))), (10, 30, 1))
    def test_cwl_11_thirty_private_addresses_and_one_switched_off(self):
        """30 companies, 30 addresses. One is switched off: 29 still arrive, and only from the company's own domain."""
        got = {}
        for i in range(30):
            app, sec = self.company(i, cb=(f"https://c{i}.example.com/back",)); now = T + i * 400; q = self.ask(app, cb=f"https://c{i}.example.com/back", now=now)
            code = parse_qs(urlsplit(self.e.answer(self.jo, self.tok, q, True, ("email",), now, hide=True)).query)["code"][0]; got[app] = E.read(self.swap(code, now + 1, app, sec, cb=f"https://c{i}.example.com/back")["id_token"], self.keys(now))["email"]
        self.assertEqual(len(set(got.values())), 30); self.assertTrue(all(a.endswith("@hidden.lynkomni.com") for a in got.values())); mine = self.a.auth.db.execute("select email from identities where person=?", (self.jo,)).fetchone()[0]; apps = list(got); self.m.mail(self.jo, apps[4], False)
        arrive = [self.m.relay(got[a], f"news@c{i}.example.com") for i, a in enumerate(apps)]; self.assertEqual((arrive.count(mine), arrive.count(None), arrive[4]), (29, 1, None)); self.assertIsNone(self.m.relay(got[apps[0]], "news@c1.example.com")); self.assertIsNone(self.m.relay(got[apps[0]], "news@example.com")); self.assertIsNone(self.m.relay("nobody@hidden.lynkomni.com", "news@c0.example.com"))
        kept = " ".join(str(r) for (t,) in self.a.db.execute("select name from sqlite_master where type='table' and name like 'el!_%' escape '!'").fetchall() for r in self.a.db.execute(f"select * from {t}").fetchall()); self.assertNotIn(got[apps[0]], kept); self.assertNotIn("jo@example.com", kept)
    def test_cwl_12_one_more_fact_after_review(self):
        self.yes(); self.e.register(self.app, "dev", [CB], "So your books are there on every device", ("name",), ("email", "adult", "language"), "server", OUT, "fresh", T); q = self.ask(scope="openid name email language", now=T + 5); self.refused("access_denied", self.e.shown, self.jo, q, T + 5); self.assertEqual(self.e.apps(self.jo, T + 5)[0]["facts"], ["name", "email"])
        self.assertFalse(self.e.look(self.app, "staff1", True, now=T + 6)); self.refused("access_denied", self.e.shown, self.jo, q, T + 6); self.assertTrue(self.e.look(self.app, "staff2", True, now=T + 7)); self.assertEqual([f["agreed"] for f in self.e.shown(self.jo, q, T + 8)["facts"]], [True, True, False])
    def test_cwl_13_a_look_alike_is_stopped_at_review(self):
        self.a.partner_identity_answer(self.a.request_identity_check("fake", "app_owner", T)["lover"], True, "sandbox", T)
        for name in ("B00k Club", "Lynk0mni"):
            app, _ = self.make("fake", name)
            with self.assertRaisesRegex(PermissionError, "too close"): self.e.look(app, "staff1", True, now=T)
        app, _ = self.make("fake", "Garden Diary", cb=("https://garden.example.com/back",)); self.web.records.clear()
        with self.assertRaisesRegex(PermissionError, "not proved"): self.e.look(app, "staff1", True, now=T)
    def test_cwl_14_the_same_email_is_never_enough_to_join_two_accounts(self):
        c = E.read(self.swap(self.yes()["code"][0])["id_token"], self.keys()); self.assertEqual(c["email"], "jo@example.com"); self.assertFalse(E.may_join(False, c, self.app, T + 2)); self.assertFalse(E.may_join(True, None, self.app, T + 2)); self.assertFalse(E.may_join(True, {**c, "aud": "other"}, self.app, T + 2)); self.assertTrue(E.may_join(True, c, self.app, T + 2))
    def test_cwl_15_nine_apps_are_shown_before_an_account_closes(self):
        own = {}
        for i in range(9): app, _ = self.company(i); own[app] = f"dev{i}"; self.yes(app=app, now=T + i * 400)
        self.assertEqual(len(self.e.apps(self.jo, T + 4000)), 9)
        for app, dev in own.items(): self.m.set_signals(app, dev, SIG, "fresh", T)
        self.e.end_all(self.jo, T + 5000, stop=True); self.assertEqual(self.e.apps(self.jo, T + 5001), []); self.assertEqual({k for (k,) in self.a.db.execute("select kind from el_told")}, {"account-purged"})
    def test_cwl_16_six_months_unused_then_a_year(self):
        """183 days without use: reminded once. 365 days: it ends. The one the person kept on day 184 stays until its new year ends, day 184 + 365 = 549."""
        kept, _ = self.company(1); self.yes(); self.yes(app=kept, now=T + 1); told = lambda: len(self.p.c.store.of(self.jo, "ElsewhereUnused")); day = lambda n: self.p.flow.tick("daily", [self.jo], T + n * DAY + 2)
        day(182); self.assertEqual(told(), 0); day(183); self.assertEqual(told(), 2); day(184); self.assertEqual(told(), 2); self.e.keep(self.jo, kept, T + 184 * DAY)
        day(365); self.assertEqual([x["app"] for x in self.e.apps(self.jo, T + 365 * DAY + 2)], [kept]); self.assertTrue(self.e.apps(self.jo, T + 548 * DAY)); self.assertEqual(self.e.apps(self.jo, T + 549 * DAY + 2), [])
    def test_cwl_17_a_leaver_loses_fourteen_work_apps_the_same_minute(self):
        idp = self.a.idp; org = idp.register_org("boss", "Kigali Foods")["internal"]; idp.add_member("boss", org, self.jo, "manager"); apps = []
        for i in range(14):
            app, _ = self.company(i); sec = self.e.register(app, f"dev{i}", [CB], "So your books are there on every device", ("name",), (), "server", OUT, "fresh", T, work="work")["client_secret"]
            for x in ("staff1", "staff2"): self.e.look(app, x, True, now=T)
            q = self.ask(app, scope="openid name", now=T + i * 400); self.assertEqual(self.e.shown(self.jo, q, T + i * 400)["workspaces"], [])
            with self.assertRaises(PermissionError): self.m.allow(org, self.jo, app, token="fresh")
            with self.assertRaises(PermissionError): self.e.answer(self.jo, self.tok, q, True, (), T + i * 400, org=org)
            self.m.allow(org, "boss", app, roles=i == 0, now=T, token="fresh"); self.assertEqual([w["name"] for w in self.e.shown(self.jo, q, T + i * 400)["workspaces"]], ["Kigali Foods"])
            r = self.swap(parse_qs(urlsplit(self.e.answer(self.jo, self.tok, q, True, (), T + i * 400, org=org)).query)["code"][0], T + i * 400 + 1, app, sec); c = E.read(r["id_token"], self.keys()); self.assertEqual((c["org_name"], c.get("org_role")), ("Kigali Foods", "manager" if i == 0 else None)); self.assertNotIn(org, json.dumps(c)); apps.append(r["access_token"])
        self.assertEqual([len(x["people"]) for x in self.m.report_for(org, "boss")["apps"]], [1] * 14); five = T + 14 * 400; idp.remove_member("boss", org, self.jo); self.e.tell(five + 59); self.assertEqual(self.e.apps(self.jo, five + 60), [])
        for a in apps: self.refused("invalid_token", self.e.userinfo, a, five + 60)
    def test_cwl_18_an_emergency_key_change_during_five_thousand_sign_ins(self):
        """5,000 codes are out; 2,500 are swapped, the key is changed, the other 2,500 are swapped: 5,000 good answers, and the old key opens nothing."""
        codes = [self.yes(now=T + i * 0.002)["code"][0] for i in range(5000)]; before = [self.swap(c, T + 20)["id_token"] for c in codes[:2500]]; old = self.keys(T + 20)
        with self.assertRaises(PermissionError): self.m.new_signing_key("staff1", "staff1", "Drill", T + 21)
        self.m.new_signing_key("staff1", "staff2", "Drill", T + 21); after = [self.swap(c, T + 22)["id_token"] for c in codes[2500:]]; new = self.keys(T + 22); self.assertEqual(len(before) + len(after), 5000); self.assertEqual(sum(E.read(x, old) is not None for x in before[::50]), 50)
        self.assertEqual(sum(E.read(x, new) is not None for x in after[::50]), 50); self.assertIsNone(E.read(before[0], new)); self.assertFalse({k["kid"] for k in old} & {k["kid"] for k in new})
    def test_cwl_19_a_childs_account_does_not_exist_here(self):
        """LynkOmni has no children's accounts: sign-up stops before an account is made, so no company is ever asked or told."""
        with self.assertRaises(Exception): self.a.begin_sign_up("too.young", now=T, adult_confirmed=False)
        self.assertEqual(self.a.db.execute("select count(*) from acct_people where username='too.young'").fetchone()[0], 0); self.assertEqual(self.a.db.execute("select count(*) from el_told").fetchone()[0], 0)
    def test_cwl_20_five_thousand_people_move_from_another_button(self):
        """5,000 accounts; every one signs in here, and 130 cannot sign in there any more: 5,000 - 130 = 4,870 are joined and 130 are left as they were."""
        c = E.read(self.swap(self.yes()["code"][0])["id_token"], self.keys()); joined = left = 0
        for i in range(5000):
            ok = E.may_join(i >= 130, {**c, "sub": f"n{i}"}, self.app, T + 2); joined += ok; left += not ok
        self.assertEqual((joined, left), (4870, 130))


class More(Tasks):
    """What the tasks do not touch: checking again, a password change, the stop button, reports, two secrets and figures without people."""
    def test_check_again_before_something_important(self):
        self.refused("login_required", self.ask, prompt="none"); self.refused("invalid_request", self.ask, max_age="-1"); q = self.ask(now=T + 100, max_age=60); self.assertTrue(self.e.shown(self.jo, q, T + 100)["check_again"])
        with self.assertRaisesRegex(PermissionError, "check again"): self.e.answer(self.jo, self.tok, q, True, (), T + 100)
        code = parse_qs(urlsplit(self.e.answer(self.jo, self.tok, q, True, (), T + 101, token="fresh")).query)["code"][0]; self.assertEqual(E.read(self.swap(code, T + 102)["id_token"], self.keys())["auth_time"], T + 101)
    def test_a_password_change_is_told_and_nothing_about_it(self):
        self.m.set_signals(self.app, "dev", SIG, "fresh", T); self.yes(); self.a.emit(self.jo, "PasswordChanged", {}, T + 5); self.m.tick(T + 6); ev = E.read(self.web.got[-1][2], self.keys())["events"]; self.assertEqual(list(ev), [E.REG["signals"]["credential-change"]])
    def test_a_stopped_app_that_hears_signals_is_asked_to_delete_there_too(self):
        self.m.set_signals(self.app, "dev", SIG, "fresh", T); self.yes(); self.e.stop(self.jo, self.app, now=T + 5); self.m.tick(T + 6); ev = E.read(next(b for u, _, b in self.web.got if u == SIG), self.keys())["events"][E.REG["signals"]["sharing-stopped"]]
        self.e.deleted(self.app, ev["delete_request"], self.secret, T + 9); self.assertEqual([x["state"] for x in self.e.stopped(self.jo, T + 10)], ["deleted"])
    def test_the_stop_button_and_reports(self):
        r = self.swap(self.yes()["code"][0]); q = self.ask(now=T + 5); why = list(U.H["reports"])[0]; self.e.report(self.jo, self.app, why, now=T + 5); self.assertEqual([(x["reports"], x["urgent"]) for x in self.m.reported("staff1")], [(1, False)]); self.e.report(self.jo, self.app, why, now=T + 5); self.e.report(self.jo, self.app, why, now=T + 5); self.assertTrue(self.m.reported("staff1")[0]["urgent"])
        with self.assertRaises(PermissionError): self.m.pause(self.app, self.jo, True, "I do not like it")
        self.m.pause(self.app, "staff1", True, "Reported three times", T + 7); self.refused("temporarily_unavailable", self.e.shown, self.jo, q, T + 8); self.refused("invalid_token", self.e.userinfo, r["access_token"], T + 8)
        with self.assertRaises(PermissionError): self.m.pause(self.app, "staff1", False, "All right again")
        self.m.pause(self.app, "staff2", False, "All right again", T + 9); self.assertTrue(self.e.shown(self.jo, q, T + 10)); self.assertEqual(self.m.reported("staff1"), [])
    def test_two_secrets_for_one_day(self):
        new = self.m.new_secret(self.app, "dev", "fresh", T); self.assertTrue(self.swap(self.yes()["code"][0])); self.assertTrue(self.swap(self.yes(now=T + 5)["code"][0], T + 6, secret=new)); self.refused("invalid_client", self.swap, self.yes(now=T + 20 * 3600)["code"][0], T + 24 * 3600)
    def test_figures_never_point_at_a_person(self):
        for i in range(6): self.yes(now=T + i)
        for i in range(3): self.e.answer(self.jo, self.tok, self.ask(now=T + 10 + i), False, now=T + 10 + i)
        day = "2027-01-15"; self.assertEqual(self.m.figures(self.app, "dev", day, day), {"started": 9, "yes": 6, "no": None})
    def test_an_address_that_is_no_longer_theirs_closes_the_app(self):
        self.web.records.clear(); self.e.tell(T + 30 * DAY); self.assertTrue(self.e.looked(self.app)); self.e.tell(T + 38 * DAY); self.assertFalse(self.e.looked(self.app))


for _n in [n for n in vars(Tasks) if n.startswith("test_")]: setattr(More, _n, None)      # the tasks run once
