"""LynkOmni's own AI server: the device's word is never enough, nobody goes over an allowance, and a thousand people at once are all told something
(Johnny's task AST-34, with a stand-in model; the real speed waits for the load test)."""
import copy, os, sqlite3, sys, threading, time, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_chat, rian_desk  # noqa: E402
from services.rian_server import SERVER, Server, clean  # noqa: E402

ASK = {"kind": "document", "pages": 1, "lang": "en", "country": "RW"}
WHO = {"role": "owner", "branch": None, "today": 0}


class Model:
    def __init__(self, says="Hello there. ", wait=0.0, broken=False):
        self.says, self.wait, self.broken, self.seen, self.now, self.most, self.lock = says, wait, broken, [], 0, 0, threading.Lock()

    def ask(self, prompt, more=None):
        with self.lock:
            self.now += 1
            self.most = max(self.most, self.now)
            self.seen.append(prompt)
        try:
            time.sleep(self.wait)
            if self.broken:
                raise OSError("gone")
            yield self.says
        finally:
            with self.lock:
                self.now -= 1


def chat(text="Say hello"):
    c = rian_chat.new_chat("c1", "ama", "2027-01-05")
    assert rian_chat.say(c, text, "2027-01-05", True)["ok"]
    return c


def server(model, limit=100_000, off=(), rules=None, clock=time.monotonic):
    s = rian_desk.Ceiling()
    s.set("ola", "owner", limit, "2027-01-01")
    r = copy.deepcopy(SERVER)
    r.update(rules or {})
    return Server(sqlite3.connect(":memory:", check_same_thread=False), model, s, lambda: off, clock, lambda country: "2027-01-05", ["en"], r)


def go(s, account="shop", plan="plus", qid="q1", c=None, **more):
    return s.answer(account, plan, WHO, {**ASK, **more}, qid, c or chat(), "general", "English")


class RianServer(unittest.TestCase):
    def test_an_answer_counts_once_and_an_empty_one_never(self):
        s = server(Model())
        c = chat()
        self.assertEqual({"ok": True, "why": None}, go(s, c=c))
        self.assertEqual(("Hello there.", "volt", "lynkomni_server"), (c["turns"][-1]["text"], c["turns"][-1]["model"], c["turns"][-1]["place"]))
        self.assertEqual({"ok": False, "why": "already"}, go(s))
        self.assertEqual(1, s.use("shop", "plus", "RW")[0]["used"])
        for bad in (Model(says=""), Model(broken=True)):
            s = server(bad)
            self.assertFalse(go(s)["ok"])
            self.assertEqual(0, s.use("shop", "plus", "RW")[0]["used"])

    def test_the_server_decides_again_by_itself(self):
        s = server(Model())
        self.assertEqual([True, True, True, False], [go(s, plan="free", qid=str(n))["ok"] for n in range(4)])       # three a day on Free
        self.assertEqual("day_used", go(s, plan="free", qid="9")["why"])
        self.assertEqual("too_long", go(s, account="b", plan="free", pages=6)["why"])
        self.assertEqual("language", go(s, account="b", lang="rw")["why"])
        self.assertEqual("harmful", go(s, account="b", c={**chat(), "turns": [{"who": "person", "text": "i will kill you"}, chat()["turns"][-1]]})["why"])
        for off in (["model:volt"], ["language:en"], ["country:RW"], ["all"]):
            self.assertEqual("paused", go(server(Model(), off=off))["why"])
        self.assertTrue(go(server(Model(), off=["model:crux", "stock"]))["ok"])

    def test_at_the_limit_free_chats_wait_and_paid_ones_go_on(self):
        s = server(Model(), limit=0)
        self.assertEqual("free_paused", go(s, plan="free")["why"])
        self.assertTrue(go(s, account="b", plan="plus")["ok"])

    def test_the_cost_runs_while_it_is_awake_and_stops_when_it_sleeps(self):
        t = [0]
        s = server(Model(), clock=lambda: t[0])
        go(s)
        t[0] = 100
        s.tick()
        self.assertEqual(6, s.ceiling.spent["2027-01"])                       # 100 s of 250 cents an hour = 6.94 cents; the rest is kept
        t[0] = 5000
        s.tick()
        self.assertEqual(20, s.ceiling.spent["2027-01"])                      # it slept after 300 s: 20.83 cents
        t[0] = 9000
        s.tick()
        self.assertEqual(20, s.ceiling.spent["2027-01"])
        go(s, qid="q2")
        t[0] = 9012
        s.tick()
        self.assertEqual(21, s.ceiling.spent["2027-01"])                      # 0.83 + 12 s (0.83 cents) = 1.66

    def test_what_the_model_never_sees(self):
        m = Model()
        go(server(m), c=chat("Write to ama@contoso.com or +250 788 123 456 or 0788 123 456 about 1 650 000 RWF due 05-12-2026, card 4111 1111 1111 1111"))
        said = m.seen[0]["messages"][-1]["content"]
        for gone in ("contoso.com", "788", "4111"):
            self.assertNotIn(gone, said)
        for kept in ("1 650 000 RWF", "05-12-2026"):
            self.assertIn(kept, said)
        self.assertEqual("Paid 0.75 and 2026-12-25 and 1234567890123", clean("Paid 0.75 and 2026-12-25 and 1234567890123"))

    def test_ast34_a_thousand_people_at_once(self):
        """500 on Free and 500 on Plus, one question each, and one account that sends 30 at once although 20 a day is its share."""
        m = Model(wait=0.004)
        s = server(m, rules={"line": {**SERVER["line"], "most": 1100, "each_account": {"free": 1, "plus": 100, "pro": 6, "max": 12}}})
        out, keep = {}, threading.Lock()

        def one(account, plan, qid):
            r = go(s, account, plan, qid)
            with keep:
                out[(account, qid)] = r
        jobs = [threading.Thread(target=one, args=(f"p{n}", "free" if n % 2 else "plus", "q")) for n in range(1000)] + [threading.Thread(target=one, args=("greedy", "plus", f"g{n}")) for n in range(30)]
        for j in jobs:
            j.start()
        for j in jobs:
            j.join(60)
        self.assertEqual(1030, len(out))                                      # everybody was told something
        self.assertEqual({None, "busy", "day_used"} | {r["why"] for r in out.values()}, {None, "busy", "day_used"})
        self.assertLessEqual(m.most, SERVER["at_once"])
        for n in range(1000):
            self.assertEqual(int(out[(f"p{n}", "q")]["ok"]), s.use(f"p{n}", "free" if n % 2 else "plus", "RW")[0]["used"])
        self.assertEqual(20, s.use("greedy", "plus", "RW")[0]["used"])
        self.assertEqual(20, sum(r["ok"] for (a, _), r in out.items() if a == "greedy"))
        self.assertGreater(sum(r["ok"] for r in out.values()), 900)
        self.assertEqual((0, [], {}), (s.running, s.line, s.held))

    def test_a_voice_message_never_takes_a_place_from_a_chat_and_stops_at_the_limit(self):
        from unittest import mock
        from services import rian_speech
        s, inside, go_on = server(Model(), rules={"at_once": 3}), threading.Semaphore(0), threading.Event()

        def slow(samples, lang, models):
            inside.release(); go_on.wait(5)
            return {"ok": True, "text": "ok", "look": []}
        with mock.patch.object(rian_speech, "hear", slow):
            t = [threading.Thread(target=s.hear, args=([1], "ja", {})) for _ in range(2)]
            for x in t: x.start(); inside.acquire()
            self.assertEqual("busy", s.hear([1], "ja", {})["why"])                                     # two at once at most
            self.assertTrue(go(s)["ok"])                                                               # the third place answers a chat meanwhile
            go_on.set()
            for x in t: x.join()
            self.assertTrue(s.hear([1], "ja", {})["ok"]); self.assertEqual((0, 0), (s.running, s.hearing))
            self.assertEqual("paused", server(Model(), limit=0).hear([1], "ja", {})["why"])
        self.assertEqual(1, s.use("shop", "plus", "RW")[0]["used"])                                    # the chat counted, no voice message did

    def test_the_load_test_counts_by_hand(self):
        from tools.assist import load_try as T
        self.assertEqual((3, 4, None), (T.part([1, 2, 3, 4], 5000), T.part([4, 3, 2, 1], 9500), T.part([], 5000)))
        r = T.run(Model(wait=0.05), 10, 5, 3600)                              # two rounds of five: at least 0.1 s, at 1 cent a second
        self.assertEqual((10, 10, {}), (r["people"], r["answered"], r["not_answered"]))
        self.assertTrue(0.05 <= r["first_words_half"] <= r["whole_half"] <= 1)
        self.assertTrue(10 <= r["cents_for_1000"] <= 100)                     # 0.1 s for ten answers is 0.01 s, so 0.01 cents each: 10 for a thousand

    def test_a_full_line_says_so_at_once_and_nothing_is_counted(self):
        s = server(Model(wait=0.3), rules={"at_once": 1, "line": {**SERVER["line"], "most": 1, "wait_most_s": 0.05}})
        first = threading.Thread(target=go, args=(s, "a", "plus", "q"))
        first.start()
        time.sleep(0.1)
        at = time.monotonic()
        self.assertEqual("busy", go(s, "b", "plus", "q")["why"])              # waited its 0.05 s in line
        self.assertLess(time.monotonic() - at, 0.2)
        self.assertEqual(0, s.use("b", "plus", "RW")[0]["used"])
        first.join()


if __name__ == "__main__":
    unittest.main()
