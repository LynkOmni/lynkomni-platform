"""The program that runs a model: only for this computer, behind a key, watched, and never started for ever."""
import os, stat, sys, tempfile, unittest, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_chat  # noqa: E402
from services.rian_chat_runner import ChatModel, answer  # noqa: E402
from services.rian_program import STARTS, WITHIN_S, Program  # noqa: E402

FAKE = """#!%s
import http.server, json, os, sys
a = sys.argv
open(a[a.index("-m") + 1] + ".said", "a").write(json.dumps(a[1:]) + "\\n")
if os.path.exists(a[a.index("-m") + 1] + ".bad"): sys.exit(3)
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *x): pass
    def do_GET(self): self.send_response(200); self.end_headers()
    def do_POST(self):
        self.rfile.read(int(self.headers["Content-Length"]))
        fine = self.headers.get("Authorization") == "Bearer " + os.environ["LLAMA_API_KEY"]
        self.send_response(200 if fine else 401); self.end_headers()
        if fine: self.wfile.write(b'data: {"choices":[{"delta":{"content":"Hello"}}]}\\n\\ndata: [DONE]\\n')
http.server.HTTPServer(("127.0.0.1", int(a[a.index("--port") + 1])), H).serve_forever()
""" % sys.executable
ASK = {"system": "", "messages": [{"role": "user", "content": "hi"}]}


class RianProgram(unittest.TestCase):
    def setUp(self):
        box = tempfile.TemporaryDirectory(); self.addCleanup(box.cleanup); self.now = 0
        self.exe, self.model = os.path.join(box.name, "server"), os.path.join(box.name, "a.model")
        for path, text in ((self.exe, FAKE), (self.model, "x")):
            with open(path, "w") as f:
                f.write(text)
        os.chmod(self.exe, stat.S_IRWXU)
        self.p = Program(self.model, self.exe, clock=lambda: self.now); self.addCleanup(self.p.stop)

    def test_it_answers_only_with_its_key_and_only_on_this_computer(self):
        self.assertEqual({"ok": True, "why": None}, self.p.start(20)); self.assertEqual(["Hello"], list(ChatModel(program=self.p).ask(ASK)))
        with self.assertRaises(urllib.error.HTTPError):
            list(ChatModel(self.p.port).ask(ASK))
        with open(self.model + ".said") as f:
            said = f.read()
        self.assertIn('"--host", "127.0.0.1"', said); self.assertIn('"--cache-ram", "0"', said); self.assertNotIn(self.p.key, said)
        self.p.stop(); self.assertFalse(self.p.running()); self.assertEqual("off", self.p.watch()["why"])

    def test_an_answer_that_grew_too_long_stops_after_its_last_whole_sentence_and_can_go_on(self):
        class Long:                                                                                            # a model that reaches its longest answer once
            cut, seen = False, []

            def ask(self, prompt):
                self.cut = not self.seen; self.seen.append(prompt); yield "Know your costs. And th" if self.cut else "Then buy little."
        c, m = rian_chat.new_chat("c", "ama", "2026-12-29"), Long(); rian_chat.say(c, "tips", "2026-12-29", True)
        r = answer(c, m, "ideas", "English", "volt", "device", own=rian_chat.own_words({"length": "short", "about": "I sell desks"}))
        self.assertEqual(({"answered": True, "why": "cut"}, "stopped", "Know your costs."), (r, c["turns"][-1]["state"], c["turns"][-1]["text"])); self.assertIn("I sell desks", m.seen[0]["system"])
        self.assertTrue(rian_chat.go_on(c)); answer(c, m, "ideas", "English", "volt", "device"); self.assertEqual("Know your costs. Then buy little.", c["turns"][-1]["text"])

    def test_after_a_crash_it_starts_again_with_a_new_key_but_not_for_ever(self):
        m = ChatModel(program=self.p); self.p.start(20); key = self.p.key
        self.p.process.kill(); self.p.process.wait(); self.assertTrue(self.p.watch()["ok"]); self.assertNotEqual(key, self.p.key); self.assertEqual(["Hello"], list(m.ask(ASK)))
        for _ in range(STARTS - 2):
            self.p.process.kill(); self.p.process.wait(); self.assertTrue(self.p.watch()["ok"])
        self.p.process.kill(); self.p.process.wait(); self.assertEqual("keeps_stopping", self.p.watch()["why"]); self.assertEqual("keeps_stopping", self.p.start()["why"])
        self.now += WITHIN_S; self.assertTrue(self.p.start(20)["ok"])

    def test_what_is_missing_is_said(self):
        self.assertEqual("no_program", Program(self.model, "no-such-program").start()["why"]); self.assertEqual("no_model", Program(self.model + "x", self.exe).start()["why"])
        with open(self.model + ".bad", "w"):
            pass
        self.assertEqual("machine", self.p.start(20)["why"])


if __name__ == "__main__":
    unittest.main()
