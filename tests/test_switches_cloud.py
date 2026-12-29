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
        x = {**ASK, **k}; self.assertTrue(self.s.switch(x, now)["ok"]); self.assertTrue(self.s.answer(x["what"], "ben", True, now)["ok"])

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
        self.assertTrue(self.s.switch({**ASK, "to": "off", "emergency": True}, T)["ok"]); self.assertEqual(self.ask("invoicing:invoices.read")["status"], 503)
        self.assertEqual([self.s.tell_owner(T + 60 * n) for n in (14, 15, 16)], [[], ["inv"], []])
        self.assertEqual(self.s.confirm("inv", "ama", T)["why"], ["second_same"]); self.assertTrue(self.s.confirm("inv", "ben", T + 1000)["ok"])
    def test_an_open_vote_is_never_cut_off(self):
        self.p.vote.votes.put("v", {"id": "v", "state": "open"}); self.assertEqual(self.s.switch({**ASK, "what": "everything", "to": "off"}, T)["why"], ["open_votes"])
    def test_the_pages_never_say_who(self):
        self.off(to="off"); p = self.s.public("RW", T); self.assertEqual(list(p), ["inv"]); self.assertEqual((p["inv"]["position"], p["inv"]["why"]), ("off", "Faster search"))
        self.assertFalse({"ama", "ben"} & set(json.dumps(p).replace('"', " ").split())); self.assertEqual(self.s.public("RW", T)["inv"]["back_at"], int(T // 60) + 60)
        self.assertEqual([e["type"] for e in self.p.c.store.of(COMPANY, "switch.asked", "switch.switched")], ["switch.asked", "switch.switched"])
    def test_only_the_owner_says_who_may(self):
        for w, r, by in (("ama", "owner", "ama"), ("own", "status_lead", "own"), ("x", "status_lead", "ben")):
            with self.assertRaises(PermissionError): self.s.set_staff(w, r, by)


if __name__ == "__main__":
    unittest.main()
