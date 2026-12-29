"""LynkJobs' paid work in the cloud (section 8B; services/job_work.py, core/jobwork.py): who may do what, whose money it is, what is kept and told."""
import json
import os
import subprocess
import sys
import unittest
from unittest import mock

from tests import test_jobs_cloud as C
from tests.test_job_links import P

DAY, ROOT, T0 = C.DAY, C.ROOT, int(C.T0)
TERMS = {"what": "Shop photos", "currency": "USD", "parts": [{"name": "Ten photos", "amount": 10_010, "due": None}, {"name": "Ten more", "amount": 5_000, "due": None}], "lookDays": 14}


class Partner:
    def __init__(s): s.asked = []
    def step(s, *a): s.asked.append(a); return {"status": "pending"}


class Work(unittest.TestCase):
    told = C.Cloud.told
    def setUp(self):
        C.Cloud.setUp(self); self.w = self.p.job_work; self.w.partner = self.bank = Partner(); self.p.job_links.keep("amina", P, now=T0); self.p.job_links.keep("ben", {**P, "name": "Ben Osei"}, now=T0)
    def ok(self, r): self.assertTrue(r["ok"], r); return r
    def why(self, r, w): self.assertEqual(r.get("why"), w, r)
    def agreed(self, terms=TERMS):
        i = self.ok(self.w.agree("eve", "amina", terms, "RW", m=self.m, now=T0))["id"]; self.ok(self.w.act("amina", "yes", i, 1, now=T0)); return i
    def shift(self, h=24, long=6, **more): f = T0 + h * 3600; return self.ok(self.w.add_shift(self.m, "eve", {"what": "Extra ovens", "from": f, "to": f + long * 3600, "pay": 1001, "per": "hour", "currency": "USD", "way": "cash", "places": 2, "lateOff": 5000, **more}, now=T0))["id"]

    def test_the_same_cases_as_the_device(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "jobwork_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_part_from_paying_in_to_the_workers_hands(self):
        """100.10 for the part. LynkOmni's 5% is 5.005, rounded once to 5.01 and paid by the client on top: 105.11 goes in, 100.10 goes to the worker."""
        i = self.agreed(); self.why(self.w.act("amina", "hold", i, 0, now=T0), "not_yours"); self.assertEqual(self.ok(self.w.act("bo", "hold", i, 0, m=self.m, now=T0))["n"], 10_511); self.assertEqual(self.bank.asked[0][1:5], ("hold", 10_010, 501, "USD"))
        self.why(self.w.act("amina", "deliver", i, 0, "Here they are", now=T0), "not_held"); self.ok(self.w.partner_answer(i, 0, "hold", True, now=T0)); self.why(self.w.partner_answer(i, 0, "hold", True, now=T0), "nothing_waiting")
        self.ok(self.w.act("amina", "deliver", i, 0, "Here they are", now=T0)); self.why(self.w.act("amina", "accept", i, 0, now=T0), "not_yours"); self.ok(self.w.act("eve", "accept", i, 0, m=self.m, now=T0)); x = self.w.mine("amina", now=T0)["works"][0]
        self.assertEqual((x["miles"][0]["state"], x["sums"]["held"], x["sums"]["paid"]), ("accepted", 10_010, 0)); self.ok(self.w.partner_answer(i, 0, "release", True, now=T0)); x = self.w.mine("amina", now=T0)["works"][0]; self.assertEqual(x["sums"], {"whole": 15_010, "held": 0, "paid": 10_010, "back": 0, "planned": 5_000}); self.assertEqual(x["with"], "Umber Bakery")
        self.assertEqual([a[1] for a in self.bank.asked], ["hold", "release"]); self.assertEqual(len({a[0] for a in self.bank.asked}), 2)

    def test_an_own_service_is_ordered_done_and_billed(self):
        """45.00 for the small size, one change included. LynkOmni's 5% is 2.25 on top: 47.25 goes in, 45.00 to Amina, and her bill says 45.00."""
        pack = {"name": "Small", "gets": "Ten photos", "price": 4_500, "days": 3, "changes": 1}; d = {"what": "Photos of food", "words": "Bright and simple", "currency": "USD", "packs": [pack, {**pack, "name": "Full", "price": 9_000, "changes": 2}]}
        self.why(self.w.act("amina", "offer_service", d, now=T0), "place"); v = self.ok(self.w.act("amina", "offer_service", d, country="RW", now=T0))["id"]; self.ok(self.p.job_links.show("amina", {"what": "Wedding bread", "words": "", "link": "https://bread.example/work"}, now=T0))
        f = self.w.find_services("food photos", "RW", now=T0)[0]; self.assertEqual((f["name"], f["shown"][0]["link"], len(f["packs"])), ("Amina Keza", "https://bread.example/work", 2)); self.assertNotIn("worker", f); self.assertEqual(self.w.find_services("bread", now=T0) + self.w.find_services("food", "KE", now=T0), [])
        self.why(self.w.act("amina", "order", v, 0, country="RW", now=T0), "own_work"); i = self.ok(self.w.act("bo", "order", v, 0, "For our bakery", m=self.m, country="RW", now=T0))["id"]; self.assertEqual(self.ok(self.w.act("bo", "hold", i, 0, m=self.m, now=T0))["n"], 4_725); self.w.partner_answer(i, 0, "hold", True, now=T0)
        self.ok(self.w.act("amina", "deliver", i, 0, "Here they are", now=T0)); self.ok(self.w.act("bo", "changes", i, 0, "Brighter please", m=self.m, now=T0)); self.ok(self.w.act("amina", "deliver", i, 0, "Brighter", now=T0)); self.why(self.w.act("bo", "changes", i, 0, "Again", m=self.m, now=T0), "changes")
        self.assertIsNone(self.w.bill("amina", i, 0, now=T0)); self.ok(self.w.act("bo", "accept", i, 0, m=self.m, now=T0)); self.w.partner_answer(i, 0, "release", True, now=T0); b = self.w.bill("amina", i, 0, now=T0); self.assertEqual((b["from"], b["to"], b["amount"], b["fee"]), ("Amina Keza", "Umber Bakery", 4_500, 225)); self.assertEqual(self.w.bill("bo", i, 0, m=self.m, now=T0), b); self.assertIsNone(self.w.bill("ben", i, 0, now=T0))

    def test_an_hourly_week_pays_only_the_time_written(self):
        """20 hours at 10.03 are paid in: 200.60 and 5% on top, 10.03, together 210.63. Written: 2 h 5 min and 3 h, 305 minutes: 10.03 x 305 / 60 = 50.9858, so 50.99 to Amina, share 2.55."""
        i = self.agreed({"what": "Help in the shop", "currency": "USD", "parts": [], "lookDays": 14, "hourly": {"rate": 1_003, "most": 20}}); day = self.p.job_links._seek(T0, "amina")[0].H.today(); self.assertEqual(self.ok(self.w.act("bo", "week", i, day, m=self.m, now=T0))["n"], 21_063); self.w.partner_answer(i, 0, "hold", True, now=T0)
        nxt = self.p.jobs and __import__("core.jobs", fromlist=["add"]).add(day, 1); self.why(self.w.act("amina", "hours", i, 0, [{"day": nxt, "minutes": 180, "words": "Shelves"}], now=T0), "start"); self.why(self.w.act("amina", "deliver", i, 0, "Done", now=T0), "hours")
        self.ok(self.w.act("amina", "hours", i, 0, [{"day": day, "minutes": 125, "words": "Counted the shelves"}, {"day": nxt, "minutes": 180, "words": "Shelves"}], now=T0 + DAY)); self.ok(self.w.act("amina", "deliver", i, 0, "Done", now=T0 + DAY)); self.ok(self.w.act("bo", "accept", i, 0, m=self.m, now=T0 + DAY)); self.assertEqual(self.bank.asked[-1][1:4], ("release", 5_099, 255))
        self.why(self.w.act("amina", "finish", i, now=T0 + DAY), "held"); self.w.partner_answer(i, 0, "release", True, now=T0 + DAY); x = self.w.mine("amina", now=T0 + DAY)["works"][0]; self.assertEqual((x["sums"]["paid"], x["sums"]["back"], x["state"]), (5_099, 14_961, "agreed"))
        e = self.ok(self.w.act("bo", "extra", i, 1_000, "Thank you", m=self.m, now=T0 + DAY)); self.assertEqual(e["n"], 1_050); self.w.partner_answer(i, 1, "hold", True, now=T0 + DAY); self.assertEqual(self.bank.asked[-1][1:4], ("release", 1_000, 50)); self.w.partner_answer(i, 1, "release", True, now=T0 + DAY)
        self.ok(self.w.act("amina", "finish", i, now=T0 + DAY)); self.assertEqual(self.w.mine("amina", now=T0 + DAY)["works"][0]["sums"]["paid"], 6_099); self.assertEqual(self.w.bill("amina", i, 0, now=T0 + DAY)["minutes"], 305)

    def test_the_paid_part_becomes_one_paid_invoice_in_the_workers_own_lynkinv(self):
        cur = self.p.c.profile(self.m)["currency"] if "currency" in self.p.c.profile(self.m) else "RWF"; own = self.p.shared; i = self.ok(self.w.agree("eve", f"m:{self.m}", {**TERMS, "currency": cur}, "RW", now=T0))["id"]; self.ok(self.w.act("bo", "yes", i, 1, m=self.m, now=T0)); self.assertIsNotNone(own)
        self.ok(self.w.act("eve", "hold", i, 0, now=T0)); self.w.partner_answer(i, 0, "hold", True, now=T0); self.ok(self.w.act("bo", "deliver", i, 0, "Here they are", m=self.m, now=T0)); self.why(self.w.to_invoice("bo", self.m, i, 0, now=T0), "not_ended"); self.ok(self.w.act("eve", "accept", i, 0, now=T0)); self.w.partner_answer(i, 0, "release", True, now=T0)
        a = self.ok(self.w.to_invoice("bo", self.m, i, 0, now=T0))["invoice"]; self.assertEqual(self.ok(self.w.to_invoice("bo", self.m, i, 0, now=T0))["invoice"], a); v = self.p.invoicing.inv[a]; self.assertEqual((v["state"], v["total_minor"], v["paid_minor"]), ("paid", 10_010, 10_010)); self.why(self.w.to_invoice("amina", self.m, i, 0, now=T0), "not_allowed")

    def test_nothing_is_paid_in_where_no_partner_is_signed(self):
        i = self.agreed()
        with mock.patch("services.job_work.regions.enabled", lambda c, x: False):
            self.why(self.w.act("bo", "hold", i, 0, m=self.m, now=T0), "coming_soon"); self.assertFalse(self.w.mine("amina", now=T0)["works"][0]["can_pay_in"]); self.why(self.w.add_shift(self.m, "eve", {"way": "provider"}, now=T0), "coming_soon"); self.shift()
        self.assertEqual(self.bank.asked, [])

    def test_a_silent_client_is_told_twice_and_then_the_partner_releases(self):
        """Delivered on 29 December with 14 days to look: told on day 7 and day 12, released on day 14, 12 January."""
        i = self.agreed(); self.w.act("bo", "hold", i, 0, m=self.m, now=T0); self.w.partner_answer(i, 0, "hold", True, now=T0); self.w.act("amina", "deliver", i, 0, "Here they are", now=T0); n = []
        for d in range(1, 16): self.p.flow.tick("daily", [], now=T0 + d * DAY); n.append(len(self.bank.asked))
        self.assertEqual(n, [1] * 13 + [2, 2]); self.assertEqual(self.bank.asked[1][1:3], ("release", 10_010)); self.assertEqual(sorted({x["person"] for x in self.told("work_update") if x["facts"]["step"] == "look"}), ["bo", "eve"])

    def test_an_argument_is_settled_when_both_write_the_same_or_the_partner_decides(self):
        i = self.agreed(); [(self.w.act("bo", "hold", i, k, m=self.m, now=T0), self.w.partner_answer(i, k, "hold", True, now=T0)) for k in (0, 1)]; self.why(self.w.propose("amina", i, 0, 7_000, now=T0), "nothing_waiting")
        for k in (0, 1): self.ok(self.w.act("amina", "argue", i, k, "They asked for more", now=T0))
        self.assertTrue(self.w.propose("amina", i, 0, 7_000, now=T0)["waits"]); self.assertTrue(self.w.propose("bo", i, 0, 6_000, m=self.m, now=T0)["waits"]); self.why(self.w.propose("ben", i, 0, 6_000, now=T0), "not_yours"); self.why(self.w.propose("bo", i, 0, 20_000, m=self.m, now=T0), "amount")
        self.assertEqual(self.ok(self.w.propose("bo", i, 0, 7_000, m=self.m, now=T0))["n"], 3_010); self.assertEqual(self.bank.asked[-1][1:4], ("release", 7_000, 350)); self.w.partner_answer(i, 0, "release", True, now=T0)
        with self.assertRaises(ValueError): self.w.partner_settles(i, 1, 0, " ", now=T0)
        self.ok(self.w.partner_settles(i, 1, 0, "Ann", now=T0)); self.assertEqual(self.bank.asked[-1][1:4], ("return", 5_000, 0)); self.w.partner_answer(i, 1, "return", True, now=T0); s = self.w.mine("bo", m=self.m, now=T0)["works"][0]; self.assertEqual((s["state"], s["sums"]), ("ended", {"whole": 15_010, "held": 0, "paid": 7_000, "back": 8_010, "planned": 0}))

    def test_somebody_needs_work_done_and_takes_one_offer(self):
        n = self.ok(self.w.act("bo", "need", {"what": "Photos of bread", "currency": "USD", "last": "2027-01-20"}, m=self.m, country="RW", now=T0))["id"]; self.why(self.w.act("bo", "need", {"what": "x", "currency": "USD", "last": "2027-01-20"}, m=self.m, now=T0), "place")
        a = self.ok(self.w.act("amina", "bid", n, 9_000, "Ten photos", now=T0))["id"]; self.ok(self.w.act("ben", "bid", n, 8_000, "Eight photos", now=T0)); o = self.w.mine("bo", m=self.m, now=T0)["needs"][0]["offers"]; self.assertEqual([x["name"] for x in o], ["Amina Keza", "Ben Osei"]); self.assertNotIn("amina", json.dumps(o))
        w = self.ok(self.w.act("bo", "take_bid", a, m=self.m, now=T0))["id"]; self.assertEqual(self.w._country(w), "RW"); self.assertEqual([x["facts"]["step"] for x in self.told("work_update", "ben")], ["bid_no"])
        with self.assertRaises(PermissionError): self.w.act("rui", "need", {"what": "x", "currency": "USD", "last": "2027-01-20"}, m=self.m, country="RW", now=T0)
        with self.assertRaises(ValueError): self.w.act("amina", "answer", w, 0, "hold", True, now=T0)

    def test_a_shift_from_the_free_place_to_the_cash(self):
        """Six hours at 10.01: 60.06. One hour less on one side waits for the owner."""
        i = self.shift(); self.assertEqual([(x["business"], x["left"]) for x in self.w.open_shifts("RW", T0)], [("Umber Bakery", 2)]); self.assertEqual(self.w.open_shifts("KE", T0), []); self.ok(self.w.take("amina", i, T0)); self.ok(self.w.take("ben", i, T0)); self.assertEqual(self.w.open_shifts(now=T0), []); self.why(self.w.take("cy", i, T0), "full")
        near = self.shift(h=36, long=4); self.why(self.w.take("amina", near, T0), "rest"); late = self.shift(h=27, long=4); self.why(self.w.take("amina", late, T0), "busy")
        a, b, t = T0 + 24 * 3600, T0 + 30 * 3600, T0 + 31 * 3600; self.assertEqual(self.w.people(self.m, "rui", i, t), []); l = {x["name"]: x["ref"] for x in self.w.people(self.m, "eve", i, t)}; self.assertNotIn("amina", json.dumps(l)); me = l["Amina Keza"]
        self.ok(self.w.my_hours("amina", i, a, b, t)); self.ok(self.w.team_step(self.m, "eve", "hours", i, me, a, b - 3600, now=t)); self.why(self.w.team_step(self.m, "eve", "settle", i, me, 360, "Seen on camera", now=t), "not_allowed"); self.ok(self.w.team_step(self.m, "bo", "settle", i, me, 360, "She stayed to clean", now=t))
        self.assertEqual(self.ok(self.w.team_step(self.m, "eve", "pay", i, me, now=t))["n"], 6_006); self.assertEqual(self.w.mine("amina", now=t)["shifts"][0]["paid"], "sent"); self.why(self.w.paid(self.m, i, me, True, t), "not_yours"); self.ok(self.w.came("amina", i, True, t)); self.assertEqual(self.w.mine("amina", now=t)["shifts"][0]["state"], "paid")

    def test_calling_off_late_still_pays_and_only_the_business_itself_may(self):
        """Called off 8 hours before: half of 60.06, 30.03."""
        i = self.shift(); self.w.take("amina", i, T0); self.why(self.w.call_off("another", "zed", i, T0), "not_allowed"); self.why(self.w.call_off(self.m, "rui", i, T0), "not_allowed"); self.ok(self.w.call_off(self.m, "eve", i, T0 + 16 * 3600)); x = self.w.mine("amina", now=T0)["shifts"][0]; self.assertEqual((x["state"], x["due"]), ("off", 3_003)); self.assertEqual([y["facts"]["step"] for y in self.told("work_update", "amina")], ["shift_off_late"])

    def test_an_agency_brings_somebody_only_with_their_yes_and_their_own_profile(self):
        a = "agency-1"; self.p.business.create(a, "Harbor People", "shop", "RW", "RWF", now=T0); self.p.shared.roles.put(f"{a}|ada", {"role": "owner"}); self.ok(self.j.start(a, "ada", "Harbor People", "RW", agency=True, now=T0)); self.j.business_checked(a, True, ["RW"], now=T0)
        ref = f"{self.m}/{C.Cloud.opened(self)}"; self.why(self.w.forward(a, "ada", ref, "amina", {"early": "yes"}, T0), "no_yes"); self.ok(self.w.agency_yes("amina", a, ref, T0)); r = self.ok(self.w.forward(a, "ada", ref, "amina", {"early": "yes"}, T0)); self.assertEqual(self.j.mine("amina", T0)[0]["ref"], f"{self.m}/{r['id']}"); self.assertEqual(self.j.applications(self.m, "eve", ref.partition('/')[2], T0)[0]["way"], "agency")
        two = f"{self.m}/{C.Cloud.opened(self, title='Night baker')}"; self.assertEqual([x["id"] for x in self.w.agencies(T0)], [a]); self.ok(self.w.agency_yes("amina", a, two, T0)); self.assertEqual([(x["job"], x["name"]) for x in self.w.agency_people(a, "ada", T0)][-1], (two, "Amina Keza")); self.assertEqual(self.w.agency_people(a, "eve", T0), [])
        self.ok(self.w.agency_no("amina", a, two, T0)); self.assertNotIn(two, [x["job"] for x in self.w.agency_people(a, "ada", T0)]); self.why(self.w.forward(a, "ada", two, "amina", {"early": "yes"}, T0), "no_yes")
    act = C.Cloud.act

    def test_nothing_kept_or_told_says_who_or_how_much(self):
        i = self.agreed(); self.w.act("bo", "hold", i, 0, m=self.m, now=T0); self.w.partner_answer(i, 0, "hold", True, now=T0); self.w.act("amina", "deliver", i, 0, "Here they are", now=T0); self.w.take("amina", self.shift(), T0)
        out = "".join(str(tuple(r)) for t in ("jobs_work", "jobs_where", "jobs_settle") for r in self.w.db.execute(f"select * from {t}")) + json.dumps([x["facts"] for x in self.p.notifier.lines.values()]) + json.dumps(self.bank.asked)
        for w in ("amina", "Amina", "Here they are", "Shop photos", self.m): self.assertNotIn(w, out)


if __name__ == "__main__":
    unittest.main()
