"""A software helper's proof (LynkCheck, build section 11; leader gap "agents"): core/helper_proof.py and services/helper_proofs.py."""
import json, os, subprocess, tempfile, unittest

from core import checkcodes as C, helper_proof as H
from tests.test_check_cases import Desk, T0
from tools import helper_proof_vectors as V

D, N = 86400, "4f0c9a7be21d5538"
Q = {"nonce": N, "to": "shop.a", "act": "order", "minor": 40000, "currency": "XAF"}


class Rules(unittest.TestCase):
    def test_files_are_current(self):
        for p, t in V.build().items(): self.assertEqual(open(p, encoding="utf-8").read(), t, p)
    def test_a_proof_never_promises_what_no_helper_may(self):
        p = {"v": 1, "id": "0123456789ab", "for": "a.shop", "does": ["ask"], "a_day": 1, "since": T0, "until": T0 + D, "pub": C.public(C.new_key())}; self.assertIsNone(H.problem(p)); self.assertEqual(set(H.HP["does"]) & set(H.HP["never"]), set())
        for k, v in (("does", ["sign"]), ("does", []), ("does", ["ask", "ask"]), ("until", T0 + 366 * D), ("until", T0), ("a_day", 0), ("a_day", True), ("pub", "abc"), ("for", "Mama's"), ("most", {"minor": 1.5, "currency": "XAF"}), ("most", {"minor": 5, "currency": "xaf"})): self.assertEqual(H.problem({**p, k: v}), k, (k, v))


class Cloud(Desk):
    def setUp(self): super().setUp(); self.h = self.p.helper_proofs; self.key = C.new_key()
    def make(self, key=None, **more): return self.h.make(more.pop("m", self.m), more.pop("role", "owner"), "Orders bot", more.pop("does", ["ask", "order"]), more.pop("days", 30), more.pop("a_day", 2), C.public(key or self.key), more.pop("most", {"minor": 50000, "currency": "XAF"}), now=T0)
    def show(self, x, q=Q, at=T0 + 5, key=None, **asked): q = {**q, **asked}; return H.use(key or self.key, x["proof"], q["nonce"], q["to"], q["act"], at, q.get("minor"), q.get("currency")), q
    def ask(self, x, now=T0 + 6, **more): return self.h.check(*self.show(x, at=now - 1, **more), now=now)

    def test_whose_it_is_and_what_it_may(self):
        x = self.make(); r = self.ask(x); self.assertEqual((r["result"], r["native"], r["does"], r["until"]), ("passed", "acts_for", ["ask", "order"], T0 + 30 * D)); self.assertEqual(r["for"], self.p.check_codes._by(self.m)); self.assertNotIn("Orders bot", json.dumps(r) + x["proof"])
        self.assertEqual(self.ask(x)["native"], "not_the_holder")                                                                       # the same number twice
        self.assertEqual(self.ask(x, nonce="a" * 16, act="book")["native"], "not_allowed"); self.assertEqual(self.ask(x, nonce="b" * 16, minor=50001)["native"], "over_limit"); self.assertEqual(self.ask(x, nonce="c" * 16)["native"], "acts_for")
        self.assertEqual(self.ask(x, nonce="d" * 16)["native"], "over_limit"); self.assertEqual(self.ask(x, nonce="e" * 16, now=T0 + D + 6)["native"], "acts_for")                    # 2 a day; the next day is new
        self.assertEqual([u["word"] for u in self.h.record(self.m, "owner", x["id"])], ["acts_for", "not_allowed", "over_limit", "acts_for", "over_limit", "acts_for"]); self.assertEqual([e["payload"]["why"] for e in self.p.c.store.of(self.m, "CheckHelperRefused")], ["not_allowed", "over_limit", "over_limit"])

    def test_one_tap_stops_it(self):
        x = self.make(); self.h.stop(self.m, "manager", x["id"], T0 + 3); self.assertEqual(self.ask(x)["native"], "stopped"); y = self.make(C.new_key()); z = self.make(C.new_key()); self.assertEqual(self.h.stop_all(self.m, "owner", T0 + 9), 2); self.assertEqual({r["state"] for r in self.h.list(self.m, T0 + 9)}, {"stopped"}); self.assertTrue(y and z)
        for f in (lambda: self.h.stop(self.m, "staff", x["id"]), lambda: self.make(role="staff")): self.assertRaises(PermissionError, f)
        self.assertRaises(ValueError, self.h.stop, "another", "owner", x["id"])

    def test_a_thief_and_a_forger(self):
        x = self.make(); self.assertEqual(self.ask(x, key=C.new_key())["native"], "not_the_holder"); self.assertEqual(self.h.check(x["proof"], Q, T0 + 6)["native"], "not_the_holder")
        p = {"v": 1, "id": x["id"], "for": self.p.check_codes._by(self.m), "does": ["order"], "a_day": 9999, "since": T0, "until": T0 + D, "pub": C.public(self.key)}; self.assertEqual(self.h.check(H.use(self.key, H.proof(C.new_key(), p), N, "shop.a", "order", T0 + 5, 40000, "XAF"), Q, T0 + 6)["native"], "unknown")
        self.assertEqual(self.h.record(self.m, "owner", x["id"]), [], "a stranger's try is never written against the owner"); self.assertRaises(ValueError, self.make)                # one key, one proof at a time

    def test_the_plan_counts_both_kinds_of_helper(self):
        self.p.billing.set_plan(self.m, "lynkcheck", "free"); self.make(); self.assertRaises(PermissionError, self.make, C.new_key())                                        # Free: 1

    def test_offline_and_old_records(self):
        x = self.make(); t, q = self.show(x); keys = self.p.check_codes.public_keys(T0); self.assertEqual(H.word(*H.read(t, keys), q, T0 + 6), "not_heard"); self.ask(x); self.h.tick(T0 + 365 * D); self.assertEqual(len(self.h.record(self.m, "owner", x["id"])), 1); self.h.tick(T0 + 366 * D); self.assertEqual(self.h.record(self.m, "owner", x["id"]), [])
        self.assertEqual(self.h.news("ffffffffffff"), {"stopped": True, "today": 0})


class Tool(unittest.TestCase):
    """The one-file tool anyone can run (sdk/helper-check)."""
    HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    def run_it(self, *a, at=None): r = subprocess.run(["node", os.path.join(self.HERE, "web", "site", "developers", "helper-proof", "helper-check.mjs"), *a], capture_output=True, text=True, cwd=at, timeout=60); return r.returncode, r.stdout.strip(), r.stderr.strip()
    @unittest.skipUnless(os.path.isdir(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "ts", "dist", "src")), "made from the compiled TypeScript: ts/test/tools.test.ts checks it where that is built")
    def test_the_file_is_current(self): self.assertEqual(subprocess.run(["node", os.path.join(self.HERE, "sdk", "helper-check", "build.mjs"), "--check"], capture_output=True).returncode, 0)
    def test_a_maker_and_a_shop(self):
        with tempfile.TemporaryDirectory() as d:
            w = lambda n, x: open(os.path.join(d, n), "w", encoding="utf-8").write(x); code, out, _ = self.run_it("key", "h.json", at=d); pub = out.rsplit(" ", 1)[-1]; self.assertEqual((code, len(pub)), (0, 87)); self.assertEqual(self.run_it("key", "h.json", at=d)[0], 2)      # never over an old key
            root = C.new_key(); w("proof.txt", H.proof(root, {"v": 1, "id": "0123456789ab", "for": "mamas.kitchen", "does": ["order"], "most": {"minor": 500, "currency": "EUR"}, "a_day": 1, "since": T0, "until": T0 + D, "pub": pub})); w("keys.json", json.dumps([C.public(root)])); n = self.run_it("nonce", at=d)[1]
            q = ["--nonce", n, "--to", "shop.a", "--act", "order", "--currency", "EUR", "--now", str(T0 + 9)]; w("shown.txt", self.run_it("show", "h.json", "proof.txt", *q, "--minor", "500", at=d)[1])
            code, out, _ = self.run_it("check", "shown.txt", "keys.json", *q, "--minor", "500", at=d); self.assertEqual(code, 3); self.assertIn("@mamas.kitchen", out); self.assertEqual(self.run_it("check", "shown.txt", "keys.json", *q, "--minor", "400", at=d)[0], 1)
            w("shown.txt", open(os.path.join(d, "proof.txt"), encoding="utf-8").read()); self.assertEqual(self.run_it("check", "shown.txt", "keys.json", *q, "--minor", "500", at=d)[0], 1); self.assertEqual(self.run_it("check", at=d)[0], 2)
