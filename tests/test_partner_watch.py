"""The Partner Hub's watch (catalog/partner-watch.v1.json; build section 12, blueprint 44 G and table 117.16): papers, scorecards and
backups, every figure worked by hand."""
import json, os, subprocess, sys, unittest

from core import checks as CK, partner_watch as PW
from services.control import COMPANY
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAY = 20_811                                                                # 24 December 2026
AT = DAY * 1440 + 720
SLOT, CC = "age_id_check", "RW"


def paper(ends=0, signed="lea"): return {"ends": ends, "by": "ana", "signed": signed}


def full(ends=DAY + 400): return {"licence": paper(ends), "contract": paper(ends), "data_terms": paper()}


class TheRules(unittest.TestCase):
    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "partner_watch_vectors.py"), "--check"]).returncode, 0)

    def test_the_weights_add_up_and_every_role_is_known(self):
        self.assertEqual(sum(p["weight"] for p in PW.R["score"]["parts"].values()), 100)
        self.assertEqual(sum(PW.R["best"].values()), 100)
        self.assertTrue(all(p["sign"] in PW.R["roles"] for p in PW.R["papers"].values()))
        contacts = open(os.path.join(ROOT, "catalog", "contacts.v1.json"), encoding="utf-8").read()
        self.assertTrue(all(f'"{a}"' in contacts for a in PW.R["tell"]))

    def test_a_paper_day_by_day(self):
        self.assertEqual([PW.paper_state(p, DAY) for p in (None, paper(DAY + 5, ""), paper(DAY - 1), paper(DAY), paper(DAY + 90), paper(DAY + 91), paper())],
                         ["missing", "waiting", "ended", "ending", "ending", "fine", "fine"])
        self.assertEqual(PW.lacking({"licence": paper(DAY - 1), "contract": paper()}, DAY), ["data_terms", "licence"])

    def test_told_at_each_line_once_and_once_when_it_is_over(self):
        told, out = None, []
        for day in range(DAY - 100, DAY + 5):                               # a licence whose last day is today, looked at every day
            w = PW.warn(paper(DAY), day, told)
            if w is not None: told = w; out.append((DAY - day, w))
        self.assertEqual(out, [(90, 90), (60, 60), (30, 30), (14, 14), (7, 7), (1, 1), (-1, 0)])
        self.assertEqual(PW.warn(paper(DAY + 5), DAY, 60), 7)               # nobody looked for weeks: one message, the latest line

    def test_a_score_by_hand(self):
        f = {"requests": 2000, "answered": 1960, "in_time": 1880, "money_rows": 1000, "money_right": 998, "troubles": 20, "promises": 12, "promises_kept": 11, "sudden_changes": 1}
        s = PW.score(f, full(), DAY)
        self.assertEqual(s["parts"], {"reliability": 80, "speed": 83, "accuracy": 80, "impact": 50, "compliance": 100, "contract": 58, "ease": 75})
        self.assertEqual((s["score"], s["suggest"]), (76, "improve"))       # 7,675 points of 100
        self.assertEqual(PW.score({**f, "money_rows": 0, "money_right": 0, "promises": 0, "promises_kept": 0}, full(), DAY)["score"], 77)   # 6,185 of 80
        self.assertEqual(PW.score({**f, "requests": 19, "answered": 19, "in_time": 19}, full(), DAY)["score"], None)
        self.assertEqual(PW.score(f, {}, DAY)["parts"]["compliance"], 0)

    def test_the_best_never_rewards_an_easy_going_partner(self):
        """Price 80 beside 100: 1000 and 800 points a piece; the figure for people is who got an answer, whatever the answer was."""
        facts = {"a": {"price": 100, "speed": 1000, "finished_bp": 9000}, "b": {"price": 80, "speed": 2000, "finished_bp": 9000}}
        self.assertEqual(PW.best(["b", "a"], facts), ["a", "b"])            # a: 24,000 + 30,000; b: 30,000 + 15,000; both + 36,000
        self.assertEqual(PW.best(["b", "a", "new"], facts), ["a", "b", "new"])
        self.assertNotIn("passed", json.dumps(PW.R["best"]))


class InTheCloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.w = self.p.partner_watch; self.hub = self.w.hub; self.hub.clock = lambda: DAY * 86400 + 43200
        self.a, self.b = self.live(), self.live()

    def live(self):
        """A connection already live, with every paper checked by a second person."""
        cid = self.hub.db.execute("insert into pc_conn(provider,slot,country,step,refs,test_ok,live_ok,contract_ref,approvals,created,updated) values('x',?,?,'live','{}',1,1,'LODOC-1','[]',0,0)", (SLOT, CC)).lastrowid
        for k in ("licence", "contract", "data_terms"):
            self.w.file("ana", "partner_manager", cid, k, "LODOC-1", DAY + 400 if k != "data_terms" else 0, DAY)
            self.w.sign(*(("ben", "security_reviewer") if k == "data_terms" else ("lea", "legal_reviewer")), cid, k)
        return cid

    def events(self, *types): return [e["payload"] for e in self.p.c.store.of(COMPANY, *types)]

    def route(self): self.assertEqual((self.w.propose("ana", "partner_manager", SLOT, CC, [self.a, self.b]), self.w.approve("ana", "partner_manager", SLOT, CC), self.w.approve("ben", "security_reviewer", SLOT, CC)), ("", "same_person", ""))

    def test_the_partner_goes_down_at_midday(self):
        """CHK-20: 600 checks, the first partner falls silent at the 200th; none is lost, none is done twice."""
        self.route(); got, down = {}, []
        for n in range(600):
            q = f"q{n}"; got[q] = self.w.send(q, SLOT, CC, DAY); silent = n >= 200 and got[q] == self.a
            r = self.w.answer(q, "silent" if silent else "ok", AT + n // 60)
            if r: down.append((n, r))
        self.assertEqual(down, [(204, {"from": self.a, "to": self.b})])     # five silent ones in a row: numbers 200 to 204
        self.assertEqual((sum(1 for i in got.values() if i == self.a), sum(1 for i in got.values() if i == self.b)), (205, 395))
        self.assertEqual([self.w.send(f"q{n}", SLOT, CC, DAY) for n in range(200, 205)], [self.a] * 5)   # lost answers are looked up where they are
        self.assertEqual(self.events("partner.failover"), [{"place": f"{SLOT}|{CC}", "connection": self.a, "to": self.b}])

    def test_nobody_left_everything_waits_in_order(self):
        self.route()
        for c in (self.a, self.b): self.assertEqual(self.w.pause("ben", "security_reviewer", c, AT), "")
        self.assertEqual([self.w.send(f"q{n}", SLOT, CC, DAY) for n in (1, 2, 3, 2)], [None] * 4)
        self.assertEqual(self.w.back("ana", "partner_manager", self.b), "try_first")
        for _ in range(3): self.w.tried(self.b, "ok", AT)
        self.assertEqual(self.w.back("ana", "partner_manager", self.b), ""); self.assertEqual(self.w.waiting_go(DAY), [["q1", self.b], ["q2", self.b], ["q3", self.b]]); self.assertEqual(self.w.waiting_go(DAY), [])
        self.assertEqual((self.w.routes.reviews(AT + 1440), self.w.routes.reviews(AT + 1441)), ([], [self.a]))

    def test_nothing_moves_to_a_partner_nobody_approved(self):
        for n in range(5): self.w.send(f"q{n}", SLOT, CC, DAY); r = self.w.answer(f"q{n}", "silent", AT)
        self.assertEqual(r, {"from": self.a, "to": None}); self.assertIsNone(self.w.send("q9", SLOT, CC, DAY))

    def test_a_licence_that_ends_stops_new_requests_and_the_service(self):
        end = DAY + 400
        self.assertTrue(self.hub.is_live(SLOT, CC)); self.assertEqual(self.w.usable(end), [self.a, self.b]); self.assertEqual(self.w.usable(end + 1), [])
        self.hub.clock = lambda: (end + 1) * 86400; self.assertFalse(self.hub.is_live(SLOT, CC))
        self.assertEqual([self.w.check(self.a, "licence", d)["result"] for d in (DAY, end, end + 1)], ["passed", "please_check", "not_passed"])
        self.assertFalse(CK.outcome("partner.paper", "ending")["acts_alone"])

    def test_told_once_a_day_before_it_ends(self):
        self.assertEqual(self.w.daily(DAY), []); x = self.w.daily(DAY + 311)                                    # 89 days left
        self.assertEqual([(e["connection"], e["paper"], e["within"]) for e in x], [(self.a, "contract", 90), (self.a, "licence", 90), (self.b, "contract", 90), (self.b, "licence", 90)])
        self.assertEqual(self.w.daily(DAY + 311), []); self.assertEqual(self.events("partner.paper_ending")[0]["to"], ["legal@cruxomni.com", "partners@lynkomni.com"])
        self.w.file("ana", "partner_manager", self.a, "licence", "LODOC-2", DAY + 800, DAY + 311); self.assertEqual([p["paper"] for p in self.w.calendar(DAY + 311) if p["connection"] == self.a], ["contract", "licence"])
        self.assertEqual(self.w.lacking(self.a, DAY + 311), ["licence"])                                       # the new one waits for its second person

    def test_who_may_do_what(self):
        for f in (lambda: self.w.file("lea", "legal_reviewer", self.a, "licence", "L", 0, DAY), lambda: self.w.sign("ben", "security_reviewer", self.a, "licence"), lambda: self.w.pause("ana", "partner_manager", self.a, AT),
                  lambda: self.w.propose("cleo", "support", SLOT, CC, [self.a]), lambda: self.w.decide("ben", "security_reviewer", self.a, "keep", "ok")):
            self.assertRaises(PermissionError, f)
        self.w.file("ola", "owner", self.a, "licence", "LODOC-3", 0, DAY); self.assertRaises(PermissionError, self.w.sign, "ola", "owner", self.a, "licence")
        for bad in (lambda: self.w.file("ana", "partner_manager", self.a, "licence", "", 0, DAY), lambda: self.w.file("ana", "partner_manager", self.a, "licence", "L", DAY - 1, DAY), lambda: self.w.file("ana", "partner_manager", self.a, "secret", "L", 0, DAY)):
            self.assertRaises(ValueError, bad)

    def test_going_live_needs_the_papers(self):
        cid = self.hub.db.execute("insert into pc_conn(provider,slot,country,step,refs,test_ok,live_ok,contract_ref,approvals,created,updated) values('pawapay','momo_mtn','UG','contract_signed','{}',1,1,'LODOC-1','[]',0,0)").lastrowid
        with self.assertRaisesRegex(ValueError, "every needed paper"): self.hub.approve("ana", "partner_manager", cid)

    def test_scorecards_each_hour_and_beside_each_other(self):
        self.w.figures(self.a, requests=2000, answered=1960, in_time=1880, money_rows=1000, money_right=998, troubles=20, promises=12, promises_kept=11, sudden_changes=1)
        self.w.figures(self.b, requests=100, answered=100, in_time=100)
        self.w.hourly(DAY); self.w.hourly(DAY)
        self.assertEqual(self.w.beside(self.a), [(self.b, 100), (self.a, 76)]); self.assertEqual(len(self.events("partner.scored")), 2)
        self.w.new_month(); s = self.w.hourly(DAY)[self.a]; self.assertEqual((s["score"], s["before"]), (None, 76))
        self.w.decide("ana", "partner_manager", self.a, "improve", "Slow in the evenings"); self.assertEqual(self.events("partner.decided"), [{"connection": self.a, "what": "improve", "why": "Slow in the evenings", "by": "ana"}]); self.assertRaises(ValueError, self.w.figures, self.a, requests=1.5); self.assertRaises(ValueError, self.w.decide, "ana", "partner_manager", self.a, "keep", " ")

    def test_the_log_never_holds_a_key_or_a_request(self):
        self.route(); self.w.send("customer-request-77", SLOT, CC, DAY)
        log = json.dumps([e for e in self.p.c.store.since(COMPANY)]); self.assertNotIn("customer-request-77", log); self.assertNotIn("secret://", log)


if __name__ == "__main__":
    unittest.main()
