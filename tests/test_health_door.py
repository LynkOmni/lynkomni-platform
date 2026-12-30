"""The one door through which a health device asks the cloud (services/health_door.py; MED, section 9C). The last test runs the real
TypeScript classes of the tablets against the real cloud over a network connection. Invented people and figures only (TST-001)."""
import http.server
import json
import os
import shutil
import subprocess
import tempfile
import unittest

os.environ["LYNK_MODE"] = "sandbox"

from identity.device_session import Sessions, sign_request
from identity.offline import DeviceKey
from services import health_door as D
from tests.test_health_automations import Case, T0
from tools import health_door_vectors as V

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Door(Case):
    def setUp(self):
        super().setUp()
        self.d = self.p.health_door

    def enter(self, kind="staff", key=None):
        key = key or DeviceKey()
        code = self.d.invite(self.place, "own", kind)
        body = {"code": code, "key": key.public, "sig": key.sign({"what": "join", "code": code})}
        status, a = self.d.handle("join", json.dumps(body))
        self.assertEqual(status, 200, a)
        return key, a["ok"]["device"], body

    def hello(self, key, device, ts=None, nonce="n1"):
        ts = self.now if ts is None else ts
        return self.d.handle("hello", json.dumps({"device": device, "ts": ts, "nonce": nonce, "sig": key.sign({"what": "hello", "device": device, "ts": ts, "nonce": nonce})}))

    def open(self, kind="staff"):
        key, device, _ = self.enter(kind)
        return key, device, self.hello(key, device)[1]["ok"]["token"]

    def ask(self, k, what, **x):
        body = json.dumps(x)
        ts, nonce, sig = sign_request(k[0], k[2], "POST", D.address(what, body), now=self.now)
        return self.d.handle(what, body, k[2], ts, nonce, sig)

    def test_the_owner_adds_changes_and_ends_staff_and_the_person_is_told(self):
        k = self.open()
        self.p.account.usernames.take("eva.nurse", "p-eva", "person")
        ok = lambda what, **x: self.ask(k, what, **x)
        self.assertEqual(ok("staff_set", by="own", person="@eva.nurse", role="nurse")[0], 200)
        row = next(x for x in ok("staff", by="own")[1]["ok"] if x["person"] == "p-eva")
        self.assertEqual((row["role"], row["username"], row["since"]), ("nurse", "eva.nurse", self.now))
        self.assertEqual(self.h.role_at(self.place, "p-eva", self.now), "nurse")
        self.assertEqual(ok("staff_set", by="own", person="p-eva", role="doctor")[0], 200)
        self.assertEqual(ok("staff_set", by="own", person="p-eva", role="")[0], 200)
        self.assertIsNone(self.h.role_at(self.place, "p-eva", self.now))
        self.assertEqual([ok("staff_set", by=b, person=p, role="nurse")[1]["why"] for b, p in (("own", "own"), ("cleo", "nia"), ("own", "@nobody.here"), ("own", "p-stranger"))], ["role", "role", "unknown", "unknown"])
        self.assertEqual(ok("staff", by="cleo")[1]["why"], "role")

    def test_what_lynkbooking_brought_shows_in_the_places_calendar(self):
        k, day = self.open(), 86400
        a = self.p.health_auto
        a.fact(self.place, "BookingMade", "b1", self.now, who=a.ref(self.place, self.ben), at=self.now + day, important=False)
        a.fact(self.place, "BookingMade", "b2", self.now, who="R-unknown", at=self.now + 2 * day, important=False)
        self.assertEqual(self.ask(k, "booked", by="rex", start=self.now, until=self.now + 3 * day)[1]["ok"], [{"at": self.now + day, "p": self.ben}, {"at": self.now + 2 * day}])
        self.assertEqual(self.ask(k, "booked", by="rex", start=self.now, until=self.now + day)[1]["ok"], [])
        self.assertEqual(self.ask(k, "booked", by="pia", start=self.now, until=self.now + day)[1]["why"], "role")

    def test_a_device_joins_once_with_a_code_from_the_owner(self):
        for by in ("nia", "rex", "nobody"):
            with self.assertRaises(PermissionError):
                self.d.invite(self.place, by, "staff")
        with self.assertRaises(ValueError):
            self.d.invite(self.place, "own", "screen")
        key, device, body = self.enter()
        self.assertEqual(self.d.handle("join", json.dumps(body)), (404, {"why": "unknown"}), "a code works once")
        code = self.d.invite(self.place, "cleo", "staff")
        self.assertEqual(self.d.handle("join", json.dumps({"code": code, "key": key.public, "sig": DeviceKey().sign({"what": "join", "code": code})}))[0], 401, "the key must be its own")
        self.now += D.CODE_S
        self.assertEqual(self.d.handle("join", json.dumps({"code": code, "key": key.public, "sig": key.sign({"what": "join", "code": code})}))[0], 404, "ten minutes are over")
        self.assertNotIn(code, str(self.d.db.execute("select * from hd_codes").fetchall()))
        self.assertEqual([x["device"] for x in self.d.devices(self.place, "own")], [device])

    def test_a_request_that_was_changed_copied_or_repeated_is_refused(self):
        k = self.open()
        self.assertEqual(self.ask(k, "names")[0], 200)
        body = json.dumps({"after": 0})
        proof = sign_request(k[0], k[2], "POST", D.address("give", body), now=self.now)
        self.assertEqual(self.d.handle("give", body, k[2], *proof)[0], 200)
        self.assertEqual(self.d.handle("give", body, k[2], *proof)[1]["why"], "proof_replayed")
        proof = sign_request(k[0], k[2], "POST", D.address("give", body), now=self.now)
        self.assertEqual(self.d.handle("give", json.dumps({"after": 5}), k[2], *proof), (401, {"why": "not_this_device", "now": self.now}), "another body")
        self.assertEqual(self.ask(k, "names")[0], 200)
        thief = (DeviceKey(), k[1], k[2])
        self.assertEqual([self.ask(thief, "names")[1]["why"] for _ in range(4)], ["not_this_device"] * 3 + ["session_ended"])
        self.assertEqual(self.ask(k, "names")[1]["why"], "session_ended", "the real one opens a new session by itself")
        self.assertEqual(self.hello(k[0], k[1])[1]["why"], "proof_replayed")
        self.assertEqual(self.hello(k[0], k[1], nonce="n2")[0], 200)
        self.assertEqual(self.hello(k[0], k[1], ts=self.now - 121, nonce="n3"), (401, {"why": "proof_too_old", "now": self.now}), "it is told the time")
        self.assertEqual(self.hello(thief[0], k[1], nonce="n4")[1]["why"], "not_this_device")

    def test_a_lost_tablet_gets_nothing_more_at_once(self):
        k = self.open()
        self.h.end_device(self.place, k[1], "own", now=self.now)
        self.assertEqual(self.ask(k, "names")[1]["why"], "device")
        self.assertEqual(self.hello(k[0], k[1], nonce="n2")[1]["why"], "device")
        self.assertEqual(self.d.devices(self.place, "own"), [])

    def test_the_list_of_devices_is_for_those_who_lead(self):
        k = self.open()
        code = self.ask(k, "device_invite", by="cleo", kind="kiosk", name="  Front   door ")[1]["ok"]
        key = DeviceKey()
        new = self.d.handle("join", json.dumps({"code": code, "key": key.public, "sig": key.sign({"what": "join", "code": code})}))[1]["ok"]
        self.now += 60
        self.assertEqual(self.hello(key, new["device"], nonce="n9")[0], 200)
        first, second = self.ask(k, "devices", by="own")[1]["ok"]
        self.assertEqual((first["device"], first["seen"], first["name"]), (k[1], self.now, ""))
        self.assertEqual((second["name"], second["kind"], second["code"]), ("Front door", "kiosk", new["code"]))
        self.assertEqual(self.ask(k, "devices", by="nia")[1]["why"], "role")
        self.assertEqual(self.ask(k, "device_invite", by="cleo", kind="staff", name="x" * 41)[1]["why"], "name")
        self.assertEqual(self.ask(k, "device_end", by="cleo", device=k[1])[1]["why"], "device_itself")
        self.assertEqual(self.ask(k, "device_end", by="nia", device=new["device"])[1]["why"], "role")
        self.assertEqual(self.ask(k, "device_end", by="cleo", device="hd-other")[0], 404)
        self.assertEqual(self.ask(k, "device_end", by="cleo", device=new["device"])[1], {"ok": None})
        self.assertEqual(self.hello(key, new["device"], nonce="n10")[1]["why"], "device")
        self.assertEqual(len(self.ask(k, "devices", by="own")[1]["ok"]), 1)

    def test_a_kiosk_brings_and_never_reads(self):
        k = self.open("kiosk")
        self.assertEqual(self.ask(k, "take", entries=[])[1], {"ok": {"got": [], "aside": [], "clock_ahead": False}})
        allowed = {w for w, c in self.d.calls.items() if "kiosk" in c[0]}
        self.assertEqual(allowed, {"take", "rules", "hand_name"})
        for w in set(self.d.calls) - allowed:
            self.assertEqual(self.ask(k, w)[1]["why"], "device", w)

    def test_each_person_gets_only_what_their_role_allows(self):
        k = self.open()
        self.a.task(self.place, "missed_visit", "nurse", "R1", "x", self.now)
        self.assertEqual(len(self.ask(k, "tasks", by="nia")[1]["ok"]), 1)
        self.assertEqual(self.ask(k, "tasks", by="rex")[1]["ok"], [])
        self.assertEqual(self.ask(k, "tasks", by="nobody"), (403, {"why": "role", "now": self.now}))
        i = self.ask(k, "tasks", by="nia")[1]["ok"][0]["id"]
        self.assertEqual(self.ask(k, "finish", by="nia", task=i, note=" ")[1]["why"], "note")
        self.assertEqual(self.ask(k, "finish", by="nia", task=i, note="Called")[0], 200)
        self.assertEqual(self.ask(k, "finish", by="nia", task=i, note="Called")[0], 404)
        self.assertEqual(self.ask(k, "asides", by="nia")[1]["why"], "role")
        self.assertEqual(self.ask(k, "link_switch", by="cleo", link="hr-health", on=True)[1]["why"], "role")
        self.assertEqual(self.ask(k, "link_switch", by="own", link="hr-health", on=True)[1], {"ok": True})
        self.assertEqual(self.ask(k, "elsewhere", by="ama", p=self.ann)[1]["why"], "not_shared")

    def test_only_the_exact_fields_and_nothing_strange(self):
        k = self.open()
        for x in ({}, {"by": "nia", "more": 1}, {"by": 7}, {"by": True}):
            self.assertEqual(self.ask(k, "tasks", **x), (400, {"why": "not_right"}))
        self.assertEqual(self.ask(k, "give", after=True)[0], 400, "yes is not a number")
        self.assertEqual(self.ask(k, "erase", by="own")[0], 404)
        self.assertEqual(self.d.handle("names", "not json")[0], 400)
        self.assertEqual(self.d.handle("names", "[]")[0], 400)
        self.assertEqual(self.d.handle("take", " " * (D.LONGEST + 1))[1]["why"], "too_big")
        self.assertEqual(self.d.handle("names", "{}", k[2], "1", "n", "s")[0], 400)

    def test_guessing_emergency_codes_has_an_end(self):
        k = self.open()
        self.assertEqual([self.ask(k, "emergency", by="ama", code="A" * 16, why="Unconscious")[1]["why"] for _ in range(6)], ["unknown"] * 5 + ["wait"])
        self.now += D.GUESS_S + 1
        self.assertEqual(self.ask(k, "emergency", by="ama", code="A" * 16, why="Unconscious")[1]["why"], "unknown")

    def test_a_flood_waits_and_the_next_minute_goes_on(self):
        k = self.open()
        self.assertEqual({self.ask(k, "rules")[0] for _ in range(D.A_MINUTE)}, {200})
        self.assertEqual(self.ask(k, "rules")[0], 429)
        self.now += 60
        self.assertEqual(self.ask(k, "rules")[0], 200)

    def test_our_own_failure_shows_a_number_and_nothing_else(self):
        k = self.open()
        self.d.calls["names"] = (("staff",), {}, lambda d, t, x: 1 / 0)
        with self.assertLogs("lynkomni.health", "ERROR") as log:
            status, a = self.ask(k, "names")
        self.assertEqual((status, set(a), a["why"]), (500, {"why", "ref"}, "ours"))
        self.assertIn(a["ref"], log.output[0])

    def test_what_was_asked_is_counted_and_never_written_down(self):
        k = self.open()
        self.ask(k, "emergency", by="ama", code="SECRETCODE", why="Unconscious person")
        kept = str(self.d.db.execute("select * from hd_count").fetchall())
        self.assertIn("emergency", kept)
        for word in ("SECRET", "Unconscious", "ama"):
            self.assertNotIn(word, kept)

    # ---- insurers and suppliers
    def org(self, org="ins", kind="insurer", people=(("sen", "senior"), ("cla", "claims"), ("mem", "members"), ("pay", "payments"))):
        self.h.org_asks(org, kind, "RW", self.now + 900 * 86400)
        for x in ("lynk1", "lynk2"):
            self.h.org_yes(org, x)
        self.h.set_person(org, people[0][0], "senior", "lynk1", now=self.now)
        for p, r in people[1:]:
            self.h.set_person(org, p, r, people[0][0], now=self.now)
        key, code = DeviceKey(), self.d.invite(org, people[0][0], "desk", "Front desk")
        a = self.d.handle("join", json.dumps({"code": code, "key": key.public, "sig": key.sign({"what": "join", "code": code})}))[1]["ok"]
        return key, a["device"], self.hello(key, a["device"], nonce=f"o-{org}")[1]["ok"]["token"]

    def test_the_first_senior_comes_from_two_at_lynkomni_and_nobody_changes_their_own_role(self):
        self.h.org_asks("ins", "insurer", "RW", self.now + 86400)
        self.h.org_yes("ins", "lynk1")
        with self.assertRaises(PermissionError):
            self.h.set_person("ins", "sen", "senior", "lynk1")
        self.h.org_yes("ins", "lynk2")
        for person, role, by in (("sen", "claims", "lynk1"), ("lynk1", "senior", "lynk1"), ("sen", "senior", "nobody")):
            with self.assertRaises(PermissionError):
                self.h.set_person("ins", person, role, by)
        self.h.set_person("ins", "sen", "senior", "lynk1")
        with self.assertRaises(PermissionError):
            self.h.set_person("ins", "two", "senior", "lynk2")                                            # from now on it is theirs
        k = (*self.org("sup", "supplier", (("sue", "senior"),)),)
        self.assertEqual(self.ask(k, "person_set", by="sue", person="wes", role="warehouse"), (200, {"ok": None}))
        self.assertEqual(self.ask(k, "person_set", by="wes", person="wes", role="senior")[1]["why"], "role")
        self.assertEqual(self.ask(k, "person_set", by="sue", person="sue", role="")[1]["why"], "role")
        self.assertEqual(self.ask(k, "person_set", by="sue", person="wes", role="claims")[0], 400, "an insurer's role is none of a supplier's")
        self.assertEqual(self.ask(k, "person_set", by="sue", person="wes", role=""), (200, {"ok": None}))
        self.assertEqual(self.ask(k, "inbox", by="wes", after=0)[1]["why"], "role", "their work here ended")

    def test_a_claim_goes_the_whole_way_each_step_by_somebody_whose_work_it_is(self):
        place, ins = self.open(), self.org()
        claim = {"id": "K1", "member": "M-1", "code": "C1", "day": 20000, "cents": 5000}
        send = lambda by: self.ask(place, "send", by=by, kind="claim", to="ins", body=claim)
        self.assertEqual(send("nia")[1]["why"], "role", "a nurse sends no bills")
        self.assertEqual(send("rex")[1]["ok"], {"state": "sent", "again": False})
        self.assertEqual(send("rex")[1]["ok"], {"state": "sent", "again": True})
        self.assertEqual(self.ask(ins, "inbox", by="mem", after=0)[1]["ok"]["letters"], [], "members' cards only")
        self.assertEqual([x["id"] for x in self.ask(ins, "inbox", by="cla", after=0)[1]["ok"]["letters"]], ["K1"])
        step = lambda k, by, other, to, **d: self.ask(k, "answer", by=by, kind="claim", id="K1", other=other, to=to, d=d)
        self.assertEqual(step(ins, "mem", self.place, "refused", why="x")[1]["why"], "role")
        self.assertEqual(self.ask(ins, "answer", by="cla", kind="claim", id="K1", other=self.place, to="refused", d={"why": "x", "by": "sen"})[0], 400, "who decides is who is signed in")
        self.assertEqual(step(ins, "cla", self.place, "refused")[1]["why"], "reason")
        self.assertEqual(step(ins, "cla", self.place, "refused", why="No note")[0], 200)
        self.assertEqual(step(place, "rex", "ins", "approved", pays=5000)[1]["why"], "role")
        self.assertEqual(step(place, "rex", "ins", "appealed", why="Here is the note")[0], 200)
        self.assertEqual(step(ins, "cla", self.place, "approved", pays=5000)[1]["why"], "role", "an appeal needs the right to settle appeals")
        self.assertEqual(step(ins, "sen", self.place, "approved", pays=4000)[0], 200)
        self.assertEqual(self.h.inbox("ins")["letters"][0]["history"][-1]["by"], "sen")
        self.assertEqual(self.ask(ins, "pay_prepare", by="cla", place=self.place)[1]["why"], "role")
        run = self.ask(ins, "pay_prepare", by="pay", place=self.place)[1]["ok"]
        self.assertEqual((run["claims"], run["cents"]), (["K1"], 4000))
        self.assertEqual(self.ask(ins, "pay_release", by="pay", ref=run["ref"])[1]["why"], "another_person")
        self.assertEqual(self.ask(ins, "pay_release", by="sen", ref=run["ref"])[0], 200)
        self.assertEqual(self.h.inbox("ins")["letters"][0]["state"], "approved", "paid only on the payment partner's answer")

    def test_an_order_and_a_recall(self):
        place, sup = self.open(), self.org("sup", "supplier", (("sue", "senior"), ("ord", "orders"), ("wes", "warehouse")))
        order = {"id": "O1", "lines": [{"item": "Sample A", "qty": 40}]}
        self.assertEqual(self.ask(place, "send", by="rex", kind="supply", to="sup", body=order)[1]["why"], "role")
        self.assertEqual(self.ask(place, "send", by="pia", kind="supply", to="sup", body=order)[0], 200)
        step = lambda k, by, kind, lid, other, to, **d: self.ask(k, "answer", by=by, kind=kind, id=lid, other=other, to=to, d=d)
        self.assertEqual(step(sup, "wes", "supply", "O1", self.place, "accepted", lines=order["lines"])[1]["why"], "role")
        self.assertEqual(step(sup, "ord", "supply", "O1", self.place, "accepted", lines=order["lines"])[0], 200)
        self.assertEqual(step(sup, "wes", "supply", "O1", self.place, "sent", batches=[{"item": "Sample A", "batch": "B7", "qty": 40}])[0], 200)
        self.assertEqual(self.ask(sup, "send", by="sue", kind="recall", to=self.place, body={})[0], 400)
        self.assertEqual(self.ask(sup, "recall", by="wes", batch="B7", item="Sample A", why="Wrong label")[1]["why"], "role")
        self.assertEqual(self.ask(sup, "recall", by="sue", batch="B7", item="Sample A", why="Wrong label")[1], {"ok": [self.place]})
        self.assertEqual(step(place, "pia", "recall", "B7", "sup", "kept", qty=12)[0], 200)
        self.assertEqual({x["kind"] for x in self.ask(place, "inbox", by="pia", after=0)[1]["ok"]["letters"]}, {"supply", "recall"})
        self.assertEqual(self.ask(place, "inbox", by="lab", after=0)[1]["ok"]["letters"], [])

    def test_a_place_asks_whether_one_member_is_covered_today(self):
        place, ins = self.open(), self.org()
        day = self.now // 86400
        plan = {"id": "std", "pays_bp": {"C1": 8000}, "needs_yes": [], "wait_days": {}, "limit_cents": 10000}
        m = {"member": "M-1", "plan": "std", "from": day - 400, "paid_to": day + 30, "grace": 5, "ended": None, "employer": None}
        put = lambda by, plans, members: self.ask(ins, "cover_put", by=by, plans=plans, members=members)
        self.assertEqual(put("cla", [], [{"was": 0, "x": m}])[1]["why"], "role", "claims staff issue no cards")
        self.assertEqual(put("mem", [{"was": 0, "x": plan}], [])[1]["why"], "role", "a plan is a senior person's")
        self.assertEqual(put("mem", [], [{"was": 0, "x": m}])[0], 400, "a plan nobody wrote")
        self.assertEqual(put("sen", [{"was": 0, "x": plan}], [{"was": 0, "x": {**m, "name": "Zoe"}}])[0], 400, "never a name")
        kept = put("sen", [{"was": 0, "x": plan}], [{"was": 0, "x": m}])[1]["ok"]["kept"]
        self.assertEqual(put("sen", [], [{"was": 0, "x": m}])[1]["ok"], {"kept": {"member/M-1": kept["member/M-1"]}, "changed": []}, "sent twice is once")
        self.assertEqual(put("mem", [], [{"was": 0, "x": {**m, "paid_to": day + 60}}])[1]["ok"], {"kept": {}, "changed": ["member/M-1"]}, "another computer was first")
        self.assertEqual(self.ask(ins, "cover_list", by="pay", after=0)[1]["why"], "role")
        self.assertEqual([r["kind"] for r in self.ask(ins, "cover_list", by="cla", after=0)[1]["ok"]["rows"]], ["plan", "member"])
        see = lambda by="rex", member="M-1", **x: self.ask(place, "cover_check", by=by, insurer=x.get("insurer", "ins"), member=member, code="C1")
        self.assertEqual(see()[1]["ok"], {"state": "covered", "pays_bp": 8000, "needs_yes": False, "left_cents": 10000, "day": day, "insurer": "ins"})
        self.assertEqual(see("lab")[1]["why"], "role")
        self.assertEqual(see(insurer="nobody")[1]["why"], "not_connected")
        self.assertEqual(self.ask(ins, "cover_check", by="cla", insurer="ins", member="M-1", code="C1")[1]["why"], "device", "a desk asks nothing about a place's people")
        # last year's 9 000 no longer counts; of this year's limit 4 000 is used, so 6 000 is left
        for lid, d, pays in (("K8", day - 380, 9000), ("K9", day, 4000)):
            self.ask(place, "send", by="rex", kind="claim", to="ins", body={"id": lid, "member": "m-1", "code": "C1", "day": d, "cents": pays})
            self.assertEqual(self.ask(ins, "answer", by="cla", kind="claim", id=lid, other=self.place, to="approved", d={"pays": pays})[0], 200)
        self.assertEqual(see(member=" m-1 ")[1]["ok"]["left_cents"], 6000)
        self.assertEqual([x["by"] for x in self.h.cover_looks("ins", "M-1")], ["rex", "rex"])
        raw = b"".join(bytes(r[0]) for r in self.p.c.store.db.execute("select box from hc_cover"))
        self.assertNotIn(b"M-1", raw)
        for i in range(5):
            self.assertEqual(see(member=f"M-9{i}")[1]["ok"]["state"], "unknown")
        self.assertEqual(see()[1]["why"], "wait", "many wrong numbers are guessing")

    def test_a_desk_never_reaches_a_place(self):
        ins, place, me = self.org(), self.open(), self.phone()
        kinds = {"staff": place, "desk": ins, "person": me}
        for w, c in self.d.calls.items():
            for kind, k in kinds.items():
                if kind not in c[0]:
                    self.now += 1
                    self.assertEqual(self.ask(k, w)[1]["why"], "device", f"{kind} {w}")
        self.h.db.execute("update hc_orgs set licence_to=?", (self.now - 1,))
        self.assertEqual(self.ask(ins, "pay_prepare", by="pay", place=self.place)[1]["why"], "licence")

    # ---- the person's own phone
    def phone(self, person="acc-ann", nonce="p1"):
        key = DeviceKey()
        session = self.p.account.auth.sign_in(person, "account", self.now)
        self.session = session
        status, a = self.my(key, session, nonce)
        self.assertEqual(status, 200, a)
        return key, person, a["ok"]["token"]

    def my(self, key, session, nonce, signer=None):
        ts = self.now
        return self.d.handle("my", json.dumps({"session": session, "key": key.public, "ts": ts, "nonce": nonce, "sig": (signer or key).sign({"what": "my", "session_tail": session[-8:], "ts": ts, "nonce": nonce})}))

    def test_a_person_reads_only_their_own_record_and_decides_who_else_may(self):
        k, staff = self.phone(), self.open()
        self.assertEqual(self.ask(k, "mine", who="")[1], {"ok": []})
        code = self.ask(staff, "person_code", by="rex", p=self.ann)[1]["ok"]
        self.assertEqual(self.ask(k, "my_link", code=code, guardian=False)[1], {"ok": self.place})
        r, = self.ask(k, "mine", who="")[1]["ok"]
        self.assertEqual((r["place"], r["p"], {e["p"] for e in r["entries"]}), (self.place, self.ann, {self.ann}))
        lake = self.h.open_place("m-lake", "RW")
        until = self.now + 7 * 86400
        self.assertEqual(self.ask(k, "my_share", who="", to=lake, until=until, topics=[])[0], 200)
        self.assertEqual(self.ask(k, "my_shares", who="")[1]["ok"], [{"place": lake, "until": until, "topics": []}])
        self.assertEqual(self.ask(k, "my_share", who="", to=lake, until=self.now + 9999 * 86400, topics=[])[1]["why"], "needs_an_end")
        self.assertEqual(self.ask(k, "my_stop", who="", to=lake)[0], 200)
        self.assertEqual(self.ask(k, "my_shares", who="")[1]["ok"], [])
        card = self.ask(k, "my_card", who="")[1]["ok"]
        self.assertEqual(self.ask(staff, "emergency", by="ama", code=card, why="Unconscious")[0], 200)
        self.assertEqual(self.ask(k, "my_looks", who="")[1]["ok"][0]["why"], "Unconscious")
        self.assertNotIn("acc-ann", str(self.d.db.execute("select * from hd_count").fetchall()), "never who it is")

    def test_signed_out_in_the_account_is_signed_out_here(self):
        k = self.phone()
        self.assertEqual(self.ask(k, "mine", who="")[0], 200)
        self.p.account.auth.db.execute("delete from isessions where token=?", (self.session,))
        self.assertEqual(self.ask(k, "mine", who="")[1]["why"], "signed_out")
        self.assertEqual(self.ask(k, "mine", who="")[1]["why"], "session_ended")
        self.assertEqual(self.my(k[0], self.session, "p2")[1]["why"], "signed_out")
        s = self.p.account.auth.sign_in("acc-ann", "merchant", self.now)
        self.assertEqual(self.my(k[0], s, "p3")[1]["why"], "signed_out", "a session of another site opens nothing")
        s = self.p.account.auth.sign_in("acc-ann", "account", self.now)
        self.assertEqual(self.my(k[0], s, "p4", signer=DeviceKey())[1]["why"], "not_this_device")

    def test_a_person_asks_why_somebody_looked(self):
        k = self.phone()
        self.h.link("acc-ann", self.h.person_code(self.place, "rex", self.ann))
        self.h._look(self.place, "nia", "nurse", self.ann, "acc-ann", self.now, "elsewhere")
        x = self.ask(k, "my_looks", who="")[1]["ok"][0]
        self.assertEqual((x["by"], x["role"], x["odd"]), ("nia", "nurse", False))
        why = lambda **o: self.ask(k, "my_ask", who="", **{"place": x["place"], "by": x["by"], "at": x["at"], **o})
        self.assertEqual(why(by="ama")[1]["why"], "unknown", "only a look that really was")
        self.assertEqual([why()[0], why()[0]], [200, 200])
        self.assertEqual(len(self.tasks("please_check_looks")), 1, "asked twice is one question")

    def test_a_person_sees_their_own_cover_and_asks_for_another_look(self):
        k, staff, ins, day = self.phone(), self.open(), self.org(), self.now // 86400
        self.assertEqual(self.ask(k, "my_cover", who="")[1]["ok"], {"covers": [], "claims": []})
        self.h.link("acc-ann", self.h.person_code(self.place, "rex", self.ann))
        self.ask(ins, "cover_put", by="sen", plans=[{"was": 0, "x": {"id": "std", "pays_bp": {"C1": 8000}, "needs_yes": [], "wait_days": {}, "limit_cents": 10000}}],
                 members=[{"was": 0, "x": {"member": "M-1", "plan": "std", "from": day - 40, "paid_to": day + 30, "grace": 5, "ended": None, "employer": None}}])
        t = self.now // 60
        for n, p, kind, d in ((901, self.ann, "cover_link", {"insurer": "ins", "member": "m-1"}), (902, self.ann, "bill", {"cents": 5000}), (903, self.ben, "bill", {"cents": 7000}), (904, self.ann, "bill", {"cents": 5000})):
            self.h._add(self.place, {"id": f"t1:{n}", "at": t, "by": "rex", "p": p, "kind": kind, "d": d})
        send = lambda lid, cents: self.assertEqual(self.ask(staff, "send", by="rex", kind="claim", to="ins", body={"id": lid, "member": "M-1", "code": "C1", "day": day, "cents": cents})[0], 200)
        say = lambda lid, to, by="cla", **d: self.assertEqual(self.ask(ins, "answer", by=by, kind="claim", id=lid, other=self.place, to=to, d=d)[0], 200)
        send("K-T1-902", 5000), send("K-T1-903", 7000), send("K-T1-904", 5000)
        say("K-T1-902", "refused", why="Not in this plan"), say("K-T1-904", "approved", pays=4000)
        a = self.ask(k, "my_cover", who="")[1]["ok"]
        self.assertEqual(a["covers"], [{"insurer": "ins", "member": "m-1", "state": "covered", "paid_to": day + 30, "left_cents": 6000}])
        self.assertEqual([(c["id"], c["state"], c["why"], c["pays"], c["asked"]) for c in a["claims"]], [("K-T1-902", "refused", "Not in this plan", None, False), ("K-T1-904", "approved", None, 4000, False)],
                         "a claim with the same member number that is somebody else's bill is never shown")
        look = lambda c: self.ask(k, "my_look", who="", place=self.place, claim=c)
        self.assertEqual([look("K-T1-903")[1]["why"], look("K-T1-904")[1]["why"]], ["unknown", "state"])
        self.assertEqual([look("K-T1-902")[0], look("K-T1-902")[0]], [200, 200])
        x, = self.tasks("claim_asked")
        self.assertEqual((x["role"], x["p"], x["why"]), ("billing", self.ann, "Not in this plan"))
        self.assertTrue(self.ask(k, "my_cover", who="")[1]["ok"]["claims"][0]["asked"])
        self.assertEqual(self.ask(staff, "answer", by="rex", kind="claim", id="K-T1-902", other="ins", to="appealed", d={"why": "It is in the plan"})[0], 200)
        self.assertEqual(self.tasks("claim_asked"), [], "the appeal itself ends the task")
        c = self.ask(k, "my_cover", who="")[1]["ok"]["claims"][0]
        self.assertEqual((c["state"], c["asked"]), ("appealed", False))
        self.assertEqual(self.ask(staff, "my_cover")[1]["why"], "device", "only the person's own phone asks this")
        self.h.db.execute("update hc_orgs set yes='[]' where org='ins'")
        self.assertEqual(self.ask(k, "my_cover", who="")[1]["ok"]["covers"][0]["state"], None, "an insurer that is not connected: nothing is said")

    def test_everything_for_the_phone_comes_in_one_answer_with_names(self):
        k = self.phone()
        self.h.link("acc-ann", self.h.person_code(self.place, "rex", self.ann))
        self.h.title(self.place, "North Clinic")
        t, order = self.now // 60, "t1:910"
        for n, kind, d in ((910, "order", {"test": "glucose"}), (911, "result", {"order": order, "value": 112, "critical": False, "unit": "mg/dL", "places": 0, "usual": [70, 100]}), (912, "problem", {"what": "Asthma", "topic": None})):
            self.h._add(self.place, {"id": f"t1:{n}", "at": t, "by": "lab" if kind == "result" else "ama", "p": self.ann, "kind": kind, "d": d})
        ref, day = self.a.ref(self.place, self.ann), 86400
        self.a.fact(self.place, "BookingMade", "b1", self.now, who=ref, at=self.now + 3 * day, important=False)
        self.a.fact(self.place, "BookingMade", "b2", self.now, who=self.a.ref(self.place, self.ben), at=self.now + 2 * day, important=False)
        a = self.ask(k, "my_all", who="")[1]["ok"]
        self.assertEqual(a["coming"], [{"place": self.place, "at": self.now + 3 * day}], "somebody else's visit is never shown")
        self.assertEqual((a["names"], a["people"][f"{self.place}|ama"]["role"]), ({self.place: "North Clinic"}, "doctor"))
        self.assertEqual([e["d"]["usual"] for e in a["records"][0]["entries"] if e["kind"] == "result"], [[70, 100]], "the range is the laboratory's own")
        self.assertIn("problem", {e["kind"] for e in a["records"][0]["entries"]})
        self.assertEqual(set(a), {"records", "looks", "shares", "cover", "coming", "names", "people", "family"})
        self.assertEqual(self.ask(self.open(), "my_all")[1]["why"], "device")

    def test_a_child_has_a_record_a_card_and_shares_of_their_own(self):
        k, staff = self.phone(), self.open()
        self.h.link("acc-ann", self.h.person_code(self.place, "rex", self.ann))
        self.h._add(self.place, {"id": "t1:940", "at": self.now // 60, "by": "rex", "p": self.ben, "kind": "field", "d": {"field": "born", "value": "2020-01-10", "on": []}})
        code = self.h.person_code(self.place, "rex", self.ben)
        self.assertEqual(self.ask(k, "my_link", code=code, guardian=True)[0], 200)
        a = self.ask(k, "my_all", who="")[1]["ok"]
        child, = a["family"]
        self.assertEqual([r["p"] for r in a["records"]], [self.ann], "never mixed")
        c = lambda what, **x: self.ask(k, what, who=child["who"], **x)
        self.assertEqual([r["p"] for r in c("mine")[1]["ok"]], [self.ben])
        lake = self.h.open_place("m-lake", "RW")
        c("my_share", to=lake, until=self.now + 86400, topics=[])
        self.assertEqual((len(c("my_shares")[1]["ok"]), self.ask(k, "my_shares", who="")[1]["ok"]), (1, []), "a yes for the child is no yes for the parent")
        for p, to in ((self.ann, "latex"), (self.ben, "penicillin")):
            self.h._add(self.place, {"id": f"t1:{950 + len(to)}", "at": self.now // 60, "by": "ama", "p": p, "kind": "allergy", "d": {"to": to}})
        card = c("my_card")[1]["ok"]
        self.assertEqual(self.ask(staff, "emergency", by="ama", code=card, why="Unconscious")[1]["ok"]["allergies"], ["penicillin"], "the child's card never shows the parent's allergies")
        self.assertEqual(self.ask(k, "mine", who="nobody")[1]["why"], "unknown")

    def test_asking_for_more_and_for_a_correction(self):
        k = self.phone()
        self.h.link("acc-ann", self.h.person_code(self.place, "rex", self.ann))
        t = self.now // 60
        add = lambda n, kind, d, p=None: self.h._add(self.place, {"id": f"t1:{n}", "at": t, "by": "ama", "p": p or self.ann, "kind": kind, "d": d})
        add(960, "rx", {"item": "para", "qty": 10, "warned": [], "reason": None, "how": None, "days": 5}), add(961, "rx", {"item": "zinc", "qty": 10, "warned": [], "reason": None, "how": None, "days": 5}, self.ben)
        more = lambda rx: self.ask(k, "my_more", who="", place=self.place, rx=rx)
        self.assertEqual((more("t1:960")[1]["why"], more("t1:961")[1]["why"]), ("state", "unknown"), "nothing was handed out yet; not theirs")
        add(962, "dispensed", {"rx": "t1:960", "from": [{"batch": "B", "qty": 10}]})
        self.assertEqual([more("t1:960")[0], more("t1:960")[0]], [200, 200])
        self.assertEqual([o["d"] for o in self.h._record(self.place, self.ann) if o["kind"] == "again"], [{"rx": "t1:960"}], "asked once")
        mend = lambda entry, why: self.ask(k, "my_mend", who="", place=self.place, entry=entry, why=why)
        self.assertEqual((mend("t1:960", "too long a story")[1]["why"], mend("t1:961", "day")[1]["why"]), ("reason", "unknown"))
        self.assertEqual([mend("t1:960", "day")[0], mend("t1:960", "day")[0]], [200, 200])
        x, = self.tasks("please_correct")
        self.assertEqual((x["role"], x["p"], x["wrong"]), ("clinical_lead", self.ann, "day"))

    def test_a_person_finds_a_place_by_its_name_only(self):
        k = self.phone()
        lake = self.h.open_place("m-lake", "RW")
        self.h.title(self.place, "Clinique Élise"), self.h.title(lake, "Clinique du Lac")
        find = lambda x: self.ask(k, "my_find", who="", name=x)[1]
        self.assertEqual(find("clinique lac")["ok"], [], "a place with no working tablet is not found")
        self.open()
        self.assertEqual(find("elise")["ok"], [{"place": self.place, "name": "Clinique Élise", "country": "RW"}])
        self.assertEqual((find("el")["why"], find("  ")["why"], find("lise")["ok"]), ("name", "name", []))

    def test_guessing_a_persons_code_has_an_end(self):
        k = self.phone()
        self.assertEqual([self.ask(k, "my_link", code="A" * 10, guardian=False)[1]["why"] for _ in range(6)], ["unknown"] * 5 + ["wait"])

    def test_listening_through_the_door(self):
        k = self.open()
        self.h.ears.answers = [{"text": "I have no fever."}]
        say = lambda **o: self.ask(k, "listen", **{"by": "ama", "lang": "en", "said_yes": True, "sound": "AAAA" * 800, **o})
        self.assertEqual(say()[1], {"ok": [{"text": "I have no fever."}]})
        self.assertEqual([say(said_yes=False)[1]["why"], say(by="rex")[1]["why"], say(sound="%%")[1]["why"], say(sound="")[1]["why"]], ["needs_a_yes", "role", "sound", "sound"])

    def test_the_vectors_are_up_to_date(self):
        with open(V.OUT, encoding="utf-8") as f:
            self.assertEqual(json.load(f), V.build(), "run tools/health_door_vectors.py")

    @unittest.skipUnless(shutil.which("node") and os.path.exists(os.path.join(ROOT, "ts", "dist", "src", "meddoor.js")), "needs the built TypeScript")
    def test_the_real_tablet_and_the_real_cloud_over_the_network(self):
        door, test = self.d, self

        class Front(http.server.BaseHTTPRequestHandler):
            def do_POST(self):
                body = self.rfile.read(int(self.headers["content-length"])).decode()
                g = self.headers.get
                status, a = door.handle(self.path.split("/")[-1], body, g("x-token", ""), int(g("x-ts", "0")), g("x-nonce", ""), g("x-sig", ""), now=test.now)
                out = json.dumps(a).encode()
                self.send_response(status)
                self.send_header("content-length", str(len(out)))
                self.end_headers()
                self.wfile.write(out)

            def log_message(self, *a):
                pass

        cust = "01890000-0000-7000-8000-000000000001"
        self.p.shared.set_link("m-clinic", "booking-health", True, "own")
        self.p.health_links._wait("m-clinic", "customer", cust, self.place, "BookingConfirmed", {"booking_id": cust, "kind": "appointment", "place_id": cust, "starts_at": "2027-03-20T08:00:00Z", "customer_id": cust}, self.now)
        self.a.task(self.place, "missed_visit", "nurse", "R1", "x", self.now)
        code = self.d.invite(self.place, "own", "staff")
        self.org()
        desk = self.d.invite("ins", "sen", "desk")
        self.org("sup", "supplier", (("sue", "senior"), ("ord", "orders"), ("wes", "warehouse")))
        shop = self.d.invite("sup", "sue", "desk")
        self.h.link("acc-ben", self.h.person_code(self.place, "rex", self.ben))
        session = self.p.account.auth.sign_in("acc-ben", "account", self.now)
        self.p.c.store.db.commit()
        # the test's own thread made the database, so the requests are answered in it, one after the other
        srv = http.server.HTTPServer(("127.0.0.1", 0), Front)
        srv.timeout = 0.05
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "day.mjs")
            with open(path, "w", encoding="utf-8") as f:
                f.write(DAY.replace("%SRC%", os.path.join(ROOT, "ts", "dist", "src")))
            run = subprocess.Popen(["node", path, f"http://127.0.0.1:{srv.server_port}", code, self.ben, desk, session, self.place, shop], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            while run.poll() is None:
                srv.handle_request()
            out, err = run.communicate()
        srv.server_close()
        self.assertEqual(run.returncode, 0, err)
        a = json.loads(out)
        self.assertEqual(a["queue"], 0, "everything written on the tablet is in the cloud")
        self.assertIn(a["p"], {op["p"] for _, op in self.h._rows(self.place)})
        self.assertEqual(a["names"], {a["p"]: "Zoe"})
        self.assertEqual(a["people"], 3, "the two of the cloud and the one written here")
        self.assertEqual((a["tasks"], a["left"], a["nurse_asides"], a["links"], a["links_left"]), (1, 0, "role", 1, 0))
        self.assertEqual(a["claim"], "approved")
        # K2: 80% of 10 000 is 8 000, prepared by one and let go by another; it is paid only when the payment partner says so
        self.assertEqual((a["k2"], a["run"], a["same"]), (["approved", 8000], ["released", 8000 + 5000], "another_person"))
        # 40 were sent and 38 counted, so 2 are missing and are sent again
        self.assertEqual((a["o1"], a["again"], a["recall"]), ("settled", {"id": "O1-R", "lines": [{"item": "para", "qty": 2}]}, [[self.place, 40, 5]]))
        self.assertEqual(a["cover"], ["covered", 8000, 0])
        self.assertEqual(a["waiting"], 0, "nothing is left in anybody's queue")
        self.assertEqual(a["sure"], 0, "K1 belongs to no bill of this person")
        self.assertEqual(a["read"], [True, [self.ben]])
        self.assertEqual((a["mine"], a["shares"]), ([self.ben], 0))
        self.assertEqual(self.tasks("missed_visit"), [])
        self.assertEqual(self.p.health_links._pair("m-clinic", "customer", cust), (self.place, self.ben))


DAY = """
import { LiveMed } from "%SRC%/medcare.js";
import { LiveMedDesk, LiveMedNames, LiveMedSync } from "%SRC%/medcloud.js";
import { LiveMedTodo } from "%SRC%/medtodo.js";
import { LiveMedMine } from "%SRC%/medmine.js";
import { MedDoor, MedMyDoor, medDoorJoin, medDoorKey } from "%SRC%/meddoor.js";
import { LiveCoverDesk } from "%SRC%/medcover.js";
import { LiveSupplyDesk } from "%SRC%/medsupply.js";
import { MedCoverAsk, MedCoverBook } from "%SRC%/medbook.js";
import { LiveMedPost, MedCoverPost, MedPlacePost, MedSupplyPost } from "%SRC%/medpost.js";
const [, , url, code, ben, deskCode, session, place, shopCode] = process.argv, good = (r) => { if (!r.ok) throw new Error(JSON.stringify(r)); return r; };
const wire = async (what, body, p) => { const r = await fetch(`${url}/health/door/${what}`, { method: "POST", body, headers: p ? { "x-token": p.token, "x-ts": String(p.ts), "x-nonce": p.nonce, "x-sig": p.sig } : {} }); return { status: r.status, answer: await r.json() }; };
const key = await medDoorKey(), me = await medDoorJoin(wire, key, code), door = new MedDoor(me.device, key, wire, () => Date.now());
const M = new LiveMed(me.code, [{ id: "rex", role: "reception" }, { id: "nia", role: "nurse" }], () => Math.floor(Date.now() / 60000));
const S = new LiveMedSync(M, door, () => Date.now()), N = new LiveMedNames(S, M, door), r = M.register("rex", { ref: "v" });
N.hand(r.p, "Zoe", ""); if (!(await S.round())) throw new Error("the first round"); await N.flush();
const T = new LiveMedTodo(door, () => true); await T.load("nia"); const tasks = T.for("nia").length; await T.finish("nia", T.for("nia")[0].id, "Called");
const D = new LiveMedDesk(M, door, () => true), aside = await D.load("nia"), l = await door.overview("rex");
await door.pair("rex", "customer", l.open[0].theirs, ben);
await door.send("rex", "claim", "ins", { id: "K1", member: "M-1", code: "C1", day: 20000, cents: 5000 });
const dk = await medDoorKey(), dj = await medDoorJoin(wire, dk, deskCode), desk = new MedDoor(dj.device, dk, wire, () => Date.now()), post = await desk.inbox("cla", 0);
await desk.answer("cla", "claim", post.letters[0].id, post.letters[0].from, "approved", { pays: 5000 });
const claim = (await door.inbox("rex", 0)).letters[0].state, phone = new MedMyDoor(() => session, await medDoorKey(), wire, () => Date.now()), L = new LiveMedMine(phone, () => true, () => Date.now() / 1000), read = await L.round(), sure = L.cover().claims.length, mine = (await phone.mine()).map((x) => x.p), shares = (await phone.shares()).length;
const on = () => true, today = () => 20000, team = [{ id: "sen", insurer: "ins", role: "senior" }, { id: "cla", insurer: "ins", role: "claims" }, { id: "pay", insurer: "ins", role: "payments" }], C = new LiveCoverDesk(team, today);
good(C.plan("sen", { insurer: "ins", id: "std", pays_bp: { C1: 8000 }, needs_yes: [] })); good(C.L.issue("sen", { insurer: "ins", member: "M-2", plan: "std", from: 0, paid_to: 30000, grace: 0 }));
const Q = new LiveMedPost("ins", desk, (by) => team.find((x) => x.id === by).role, on), cover = new MedCoverPost(C, Q, desk), H = new MedPlacePost(new LiveMedPost(place, door, (by) => by, on));
const book = new MedCoverBook(C, "ins", desk, on); book.mark("sen"); await book.round("sen"); const asked = new MedCoverAsk(door, on, () => Date.now() / 1000); await asked.ask("rex", "ins", "M-2", "C1"); const cov = asked.check("ins", "M-2", "C1").answer;
H.claim("rex", "ins", { id: "K2", member: "M-2", code: "C1", day: 20000, cents: 10000 }); await H.P.round("rex"); await Q.round("cla"); cover.sync(); good(cover.decide("cla", "K2", "approved")); await Q.round("cla"); cover.sync();
good(await cover.prepare("pay", place)); const run = [...C.runs.keys()][0], same = (await cover.release("pay", run)).why; good(await cover.release("sen", run)); await Q.round("cla"); cover.sync();
const sk = await medDoorKey(), sj = await medDoorJoin(wire, sk, shopCode), shop = new MedDoor(sj.device, sk, wire, () => Date.now()), crew = [{ id: "sue", supplier: "sup", role: "senior" }, { id: "ord", supplier: "sup", role: "orders" }, { id: "wes", supplier: "sup", role: "warehouse" }];
const G = new LiveSupplyDesk("sup", crew, new Map([["para", { item: "para", cents: 20, cold: false, controlled: false }]]), new Map([[place, { place, licence_to: 30000, controlled_to: null, min_days: 0 }]]), today); good(G.receive("wes", { batch: "B7", item: "para", qty: 100, expiry: 21000 }));
const Z = new LiveMedPost("sup", shop, (by) => crew.find((x) => x.id === by).role, on), sup = new MedSupplyPost(G, Z), all = async () => { await H.P.round("pia"); await Z.round("sue"); sup.sync(); await H.P.round("pia"); };
H.order("pia", "sup", "O1", [{ item: "para", qty: 40 }]); await all(); good(sup.accept("ord", "O1", 20002)); await all(); good(G.pack("wes", "O1", ["B7"])); good(sup.send("wes", "O1")); await all();
good(H.arrive("pia", "O1", { B7: { counted: 38 } })); await all(); good(sup.answer("ord", "O1/B7/short", "send_again")); await all(); const again = H.toOrderAgain("O1");
good(sup.recall("sue", "B7", "Wrong label")); await all(); good(H.kept("pia", "B7", 5)); await all();
const more = { cover: [cov.state, cov.pays_bp, book.waiting().length], k2: [C.L.claims.get("K2").state, C.L.claims.get("K2").pays], run: [C.runs.get(run).state, C.runs.get(run).cents], same, o1: H.P.letter("supply", "O1").state, again, recall: G.notices.map((n) => [n.place, n.sent, n.kept]), waiting: H.P.steps().length + Q.steps().length + Z.steps().length };
console.log(JSON.stringify({ ...more, sure, read: [read, L.records().map((x) => x.p)], claim, mine, shares, p: r.p, queue: S.queue().length, names: await door.names(), people: M.patients().length, tasks, left: T.for("nia").length, nurse_asides: aside.why, links: l.open.length, links_left: (await door.overview("rex")).open.length }));
"""

del Case
if __name__ == "__main__":
    unittest.main()
