"""LynkAssist and a person's own mailbox (services/assist_mail.py with mail/src/doors.ts): only after their own yes, counts, subjects and times, a draft that
nobody sends but them, and silence instead of a wrong "no emails" when the mail doesn't answer."""
import json, os, unittest

os.environ["LYNK_MODE"] = "sandbox"
from services import assist_register as AR
from services.assist_mail import MailAssist
from services.mail_stops import seal
from services.platform import Platform

KEY, T = "k" * 40, 1_800_014_400


class AssistMail(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.p.register("m1", "RW"); self.p.mail_work.now = lambda: T; self.p.mail_work.connect("m1", KEY)
        self.asked, self.says = [], {}
        def post(url, head, body):
            q = json.loads(body); self.asked.append(q); got = self.says.get(q["ask"], {"ok": True})
            if got is None: raise OSError("away")
            return 200, json.dumps(got)
        self.p.mail_seen.post = post; self.p.mail_seen.connect("m1", KEY, "https" + "://mail.example.com/api/side/ask"); self.a = MailAssist(self.p, "m1", "u0", "ama")
    def yes(self, yes=True, request=None):
        body = json.dumps({"ask": "door", "request": request or self.asked[0]["request"], "ref": "r1", "yes": yes}); return self.p.mail_work.answer("m1", body, str(T), seal(KEY, str(T), body))
    def join(self): self.assertEqual(self.p.mail_doors.join("m1", "ama", "Ama@shop.example"), {"ok": True, "state": "pending"}); self.yes()

    def test_the_skills_are_in_the_register_and_never_send(self):
        self.assertEqual([AR.ACTIONS[a]["class"] for a in ("mail_with", "mail_draft")], ["A", "B"]); self.assertEqual(self.p.mail_doors.join("m2", "ama", "a@b.example")["ok"], False)

    def test_nothing_before_the_persons_own_yes(self):
        self.says["waiting"] = {"on": True, "waiting": 4, "promises": 1}; brief = lambda: self.a.do("d1", "ama", "owner", "morning_brief")["result"]; self.assertNotIn("mail", brief()["parts"]); self.assertEqual(self.asked, [])
        self.assertTrue(self.p.mail_doors.join("m1", "ama", "Ama@shop.example")["ok"]); self.assertEqual({k: self.asked[0][k] for k in ("ask", "scope", "person")}, {"ask": "join", "scope": "assist", "person": "ama@shop.example"}); self.assertNotIn("mail", brief()["parts"])
        self.yes(request="somebody-elses"); self.assertNotIn("mail", brief()["parts"]); self.yes(); b = brief(); self.assertEqual(b["parts"]["mail"], {"count": 4, "source": "mail"}); self.assertTrue(b["send"])
        self.assertNotIn("mail", MailAssist(self.p, "m1", "u0", "kofi").do("d1", "kofi", "owner", "morning_brief")["result"]["parts"], "somebody else sees nothing of it")
        self.assertEqual(self.a.do("d1", "ama", "owner", "ask_across", kind="mail")["result"]["parts"], {"mail": {"count": 4, "source": "mail"}})

    def test_a_mail_that_is_away_is_never_no_emails(self):
        self.join(); self.says["waiting"] = None; self.assertNotIn("mail", self.a.do("d1", "ama", "owner", "morning_brief")["result"]["parts"]); self.says["about"] = None
        self.assertEqual(self.a.do("d1", "ama", "owner", "mail_with", address="n@far.example")["result"]["joined"], False); self.says["waiting"] = {"on": False, "rows": []}; self.a.do("d1", "ama", "owner", "morning_brief"); n = len(self.asked)
        self.a.do("d1", "ama", "owner", "morning_brief"); self.assertEqual(len(self.asked), n)                                   # ended over there: it isn't asked again

    def test_the_last_emails_with_somebody(self):
        self.join(); self.says["about"] = {"on": True, "rows": [{"at": T * 1000, "mine": False, "subject": "The\nchair"}, {"at": "x"}, "bad"]}; r = self.a.do("d1", "ama", "staff", "mail_with", address=" N@far.example ")["result"]
        self.assertEqual((r["joined"], r["rows"]), (True, [{"at": T, "mine": False, "subject": "The chair"}])); self.assertEqual(self.asked[-1]["address"], "n@far.example")

    def test_a_draft_only_after_confirm_and_the_same_one_once(self):
        self.join(); w = dict(to="n@far.example", name="Nadia", subject="The chair", text="Yes, in blue."); n = len(self.asked); r = self.a.do("d1", "ama", "owner", "mail_draft", **w); self.assertNotEqual(r["state"], "done"); self.assertEqual(len(self.asked), n)
        self.says["draft"] = {"on": True, "ok": True}; r = self.a.do("d1", "ama", "owner", "mail_draft", confirmed=True, **w)["result"]; self.assertEqual((r["waits"], r["sent"]), (True, False)); self.a.do("d1", "ama", "owner", "mail_draft", confirmed=True, **w); self.assertEqual(self.asked[-1]["key"], self.asked[-2]["key"])
        self.assertFalse(self.a.do("d1", "ama", "owner", "mail_draft", confirmed=True, source="content", **w)["state"] == "done", "words in an email never start it")
        self.yes(False); self.assertFalse(self.a.do("d1", "ama", "owner", "mail_draft", confirmed=True, **w)["result"]["joined"])

    def ring(self, key, ref="r9"):
        body = json.dumps({"ask": "ring", "company": "m1", "ref": ref, "key": key}); return self.p.mail_work.answer("m1", body, str(T), seal(KEY, str(T), body))

    def test_new_mail_rings_in_the_bell_after_its_own_yes(self):
        self.join(); self.assertEqual(self.ring("k1", "r1"), {"on": False})                                                       # a yes to LynkAssist is none to the bell
        self.assertTrue(self.p.mail_doors.join("m1", "ama", "ama@shop.example", "bell")["ok"]); body = json.dumps({"ask": "door", "request": self.asked[-1]["request"], "ref": "r9", "yes": True}); self.p.mail_work.answer("m1", body, str(T), seal(KEY, str(T), body))
        self.p.mail_work.now = lambda: T - T % 86400 + 12 * 3600; at = str(int(self.p.mail_work.now()))
        def ring(key): b = json.dumps({"ask": "ring", "company": "m1", "ref": "r9", "key": key}); return self.p.mail_work.answer("m1", b, at, seal(KEY, at, b))
        for i in range(30): self.assertEqual(ring(f"k{i}"), {"on": True})
        ring("k3"); lines = [x for x in self.p.notifier.bell("ama", now=T + 86400)["new"] if x["kind"] == "mail_new"]; self.assertEqual([(x["count"], x["facts"]) for x in lines], [(30, {})])                 # thirty emails are one line, and the same one twice counts once
        r = self.p.notifier.notify("invoice_paid", "ama", "e1", T, business="m1"); self.assertNotEqual(r["state"], "in_summary")                                                                            # and none of them used up the day
        self.says["unread"] = {"on": True, "unread": 2}; self.p.mail_doors.opened("m1", "ama"); self.assertFalse(lines[0]["read"]); self.says["unread"] = {"on": True, "unread": 0}; self.p.mail_doors.opened("m1", "ama"); self.assertTrue(lines[0]["read"])

    def test_its_own_quiet_hours(self):
        n, st = self.p.notifier, self.p.notify_settings; noon, late = T - T % 86400 + 10 * 3600, T - T % 86400 + 23 * 3600                     # Kigali is two hours ahead: 12:00 and 01:00
        say = lambda key, at, kind="mail_new": n.notify(kind, "ama", key, at, business="m1", country="RW", prefs=st.prefs("ama"))["state"]
        self.assertEqual((say("a", noon), say("b", late)), ("shown", "bell_only_until_quiet_ends")); st.set_quiet("ama", "mail_new", 11, 14); self.assertEqual((say("c", noon), say("d", late)), ("bell_only_until_quiet_ends", "shown")); self.assertEqual(say("e", late, "invoice_paid"), "bell_only_until_quiet_ends")
        st.set_quiet("ama", "mail_new"); self.assertEqual(say("f", noon), "shown")
        with self.assertRaises(ValueError): st.set_quiet("ama", "invoice_paid", 1, 2)
        with self.assertRaises(ValueError): st.set_quiet("ama", "mail_new", 3, 3)


if __name__ == "__main__":
    unittest.main()
