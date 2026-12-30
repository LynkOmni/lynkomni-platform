"""The desk that runs the mail service (services/mail_desk.py): sums only, every look written down, and two people to close accounts."""
import json, unittest

from services.mail_desk import MailDesk
from services.mail_stops import seal

KEY, T = "d" * 40, 1_800_000_000
SUM = {"businesses": 40, "trials": 3, "boxes": 90, "domains": 20, "there": 970, "back": 30, "moans": 1, "held": 2}
LEAD, OTHER, STAFF, OUT = ({"id": i, "role": r} for i, r in (("p1", "mail_lead"), ("p2", "owner"), ("p3", "mail_staff"), ("p4", "check_reviewer")))


class Desk(unittest.TestCase):
    def setUp(self):
        self.got, self.up = [], True

        def post(path, head, body):
            self.assertEqual((path, head["x-mail-seal"]), ("/api/side/desk", seal(KEY, str(T), body)))
            q = json.loads(body); self.got.append(q)
            v = {"figures": {"day": 20_833, "all": SUM, "tiers": [SUM, None, None, {**SUM, "businesses": 0, "there": 0, "back": 0}]},
                 "rings": [{"id": "r1", "at": 1, "accounts": 300, "people": 90, "shares": ["words", "link"], "state": "held", "by": "", "decided": 0}], "ring": {"accounts": 300}, "day": {"sent": 900, "free": 400, "waited": 2}}[q["do"]]
            return (200, json.dumps({"v": v})) if self.up else (503, "")
        self.d = MailDesk(post, KEY, lambda: T)

    def test_sums_and_too_few(self):
        f = self.d.figures(STAFF)
        self.assertEqual(f["all"]["back_bp"], 300)                                              # 30 of 1,000 came back: 3 %
        self.assertIsNone(f["plans"][1]); self.assertEqual(f["plans"][3]["back_bp"], 0)

    def test_every_look_is_written_down_and_a_stranger_sees_nothing(self):
        with self.assertRaises(PermissionError): self.d.figures(OUT)
        with self.assertRaises(PermissionError): self.d.free(STAFF, "r1")
        self.assertEqual(self.got, [])
        self.assertEqual(self.d.today(STAFF), {"sent": 900, "free": 400, "waited": 2}); self.d.log.pop()
        self.d.linked(STAFF)
        self.assertEqual([(x["who"], x["what"], x["ok"]) for x in self.d.log], [("p4", "figures", False), ("p3", "free", False), ("p3", "linked", True)])

    def test_one_sets_free_two_close(self):
        self.assertEqual(self.d.free(LEAD, "r1"), 300)
        self.assertEqual(self.got[-1], {"do": "ring", "id": "r1", "says": "free", "by": "p1"})
        with self.assertRaises(ValueError): self.d.shut(LEAD, "r1", "bad")
        why = "They all sell the same false parcel fee."
        self.assertEqual(self.d.shut(LEAD, "r1", why), "asked"); self.assertEqual(self.d.shut(LEAD, "r1", why), "asked")
        self.assertEqual(len(self.got), 1); self.assertEqual(self.d.linked(STAFF)[0]["asked_by"], "p1")
        self.assertEqual(self.d.shut(OTHER, "r1", why), 300); self.assertEqual(self.got[-1]["says"], "shut")

    def test_no_line_no_answer(self):
        self.up = False
        with self.assertRaises(RuntimeError): self.d.figures(LEAD)
        with self.assertRaises(ValueError): MailDesk(None, "short")


if __name__ == "__main__":
    unittest.main()
