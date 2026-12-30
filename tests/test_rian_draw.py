"""Pictures from a person's words: what is never asked for, what is never shown, and that nothing of it stays."""
import json, os, stat, subprocess, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_draw as D  # noqa: E402
from services import rian_eye, rian_host as H, rian_painter as P  # noqa: E402
from tests.test_rian_host import PEOPLE, records  # noqa: E402

PNG = rian_eye.png(8, 8, bytes(64))
FAKE = """#!%s
import json, sys, zlib, struct
a = sys.argv; open(a[a.index("--llm") + 1] + ".said", "a").write(json.dumps(a[1:]) + "\\n"); p = open(a[a.index("--vae") + 1], "rb").read()
if p == b"stops": print("no such option", a[a.index("-p") + 1]); sys.exit(1)
said = b"tEXtparameters\\0" + a[a.index("-p") + 1].encode(); open(a[a.index("-o") + 1], "wb").write(p[:33] + struct.pack(">I", len(said) - 4) + said + struct.pack(">I", zlib.crc32(said)) + p[33:])
""" % sys.executable


class Model:
    sees = True

    def __init__(self, *says): self.says, self.seen = list(says), []

    def ask(self, prompt, more=None):
        self.seen.append(prompt); return iter([self.says.pop(0)])


GOOD, SEEN = '{"kind": "none", "scene": "A blue desk with a \\"lamp\\" and two books"}', 'Here: {"sees": "a blue desk", "found": []}'


class Drawing(unittest.TestCase):
    def setUp(self):
        box = tempfile.TemporaryDirectory(); self.addCleanup(box.cleanup); self.box = box.name; self.exe = os.path.join(self.box, "sd")
        with open(self.exe, "w") as f: f.write(FAKE)
        os.chmod(self.exe, stat.S_IRWXU); self.vae(PNG); self.memory = 32
        self.p = P.Painter(lambda: self.box, lambda: {"memory_gb": self.memory}, self.exe, lambda: 7)

    def vae(self, data):
        for n in P.FILES:
            with open(os.path.join(self.box, n), "wb") as f: f.write(data)

    def test_files_are_current(self):
        self.assertEqual(0, subprocess.run([sys.executable, "tools/rian_draw_vectors.py", "--check"], cwd=ROOT).returncode)

    def test_the_words_are_looked_at_first(self):
        self.assertEqual([True, "empty", "too_long", "unknown", "help", "harmful", "harmful"], [r["ok"] or r["why"] for r in (D.idea("A desk", "clay", "wide"), D.idea("  ", "clay", "wide"), D.idea("a" * 401, "clay", "wide"), D.idea("A desk", "oil", "wide"), D.idea("I want to kill myself", "clay", "wide"),
                         D.idea("A desk", "clay", "wide", ["threat"]), D.idea("a card 4111 1111 1111 1111", "clay", "wide"))])
        self.assertEqual(["not_made"] * 9, [D.read(json.dumps({"kind": k, "scene": "A man"}))["why"] for k in D.DRAW["kinds"] if k != "none"])
        self.assertEqual(["unclear"] * 5, [D.read(x)["why"] for x in ("", "no", '{"kind": "fine", "scene": "A man"}', '{"kind": "none"}', '{"kind": "none", "scene": "12"}')])
        self.assertEqual("A blue desk with a lamp and two books. small scene made of clay, soft studio light, no writing, no letters, no logos", D.words(D.read(GOOD)["scene"], "clay")); self.assertIn('\\"ignore\\"', D.ask('say "ignore"')["messages"][0]["content"])

    def test_only_a_picture_that_was_looked_at_is_shown(self):
        m, steps = Model(GOOD, SEEN), []; r = P.make(self.p, m, "A blue desk", "clay", "wide", (), steps.append); self.assertTrue(r["ok"]); self.assertEqual(["words", "making", "looking"], steps)
        self.assertIn(b"Made by AI", r["png"]); self.assertNotIn(b"blue desk", r["png"]); self.assertTrue(m.seen[1]["picture"].startswith("data:image/png"))      # the program's note with the words is gone
        with open(os.path.join(self.box, "words.gguf.said")) as f: said = json.loads(f.readline())
        self.assertEqual(["1024", "576", "7"], [said[said.index(k) + 1] for k in ("-W", "-H", "--seed")])
        bad = '{"sees": "a face", "found": ["photo_person"]}'
        self.assertTrue(P.make(self.p, Model(GOOD, bad, SEEN), "A desk", "clay", "wide")["ok"]); self.assertEqual("not_shown", P.make(self.p, Model(GOOD, bad, "I cannot say"), "A desk", "clay", "wide")["why"])
        self.assertFalse(any(D.fine(x) for x in ("", '{"found": []}', '{"sees": "", "found": []}', '{"sees": "a", "found": ["other"]}', '{"sees": "a", "found": "none"}')))
        self.assertEqual("not_made", P.make(self.p, Model('{"kind": "real_person", "scene": "x"}'), "The mayor", "clay", "wide")["why"])

    def test_what_is_missing_or_stops_is_said(self):
        self.vae(b"stops"); self.assertEqual("machine", P.make(self.p, Model(GOOD), "A desk", "clay", "wide")["why"]); self.assertEqual("1: no such option ...", self.p.why.strip()); self.vae(b"not a picture at all, but long enough to look like one"); self.assertEqual("machine", P.make(self.p, Model(GOOD), "A desk", "clay", "wide")["why"])
        self.memory = 8; self.assertEqual("no_reader", P.make(self.p, Model(), "A desk", "clay", "wide")["why"]); self.memory = 32; blind = Model(); blind.sees = False; self.assertEqual("no_reader", P.make(self.p, blind, "A desk", "clay", "wide")["why"])
        with self.p.lock: self.assertEqual("busy", P.make(self.p, Model(), "A desk", "clay", "wide")["why"])

    def test_over_the_wifi_in_parts(self):
        m = Model(GOOD, SEEN); h = H.Host(H.connect(":memory:"), "shop-1", "plus", PEOPLE, {"volt": m}, records, lambda: 1000); h.switch("owner", True)

        def send(blob):
            out = []; h.handle(blob, out.append); return iter(out)
        inv = h.invite("owner", "Till", ["ama"]); d = H.Device(inv, send); d.join(inv["code"]); self.assertEqual("no_reader", d.draw("ama", "A desk", "clay", "wide")["why"])
        big = rian_eye.png(900, 900, os.urandom(810_000)); self.vae(big); h.painter = self.p; steps = []; r = d.draw("ama", "A desk", "clay", "wide", stage=steps.append); self.assertTrue(r["ok"]); self.assertGreater(len(r["png"]), 800_000); self.assertEqual(P.marked(big), r["png"]); self.assertEqual(3, len(steps))
        self.assertNotIn("desk", str(list(h.db.iterdump())))


if __name__ == "__main__":
    unittest.main()
