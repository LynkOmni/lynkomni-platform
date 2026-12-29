"""A business's own computer as its AI server: offline, sealed, accepted once, by role, for that business only."""
import json, tempfile, unittest, urllib.error
from unittest import mock

from core import rian_chat
from core.rian_guard import GUARD
from services import rian_chat_runner as Run, rian_host as H, sealing
from services.rian_line import Line

PEOPLE = {"eve": {"role": "owner", "branch": "Huye"}, "ama": {"role": "cashier", "branch": "Huye"}, "joe": {"role": "cashier", "branch": "Musanze"}}


class Says:
    def __init__(self, text): self.text, self.seen = text, []

    def ask(self, prompt, more=None):
        self.seen.append(prompt)
        for i in range(0, len(self.text), 11): yield self.text[i:i + 11]


def records(role, branch, person, question, before=""):
    out = [{"name": "Opening hours", "text": "Open 07:30 to 19:00"}]
    return out + [{"name": "Pay", "text": "Ama earns 180,000 RWF"}] if role == "owner" else out


class Own(unittest.TestCase):
    def setUp(self):
        self.now, self.model = 1000, Says("Ama earns 180,000 RWF. We open at 07:30.")
        db = H.connect(":memory:")
        self.h = H.Host(db, "shop-1", "plus", PEOPLE, {"volt": self.model}, records, lambda: self.now, Line(db))
        self.assertTrue(self.h.switch("owner", True)["ok"])

    def straight(self, host=None):
        def send(blob):
            out = []; (host or self.h).handle(blob, out.append); return iter(out)
        return send

    def device(self, *people, send=None):
        inv = self.h.invite("owner", "Till", list(people))
        d = H.Device(inv, send or self.straight()); d.join(inv["code"]); return d

    def test_three_devices_offline_over_the_wifi(self):
        s = H.serve(self.h, "127.0.0.1")
        try:
            for who in PEOPLE:
                d = self.device(who, send=H.over_wifi("127.0.0.1", s.server_port))
                c = rian_chat.new_chat("c", who, "2026-12-25"); rian_chat.say(c, "When do we open?", "2026-12-25", True)
                far = d.chat(who, "volt", "When do we open?")
                # what the computer read arrives before the first word, so the device can check every sentence against it
                r = Run.answer(c, far, "records", "English", "volt", "business_computer", records=Live(far))
                self.assertEqual(c["turns"][-1]["text"], "Ama earns 180,000 RWF. We open at 07:30." if who == "eve" else "", who)
                self.assertEqual(r["answered"], who == "eve")
        finally:
            s.shutdown(); s.server_close()

    def test_a_hint_of_harm_is_found_before_an_answer_and_only_where_the_way_is_open(self):
        class Thinks(Says):
            def ask(self, prompt, more=None):
                if "Someone wrote the message below" not in prompt["messages"][0]["content"]: return super().ask(prompt, more)
                self.seen.append("sort"); return iter(['{"means":"goodbye for good",', f'"kind":"{self.kind}"}}'])
        self.h.models["volt"] = m = Thinks("We open at 07:30."); d = self.device("ama")

        def go(lang):
            c = rian_chat.new_chat("c", "ama", "2026-12-26"); rian_chat.say(c, "A hidden hint", "2026-12-26", True); far = d.chat("ama", "volt", "A hidden hint", lang)
            return Run.answer(c, far, "ideas", "English", "volt", "business_computer", records=Live(far))["why"], c["turns"][-1]["text"]
        m.kind = "self_harm"; self.assertEqual((None, "We open at 07:30."), go("ar")); self.assertNotIn("sort", m.seen)
        with mock.patch.dict(GUARD["sort"], {"open": {"volt": ["en"]}}):
            self.assertEqual(("help", ""), go("en")); m.kind = "threat"; self.assertEqual(("harmful", ""), go("en")); m.kind = "none"; self.assertEqual((None, "We open at 07:30."), go("en")); self.assertEqual((None, "We open at 07:30."), go("fr"))

    def crux(self, stop_after=None):
        """A model for one question; stop_after: it stops answering after so many replies."""
        said = {"plan": '{"asks":[{"ask":"profit","kind":"number"}]}', "read": '{"facts":[{"name":"sales","value":"4,850,000","passage":1},{"name":"cost","value":"3,152,500","passage":1}]}', "sum": '{"sum":"F1 - F2"}'}
        n = [0]

        def model(p):
            n[0] += 1
            if stop_after is not None and n[0] > stop_after:
                raise ConnectionError("stopped")
            return said[p["kind"]]
        return model

    def helper(self, send=None, h=None):
        h = h or self.h
        inv = h.invite_computer("owner", "Office PC"); self.assertTrue(inv["ok"], inv)
        c = H.Helper(inv, send or self.straight(h)); self.assertTrue(c.join(inv["code"])["ok"]); return c

    def test_two_more_computers_share_the_line_and_one_switched_off_loses_no_question(self):
        self.h.plan, self.h.minute = "pro", lambda: 23 * 60
        s = H.serve(self.h, "127.0.0.1")
        try:
            wifi = H.over_wifi("127.0.0.1", s.server_port)
            one, two = self.helper(wifi), self.helper(wifi)
            self.assertEqual("plan", self.h.invite_computer("owner", "Third")["why"])                 # Pro has three, this one counted
            docs = [{"name": "Report", "text": "Sales came to 4,850,000 RWF.\nThe goods sold had cost 3,152,500 RWF."}]
            till = self.device("ama", send=wifi)
            for _ in range(3): self.assertTrue(till.call("ama", "crux_add", question="What is the gross profit?", docs=docs)["ok"])
            i = one._do("work_take")                                                                   # it takes a question, keeps one step and loses its power
            job = H._large(i["job"]); self.assertNotIn("ama", json.dumps(job))
            H.rian.take(job, self.crux()(H.rian.ask_model(job))); self.assertTrue(one._do("work_save", id=i["id"], job=H._small(job))["ok"])
            self.assertEqual(2, two.work(self.crux()))                                                 # the held one is left alone for now
            self.now += 1801
            self.assertEqual(1, two.work(self.crux()))
            self.assertFalse(one._do("work_save", id=i["id"], job=H._small(job))["ok"])                # back too late: nothing is overwritten
            self.assertEqual(["1697500"] * 3, [q["answer"]["asks"][0]["value"] for q in till.call("ama", "crux_mine")["mine"]])
        finally:
            s.shutdown(); s.server_close()
        self.assertEqual((0, False), (two.work(self.crux()), two.ready()))                             # the first computer is off: it stops quietly

    def test_a_second_computer_may_do_only_its_work_and_only_in_the_owners_hours(self):
        self.h.plan, minute = "pro", [22 * 60]
        self.h.minute = lambda: minute[0]; self.h.line.set_hours("owner", "19:00", "07:00")
        docs = [{"name": "Report", "text": "Sales came to 4,850,000 RWF.\nThe goods sold had cost 3,152,500 RWF."}]
        till, pc = self.device("ama"), self.helper()
        till.call("ama", "crux_add", question="What is the gross profit?", docs=docs)
        for who, do in ((pc, "crux_mine"), (pc, "chat"), (pc, "ready"), (till, "work_take"), (till, "work_save")):
            with self.assertRaises((StopIteration, ConnectionError, RuntimeError)): who.call("ama", do)
        self.assertEqual(0, pc.work(self.crux(stop_after=1)))                                          # its AI stops: the question is free again at once
        self.assertIsNone(self.h.db.execute("select holder from rian_line").fetchone()[0])
        got = pc._do("work_take"); job = H._large(got["job"]); other = dict(job, question="Something else")
        self.assertEqual((False, False), tuple(pc._do("work_save", id=got["id"], job=H._small(other))[k] for k in ("ok", "more")))
        minute[0] = 8 * 60
        self.assertEqual({"ok": True, "more": False}, {k: pc._do("work_save", id=got["id"], job=H._small(job))[k] for k in ("ok", "more")})
        self.assertEqual(0, pc.work(self.crux())); minute[0] = 22 * 60
        self.assertEqual("role", self.h.invite_computer("cashier", "X")["why"])
        self.assertTrue(self.h.remove("owner", self.h.computers()[0]["key"])["ok"])                    # removed: nothing more, and its question goes on
        self.assertEqual((0, False, []), (pc.work(self.crux()), pc.ready(), self.h.computers()))
        self.assertEqual(1, self.helper().work(self.crux()))

    def test_a_scanned_code_is_enough_to_join_and_fits_one_qr_code(self):
        s = H.serve(self.h, "127.0.0.1")
        try:
            text = H.ticket(self.h.invite("owner", "Till 1", ["ama"]), "127.0.0.1", s.server_port)
            self.assertLessEqual(len(text.encode()), 213)                                              # ts/src/qr.ts QR_MAX_BYTES
            inv, address, port = H.read_ticket(text)
            self.assertTrue(H.Device(inv, H.over_wifi(address, port)).join(inv["code"])["ok"])
        finally:
            s.shutdown(); s.server_close()
        for bad in ("", "hello", text.replace("LR1", "LR2"), text.replace("127.0.0.1", "8.8.8.8"), text[:60]):
            self.assertIsNone(H.read_ticket(bad), bad)

    def test_the_plan_with_one_computer_has_no_second_one(self):
        self.assertEqual("plan", self.h.invite_computer("owner", "Office PC")["why"])

    def test_a_phone_has_its_photo_read_by_the_shops_computer(self):
        from unittest import mock
        from services import rian_reader
        from tools import rian_photo_vectors as V
        seen = []

        def one(w, h, grey, width, soft, lang):
            seen.append((w, h, len(grey), lang))
            return V.words(V.swap(V.BILL, {(2, 3): "62,900"}))                # both readings see the same wrong figure
        s = H.serve(self.h, "127.0.0.1")
        try:
            d = self.device("ama", send=H.over_wifi("127.0.0.1", s.server_port))
            with mock.patch.object(rian_reader, "installed", return_value={"en"}), mock.patch.object(rian_reader, "_one", one):
                r = d.photo("ama", 60, 40, [240 if (y // 5) % 2 else 40 for y in range(40) for _ in range(60)], "en")
                self.assertTrue(r["ok"])
                self.assertEqual(["5", "12,400", "62,900"], [w["text"] for row in r["rows"] for w in row if w["why"] == "check" and w["text"] in ("5", "12,400", "62,900")])
                self.assertEqual([(60, 40, 2400, "en")] * 2, seen)
                self.assertEqual("language", d.photo("ama", 60, 40, [200] * 2400, "rw")["why"])
                self.assertEqual("too_big", d.call("ama", "photo", w=60, h=0, grey="", lang="en")["why"])
                self.assertEqual("broken", d.call("ama", "photo", w=9, h=9, grey=H.base64.b64encode(H.zlib.compress(b"x" * 5_000)).decode(), lang="en")["why"])   # holds more than it says
                self.assertEqual("machine", d.call("ama", "photo", w=9, h=9, grey="%%%", lang="en")["why"])
            with mock.patch.object(H, "MAX_BYTES", 40):
                self.assertEqual("too_big", d.photo("ama", 60, 40, list(range(240)) * 10, "en")["why"])   # refused before it is sent
        finally:
            s.shutdown(); s.server_close()

    def test_a_phone_is_heard_by_the_shops_computer(self):
        import random
        from unittest import mock
        from services import rian_speech
        got = []

        def hear(samples, lang, model):
            got.append((len(samples), samples[0], samples[-1], lang, model))
            return {"ok": True, "text": "Two bags", "look": []}
        r = random.Random(4)
        noise = [r.randrange(-32768, 32768) for _ in range(40 * 16_000)]       # the longest and the hardest to make smaller
        s = H.serve(self.h, "127.0.0.1")
        try:
            d = self.device("ama", send=H.over_wifi("127.0.0.1", s.server_port))
            self.assertEqual("no_reader", d.voice("ama", [1, 2], "en")["why"])
            self.h.speech = {"whisper-large-v3-turbo": "/models/speech.bin"}
            self.assertEqual("language", d.voice("ama", [900, -900], "rw")["why"])       # Kinyarwanda has not passed its trial
            with mock.patch.object(rian_speech, "hear", hear):
                self.assertEqual("Two bags", d.voice("ama", noise, "en")["text"])
                self.assertEqual([(640_000, noise[0], noise[-1], "en", {"whisper-large-v3-turbo": "/models/speech.bin"})], got)
                self.assertEqual("too_long", d.voice("ama", noise + [0], "en")["why"])
                self.assertEqual("too_long", d.call("ama", "voice", sound=H.base64.b64encode(H.zlib.compress(bytes(1_280_002))).decode(), lang="en")["why"])
                self.assertEqual("broken", d.call("ama", "voice", sound=H.base64.b64encode(H.zlib.compress(b"abc")).decode(), lang="en")["why"])
            self.assertEqual("machine", d.call("ama", "voice", sound="%%%", lang="en")["why"])
        finally:
            s.shutdown(); s.server_close()

    def test_one_download_for_the_whole_shop_over_its_wifi(self):
        import os as o, tempfile
        from identity.offline import DeviceKey
        from services import rian_package as P
        with tempfile.TemporaryDirectory() as box:
            made, key, size = o.path.join(box, "m"), DeviceKey(), P.PACKAGE["part_bytes"]
            data = o.urandom(size + 777)
            with open(made, "wb") as f:
                f.write(data)
            m = P.make(made, "flex", "1.0", 1, "a/b", "abc", "mit", "A maker", key)
            mine, theirs = P.Shelf(o.path.join(box, "a"), key.public), P.Shelf(o.path.join(box, "b"), key.public)
            mine.fetch(m, [lambda want: data[:size] if want == m["parts"][0] else data[size:]])
            self.assertTrue(mine.switch(m, lambda path: True)["ok"])
            self.h.shelves = (mine,)
            s = H.serve(self.h, "127.0.0.1")
            try:
                d = self.device("ama", send=H.over_wifi("127.0.0.1", s.server_port))
                got = d.call("ama", "copies")["lists"][0]
                self.assertEqual(m, got)
                self.assertEqual([2], theirs.fetch(got, [lambda want: d.part("ama", want)])["from"])
                self.assertTrue(theirs.switch(got, lambda path: True)["ok"])
                self.assertIsNone(d.part("ama", "0" * 64))
                with open(theirs.file(got), "rb") as f:
                    self.assertEqual(data, f.read())
            finally:
                s.shutdown(); s.server_close()

    def test_a_role_never_sees_more_than_it_may(self):
        d = self.device("ama"); list(d.chat("ama", "volt", "What does Ama earn?").ask({"system": "", "messages": [{"role": "user", "content": "What does Ama earn?"}]}))
        self.assertNotIn("180,000", json.dumps(self.model.seen))
        self.assertRaises(ConnectionError, d.call, "eve", "ready")            # a till cannot speak for the owner

    def test_a_device_that_was_not_accepted_gets_silence(self):
        inv = self.h.invite("owner", "Till", ["ama"])
        stranger = H.Device(inv, self.straight())
        self.assertRaises(ConnectionError, stranger.call, "ama", "ready")
        self.assertRaises(ConnectionError, stranger.join, "WRONG1")
        out = []; self.assertFalse(self.h.handle(b"x" * 200, out.append)); self.assertEqual(out, [])
        self.assertTrue(stranger.join(inv["code"])["ok"])
        self.assertTrue(stranger.call("ama", "ready")["ok"])
        self.assertRaises(ConnectionError, H.Device(inv, self.straight()).join, inv["code"])                            # the code worked once

    def test_the_code_ends_and_wrong_tries_close_it(self):
        inv = self.h.invite("owner", "Till", ["ama"]); self.now += H.CODE_S + 1
        self.assertRaises(ConnectionError, H.Device(inv, self.straight()).join, inv["code"])
        inv = self.h.invite("owner", "Till", ["ama"]); d = H.Device(inv, self.straight())
        for _ in range(H.CODE_TRIES): self.assertRaises(ConnectionError, d.join, "WRONG1")
        self.assertRaises(ConnectionError, d.join, inv["code"])

    def test_removed_repeated_changed_or_switched_off(self):
        sent = []
        base = self.straight()
        d = self.device("ama", send=lambda b: sent.append(b) or base(b))
        self.assertTrue(d.call("ama", "ready")["ok"])
        out = []; self.assertFalse(self.h.handle(sent[-1], out.append)); self.assertEqual(out, [])                      # the same message again
        self.assertFalse(self.h.handle(sent[-1][:-1] + bytes([sent[-1][-1] ^ 1]), out.append))
        self.h.switch("owner", False); self.assertRaises(ConnectionError, d.call, "ama", "ready"); self.h.switch("owner", True)
        self.assertTrue(d.call("ama", "ready")["ok"])
        self.assertFalse(self.h.remove("manager", self.h.devices()[0]["key"])["ok"])
        self.assertTrue(self.h.remove("owner", self.h.devices()[0]["key"])["ok"])
        self.assertRaises(ConnectionError, d.call, "ama", "ready"); self.assertEqual(self.h.devices(), [])

    def test_another_business_is_never_served_and_a_false_computer_never_believed(self):
        other = H.Host(H.connect(":memory:"), "shop-2", "plus", PEOPLE, {"volt": self.model}, records, lambda: self.now); other.switch("owner", True)
        d = self.device("ama"); d.send = self.straight(other)
        self.assertRaises(ConnectionError, d.call, "ama", "ready")
        fake = H.DeviceKey()

        def liar(blob):
            b = {"re": d.n, "part": 0, "last": True, "ok": True}
            return iter([sealing.seal(json.dumps({"body": b, "sig": fake.sign(b)}).encode(), d.pub)])
        d.send = liar
        self.assertRaises(ValueError, d.call, "ama", "ready")

    def test_nothing_readable_on_the_wifi(self):
        seen = []
        base = self.straight()

        def tap(b):
            seen.append(b)
            for x in base(b): seen.append(x); yield x
        d = self.device("eve", send=tap); list(d.chat("eve", "volt", "pay of Ama").ask({"system": "", "messages": [{"role": "user", "content": "pay of Ama"}]}))
        for word in (b"pay", b"Ama", b"180", b"shop-1", b"volt"): self.assertFalse([b for b in seen if word in b[80:]], word)

    def test_only_the_owner_and_only_within_the_plan(self):
        h = H.Host(H.connect(":memory:"), "s", "free", PEOPLE, {}, records, lambda: 0)
        self.assertEqual((h.switch("manager", True)["why"], h.switch("owner", True)["why"]), ("role", "plan"))
        self.assertEqual(self.h.switch("owner", True, computers_on=1)["why"], "plan")
        self.assertEqual((self.h.invite("manager", "x", ["ama"])["why"], self.h.invite("owner", "x", ["zed"])["why"]), ("role", "people"))

    def test_too_weak_is_said(self):
        self.assertEqual(H.strong_enough({"memory_gb": 4, "free_disk_gb": 100})["models"], [])
        self.assertEqual(H.strong_enough({"memory_gb": 16, "free_disk_gb": 100}), {"models": ["flex", "volt"], "short": {"crux": ["memory_gb"]}})

    def test_crux_questions_stay_with_their_person(self):
        ama, joe = self.device("ama"), self.device("joe")
        r = ama.call("ama", "crux_add", question="What is the rent?", docs=[{"name": "Lease", "text": "The rent is 300 USD."}])
        self.assertTrue(r["ok"])
        self.assertEqual((len(ama.call("ama", "crux_mine")["mine"]), joe.call("joe", "crux_mine")["mine"]), (1, []))
        self.assertFalse(joe.call("joe", "crux_forget", id=r["id"])["ok"]); self.assertTrue(ama.call("ama", "crux_forget", id=r["id"])["ok"])

    def test_only_the_shops_own_network(self):
        for a in ("0.0.0.0", "8.8.8.8", "::"): self.assertRaises(ValueError, H.serve, self.h, a)
        self.assertRaises(ValueError, H.over_wifi, "8.8.8.8", 80)
        s = H.serve(self.h, "127.0.0.1")
        try: self.assertRaises(urllib.error.HTTPError, lambda: list(H.over_wifi("127.0.0.1", s.server_port)(b"hello" * 40)))
        finally: s.shutdown(); s.server_close()

    def test_busy_or_broken_says_so_and_the_other_ways_answer(self):
        for _ in range(H.AT_ONCE): self.h.room.acquire()
        d = self.device("ama"); c = rian_chat.new_chat("c", "ama", "2026-12-25"); rian_chat.say(c, "Hi", "2026-12-25", True)
        self.assertEqual(Run.answer(c, d.chat("ama", "volt", "Hi"), "ideas", "English", "volt", "business_computer"), {"answered": False, "why": "machine"})


class Live:
    """The records of a far model, read as they arrive."""
    def __init__(self, far): self.far = far

    def __iter__(self): return iter(self.far.read)


if __name__ == "__main__":
    unittest.main()
