"""LynkID: what is kept about a person, deleted there, and the privacy checkup (identity/my_data.py, core/my_data.py, catalog/my-data.v1.json),
and the addresses password managers look for (core/addresses.py well_known)."""
import json, os, unittest

from core import addresses, my_data as D
from services.assist_account import AccountAssist
from services.platform import Platform
from tests._signup import confirm_contacts
from tools import my_data_vectors

T0, DAY = 1_800_000_000, 86400


class Kept(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None); self.p = Platform(); self.a = self.p.account; self.d = self.a.my_data
        self.me, self.other = self.person("grace.k"), self.person("omar.d"); self.assist = AccountAssist(self.a)

    def person(self, name):
        p = self.a.begin_sign_up(name, "en", T0, adult_confirmed=True)["person"]; confirm_contacts(self.a, p, T0)
        self.a.finish_sign_up(p, "pk", "Phone", f"pii_{name}_1", f"pii_{name}_2", password="river stones under moonlight", now=T0); return p
    def kind(self, k, now=T0): return next(x for x in self.d.kept(self.me, now) if x["kind"] == k)
    def events(self, t): return [e["payload"] for e in self.p.c.store.of(self.me, t)]

    def test_every_kind_is_shown_with_why_it_stays(self):
        got = self.d.kept(self.me, T0); self.assertEqual([x["kind"] for x in got], list(D.KINDS))
        for x in got: self.assertTrue(x["delete"] != "never" or x["why"] in ("law", "safety"), x["kind"])
        for k in ("sign_ins", "orders", "checks"):
            with self.assertRaises(PermissionError): self.d.delete(self.me, k)

    def test_lynkassists_history_goes_line_by_line_and_by_itself(self):
        for n, l in enumerate(("fr", "de", "en")): self.assist.do(self.me, "change_language", confirmed=True, lang=l, now=T0 + n * 40 * DAY)
        x = self.kind("assist"); self.assertEqual((x["count"], x["lines"][0]["what"]), (3, "change_language"))
        self.assertEqual(self.d.delete(self.other, "assist", [x["lines"][0]["id"]], T0), {"deleted": 0, "stayed": 0})                  # never somebody else's
        self.assertEqual(self.d.delete(self.me, "assist", [x["lines"][0]["id"], "made-up"], T0), {"deleted": 1, "stayed": 0})
        self.assertEqual(self.d.keep_for(self.me, "assist", 90, T0 + 90 * DAY), {"deleted": 1, "stayed": 0}); self.assertEqual(self.kind("assist")["count"], 1)      # 90 days old goes at once
        self.assertEqual(self.d.tick(self.me, T0 + 130 * DAY - 1), 0); self.assertEqual(self.d.tick(self.me, T0 + 130 * DAY), 1)                                     # the one of day 40, on day 130
        self.assertEqual([(e["count"], e["by"]) for e in self.events("HistoryDeleted")], [(1, "self"), (1, "auto"), (1, "auto")])
        for bad in (30, 0, "90", True):
            with self.assertRaises(ValueError): self.d.keep_for(self.me, "assist", bad, T0)
        with self.assertRaises(ValueError): self.d.keep_for(self.me, "sign_ins", 365, T0)

    def test_a_safety_message_stays_until_it_was_read(self):
        n = self.p.notifier; line = lambda area: {"person": self.me, "business": None, "kind": "x", "at": T0, "area": area, "read": False}; n.lines.update(s1=line("security"), o1=line("orders"))
        safe = [x for x in self.kind("messages")["lines"] if x["stays"]]; every = self.kind("messages")["count"]; self.assertTrue(safe and every > len(safe))
        self.assertEqual(self.d.delete(self.me, "messages", None, T0), {"deleted": every - len(safe), "stayed": len(safe)}); self.assertEqual(self.d.tick(self.me, T0 + 400 * DAY), 0)
        [n.lines[x["id"]].update(read=True) for x in safe]; self.assertEqual(self.d.delete(self.me, "messages", None, T0)["deleted"], len(safe))

    def test_a_business_message_is_not_the_persons_to_delete_here(self):
        n = self.p.notifier; line = {"person": self.me, "business": "m1", "kind": "x", "at": T0, "area": "selling", "read": True}; n.lines["b1"] = line
        self.assertNotIn("b1", [x["id"] for x in self.kind("messages")["lines"]]); self.d.delete(self.me, "messages", ["b1"], T0); self.assertIn("b1", n.lines); del n.lines["b1"]

    def test_memory_is_kept_in_the_vault_and_forgotten_at_once(self):
        self.assertTrue(self.d.remember(self.me, "I shop on Saturdays", now=T0)["keep"]); self.assertFalse(self.d.remember(self.me, "card 4111 1111 1111 1111", now=T0)["keep"])
        self.assertEqual(self.d.recall(self.me), ["I shop on Saturdays"]); self.assertNotIn("Saturdays", json.dumps([e["payload"] for e in self.p.c.store.since(self.me)] if hasattr(self.p.c.store, "since") else self.events("AssistMemorySet"), default=str))
        self.d.set_memory(self.me, False, T0); self.assertEqual(self.d.recall(self.me), []); self.assertEqual(self.d.remember(self.me, "x", now=T0)["why"], "memory_off"); self.assertEqual(self.kind("memory")["count"], 1)
        before = self.a.db.execute("select count(*) from pii_vault").fetchone()[0]; self.assertEqual(self.d.delete(self.me, "memory", None, T0)["deleted"], 1); self.assertEqual(self.a.db.execute("select count(*) from pii_vault").fetchone()[0], before - 1)

    def test_ended_sign_ins_go_after_a_year(self):
        self.a.sign_in(self.me, "account", "Phone", "Kigali", T0); self.a.sign_in(self.me, "account", "Laptop", "Kigali", T0); a, b = self.a.sessions(self.me, T0)[:2]
        n = self.kind("sign_ins")["count"]; self.a.revoke_session(self.me, a["tail"], now=T0) if "tail" in a else self.a.sign_out_everywhere(self.me, T0)
        self.d.tick(self.me, T0 + 365 * DAY - 1); self.assertEqual(self.kind("sign_ins")["count"], n); self.d.tick(self.me, T0 + 365 * DAY); self.assertLess(self.kind("sign_ins")["count"], n)

    def test_the_checkup_comes_back_only_when_something_was_added(self):
        c = lambda now=T0: {x["step"]: x["state"] for x in self.d.checkup(self.me, now)}; self.assertEqual(set(c().values()), {"new"}); self.assertEqual(list(c()), D.STEPS)
        for x in D.STEPS: self.d.looked(self.me, x, T0)
        self.assertEqual(set(c().values()), {"fine"}); from identity.account import CONSENT_SCOPES
        i = self.a.grant_consent(self.me, sorted(CONSENT_SCOPES)[0], "clinic", "a reason", 10, T0); self.assertEqual([k for k, v in c().items() if v != "fine"], ["sharing"])
        self.d.looked(self.me, "sharing", T0); self.a.withdraw_consent(self.me, i, now=T0); self.assertEqual(c()["sharing"], "fine")            # one less needs no second look
        self.d.set_memory(self.me, False, T0); self.d.keep_for(self.me, "assist", 90, T0); self.assertEqual((c()["memory"], c()["kept"]), ("changed", "changed"))
        self.assertEqual(c(T0 + 365 * DAY)["name"], "again")

    def test_closing_the_account_takes_it_all(self):
        self.d.remember(self.me, "I shop on Saturdays", now=T0); self.d.looked(self.me, "name", T0); self.d.gone(self.me)
        for t in ("md_memory", "md_settings", "md_looked"): self.assertEqual(self.a.db.execute(f"select count(*) from {t} where person=?", (self.me,)).fetchone()[0], 0)


class Addresses(unittest.TestCase):
    def test_password_and_passkey_managers_find_the_right_page(self):
        w = addresses.well_known; self.assertEqual(w("account.lynkomni.com", "/.well-known/change-password"), {"status": 302, "to": "/security"}); self.assertEqual(w("account.lynkomni.com", "/.well-known/passkey-endpoints")["status"], 200)
        self.assertIsNone(w("account.lynkomni.com", "/.well-known/other")); self.assertIsNone(w("rule", "x")); self.assertIn("/security", addresses.ADDR["account_paths"])

    def test_vectors_are_current(self): self.assertEqual(my_data_vectors.main(True), 0)


if __name__ == "__main__": unittest.main()
