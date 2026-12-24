"""Johnny's LynkID tasks (beat the leader, blueprint 112). Every figure is worked by hand beside it; names and figures are invented."""
import io, itertools, json, unittest, zipfile

from core import my_data as D, ways_in as WI
from identity.ways_in import totp
from services.assist_account import AccountAssist
from tests import test_my_data as M
from tests.test_my_data import DAY, T0

H, PW = 3600, "river stones under moonlight"


class Lid(M.Kept):
    def ok(self, person=None, now=T0):
        p = person or self.me; tok = self.a.sign_in(p, "account", "Phone", "Kigali", now); return self.a.auth.complete_stepup(p, tok, self.a.auth.begin_stepup(p, now), now)
    def files(self, data): z = zipfile.ZipFile(io.BytesIO(data)); return {n: z.read(n) for n in z.namelist()}
    def everything(self):
        """Every word the platform keeps outside the vault, for tasks that ask what is left behind."""
        out = []
        for (t,) in self.a.db.execute("select name from sqlite_master where type='table' and name<>'pii_vault'").fetchall(): out += [str(r) for r in self.a.db.execute(f"select * from {t}")]
        return "\n".join(out)


for _n in [n for n in dir(Lid) if n.startswith("test")]: setattr(Lid, _n, None)


class Tasks(Lid):
    def test_lid01_ten_thousand_messages_tidy_themselves(self):
        """One message every 6 hours for 2,500 days = 10,000. Kept 30 days: message i is i x 6 hours old, so i from 120 (120 x 6 h = 30 days) to 9,999 is due: 9,880.
        Every 200th is a safety message nobody read: 200, 400 ... 9,800 = 49 of the due ones stay. 9,880 - 49 = 9,831 go."""
        n = self.p.notifier; first = len(self.d._messages(self.me))
        for i in range(10_000): n.lines[f"x{i}"] = {"person": self.me, "business": None, "kind": "order_ready", "at": T0 - i * 6 * H, "area": "security" if i and i % 200 == 0 else "orders", "read": False}
        self.assertEqual(self.d.keep_for(self.me, "messages", 30, T0), {"deleted": 9831, "stayed": 49}); self.assertEqual(self.kind("messages")["count"], first + 120 + 49)
        for i in range(200, 9801, 200): n.lines[f"x{i}"]["read"] = True
        self.assertEqual(self.d.tick(self.me, T0), 49); self.assertEqual([e["count"] for e in self.events("HistoryDeleted")], [9831, 49])

    def test_lid02_five_devices_offline_in_any_order_end_the_same(self):
        """5 changes can arrive in 5 x 4 x 3 x 2 x 1 = 120 orders. The latest two were made in the same second, so the same one of the two counts everywhere."""
        made = [("phone", "light", 10), ("tablet", "dark", 20), ("laptop", "auto", 30), ("till", "dark", 40), ("desk", "light", 40)]; ends = set()
        for k, order in enumerate(itertools.permutations(made)):
            p = f"walker-{k}"
            for dev, v, at in order: self.a.follow.put(p, dev, "theme", v, at=T0 + at, now=T0 + 60)
            ends.add(self.a.follow.pull(p, "new")["theme"])
        self.assertEqual((k + 1, ends), (120, {"dark"}))                                                                               # till comes after desk
        self.a.follow.put(self.me, "phone", "theme", "light", at=T0 + 999 * DAY, now=T0); self.assertTrue(self.a.follow.put(self.me, "desk", "theme", "dark", now=T0 + 1)["kept"])   # a clock years ahead does not win for ever

    def test_lid03_a_library_screen_and_a_work_laptop_kept_apart(self):
        """30 readers on one shared screen leave 0 choices and take 0; the laptop kept apart neither gives nor takes; the 7 kinds of choice arrive on the new phone."""
        f = self.a.follow; mine = {"language": "sw", "theme": "dark", "sounds": {"keys": False}, "names_first": "plain_first", "names_brackets": "0", "menu_pins": {"home": ["scan", "orders"]}, "menu_seen": {"home": 3}}
        for k, v in mine.items(): self.assertTrue(f.put(self.me, "phone", k, v, now=T0)["kept"])
        self.assertEqual(sum(f.put(f"reader-{i}", "library", "theme", "light", shared=True, now=T0)["kept"] for i in range(30)), 0); self.assertEqual(f.pull(self.me, "library", shared=True), {})
        f.keep_apart(self.me, "laptop", now=T0); self.assertEqual(f.put(self.me, "laptop", "theme", "light", now=T0 + 5)["why"], "this_device_only"); self.assertEqual(f.pull(self.me, "laptop"), {})
        got = f.pull(self.me, "new phone"); self.assertEqual((len(got), got), (7, mine)); f.keep_apart(self.me, "laptop", False, T0); self.assertEqual(f.pull(self.me, "laptop"), mine)

    def test_lid04_a_file_with_5000_orders_adds_up_outside_lynkomni(self):
        """Order i is for 100 + i: 5,000 x 100 + 5,000 x 5,001 / 2 = 500,000 + 12,502,500 = 13,002,500. 11 parts + the page + the list = 13 files."""
        self.a.take.join("orders", lambda person: [{"order": f"O-{i}", "total": 100 + i, "currency": "USD"} for i in range(1, 5001)] if person == self.me else [])
        su = self.ok(); r = self.a.take.ask(self.me, su, now=T0); raw = self.a.take.fetch(self.me, r, su, now=T0); f = self.files(raw); self.assertEqual(len(f), 13)
        self.assertEqual(sum(o["total"] for o in json.loads(f["data/orders.json"])["data"]), 13_002_500); self.assertEqual(f["read-me.html"].decode().count("O-"), 5000)
        text = b"".join(f.values()).decode(); self.assertNotIn(self.other, text); self.assertNotIn(PW, text); self.assertNotIn(str(sorted(self.a.sessions(self.me), key=lambda x: x["started"])[0]["token_tail"]), json.loads(f["data/sign_ins.json"])["data"][0])
        su2 = self.ok(self.other); r2 = self.a.take.ask(self.other, su2, now=T0); self.assertEqual(json.loads(self.files(self.a.take.fetch(self.other, r2, su2, ["orders"], now=T0))["data/orders.json"])["data"], [])

    def test_lid05_only_an_unchanged_file_gives_settings_back(self):
        """5 broken files, 5 refusals and 0 changes; the whole file gives back exactly 4: the theme, the language, the time for messages and the memory switch."""
        f = self.a.follow; f.put(self.me, "phone", "theme", "dark", now=T0); f.put(self.me, "phone", "language", "fr", now=T0); self.d.keep_for(self.me, "messages", 30, T0); self.d.set_memory(self.me, False, T0)
        su = self.ok(); r = self.a.take.ask(self.me, su, now=T0); good = self.a.take.fetch(self.me, r, su, now=T0)
        def again(change):
            files = self.files(good); change(files); b = io.BytesIO()
            with zipfile.ZipFile(b, "w") as z: [z.writestr(n, x) for n, x in files.items()]
            return b.getvalue()
        f.put(self.me, "phone", "theme", "light", now=T0 + 10); f.put(self.me, "phone", "language", "en", now=T0 + 10); self.d.keep_for(self.me, "messages", 90, T0 + 10); self.d.set_memory(self.me, True, T0 + 10)
        bad = [b"", b"MZ" + good, good[: len(good) // 2], again(lambda x: x.update({"data/settings.json": x["data/settings.json"].replace(b"dark", b"auto")})), again(lambda x: x.pop("list.json"))]
        for b in bad:
            with self.assertRaises(ValueError): self.a.take.bring_back(self.me, b, "phone", T0 + 20)
        self.assertEqual((f.all(self.me), self.d.days(self.me, "messages"), self.events("SettingsBroughtBack")), ({"language": "en", "theme": "light"}, 90, []))
        got = self.a.take.bring_back(self.me, good, "phone", T0 + 30); self.assertEqual((sorted(got["done"]), got["left"]), (["assist_memory", "language", "messages", "theme"], []))

    def test_lid06_this_was_not_me(self):
        """4 sessions end. The thief made 3 changes, 2 can be undone. The 1 safety share stays on. Locked, 0 of 4 sensitive acts run; after unlocking they wait for the new device's 48 hours."""
        a = self.a
        for i, d in enumerate(("Phone", "Tablet", "Till", "Thief")): tail = a.sign_in(self.me, "account", d, "Kigali", T0 + i)[-4:]
        a.safe.share(self.me, "sister", "live", 5, T0); x = a.protect
        for what, undo in (("display_name", "Grace"), ("theme", "dark"), ("message_sent", None)): x.record_change(self.me, tail, what, undo, T0 + 10)
        got = x.not_me(self.me, tail, T0 + 20); self.assertEqual((got["sessions_ended"], len(got["rolled_back"]), got["could_not_undo"], len(got["safety_shares_running"])), (4, 2, ["message_sent"], 1))
        acts = ("payout_change", "data_export", "remove_passkey", "contact_change"); self.assertEqual([x.may(self.me, k, T0 + 30)["why"] for k in acts], ["locked"] * 4)
        x.unlock(self.me, True, T0 + H); self.assertEqual([x.may(self.me, k, T0 + 3 + 48 * H - 1)["ok"] for k in acts], [False] * 4); self.assertEqual([x.may(self.me, k, T0 + 3 + 48 * H)["ok"] for k in acts], [True] * 4)

    def test_lid07_friends_help_grace_back_in(self):
        """5 friends, 2 must confirm; the wait is 24 hours, then 24 hours without payouts, downloads or contact changes: free again after 48 hours."""
        w, r = self.a.ways, self.a.recover; friends = [f"LOLID-{i}" for i in range(5)]
        for bad in (friends[:2], friends + ["LOLID-9"]):
            with self.assertRaises(ValueError): w.set_recovery_contacts(self.me, bad, True, T0)
        w.set_recovery_contacts(self.me, friends, True, T0); rid = r.start(self.me, "recovery_contacts", {}, "New phone", T0)["recovery_id"]
        with self.assertRaises(PermissionError): r.contact_confirms(rid, "LOLID-77", T0)
        self.assertEqual([r.contact_confirms(rid, friends[0], T0), r.contact_confirms(rid, friends[0], T0)], [1, 1])                       # one friend twice is still one
        with self.assertRaises(PermissionError): r.complete(rid, "self", T0 + 24 * H)
        self.assertEqual(r.contact_confirms(rid, friends[3], T0 + H), 2)
        for by, at in (("self", 24 * H - 1), ("support", 24 * H), ("assist", 24 * H)):
            with self.assertRaises(PermissionError): r.complete(rid, by, T0 + at)
        self.assertEqual(r.complete(rid, "self", T0 + 24 * H)["restricted_until"], T0 + 48 * H); m = self.a.protect.may
        for k in ("payout_change", "data_export", "contact_change"): self.assertEqual((m(self.me, k, T0 + 48 * H - 1)["ok"], m(self.me, k, T0 + 48 * H)["ok"]), (False, True), k)
        self.assertTrue(m(self.me, "remove_passkey", T0 + 25 * H)["ok"])                                                                   # the lost phone's passkey can go at once

    def test_lid08_a_guesser_at_the_way_back(self):
        """Wrong tries 1 to 4 only fail; the 5th within a day turns on the strongest protection for 7 days. The owner's Cancel stops a waiting recovery and no wait can bring it back."""
        r = self.a.recover
        for i in range(5):
            self.assertFalse(r.strongest(self.me, T0 + i * H))
            with self.assertRaises(PermissionError): r.start(self.me, "recovery_code", {"code": f"WRONG-{i}"}, "Thief", T0 + i * H)
        last = T0 + 4 * H; self.assertEqual((r.strongest(self.me, last + 7 * DAY - 1), r.strongest(self.me, last + 7 * DAY), len(self.events("RecoveryAttemptsBlocked"))), (True, False, 1))
        rid = r.start(self.me, "email_and_phone", {"email_code_ok": True, "phone_code_ok": True}, "Thief", T0 + 8 * DAY)["recovery_id"]; self.assertTrue(r.paused(self.me, "payouts", T0 + 8 * DAY))
        for by in ("Thief", "support"):
            with self.assertRaises(PermissionError): r.cancel(rid, by, T0 + 8 * DAY)
        r.cancel(rid, "old_contact", T0 + 8 * DAY + H); self.assertTrue(r.watched(self.me))
        with self.assertRaises(ValueError): r.complete(rid, "self", T0 + 30 * DAY)
        for way in WI.RECOVERY["never"]:
            with self.assertRaises(PermissionError): r.start(self.me, way, {}, "Thief", T0 + 9 * DAY)

    def test_lid09_ten_codes_each_work_once(self):
        """10 codes: 10 uses, 10 alerts, 10 repeats refused. The note to make new ones comes at 2 left, so after 8 uses. A new set of 10 ends the old one."""
        w = self.a.ways; codes = w.make_backup_codes(self.me, T0); self.assertEqual(len(set(codes)), 10); got = [w.use_backup_code(self.me, c.lower().replace("-", " "), T0 + i) for i, c in enumerate(codes)]
        self.assertEqual([g["left"] for g in got], list(range(9, -1, -1))); self.assertEqual([i + 1 for i, g in enumerate(got) if g["note"]][0], 8); self.assertEqual(sum(w.use_backup_code(self.me, c, T0 + 20)["ok"] for c in codes), 0); self.assertEqual(len(self.events("BackupCodeUsed")), 10)
        old = w.make_backup_codes(self.me, T0 + 30); new = w.make_backup_codes(self.me, T0 + 40); self.assertFalse(w.use_backup_code(self.me, old[0], T0 + 50)["ok"]); self.assertTrue(w.use_backup_code(self.me, new[0], T0 + 50)["ok"])
        kept = self.everything(); self.assertFalse([c for c in codes + new if c in kept or c.replace("-", "") in kept])

    def test_lid10_a_hundred_password_guesses(self):
        """After 5 wrong tries each next waits 5 minutes, after 10 an hour. The 100th comes after 5 x 300 + 90 x 3,600 = 1,500 + 324,000 = 325,500 seconds: 3 days 18 hours 25 minutes. The right one still works then."""
        w, t, n = self.a.ways, T0, 0
        while n < 100:
            r = w.check_password(self.me, f"guess number {n} of many", t); self.assertFalse(r["ok"]); n += 1
            if n < 100:
                if r["wait_s"]: self.assertFalse(w.check_password(self.me, PW, t + r["wait_s"] - 1)["ok"])                                  # even the right one waits
                t += r["wait_s"]
        self.assertEqual(t - T0, 325_500); self.assertEqual(325_500, 3 * DAY + 18 * H + 25 * 60); self.assertTrue(w.check_password(self.me, PW, t + H)["ok"]); self.assertEqual(w.password_wait(self.me, t + H), 0)

    def test_lid11_a_traveller_and_a_thief(self):
        """Allowed countries: 2. From a third: refused. Kigali, then Cameroon 1 hour later: too fast, so an extra check; 3 hours after that from a known device: nothing asked."""
        w = self.a.ways; w.set_country_lock(self.me, ["RW", "CM"], True, T0); w.make_backup_codes(self.me, T0); go = lambda dev, c, at: w.check_sign_in(self.me, dev, c, T0 + at)
        self.assertEqual(go("phone", "RW", 0)["unusual"], []); w.signed_in(self.me, "phone", "RW", True, T0); self.assertEqual(go("laptop", "FR", 60)["why"], "country_lock")
        x = go("laptop", "CM", H); self.assertEqual((x["unusual"], x["extra_check"], x["new_device"]), (["new_country", "impossible_journey"], True, True)); w.signed_in(self.me, "laptop", "CM", False, T0 + H)
        self.assertEqual({k: go("laptop", "CM", 4 * H)[k] for k in ("unusual", "extra_check")}, {"unusual": [], "extra_check": False})
        for i in range(5): w.failed_sign_in(self.me, T0 + 5 * H + i)
        self.assertEqual(go("laptop", "CM", 5 * H + 10)["unusual"], ["many_tries"]); self.assertEqual(go("laptop", "CM", 7 * H)["unusual"], [])
        with self.assertRaises(ValueError): w.set_country_lock(self.me, [f"C{i}" for i in range(11)], True, T0)
        self.assertEqual([d for _, d in w.sign_out_old_devices(T0 + 90 * DAY + 1)], ["phone"])                                           # the laptop's last use was an hour later

    def test_lid12_four_names_in_a_month_and_where_the_legal_name_went(self):
        """3 changes in 30 days pass, the 4th waits until 30 days after the first. The old name shows for 14 days. The legal name went to 2 receivers, each told first."""
        a = self.a                                                                                                                          # the name from sign-up does not count as a change
        for i, n in enumerate(("Grace Kay", "G. Kay", "Gracie")): a.set_display_name(self.me, n, now=T0 + (i + 1) * DAY)
        for at in (4 * DAY, 31 * DAY - 1):
            with self.assertRaises(PermissionError): a.set_display_name(self.me, "Kay", now=T0 + at)
        self.assertEqual((a.display_name(self.me, T0 + 17 * DAY - 1)["was_called"], a.display_name(self.me, T0 + 17 * DAY)["was_called"]), ("G. Kay", None)); a.set_display_name(self.me, "Kay", now=T0 + 31 * DAY)
        a.set_legal_name(self.me, "Grace Mukamana", a.p.vault.put(self.me, "legal_name", "Grace Mukamana"))
        with self.assertRaises(PermissionError): a.legal_name_for(self.me, "employment", "Hill Farm", T0)
        for use, to in (("employment", "Hill Farm"), ("identity_check", "partner")): a.tell_legal_name_use(self.me, use, to, T0); self.assertEqual(a.legal_name_for(self.me, use, to, T0 + 1), "Grace Mukamana")
        for use in ("marketing", "support"):
            with self.assertRaises(PermissionError): a.tell_legal_name_use(self.me, use, "x", T0)
        self.assertEqual([x["receiver"] for x in a.legal_name_went(self.me)], ["employer", "identity_partner"]); self.assertNotIn("Mukamana", self.everything())

    def test_lid13_sixty_connected_apps(self):
        """App i may read for i days, i = 1 to 60. On day 30 those of 31 to 60 are on: 30. Ending within 7 days: 31 to 37 = 7. Already ended: 30. Withdrawn in one go: 0 left, all 60 still in the file."""
        a = self.a; ids = [a.grant_consent(self.me, "developer-app", f"App {i}", "reads your orders", i, T0) for i in range(1, 61)]; t = T0 + 30 * DAY
        on = a.consents(self.me, t); self.assertEqual(len(on), 30); ending, ended = a.consents_ending(7, t); self.assertEqual((len(ending), len(ended)), (7, 30)); self.assertFalse(a.consent_allows(self.me, "developer-app", "App 30", t)); self.assertTrue(a.consent_allows(self.me, "developer-app", "App 31", t))
        a.withdraw_consent(self.other, ids[59], now=t); self.assertEqual(len(a.consents(self.me, t)), 30)                                  # nobody else can withdraw it
        for c in on: a.withdraw_consent(self.me, c["locns"], now=t)
        self.assertEqual(a.consents(self.me, t + 1), []); su = self.ok(now=t); r = a.take.ask(self.me, su, now=t); self.assertEqual(len(json.loads(self.files(a.take.fetch(self.me, r, su, ["sharing"], now=t))["data/sharing.json"])["data"]["consents"]), 60)

    def test_lid14_a_checkup_that_is_quiet_until_something_is_added(self):
        """6 steps looked at, 0 left. A new app brings back 1 of 6; one ending brings back none; a year later all 6 come back."""
        left = lambda at: [x["step"] for x in self.d.checkup(self.me, at) if x["state"] != "fine"]; self.assertEqual(len(left(T0)), 6)
        c = self.a.grant_consent(self.me, "developer-app", "Farm Tools", "reads your orders", 300, T0)
        for s in D.STEPS: self.d.looked(self.me, s, T0)
        self.assertEqual(left(T0 + 1), []); self.a.withdraw_consent(self.me, c, now=T0 + DAY); self.assertEqual(left(T0 + 2 * DAY), []); self.a.grant_consent(self.me, "developer-app", "New App", "reads your orders", 300, T0 + 3 * DAY); self.assertEqual(left(T0 + 3 * DAY), ["sharing"])
        self.d.looked(self.me, "sharing", T0 + 3 * DAY); self.assertEqual(len(left(T0 + 365 * DAY)), 5); self.assertEqual(len(left(T0 + 368 * DAY)), 6)                  # sharing was looked at 3 days later

    def test_lid15_nothing_is_left_behind_when_the_account_closes(self):
        """30 days to change one's mind. After that 0 of the 6 private words is found anywhere, and the username is never given to anyone else."""
        a, su = self.a, self.ok(); words = ["12 Market Street", "I shop on Saturdays", "Grace Mukamana", "bluebird"]
        a.follow.save_address(self.me, "home", words[0], T0); self.d.remember(self.me, words[1], now=T0); a.set_legal_name(self.me, words[2], a.p.vault.put(self.me, "legal_name", words[2])); a.ways.set_word(self.me, words[3], True, T0); a.follow.put(self.me, "phone", "menu_pins", {"home": ["my-private-pin"]}, now=T0)
        a.take.connect(self.me, T0); self.assertEqual(a.request_close(self.me, su, T0), T0 + 30 * DAY); self.assertFalse(a.close_if_due(self.me, T0 + 30 * DAY - 1)); a.cancel_close(self.me); self.assertEqual(len(a.follow.addresses(self.me)), 1)
        su = self.ok(now=T0 + DAY); a.request_close(self.me, su, T0 + DAY); self.assertTrue(a.close_if_due(self.me, T0 + 31 * DAY)); kept = self.everything() + str(a.db.execute("select * from pii_vault where subject=?", (self.me,)).fetchall() if "subject" in [c[1] for c in a.db.execute("pragma table_info(pii_vault)")] else "")
        for w in words + ["my-private-pin", PW]: self.assertNotIn(w, kept)
        self.assertEqual((a.follow.addresses(self.me), a.follow.all(self.me), a.take.copies(self.me), a.sessions(self.me)), ([], {}, [], []))
        with self.assertRaises(Exception): a.begin_sign_up("grace.k", "en", T0 + 40 * DAY, adult_confirmed=True)

    def test_lid16_a_quiet_change_of_email(self):
        """An email change waits 3 days (7 with advanced protection), is cancelled from the old address, and never goes through while its alert reached nobody, however long."""
        a, x = self.a, self.a.protect; c = x.request_contact_change(self.me, "email", "ref-thief", True, T0); self.assertEqual(c["ready_at"], T0 + 3 * DAY); self.assertEqual(x.apply_contact_changes(T0 + 3 * DAY - 1), []); self.assertTrue(x.cancel_contact_change(self.me, c["change_id"], "old_contact", T0 + 2 * DAY)); self.assertEqual(x.apply_contact_changes(T0 + 9 * DAY), [])
        c = x.request_contact_change(self.me, "email", "ref-new", True, T0 + 10 * DAY); a.hold_unreached(self.me, "contact_change", c["change_id"], T0 + 10 * DAY); self.assertEqual(x.apply_contact_changes(T0 + 100 * DAY), [])
        with self.assertRaises(PermissionError): a.reached(self.me, c["change_id"], "known_device", T0 + 100 * DAY, "Thief")
        a.reached(self.me, c["change_id"], "read", T0 + 100 * DAY); self.assertEqual(x.apply_contact_changes(T0 + 100 * DAY), [c["change_id"]]); self.assertEqual(x.may(self.me, "payout_change", T0 + 102 * DAY - 1)["why"], "cool_off")
        a.enroll_passkey(self.me, "pk2", "Tablet", T0 + 110 * DAY); x.turn_on_advanced(self.me, True, T0 + 110 * DAY); t = T0 + 200 * DAY; self.assertEqual(x.request_contact_change(self.me, "phone", "ref-p", True, t)["ready_at"], t + 7 * DAY); self.assertFalse(x.code_sign_in_allowed(self.me))

    def test_lid17_three_providers_with_the_same_email(self):
        """20 starts a minute from one network pass, the 21st waits. A used, late or strange answer never signs anyone in, and an email that matches never joins two accounts."""
        o = self.a.outside; got = [o.start("google", network="cafe", now=T0) for _ in range(20)]
        with self.assertRaises(PermissionError): o.start("google", network="cafe", now=T0 + 59)
        self.assertTrue(o.start("google", network="cafe", now=T0 + 61)); s = got[0]["state"]; code = o.providers["google"].choose(s); r = o.finish(s, code, T0 + 5); self.assertEqual(r["result"], "check_details")          # known by email or not: never joined by itself
        with self.assertRaises(PermissionError): o.finish(s, code, T0 + 6)
        s = got[1]["state"]; code = o.providers["google"].choose(s)
        with self.assertRaises(PermissionError): o.finish(s, code, T0 + 601)
        o.link(self.me, r["ticket"], self.ok(now=T0 + 10), T0 + 10); s = o.start("google", now=T0 + 100)["state"]; self.assertEqual(o.finish(s, o.providers["google"].choose(s), T0 + 101)["person"], self.me)
        for d in ("shared_staff_device", "button_phone"):
            with self.assertRaises(PermissionError): o.start("google", d, now=T0 + 200)
        self.assertNotIn(str(r["email"]), self.everything())

    def test_lid18_fifty_codes_on_a_wall(self):
        """50 screens show a code. 49 are approved in time and open once each; the one scanned after 121 seconds does not; 0 open on another screen."""
        w = self.a.ways; made = [(f"screen-{i}", w.qr_start(f"screen-{i}", T0)["token"]) for i in range(50)]
        for d, tok in made[:49]: w.qr_approve(self.me, tok, True, T0 + 120)
        with self.assertRaises(PermissionError): w.qr_approve(self.me, made[49][1], True, T0 + 121)
        with self.assertRaises(PermissionError): w.qr_approve(self.me, made[0][1], False, T0 + 10)
        self.assertEqual(sum(w.qr_finish(tok, "other", T0 + 122) is not None for _, tok in made), 0); self.assertEqual(sum(w.qr_finish(tok, d, T0 + 122) == self.me for d, tok in made), 49); self.assertEqual(sum(w.qr_finish(tok, d, T0 + 123) is not None for d, tok in made), 0)

    def test_lid19_two_factor_codes_and_ten_addresses(self):
        """A code works once: 1 of 3 tries. 14 addresses typed, 3 of them the same with other spaces and capitals, so 11 different; 10 are kept and the 11th is told it is full. A card number is never kept."""
        w = self.a.ways; secret = w.add_authenticator(self.me, T0)["secret"]; w.confirm_authenticator(self.me, totp(secret, T0), T0); code = totp(secret, T0 + 60); self.assertEqual([w.check_authenticator(self.me, code, T0 + 60 + i)["ok"] for i in range(3)], [True, False, False])
        f, full = self.a.follow, 0
        with self.assertRaises(ValueError): f.save_address(self.me, "home", "4111 1111 1111 1111", T0)
        for i, text in enumerate(["1 Hill Road", "1  HILL road", " 1 Hill Road "] + ["1 hill   road"] + [f"{n} Lake Street" for n in range(1, 11)]):
            try: f.save_address(self.me, "other", text, T0 + i)
            except ValueError as e: full += str(e) == "full"
        self.assertEqual((len(f.addresses(self.me)), full), (10, 1)); self.assertNotIn("Lake Street", self.everything()); self.assertEqual(f.drop_address(self.other, f.addresses(self.me)[0]["id"], T0), False); self.assertEqual(len(f.addresses(self.me)), 10)

    def test_lid20_forty_travellers_and_twelve_parcels(self):
        """40 plans, 37 check in on time: 3 overdue x 2 contacts = 6 messages, 1 with a place (only one shares it). 12 parcels with one pass: 12 given, 12 repeats refused; a code 2 minutes old opens nothing."""
        s = self.a.safe; plans = []
        for c in ("aunt", "guide"): s.accept_contact(c, s.invite_contact(self.me, c, T0), T0)
        with self.assertRaises(PermissionError): s.plan(self.me, T0 + H, ["stranger"], T0)
        plans = [s.plan(self.me, T0 + 8 * H, ["aunt", "guide"], T0 + i) for i in range(40)]; s.share(self.me, "guide", "live", 10, T0)
        for p in plans[:37]: s.check_in(self.me, p, T0 + 7 * H)
        self.assertEqual(s.tick(T0 + 8 * H - 1), []); late = s.tick(T0 + 8 * H); tell = [t for x in late for t in x["tell"]]; self.assertEqual((len(late), len(tell), {t["contact"] for t in tell if t["with_location"]}), (3, 6, {"guide"})); self.assertEqual(s.tick(T0 + 9 * H), [])
        code = s.collect_pass(self.me, T0)["code"]; self.assertEqual(sum(s.collect(self.me, code, f"P{i}", T0 + 60)["ok"] for i in range(12)), 12); self.assertEqual([s.collect(self.me, code, f"P{i}", T0 + 60)["reason"] for i in range(12)], ["already_collected"] * 12)
        self.assertEqual(s.collect(self.me, code, "P99", T0 + 120)["reason"], "code_not_valid")


if __name__ == "__main__":
    unittest.main()
