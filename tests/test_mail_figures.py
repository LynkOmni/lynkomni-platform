"""How much mail came, left and waits for LynkStat, and LynkGrow's limit for one email to many (services/mail_figures.py with mail/src/merge.ts)."""
import json, unittest

from services.mail_stops import seal
from services.platform import Platform

KEY, T, DAY = "k" * 40, 1_800_014_400, 86_400
PEOPLE = ["nadia@far.example", "omar@far.example"]


class MailFigures(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.p.register("m1", "RW"); self.p.register("m2", "RW"); self.w, self.t = self.p.mail_work, T
        self.w.now = lambda: self.t; self.w.connect("m1", KEY); self.w.connect("m2", "z" * 40); self.asked, self.says, self.status = [], {"came": 120, "left": 80, "waiting": 7}, 200
        def post(url, head, body):
            self.asked.append(json.loads(body)); return self.status, json.dumps(self.says)
        self.p.mail_seen.post = post; self.p.mail_seen.connect("m1", KEY, "https" + "://mail.example.com/api/side/ask")

    def room(self, people, key=None, business="m1", sealing=KEY):
        body = json.dumps({"ask": "room", "company": business, "addresses": people, **({"key": key} if key else {})}); return self.w.answer(business, body, str(self.t), seal(sealing, str(self.t), body))["full"]

    def test_three_numbers_for_lynkstat_and_nothing_when_unknown(self):
        st = self.p.stats; self.p.billing.subscribe("m1", "lynkstat", "max") if hasattr(self.p.billing, "subscribe") else None; f = st.figures("m1"); self.assertFalse([k for k in f if k.startswith("emails")]); self.assertEqual(self.asked, [])
        st._need = lambda *a: None; st.define_measure("m1", "share", "emails_waiting * 100 / emails_in"); self.assertIsNone(st.measure("m1", "share"))
        self.p.shared.set_link("m1", "stat-mail-figures", True, "owner"); f = st.figures("m1"); self.assertEqual((f["emails_in"], f["emails_out"], f["emails_waiting"]), (120, 80, 7)); self.assertEqual(st.measure("m1", "share"), 6)                        # 700 / 120 is 5.83
        self.assertEqual(len(self.asked), 1); self.assertEqual({k: v for k, v in self.asked[0].items()}, {"company": "m1", "ask": "sums", "days": 30}); self.t += 901; self.says = {"came": 121, "left": 80, "waiting": None}; f = st.figures("m1"); self.assertEqual(f["emails_in"], 121); self.assertNotIn("emails_waiting", f)
        self.t += 901; self.status = 503; self.assertFalse([k for k in st.figures("m1") if k.startswith("emails")]); self.assertIsNone(st.measure("m1", "share"))                                                                                               # away is never a zero

    def test_nobody_gets_more_than_three_offers_a_week(self):
        self.assertEqual(self.room(PEOPLE, "a0"), []); self.assertEqual(self.p.mail_figures.count("m1", PEOPLE[0]), 0)                          # not joined: nothing is counted
        self.p.shared.set_link("m1", "grow-mail-merge", True, "owner"); self.assertEqual(self.room(PEOPLE), []); self.assertEqual(self.p.mail_figures.count("m1", PEOPLE[0]), 0)      # only looking counts nothing
        for i in range(3):
            self.t = T + i * DAY; self.assertEqual(self.room([PEOPLE[0]], f"a{i + 1}"), []); self.assertEqual(self.room([PEOPLE[0]], f"a{i + 1}"), [])          # asked again after a lost answer, or for its next part, it is the same email
        self.assertEqual(self.p.mail_figures.count("m1", "NADIA@far.example"), 3); self.assertEqual(self.room(PEOPLE), [PEOPLE[0]]); self.assertEqual(self.room(PEOPLE, "b1"), [PEOPLE[0]]); self.assertEqual(self.p.mail_figures.count("m1", PEOPLE[1]), 1)
        self.assertEqual(self.room([PEOPLE[0]], "a3"), []); self.t = T + 7 * DAY; self.assertEqual(self.room(PEOPLE), []); self.assertEqual(self.p.mail_figures.count("m2", PEOPLE[0]), 0)
        self.assertNotIn("nadia", json.dumps(list(self.p.mail_figures.sent.items())))

    def test_only_a_proper_question(self):
        for bad in ("x", ["nobody"], [1], ["a@b.example"] * 1001):
            with self.assertRaises(ValueError): self.room(bad)
        with self.assertRaises(PermissionError): self.room(PEOPLE, sealing="q" * 40)


if __name__ == "__main__":
    unittest.main()
