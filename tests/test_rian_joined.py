"""Every page that shows LynkRian's own-computer page carries every part that page imports: a part left out of the list would stop it (found by GitHub on 29 December 2026)."""
import os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Joined(unittest.TestCase):
    def test_the_build_list_names_every_generated_part(self):
        with open(os.path.join(ROOT, "ts", "src", "rianownview.ts"), encoding="utf-8") as f:
            wanted = re.findall(r'^import \{[^}]*\} from "\./(\w+\.generated)\.js";', f.read(), re.M)
        with open(os.path.join(ROOT, "web", "build.mjs"), encoding="utf-8") as f:
            build = f.read()
        line = next(x for x in build.splitlines() if 'includes("ts/src/rianownview.js")' in x)
        for part in wanted:
            self.assertTrue(f'"ts/src/{part}.js"' in line or part == "rianspeech.generated" and part in build, part)


if __name__ == "__main__":
    unittest.main()
