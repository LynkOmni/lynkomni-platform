"""LynkOmni's extension for code editors (LynkSDK, 29 December 2026): the file people download is unpacked and used in a stand-in for the editor, with
the real command line tool behind it. A real editor is not run here."""
import hashlib, json, os, shutil, subprocess, tempfile, unittest, zipfile
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SITE = os.path.join(ROOT, "web", "site", "developers", "editor"); FILE = os.path.join(SITE, "lynkomni.vsix")


class Editor(unittest.TestCase):
    def setUp(self): self.dir = tempfile.mkdtemp(prefix="vsix-"); self.addCleanup(shutil.rmtree, self.dir, True)
    def test_the_file_is_whole_and_has_its_mark(self):
        with zipfile.ZipFile(FILE) as z:
            self.assertIsNone(z.testzip()); names = set(z.namelist()); p = json.loads(z.read("extension/package.json")); [ET.fromstring(z.read(n)) for n in ("extension.vsixmanifest", "[Content_Types].xml")]; self.assertIn(f'Version="{p["version"]}"', z.read("extension.vsixmanifest").decode())
            c = p["contributes"]; wants = [p["main"], p["icon"], *(s["path"] for s in c["snippets"])]; self.assertEqual([w for w in wants if "extension/" + w.removeprefix("./") not in names], [])
            code = z.read("extension/extension.js").decode(); self.assertEqual([x["command"] for x in c["commands"] if f'on("{x["command"]}"' not in code], []); self.assertNotRegex(code, r"https?://(?!lynkomni\.com/)|fetch\(|require\(\"node:https?\"\)")                       # it speaks to nobody but the tool on this computer
            for s in c["snippets"]: self.assertEqual({x["prefix"] for x in json.loads(z.read("extension/" + s["path"][2:])).values()}, {"lynk-kit", "lynk-outbox", "lynk-settings"})
        sha, name = open(os.path.join(SITE, "sha256.txt")).read().split(); self.assertEqual((hashlib.sha256(open(FILE, "rb").read()).hexdigest(), name), (sha, "lynkomni.vsix"))
    @unittest.skipUnless(shutil.which("node") and os.path.exists(os.path.join(ROOT, "ts", "dist", "src", "docslive.js")), "needs node and the compiled rules (npm test in ts)")
    def test_it_is_current_and_works(self):
        self.assertEqual(subprocess.run(["node", "sdk/editor/build.mjs", "--check"], cwd=ROOT).returncode, 0)
        with zipfile.ZipFile(FILE) as z: z.extractall(self.dir)
        r = subprocess.run(["node", "--test", "sdk/editor/extension.test.cjs"], cwd=ROOT, env={**os.environ, "EXTENSION": os.path.join(self.dir, "extension"), "LYNKDEV_TOOL": os.path.join(ROOT, "cli", "lynkdev.mjs")}, capture_output=True, text=True, timeout=120); self.assertEqual(r.returncode, 0, r.stdout[-4000:])


if __name__ == "__main__": unittest.main()
