"""The meaning finder on the shop's own computer: only choices, only where Zap finds nothing, and never in the way."""
import json, os, stat, sys, tempfile, unittest

from core import rian_zap as Z
from services import rian_host as H
from services.rian_meaning import F, Finder, MOST, Meaning
from services.rian_program import Program

PACK = [{"id": "refund", "qs": ["How do I give money back?", "Return a payment"], "a": "Open the sale and choose Refund.", "source": "help"},
        {"id": "pos-price", "qs": ["What does LynkPOS cost?"], "a": "From $0 a month.", "source": "help"},
        {"id": "again", "qs": ["Undo a sale"], "a": "Open the sale and choose Refund.", "source": "help"}]
TOPICS = ({"money", "back", "reimburse", "payment", "undo"}, {"cost", "lynkpos"}, {"weather", "rain"})
NOW = {"ai": True, "online": False, "tasks": True}


class Reads:
    """Stands in for the model: a text is as near as the topics it shares."""
    def __init__(self): self.read = []

    def encode(self, texts):
        self.read.append(len(texts))
        return [[len(set(Z.words(t)) & topic) for topic in TOPICS] for t in texts]


def ask(question, near):
    return Z.ask(question, Z.index([]), Z.index([]), Z.index(PACK, True), NOW, near)


class RianMeaning(unittest.TestCase):
    def test_offers_a_choice_where_zap_finds_nothing(self):
        r = Reads(); m = Meaning(r.encode, {"en": PACK}); q = "Reimburse someone"
        self.assertEqual("none", ask(q, ())["kind"])
        a = ask(q, m.near(q, "en"))
        self.assertEqual(("close", ["refund"], None), (a["kind"], [o["id"] for o in a["options"]], a["a"]))             # one of two with the same answer, and no answer by itself
        m.near(q, "en"); self.assertEqual([4, 1, 1], r.read)                                                             # the ready questions are read once

    def test_never_changes_what_zap_is_sure_of_and_never_mixes_products(self):
        m = Meaning(Reads().encode, {"en": PACK}); q = "What does LynkPOS cost?"
        self.assertEqual(ask(q, ()), ask(q, m.near(q, "en")))
        q = "LynkCRM cost"; self.assertTrue(m.near(q, "en")); self.assertNotIn("pos-price", [o["id"] for o in ask(q, m.near(q, "en"))["options"]])

    def test_nothing_near_no_pack_no_question(self):
        m = Meaning(Reads().encode, {"en": PACK})
        for q, lang in (("Will it rain?", "en"), ("Reimburse someone", "fr"), ("", "en"), ("xyz", "en"), (None, "en"), (7, "en")): self.assertEqual([], m.near(q, lang))
        many = Meaning(Reads().encode, {"en": [{"id": str(i), "qs": ["money back"], "a": str(i), "source": ""} for i in range(MOST + 9)]}); self.assertEqual(MOST, len(many.near("money", "en")))

    def test_over_the_shops_computer_and_without_it(self):
        h = H.Host(H.connect(":memory:"), "s", "plus", {"ama": {"role": "cashier", "branch": "Huye"}}, {}, lambda *a: [], lambda: 0); h.switch("owner", True)
        inv = h.invite("owner", "Till", ["ama"])

        def send(blob):
            out = []; h.handle(blob, out.append); return iter(out)
        d = H.Device(inv, send); d.join(inv["code"]); q = "Reimburse someone"
        self.assertEqual([], d.find("ama", q, "en"))
        h.meaning = Meaning(Reads().encode, {"en": PACK}); self.assertEqual("refund", ask(q, d.find("ama", q, "en"))["options"][0]["id"])
        self.assertEqual([], d.find("joe", q, "en"))                                                                     # not a person of this device: silence
        h.meaning = Meaning(lambda texts: [], {"en": PACK}); self.assertEqual([], d.find("ama", q, "en"))                 # a model that fails
        h.meaning = Meaning(lambda texts: 1 // 0, {"en": PACK}); self.assertEqual([], d.find("ama", q, "en"))
        self.assertTrue(h.room.acquire(blocking=False))                                                                  # the room is free again

    def test_the_model_runs_only_here_starts_when_asked_and_gives_its_memory_back(self):
        box = tempfile.TemporaryDirectory(); self.addCleanup(box.cleanup); exe = os.path.join(box.name, "server"); shelf, now, memory, made = [None], [0], [4], []
        with open(exe, "w") as f: f.write(FAKE % sys.executable)
        os.chmod(exe, stat.S_IRWXU)

        def version(step):
            path = os.path.join(box.name, f"{step}.model")
            with open(path, "w") as f: f.write("x")
            shelf[0] = (path, step)

        def make(path, **k): made.append((path, k)); return Program(path, exe, **k)
        f = Finder(lambda: shelf[0], lambda: {"memory_gb": memory[0]}, make, lambda: now[0]); self.addCleanup(f.stop); m = Meaning(f.encode, {"en": PACK}, f.here, f.step)
        self.assertFalse(m.here()); self.assertRaises(OSError, f.encode, ["a"]); version(1); memory[0] = 1; self.assertFalse(m.here()); memory[0] = 4; self.assertTrue(m.here()); self.assertIsNone(f.program)
        texts = ["x" * n for n in range(1, F["at_once"] + 5)]; self.assertEqual([[n, 1] for n in range(1, F["at_once"] + 5)], f.encode(texts))                    # in order, also when they come back mixed
        with open(shelf[0][0] + ".said") as g: said = json.loads(g.readline())
        self.assertIn("--embedding", said); self.assertEqual("mean", said[said.index("--pooling") + 1]); self.assertEqual("127.0.0.1", said[said.index("--host") + 1])
        self.assertTrue(m.near("Undo", "en")); now[0] = F["quiet_s"]; f.tick(); self.assertTrue(f.program.running()); now[0] += F["quiet_s"] + 1; f.tick(); self.assertFalse(f.program.running())
        old = m.ready["en"]; version(2); m.near("Undo", "en"); self.assertEqual(2, len(made)); self.assertIsNot(old, m.ready["en"])                                # a new version reads the ready questions again


FAKE = """#!%s
import http.server, json, os, sys
a = sys.argv
open(a[a.index("-m") + 1] + ".said", "a").write(json.dumps(a[1:]) + "\\n")
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *x): pass
    def do_GET(self): self.send_response(200); self.end_headers()
    def do_POST(self):
        t = json.loads(self.rfile.read(int(self.headers["Content-Length"])))["input"]
        fine = self.path == "/v1/embeddings" and self.headers.get("Authorization") == "Bearer " + os.environ["LLAMA_API_KEY"]
        self.send_response(200 if fine else 401); self.end_headers()
        if fine: self.wfile.write(json.dumps({"data": [{"index": n, "embedding": [len(x), 1]} for n, x in reversed(list(enumerate(t)))]}).encode())
http.server.HTTPServer(("127.0.0.1", int(a[a.index("--port") + 1])), H).serve_forever()
"""


if __name__ == "__main__":
    unittest.main()
