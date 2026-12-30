"""Emails with a customer on their page in LynkCRM, and LynkCRM's people in the To line (services/mail_seen.py, services/mail_work.py)."""
import json, unittest

from services.mail_stops import seal
from services.platform import Platform

KEY, T, URL = "k" * 40, 1_800_000_000, "https://mail.example/api/side/ask"


class Seen(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.said, self.answer = [], (200, {"on": True, "rows": []})
        for b in ("m1", "m2"):
            self.p.register(b, "RW"); self.p.crm.ent = lambda m, was=self.p.crm.ent: {**was(m), "customers": None}
        self.p.mail_seen.now = self.p.mail_work.now = lambda: T
        self.p.mail_seen.post = self.post; self.p.mail_seen.connect("m1", KEY, URL)
        self.nadia = self.p.crm.create("m1", "o", "customer", name="Nadia Rahmán", email="Nadia@far.example")

    def post(self, url, headers, body):
        self.said.append((url, headers, body)); status, text = self.answer
        if status == 0: raise OSError("no line")
        return status, text if isinstance(text, str) else json.dumps(text)

    def yes(self, link, on=True, m="m1"):
        self.p.shared.set_link(m, link, on, "owner")

    def test_only_after_the_yes_over_a_sealed_line_and_never_kept(self):
        see = lambda: self.p.mail_seen.emails("m1", self.nadia)
        self.assertEqual(see(), {"on": False, "away": False, "rows": []}); self.assertEqual(self.said, [])
        self.yes("mail-crm-page"); rows = [{"key": "sales.f1", "box": "sales@m1.example", "at": T * 1000 + 7, "mine": False, "subject": "Your\nprice list", "text": "words"}, {"key": "sales.f0", "box": "sales@m1.example", "at": 1.5, "mine": False, "subject": "odd"}, "x"]
        self.answer = (200, {"on": True, "rows": rows}); got = see()
        self.assertEqual(got, {"on": True, "away": False, "rows": [{"id": "sales.f1", "box": "sales@m1.example", "at": T, "mine": False, "subject": "Your price list"}]})
        url, head, body = self.said[-1]; self.assertEqual((url, json.loads(body)), (URL, {"company": "m1", "ask": "page", "addresses": ["Nadia@far.example"]})); self.assertEqual(head["x-mail-seal"], seal(KEY, head["x-mail-time"], body))
        self.p.crm.add_activity("m1", self.nadia, "chats", T - 5, "chat1"); self.p.crm.add_activity("m1", self.nadia, "chats", T + 5, "chat2")
        self.assertEqual(self.p.crm.timeline("m1", self.nadia, ["chats", "emails"]), ["chat2", "sales.f1", "chat1"]); n = len(self.said)
        self.assertEqual(self.p.crm.timeline("m1", self.nadia, ["chats"]), ["chat2", "chat1"]); self.assertEqual(self.p.crm.timeline("m1", self.nadia, ["chats", "emails"], ["chats"]), ["chat2", "chat1"]); self.assertEqual(len(self.said), n)
        self.assertNotIn("price list", json.dumps([v for _, v in self.p.crm.recs.items()]))
        for bad in ((0, ""), (403, {}), (200, "no"), (200, []), (200, {"on": 1, "rows": []}), (200, {"on": True})):
            self.answer = bad; self.assertEqual(see(), {"on": True, "away": True, "rows": []}, bad)
        self.yes("mail-crm-page", False); self.assertFalse(see()["on"])

    def test_somebody_elses_customer_is_nobody(self):
        self.yes("mail-crm-page", m="m2"); self.p.mail_seen.connect("m2", "z" * 40, URL)
        with self.assertRaises(KeyError): self.p.mail_seen.emails("m2", self.nadia)
        bare = self.p.crm.create("m2", "o", "customer", name="No address"); self.assertEqual(self.p.mail_seen.emails("m2", bare), {"on": True, "away": False, "rows": []}); self.assertEqual(self.said, [])
        with self.assertRaises(ValueError): self.p.mail_seen.connect("m1", "short", URL)
        with self.assertRaises(ValueError): self.p.mail_seen.connect("m1", KEY, URL.replace("https", "http"))

    def test_people_for_the_to_line(self):
        self.p.mail_work.connect("m1", KEY); body = lambda w: json.dumps({"ask": "known", "company": "m1", "words": w})
        ask = lambda w: self.p.mail_work.answer("m1", body(w), str(T), seal(KEY, str(T), body(w)))["people"]
        nadia = {"name": "Nadia Rahmán", "address": "Nadia@far.example"}; self.assertEqual(ask("na"), []); self.yes("crm-mail-known")
        self.p.crm.create("m1", "o", "customer", name="Nadia Twice", email="nadia@FAR.example"); self.p.crm.create("m1", "o", "customer", name="Nadia Phone", phone="+250788000111"); self.p.crm.create("m2", "o", "customer", name="Nadia Other", email="other@far.example")
        for w in ("na", "rahman", "RAH nad", "nadia@far.example"): self.assertEqual(ask(w), [nadia], w)
        for w in ("n", "adia", "nadia zed", "nadia@far"): self.assertEqual(ask(w), [], w)
        for i in range(12): self.p.crm.create("m1", "o", "customer", name=f"Lena {i:02}", email=f"lena{i}@far.example")
        self.assertEqual([x["name"] for x in ask("lena")], [f"Lena {i:02}" for i in range(8)])
        for bad in ("", None, "x" * 101):
            with self.assertRaises(ValueError): ask(bad)

    def test_a_persons_own_mailbox_answers_as_the_deal_rooms_provider(self):
        self.assertIsNone(self.p.mail_seen.for_person("m2", "ama@m1.example")); door = self.p.mail_seen.for_person("m1", "ama@m1.example"); asked = lambda: json.loads(self.said[-1][2])
        self.assertEqual(door.ask("", "email")["reason"], "request_needed"); self.assertEqual(door.ask("DC-1", "files")["reason"], "scope_unknown"); self.assertEqual(self.said, [])
        self.answer = (200, {"ok": True}); self.assertEqual(door.ask("DC-1", "email"), {"ok": True, "request_id": "DC-1", "state": "pending"}); self.assertEqual(asked(), {"company": "m1", "ask": "join", "request": "DC-1", "scope": "email", "person": "ama@m1.example"})
        for no in ((200, {"ok": False}), (0, ""), (403, {})): self.answer = no; self.assertEqual(door.ask("DC-1", "email"), {"ok": False, "reason": "not_joined"})
        told = []; self.p.mail_seen.tell.append(lambda *a: told.append(a)); self.p.mail_work.connect("m1", KEY)
        def hear(q, key=KEY): body = json.dumps(q); return self.p.mail_work.answer("m1", body, str(T), seal(key, str(T), body))
        yes = {"ask": "door", "company": "m1", "request": "DC-1", "ref": "r1", "yes": True}; self.assertEqual(hear(yes), {"heard": True}); self.assertEqual(told, [("m1", "DC-1", "r1", True)]); self.assertEqual(self.p.mail_seen.said[("m1", "DC-1")], {"ref": "r1", "granted": True})
        with self.assertRaises(PermissionError): hear(yes, "z" * 40)
        for bad in ({**yes, "yes": 1}, {**yes, "ref": ""}, {**yes, "request": 7}):
            with self.assertRaises(ValueError): hear(bad)
        self.answer = (200, {"on": True, "rows": [{"uid": "d2@far.example", "seq": 0, "subject": "Rollout\nplan", "at": T * 1000, "minutes": 0, "people": ["nadia@far.example", 7], "cancelled": False}, {"uid": "", "seq": 0}, "x"]})
        self.assertEqual(door.items("r1", "email", "2027-01-15"), [{"uid": "d2@far.example", "seq": 0, "subject": "Rollout plan", "at": "2027-01-15T08:00Z", "minutes": 0, "people": ["nadia@far.example"], "private": False, "cancelled": False}]); self.assertEqual(asked()["since"], 1_799_971_200_000)
        for no in ((200, {"on": False, "rows": []}), (0, ""), (200, {"on": True})): self.answer = no; self.assertEqual(door.items("r1", "email", "2027-01-15"), [])
        self.answer = (200, {"on": True, "ok": True}); self.assertEqual(door.put("r1", {"uid": "task:DT-1", "title": "Send the offer", "at": "2027-01-15", "minutes": 0, "cancelled": False}), {"ok": True}); self.assertEqual(asked()["event"], {"uid": "task:DT-1", "title": "Send the offer", "at": 1_799_971_200_000, "minutes": 0, "cancelled": False})
        door.put("r1", {"uid": "lynk:MT-1", "title": "Workshop", "at": "2027-01-15T08:00Z", "minutes": 30, "cancelled": True}); self.assertEqual((asked()["event"]["at"], asked()["event"]["cancelled"]), (T * 1000, True)); self.assertEqual(door.end("r1"), {"ok": True}); self.answer = (0, ""); self.assertEqual(door.end("r1"), {"ok": False})


if __name__ == "__main__":
    unittest.main()
