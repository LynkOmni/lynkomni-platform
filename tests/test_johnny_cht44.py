"""Johnny's CHT-44: 500 outside assistants write for real people through LynkDev's own door. Each is marked, limited, waits for its person's yes and
never agrees to a price alone. Sample people and test money; every expected figure is worked out beside it (TST-001)."""
import json
import unittest

from core import chat_world as W
from services.platform import Platform

T = 1_800_000_000                      # 15 January 2027, 08:00 UTC
META = {"io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}}
START, WRITE, SHOP, N = "chat:conversations.write", "chat:messages.write", "shop-1", 500


class OutsideAssistants(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.d = self.p.developers; self.d.gate = lambda *a: None; self.g = self.d.agents
        self.p.account.ways.step_up_valid = lambda token, action, now=None, person=None: token == "fresh"

    def helper(self, i):
        who = f"person-{i}"; self.p.billing.set_plan(who, "lynkdev", "starter"); app = self.d.create_app(who, f"Helper {i}", [START, WRITE], now=T)
        a = self.g.make(app, who, f"Helper {i}", [START, WRITE], business=SHOP, token="fresh", now=T); self.d.allow(SHOP, app, [START, WRITE], "owner-1", now=T)
        return {**a, "who": who, "app": app}

    def use(self, a, name, args, now=T):
        st, r = self.g.answer(a["key"], {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args, "_meta": META}}, now=now); self.assertEqual(st, 200); return r["result"]["structuredContent"]

    def ask(self, a, text, customer=None, now=T):
        return self.use(a, "chat_conversations_make", {"fields": {"channel": "chat", "customer": customer or a["who"], "text": text, "lang": "en"}}, now)

    def test_500_assistants_are_marked_and_wait_for_their_person(self):
        box = self.p.contact.of(SHOP); hs = [self.helper(i) for i in range(N)]
        for i, a in enumerate(hs): self.assertEqual(self.ask(a, f"Is the lamp still there? (sample {i})")["state"], "waiting")
        self.assertEqual(len(box.convs), 0, "nothing is written before the yes")
        yes = 0
        for i, a in enumerate(hs):
            with self.assertRaises(PermissionError): self.g.decide(a["agent"], 1, hs[i - 1]["who"], True, T + 1)
            r = self.g.decide(a["agent"], 1, a["who"], i % 5 != 0, T + 1); yes += r["state"] == "done"      # one person in five says no
            if i % 5 == 0: self.assertEqual(r["state"], "refused")
            else:
                with self.assertRaises(KeyError): self.g.decide(a["agent"], 1, a["who"], True, T + 2)          # a yes counts once
        self.assertEqual((yes, len(box.convs)), (400, 400))                                                  # 500 less 100
        for c in box.convs.values():
            m = box.of(c["id"]); self.assertEqual((len(m), m[0]["helper"], c["tags"]), (1, f"Helper {c['customer'].split('-')[1]}", ["outside_assistant"]))
        self.assertEqual(len({c["customer"] for c in box.convs.values()}), 400)

    def test_none_can_agree_pay_or_write_for_someone_else(self):
        a = self.helper(1); names = [t["name"] for t in self.g.answer(a["key"], {"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {"_meta": META}}, now=T)[1]["result"]["tools"]]
        self.assertFalse([n for n in names if any(w in n for w in ("agree", "pay", "sign", "price", "contact"))], names)
        for act in W.TRUST["helper_never"]: self.assertEqual(self.p.chat_world.helper_may(act), {"ok": False, "why": "person_only"})
        card = self.p.chat_world.propose("shop", a["who"], {"what": "Lamp (sample)", "price": 5000, "currency": "USD", "quantity": 1, "date": None, "notes": ""}, "2027-01-20", "Africa/Kigali", T // 60)["id"]
        self.assertEqual(self.p.chat_world.say_yes(card, a["agent"], 1, T // 60)["why"], "missing"); self.assertIsNone(self.p.chat_world.agreement(card, a["who"], T // 60)["price"]); self.assertEqual(self.p.chat_world.say_yes(card, a["who"], 1, T // 60)["state"], "agreed")
        self.ask(a, "Hello (sample)", "person-9"); r = self.g.decide(a["agent"], 1, a["who"], True, T + 1); self.assertEqual(r["state"], "failed"); self.assertIn("only for the person it works for", json.dumps(r["answer"])); self.assertEqual(len(self.p.contact.of(SHOP).convs), 0)

    def test_the_day_has_an_end_and_one_that_writes_too_much_slows_nobody_else(self):
        a, b = self.helper(1), self.helper(2); per = W.TRUST["helper_a_day"]; self.p.chat_world.db.execute("insert into cw_helper values(?,?,?)", (a["agent"], int(__import__("time").time() // 86400), per - 1))
        for n in (1, 2): self.ask(a, f"Message {n} (sample)")
        self.assertEqual([self.g.decide(a["agent"], n, a["who"], True, T + 1)["state"] for n in (1, 2)], ["done", "failed"]); self.ask(b, "Hello (sample)"); self.assertEqual(self.g.decide(b["agent"], 1, b["who"], True, T + 1)["state"], "done")
        self.g.stop(b["agent"], b["who"], T + 2); self.assertEqual(self.g.answer(b["key"], {"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {"_meta": META}}, now=T + 3)[1]["result"]["tools"], [], "its person stops it at once")


if __name__ == "__main__":
    unittest.main()
