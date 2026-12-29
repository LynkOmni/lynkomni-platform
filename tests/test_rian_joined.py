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
            self.assertTrue(f'"ts/src/{part}.js"' in line, part)

    def test_every_page_with_the_chat_carries_what_the_chat_imports(self):
        with open(os.path.join(ROOT, "web", "build.mjs"), encoding="utf-8") as f:
            build = f.read()
        lists = dict(re.findall(r"^const (\w+) = (\[.*?\]);", build, re.M | re.S))

        def parts(text):
            return {*re.findall(r'"ts/src/(rian[\w.]*)\.js"', text), *(p for k in re.findall(r"\.\.\.(\w+)", text) if k in lists for p in parts(lists[k]))}
        pages = [x for x in build.splitlines() if '"ts/src/rianchat.js"' in x and "modules: [" in x]
        self.assertGreaterEqual(len(pages), 3)
        for line in pages:
            have = parts(line)
            for part in sorted(have):
                src = os.path.join(ROOT, "ts", "src", part + ".ts")
                with open(src, encoding="utf-8") as f:
                    for need in re.findall(r'^import (?!type)[^;]*from "\./(rian[\w.]*)\.js";', f.read(), re.M):
                        self.assertIn(need, have, f"{part} on {line[:60]}")


if __name__ == "__main__":
    unittest.main()
