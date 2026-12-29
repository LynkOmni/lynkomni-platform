"""SWITCHES in the cloud (owner, 29 December 2026): kept over a restart, asked by the front door of every API, told to the owner."""
import json, os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from services import billing as B
from services.control import COMPANY
from services.platform import Platform
from services.switches import HOME, STAYS, ServiceSwitches

T = 1798531200.0            # a whole minute
ASK = {"by": "ama", "what": "inv", "to": "look", "why": "Faster search", "minutes": 60}


class Cloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.s = self.p.switches; self.d = self.p.developers; self.d.gate = lambda *a: None; self.p.account.ways.step_up_valid = lambda *a, **k: True
        for w, r, by in (("own", "owner", "own"), ("ama", "status_lead", "own"), ("ben", "engineer_on_call", "own")): self.s.set_staff(w, r, by)
        for m, land in (("shop", "RW"), ("cafe", "KE")): self.p.register(m, land); self.p.billing.set_plan(m, "lynkinv", "max"); self.p.billing.set_plan(m, "lynkcrm", "max")
        self.p.billing.set_plan("dev", "lynkdev", "enterprise"); self.scopes = ["invoicing:invoices.read", "invoicing:invoices.write", "crm:contacts.read"]
        self.app = self.d.create_app("dev", "Books", self.scopes, now=T)
        for m in ("shop", "cafe"): self.d.allow(m, self.app, self.scopes, m, now=T)
        self.key = self.d.new_key(self.app, "dev", "live", token="x", now=T)["key"]; self.n = 0
    def ask(self, scope, method="GET", m="shop", at=T, body=None):
        self.n += 1; a, r = scope.split(":"); return self.d.call(self.key, scope, m, method, f"/v1/{a}/{r.rsplit('.', 1)[0]}", body, f"k{self.n}" if method != "GET" else None, now=at)
    def off(self, now=T, **k):
        x = {**ASK, **k}; self.assertTrue(self.s.switch(x, now=now)["ok"]); self.assertTrue(self.s.answer(x["what"], "ben", True, now=now)["ok"])

    def test_every_service_has_a_switch(self):
        self.assertEqual([f for f in B.SERVICES if f not in HOME], [])
    def test_read_only_stops_what_changes_and_nothing_else(self):
        self.assertEqual(self.ask("invoicing:invoices.read")["status"], 200); self.off()
        self.assertEqual(self.ask("invoicing:invoices.read")["status"], 200)
        r = self.ask("invoicing:invoices.write", "POST", at=T + 600)                        # 10 of the 60 minutes have passed: 50 are left
        self.assertEqual((r["status"], r["body"]["error"]["code"], r["headers"]["Retry-After"]), (503, "maintenance", "3000"))
        self.assertEqual(self.ask("crm:contacts.read")["status"], 200)
    def test_off_for_one_country_and_open_again(self):
        self.off(to="off", countries=["RW"])
        self.assertEqual([self.ask("invoicing:invoices.read", m=m)["status"] for m in ("shop", "cafe")], [503, 200])
        self.assertFalse(self.s.open("inv", "ama", "everyone", False, now=T)["ok"], "the checks come first")
        self.assertTrue(self.s.open("inv", "ama", "everyone", True, now=T)["ok"]); self.assertEqual(self.ask("invoicing:invoices.read")["status"], 200)
    def test_everything_off_and_what_stays_on(self):
        self.off(what="everything", to="off")
        self.assertEqual([self.ask(x)["status"] for x in ("invoicing:invoices.read", "crm:contacts.read")], [503, 503])
        self.assertIsNone(self.s.door("lynkvcard", "RW", True, STAYS["cards:cards.freeze_request"], T)); self.assertIsNotNone(self.s.door("lynkvcard", "RW", True, "", T))
    def test_late_says_a_minute(self):
        self.off(to="off"); self.assertEqual(self.ask("invoicing:invoices.read", at=T + 61 * 60)["headers"]["Retry-After"], "60")
    def test_kept_over_a_restart(self):
        self.off(to="off"); again = ServiceSwitches(self.p); self.assertEqual(again.door("lynkinv", "RW", False, now=T), 3600)
    def test_an_emergency_nobody_confirmed_is_told_once(self):
        self.assertTrue(self.s.switch({**ASK, "to": "off", "emergency": True}, now=T)["ok"]); self.assertEqual(self.ask("invoicing:invoices.read")["status"], 503)
        self.assertEqual([self.s.tell_owner(T + 60 * n) for n in (14, 15, 16)], [[], ["inv"], []])
        self.assertEqual(self.s.confirm("inv", "ama", now=T)["why"], ["second_same"]); self.assertTrue(self.s.confirm("inv", "ben", now=T + 1000)["ok"])
    def test_an_open_vote_is_never_cut_off(self):
        self.p.vote.votes.put("v", {"id": "v", "state": "open"}); self.assertEqual(self.s.switch({**ASK, "what": "everything", "to": "off"}, now=T)["why"], ["open_votes"])
    def test_nobody_switches_without_proving_who_they_are(self):
        self.p.account.ways.step_up_valid = lambda token, action, now=None, person=None: (token, action, person) == ("t", "service_switch", "ama")
        self.assertEqual(self.s.switch(ASK, "wrong", now=T)["why"], ["step_up"]); self.assertEqual(self.s.X.log, []); self.assertTrue(self.s.switch(ASK, "t", now=T)["ok"])
        for r in (self.s.answer("inv", "ben", True, "t", now=T), self.s.confirm("inv", "ben", "t", now=T), self.s.open("inv", "ben", "staff", True, "t", now=T)): self.assertEqual(r["why"], ["step_up"])
    def test_what_runs_now_is_shown(self):
        self.p.vote.votes.put("v", {"id": "v", "state": "open"}); ev = lambda t, i, **k: self.p.c.store.append("shop", "server", t, {"payment_id": i, **k})
        import time; now = time.time()
        for i in ("a", "b", "c"): ev("PaymentRecorded", i, status="pending_confirmation")
        ev("PaymentStatusChanged", "b", to_status="confirmed"); ev("PaymentRecorded", "cash", status="cash_received")
        self.assertEqual(self.s.running(now), {"open_votes": 1, "payments_waiting": 2, "deliveries_on_the_way": 0})
        self.assertEqual(self.s.running(now + 90000)["payments_waiting"], 0, "a day later nobody waits for it")
    def test_messages_wait_and_go_in_order(self):
        N = self.p.notifier; say = lambda i, **k: N.notify("booking_new", "una", i, T + 60, business="shop", country="RW", **k)
        import json as J; kinds = {k["id"]: k for k in J.load(open(os.path.join(ROOT, "catalog", "messages.v1.json"), encoding="utf-8"))["kinds"]}
        low = next(k for k, v in kinds.items() if v["area"] == "bookings" and v["priority"] == "normal" and v["basis"] != "opt_in" and v["group"] == "none"); high = next(k for k, v in kinds.items() if v["area"] == "bookings" and v["priority"] == "high")
        self.off(what="booking", to="off"); put = lambda kid, i, **k: N.notify(kid, "una", i, T + 60, business="shop", **k)
        self.assertEqual([put(low, "1")["reason"], put(low, "2", until=T + 120)["reason"]], ["maintenance"] * 2); self.assertNotEqual(put(high, "3", consent=True).get("reason"), "maintenance", "an important one never waits")
        n = len(N.lines); self.s.open("booking", "ama", "staff", True, now=T + 600); self.assertEqual(len(N.held), 2, "staff look first")
        self.s.open("booking", "ama", "country", True, country="RW", now=T + 700); self.assertEqual((len(N.held), len(N.lines) - n), (0, 1), "the one whose hour has passed is not sent")
    def test_automations_wait_and_clock_runs_do_not_pile_up(self):
        from services.flow import REGISTER
        a = next(x for x in REGISTER.values() if x["family"] == "lynkinv" and not x.get("always_on")); ran = []; F = self.p.flow; F.handlers[a["id"]] = lambda f, m, p, t: ran.append((p["n"], t)) or {}; F.set_on("shop", a["id"])
        self.off(to="off"); [F._run({**a, "trigger": "event:X"}, "shop", {"n": n}, f"e{n}", now=T + n) for n in (1, 2)]; self.assertEqual(ran, [])
        [F._run({**a, "trigger": "schedule:daily"}, "cafe", {"n": n}, f"daily:{n}", now=T + n) for n in (3, 4)]; self.assertEqual(self.p.db.execute("select count(*) from flow_held").fetchone()[0] if hasattr(self.p, "db") else F.db.execute("select count(*) from flow_held").fetchone()[0], 3)
        F.set_on("cafe", a["id"]); [self.s.open("inv", "ama", x, True, country="RW" if x == "country" else "", now=T + 600) for x in ("staff", "country")]; self.assertEqual([n for n, _ in ran], [1, 2], "Kenya is still off")
        self.s.open("inv", "ama", "everyone", True, now=T + 700); self.assertEqual([n for n, _ in ran], [1, 2, 4]); self.s.after_open(T + 800); self.assertEqual(len(ran), 3)
    def test_notices_to_outside_apps_wait_and_no_try_is_counted(self):
        self.assertFalse(self.d._waits("InvoiceIssued", "shop", T)); self.off(to="off"); self.assertTrue(self.d._waits("InvoiceIssued", "shop", T)); self.assertFalse(self.d._waits("SaleRecorded", "shop", T))
        self.off(what="crm", to="look"); from core import developers as D; ev = next((t for t, e in D.EVENTS.items() if e["api"] == "crm"), None)
        if ev: self.assertFalse(self.d._waits(ev, "shop", T), "read only: what is only told goes on")
    def test_tell_me_is_told_once_and_only_when_ready(self):
        got = []; real = self.p.notifier.notify; self.p.notifier.notify = lambda kid, who, *a, **k: got.append((kid, who, k["lang"])) or real(kid, who, *a, **k)
        self.assertFalse(self.s.tell("inv", "una", "RW", now=T)["asked"], "it is open"); self.off(to="off")
        for _ in (1, 2): self.assertTrue(self.s.tell("inv", "una", "RW", "fr", now=T)["asked"])
        self.s.tell("inv", "kai", "KE", now=T); self.s.tell("inv", "leo", "RW", now=T); self.s.untell("inv", "leo")
        self.s.open("inv", "ama", "staff", True, now=T + 60); self.assertEqual(got, []); self.s.open("inv", "ama", "country", True, country="RW", now=T + 120); self.assertEqual(got, [("service_back", "una", "fr")])
        self.s.open("inv", "ama", "everyone", True, now=T + 180); self.assertEqual([g[1] for g in got], ["una", "kai"])
    def test_the_pages_never_say_who(self):
        self.off(to="off"); p = self.s.public("RW", T); self.assertEqual(list(p), ["inv"]); self.assertEqual((p["inv"]["position"], p["inv"]["why"]), ("off", "Faster search"))
        self.assertFalse({"ama", "ben"} & set(json.dumps(p).replace('"', " ").split())); self.assertEqual(self.s.public("RW", T)["inv"]["back_at"], int(T // 60) + 60)
        self.assertEqual([e["type"] for e in self.p.c.store.of(COMPANY, "switch.asked", "switch.switched")], ["switch.asked", "switch.switched"])
    def test_only_the_owner_says_who_may(self):
        for w, r, by in (("ama", "owner", "ama"), ("own", "status_lead", "own"), ("x", "status_lead", "ben")):
            with self.assertRaises(PermissionError): self.s.set_staff(w, r, by)


if __name__ == "__main__":
    unittest.main()
