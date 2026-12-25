"""The one-file tracking pass tool (sdk/track-pass), used by a company that has nothing of LynkOmni's, against the cloud's own reading of the pass."""
import json, os, re, stat, subprocess, tempfile, time, unittest

from core import tracking_pass as TP

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TOOL = os.path.join(ROOT, "web", "site", "developers", "tracking-pass", "track-pass.mjs")


class Tool(unittest.TestCase):
    def setUp(self): self.t = tempfile.TemporaryDirectory(); self.d = self.t.name; self.addCleanup(self.t.cleanup)
    def go(self, *a): r = subprocess.run(["node", TOOL, *a], cwd=self.d, capture_output=True, text=True, timeout=60); return r.returncode, r.stdout + r.stderr
    def ok(self, *a): c, o = self.go(*a); self.assertEqual(c, 0, o); return o
    def file(self, n): return json.load(open(os.path.join(self.d, n), encoding="utf-8"))
    def test_two_companies_and_the_cloud_say_the_same(self):
        a = self.ok("key", "a.json", "Boutique Étoile"); b = self.ok("key", "b.json", "Pwani Boats").split(": ")[1].strip(); self.assertNotIn(self.file("a.json")["secret"], a); self.assertEqual(stat.S_IMODE(os.stat(os.path.join(self.d, "a.json")).st_mode), 0o600); self.assertEqual(self.go("key", "a.json", "Again")[0], 2, "a key is never replaced")
        self.ok("start", "a.json", "p.json", "https://etoile.example/goods/1", "3"); self.ok("add", "a.json", "p.json", "handed_over", "--to", b, "--country", "CM", "--place", "Douala"); old = self.file("p.json"); self.ok("add", "b.json", "p.json", "at_hub", "--country", "TZ", "--place", "Zanzibar")
        r = TP.check(self.file("p.json"), int(time.time())); self.assertEqual((r["result"], r["lines"], r["holder"]), ("intact", 3, b)); self.assertEqual(json.loads(self.ok("check", "p.json", "--json"))["holder"], b); self.assertIn("Zanzibar, TZ", self.ok("check", "p.json"))
        json.dump(old, open(os.path.join(self.d, "old.json"), "w")); self.assertIn("3 lines", self.ok("join", "old.json", "p.json", "j.json")); self.ok("epcis", "p.json", "e.json"); self.assertEqual(TP.from_epcis(self.file("e.json"))[0]["https://etoile.example/goods/1"][-1][0], "at_hub")
        bad = self.file("p.json"); bad["lines"][1]["place"] = "Lagos"; json.dump(bad, open(os.path.join(self.d, "bad.json"), "w")); c, o = self.go("check", "bad.json"); self.assertEqual((c, "Line 2" in o), (1, True), o); self.assertEqual(self.go("add", "b.json", "bad.json", "held")[0], 2)
        self.ok("add", "a.json", "p.json", "held"); self.assertEqual(self.go("check", "p.json")[0], 1, "it goes on without a hand-over back")
        for wrong in (["fly"], ["add", "b.json", "p.json", "eaten"], ["check", "none.json"], ["start", "a.json", "p.json", "https://etoile.example/2"]): self.assertEqual(self.go(*wrong)[0], 2, wrong)
    def test_it_never_goes_online_and_is_the_present_one(self):
        with open(TOOL, encoding="utf-8") as f: src = f.read()
        self.assertEqual(set(re.findall(r'from "([^"]+)"', src)), {"node:fs"}); self.assertEqual(re.findall(r"\bfetch\(|WebSocket|XMLHttpRequest|\bimport\(|\brequire\(|child_process|\beval\(", src), [])
        self.assertEqual(subprocess.run(["python3", os.path.join(ROOT, "tools", "tracking_pass_vectors.py"), "--check"], capture_output=True).returncode, 0)
    @unittest.skipUnless(os.path.isdir(os.path.join(ROOT, "ts", "dist", "src")), "made from the compiled TypeScript: ts/test/tools.test.ts checks it where that is built")
    def test_the_published_file_is_the_present_one(self):
        if os.path.isdir(os.path.join(ROOT, "ts", "dist", "src")):                      # compiled only in ci.yml's TypeScript job, which runs the same check
            self.assertEqual(subprocess.run(["node", os.path.join(ROOT, "sdk", "track-pass", "build.mjs"), "--check"], capture_output=True).returncode, 0)


if __name__ == "__main__": unittest.main()
