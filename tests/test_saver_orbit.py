"""SAVER tests 16 and 20: the orbit is light, brings nothing from outside and never slows the first screen; and no word in any
language says a percentage the customer does not really save."""
import json, os, re, subprocess, sys, unittest
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import saver
from services import billing as B

LANGS = sorted(x[:-5] for x in os.listdir(os.path.join(ROOT, "web", "saver", "i18n")))
REAL, UP_TO = {"sb_on", "sb_short_on"}, {"sb_zero", "sb_short_zero", "sb_up_to", "sb_first", "sb_next", "sb_why_text", "sx_step", "sx_next"}
SHARE = {"sx_cut_says"}      # LynkOmni's share, said to the seller before the yes: no saving


def words(folder, lang):
    with open(os.path.join(ROOT, "web", folder, "i18n", f"{lang}.json"), encoding="utf-8") as f:
        return json.load(f)["texts"]


class Orbit(unittest.TestCase):
    def test_16_light_and_from_here(self):
        with open(os.path.join(ROOT, "ts", "src", "orbit.ts"), encoding="utf-8") as f: code = f.read()
        code = re.sub(r"(?m)^\s*(/\*\*.*?\*/|//.*)$", "", re.sub(r"(?s)/\*\*.*?\*/", "", code))
        code = re.sub(r"(?s)export interface \w+ \{.*?\n\}\n|export interface [^\n]*\n", "", code)   # types never reach a page
        picture = re.sub(r"(?s)export function orbitPanelHtml.*?\n\}\n", "", code)              # the panel is words, drawn only when it is opened
        with open(os.path.join(ROOT, "web", "shell", "orbit.css"), encoding="utf-8") as f: css = f.read()
        own = "".join(l for l in css.splitlines(True) if re.match(r"\s*(\[dir=\"rtl\"\] )?\.ob-(core|ring|path|mini|small|words|light|dot|large|stage|planet|ball|name|ghost|spark|cap)\b|@keyframes", l))
        self.assertLessEqual(len(picture.encode()) + len(own.encode()), 15 * 1024, "the orbit's picture: at most 15 KB")
        for bad in ("http://", "https://", "url(", "@import", "<img", "new Audio", "fetch("):
            self.assertNotIn(bad, code + css, bad)
        self.assertIn("prefers-reduced-motion", code + css)
        with open(os.path.join(ROOT, "web", "build.mjs"), encoding="utf-8") as f: build = f.read()
        roots = re.search(r"const LATER_ROOTS = \{.*?\};", build).group(0)
        for part in ("orbitsite.js", "planspage.js"):
            self.assertIn(f'"ts/src/{part}"', roots, "it comes after the first screen")

    def test_20_only_the_real_saving(self):
        en = words("saver", "en")
        self.assertEqual({k for k, v in en.items() if "{pct}" in v}, REAL | UP_TO | SHARE, "a new word with a percentage says which one it is")
        for lang in LANGS:
            for folder in ("saver", "names", "nameinfo"):
                for k, v in words(folder, lang).items():
                    if folder != "saver" and "saver" not in k: continue
                    self.assertIsNone(re.search(r"[0-9٠-٩۰-۹०-९০-৯]+\s?[%٪]|[%٪]\s?[0-9]", v), f"{lang} {k}: a fixed percentage")
        for k in UP_TO - {"sb_why_text"}:
            self.assertIn("up to", en[k].lower(), k)

    def test_20_the_percentage_is_rounded_down(self):
        steps, seen = saver.REGISTER["own"]["plans"]["steps"], 0
        fams = ["lynkqueue", "lynkpos", "lynkinv", "lynkacc", "lynkcrm"]
        price = {f: {t: int(float(p) * 100 + .5) for t, p in zip(B.FAMILIES[f][2], B.FAMILIES[f][3]) if t != "free"} for f in fams}
        for n in range(2 ** 5):
            for tier in ("plus", "max"):
                held = [{"id": f, "tier": tier if i % 2 else "plus", "tiers": price[f]} for i, f in enumerate(fams) if n >> i & 1]
                if len(held) < 2: continue
                r = saver.plans(held, steps)
                pct = saver.shown_percent(r)
                self.assertLessEqual(pct * r["normal"], 100 * r["saved"]); self.assertGreater((pct + 1) * r["normal"], 100 * r["saved"]); seen += 1
        self.assertGreater(seen, 40)


if __name__ == "__main__":
    unittest.main()
