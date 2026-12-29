"""LynkSDK's small projects (29 December 2026): each one is made by the command line tool, as a developer does it, and run beside the practice shop in
all seven languages, without internet. The practice shop has 2 sales of 9,000 and 6,000 cents (15,000 together)."""
import json, os, re, shutil, socket, stat, subprocess, tempfile, time, unittest, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TOOL = os.path.join(ROOT, "cli", "lynkdev.mjs"); BUILT = os.path.join(ROOT, "ts", "dist", "src", "devcli.js")
REG = json.load(open(os.path.join(ROOT, "catalog", "sdk.v1.json"), encoding="utf-8")); NEEDS = {"csharp": "dotnet", "go": "go", "java": "javac", "javascript": "node", "php": "php", "python": "python3", "ruby": "ruby"}
LANGS = [k["id"] for k in REG["kits"] if shutil.which(NEEDS[k["id"]]) and (k["id"] != "php" or b"curl" in subprocess.run(["php", "-m"], capture_output=True).stdout)]


def port():
    with socket.socket() as s: s.bind(("127.0.0.1", 0)); return s.getsockname()[1]


class Written(unittest.TestCase):
    def test_every_project_is_there_in_every_language(self):
        S = REG["samples"]; self.assertEqual(sorted(S["run"]), sorted(k["id"] for k in REG["kits"]))
        want = {f"{lang}/{run['file'].format(id=x['id'], Id=x['id'].capitalize())}" for lang, run in S["run"].items() for x in S["list"]}; home = os.path.join(ROOT, "sdk", "samples")
        self.assertEqual({os.path.relpath(os.path.join(d, f), home) for d, _, l in os.walk(home) for f in l}, want)
        for f in want: text = open(os.path.join(home, f), encoding="utf-8").read(); self.assertIsNone(re.search(r"lk_(test|live)_|lkwh_", text), f); self.assertLess(len(text), 2_600, f)


@unittest.skipUnless(shutil.which("node") and os.path.exists(BUILT), "needs node and the compiled rules (npm test in ts)")
class Projects(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="samples-"); self.env = {**{k: v for k, v in os.environ.items() if not k.startswith("LYNKOMNI")}, "LYNKDEV_HOME": os.path.join(self.dir, "home"), "DOTNET_CLI_TELEMETRY_OPTOUT": "1", "DOTNET_NOLOGO": "1", "PYTHONDONTWRITEBYTECODE": "1"}; self.addCleanup(shutil.rmtree, self.dir, True)
    def tool(self, *a, cwd=None, **env): return subprocess.run(["node", TOOL, *a], cwd=cwd or self.dir, env={**self.env, **env}, capture_output=True, text=True, timeout=170)
    def make(self, sample, lang):
        r = self.tool("sample", sample, lang, "--json"); self.assertEqual(r.returncode, 0, r.stderr); j = json.loads(r.stdout)
        if j["before"]: subprocess.run(j["before"], cwd=j["folder"], check=True, capture_output=True)
        return j["folder"], j["run"].split()[1:]
    def run_it(self, folder, words, *more): return self.tool(words[0], "--port", str(port()), *words[1:], *more, cwd=folder)

    def test_the_sales_are_added_up(self):
        for lang in LANGS:
            with self.subTest(lang): at, run = self.make("sales", lang); r = self.run_it(at, run); self.assertEqual((r.returncode, r.stdout), (0, "USD: 2 sales, 15000 in the smallest unit\n"), r.stderr[-1500:]); self.assertEqual(self.run_it(at, run, "2099-01-01").stdout, "")
    def test_an_invoice_with_and_without_internet(self):
        for lang in LANGS:
            with self.subTest(lang):
                at, run = self.make("invoice", lang); r = self.run_it(at, run); self.assertRegex(r.stdout, r"\AMade P\d+: 1500 USD\n\Z", r.stderr[-1500:])
                off = subprocess.run(run[1:] + ["sample-4", "2500"], cwd=at, env={**self.env, "LYNKOMNI_KEY": "lk_test_x", "LYNKOMNI_BASE": "http://127.0.0.1:9"}, capture_output=True, text=True, timeout=170); self.assertEqual(off.stdout, "No internet. Kept, and sent next time: 1\n", off.stderr[-1500:])
                back = self.run_it(at, run, "sample-4", "700").stdout; self.assertRegex(back, r"\AMade P\d+: 2500 USD\nMade P\d+: 700 USD\n\Z"); no = self.run_it(at, run, "").stdout; self.assertRegex(no, r"\ARefused: .+\n\Z")
    def test_the_notices_arrive_signed_and_a_false_one_is_refused(self):
        for lang in LANGS:
            with self.subTest(lang):
                at, run = self.make("notices", lang); n = port(); url = f"http://localhost:{n}/notices"; words = [w.replace("4242", str(n)) for w in run[2:]]; out = open(os.path.join(self.dir, f"{lang}.txt"), "w+")
                p = subprocess.Popen(["node", TOOL, "run", "--port", str(port()), f"--notices={url}", *words], cwd=at, env={**self.env, "PORT": str(n)}, stdout=out, stderr=subprocess.STDOUT, text=True)
                def said(what, s=90):
                    end = time.time() + s
                    while time.time() < end:
                        if what in open(out.name).read(): return True
                        time.sleep(0.1)
                    return False
                try:
                    up = time.time() + 90
                    while time.time() < up:
                        try: urllib.request.build_opener(urllib.request.ProxyHandler({})).open(urllib.request.Request(url, method="POST", data=b'{"id":"n1","type":"SaleCompleted"}', headers={"LynkOmni-Signature": "t=1,v1=00"}), timeout=10); self.fail("a false notice was taken")
                        except urllib.error.HTTPError as e: self.assertEqual(e.code, 400); break
                        except OSError: time.sleep(0.2)
                    self.assertTrue(said("Refused: not signed by LynkOmni"), open(out.name).read()); self.assertEqual(self.tool("happen", "pos.sales").returncode, 0); self.assertTrue(said("New: ", 30), open(out.name).read())
                    self.assertEqual(open(out.name).read().count("New: "), 1)                                                # one sale, one notice, done once
                finally: p.terminate(); p.wait(30); out.close()
    def test_what_is_in_the_folder(self):
        for lang in LANGS:
            at, _ = self.make("notices", lang); env = os.path.join(at, ".env"); self.assertEqual(stat.S_IMODE(os.stat(env).st_mode), 0o600); self.assertRegex(open(env).read(), r"\ALYNKOMNI_KEY=lk_test_[\w-]+\nLYNKOMNI_BASE=http://localhost:8787\n\Z"); self.assertIn(".env\n", open(os.path.join(at, ".gitignore")).read())
            tasks = {t["label"]: t for t in json.load(open(os.path.join(at, ".vscode", "tasks.json")))["tasks"]}; self.assertIn("--notices", tasks["LynkOmni practice"]["args"])
            if "debug" in REG["samples"]["run"][lang]:
                c = json.load(open(os.path.join(at, ".vscode", "launch.json")))["configurations"][0]; self.assertIn(c["preLaunchTask"], tasks); self.assertEqual(c["envFile"], "${workspaceFolder}/.env"); self.assertNotIn("{id}", json.dumps(c)); [self.assertIn(d, tasks) for d in tasks[c["preLaunchTask"]].get("dependsOn", [])]
            said = open(os.path.join(at, "README.md")).read(); self.assertIn("lynkdev run --notices ", said); self.assertNotIn("lk_test_", said)
            old = open(env).read(); r = self.tool("sample", "notices", lang); self.assertEqual(r.returncode, 1); self.assertIn("already there", r.stderr); self.assertEqual(open(env).read(), old)      # nothing is ever written over
    def test_the_editor_gets_its_settings_and_the_tool_stays(self):
        at, _ = self.make("notices", LANGS[0]); n = port(); p = subprocess.Popen(["node", TOOL, "run", "--port", str(n), "--env", ".env", "--notices"], cwd=at, env=self.env, stderr=subprocess.PIPE, text=True)
        try: self.assertRegex(p.stderr.readline(), "^Starting"); self.assertRegex(p.stderr.readline(), "^Ready"); self.assertRegex(open(os.path.join(at, ".env")).read(), rf"\ALYNKOMNI_KEY=lk_test_[\w-]+\nLYNKOMNI_BASE=http://localhost:{n}\nLYNKOMNI_SECRET=lkwh_[\w-]+\n\Z"); self.assertIsNone(p.poll())
        finally: p.terminate(); self.assertEqual(p.wait(20), 0); p.stderr.close()
    def test_what_goes_wrong_is_said(self):
        for words, code, what in ((["sample", "nothing", "python"], 1, 'There is no project "nothing"'), (["sample", "sales", "cobol"], 1, 'There is no kit for "cobol"'), (["sample", "sales"], 1, "Name the language"), (["run"], 2, "Use: lynkdev run"), (["run", "--port", "x", "node"], 2, "Use: lynkdev run"), (["run", "--port", str(port()), "no-such-program"], 127, "There is no program")):
            r = self.tool(*words); self.assertEqual(r.returncode, code, words); self.assertIn(what, r.stderr)
        with socket.socket() as s: s.bind(("127.0.0.1", 0)); s.listen(); n = s.getsockname()[1]; r = self.tool("run", "--port", str(n), "node", "-e", "0"); self.assertEqual(r.returncode, 1); self.assertIn(f"Port {n} is in use", r.stderr)
        self.assertEqual(self.tool("run", "--port", str(port()), "node", "-e", "process.exit(7)").returncode, 7)                      # the program's own answer comes back
    def test_the_packed_tool_makes_the_same(self):
        subprocess.run(["node", "cli/build.mjs"], cwd=ROOT, check=True, capture_output=True); away = os.path.join(self.dir, "pack"); shutil.copytree(os.path.join(ROOT, "cli"), away); r = subprocess.run(["node", os.path.join(away, "lynkdev.mjs"), "sample", "sales", "go", "--json"], cwd=self.dir, env=self.env, capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stderr)
        a = json.loads(r.stdout)["folder"]; self.assertEqual(open(os.path.join(a, "kit", "lynkomni.go")).read(), open(os.path.join(ROOT, "sdk", "kits", "go", "lynkomni.go")).read())


if __name__ == "__main__": unittest.main()
