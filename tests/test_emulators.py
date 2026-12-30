"""Interface emulators (web/emulators): built, offline, on-brand and honest.
Each emulator is one self-contained HTML file. These checks keep them that way."""
import glob, json, os, re, shutil, subprocess, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUDGETS = json.load(open(os.path.join(ROOT, "web", "budgets.v1.json"), encoding="utf-8"))   # one size budget per emulator
WEB = os.path.join(ROOT, "web", "emulators")
SOURCES = [f for d in sorted(glob.glob(os.path.join(WEB, "*", ""))) if not d.rstrip("/").endswith("dist") for f in sorted(glob.glob(os.path.join(d, "*"))) if f.endswith((".ts", ".css", ".html"))]
BUILT = sorted(glob.glob(os.path.join(WEB, "dist", "*.html")))
FAKE_MARKS = re.compile(r"\b(visa|mastercard|amex|mtn|airtel|m-pesa|mpesa|paypal|apple pay|google pay|sunmi|pax|ingenico|verifone)\b", re.I)


def _official_social():
    """LynkOmni's official social accounts, as ts/src/footer.ts SOCIAL_LINKS lists them (claimed 6 November 2026)."""
    src = open(os.path.join(ROOT, "ts", "src", "footer.ts"), encoding="utf-8").read()
    block = src[src.index("SOCIAL_LINKS"):src.index("};", src.index("SOCIAL_LINKS"))]
    return set(re.findall(r'"(https://[^"]+)"', block))


OFFICIAL_SOCIAL = _official_social()


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def built_data(p):
    """The DATA of a built emulator with its compressed part (web/build.mjs packData) unpacked, as the browser sees it."""
    import base64, zlib
    d = json.loads(re.search(r"const DATA = (\{.*?\});\n", read(p), re.S).group(1))
    x = json.loads(zlib.decompress(base64.b64decode(d.pop("Z")), -15))
    i18n = {**d["i18n"], **x["i18n"]}
    for lang, packed in d.pop("L", {}).items():           # each language's words are packed on their own (section 4C)
        words = json.loads(zlib.decompress(base64.b64decode(packed), -15))
        i18n[lang] = {**i18n[lang], "texts": {k: w for k, w in zip(x["K"], words) if w is not None}}
    x.pop("K", None)
    return {**d, **x, "i18n": i18n}


def built_text(p):
    """The built file with its compressed data written out in full, so every scan below also sees the packed words and pictures."""
    return read(p) + "\n" + json.dumps(built_data(p), ensure_ascii=False)


class Emulators(unittest.TestCase):
    def test_every_emulator_is_built(self):
        ids = sorted(os.path.basename(os.path.dirname(f)) for f in SOURCES if f.endswith("shell.html"))
        self.assertTrue(ids)
        for i in ids:
            self.assertTrue(os.path.isfile(os.path.join(WEB, "dist", f"lynkomni-{i}.html")), f"run node web/build.mjs for {i}")

    def test_identifiers_in_emulators_come_only_from_the_registry(self):
        """Every public id an emulator shows uses a type from core/ids.py (never an invented prefix such as LOSEC-; fixed in build section 2)."""
        from core.ids import TYPES
        for f in SOURCES + [p for p in glob.glob(os.path.join(WEB, "*", "strings.en.json"))]:
            for m in set(re.findall(r"\bLO([A-Z]{2,5})-", read(f))):
                self.assertIn(m, TYPES, f"{f}: LO{m}- is not a registered identifier type")

    def test_country_chooser_opens_on_the_sample_country_and_lists_every_pack(self):
        """Step 0 (blueprint 42 A): emulators are built for no country. The chooser lists every country pack with the neutral
        sample pack first, and no country code is written into an emulator's source."""
        import json
        packs = sorted(os.path.splitext(f)[0] for f in os.listdir(os.path.join(ROOT, "contract", "country-packs")) if f.endswith(".json"))
        for f in BUILT:
            data = built_data(f)
            self.assertEqual(data["packOrder"][0], "XX", f); self.assertTrue(data["packs"]["XX"]["sample"])
            self.assertEqual(sorted(data["packs"]), packs, f)
        for src in SOURCES:
            self.assertNotRegex(read(src), r"\b(Rwanda|Kenya|Nigeria|Ghana|Uganda|Tanzania|India|RWF|KES|NGN)\b", src)

    def test_sources_use_tokens_only(self):
        for f in SOURCES:
            txt = read(f)
            self.assertIsNone(re.search(r"#[0-9a-fA-F]{3,8}\b(?![\w-])", re.sub(r"&#\d+;", "", txt)) if f.endswith(".css") else None, f"{f}: hex colour, use a token")
            self.assertNotRegex(txt, r"\brgba?\(|\bhsla?\(", f"{f}: colour function, use a token")
            self.assertNotIn("7C4DFF", txt.upper(), f)

    def test_every_brand_mark_asks_for_its_place(self):
        """Screens ask the brand module for a place (brand/surfaces.v1.json), never for a fixed mark. Found 2026-11-09: every
        screen reused the app-bar emblem, so the logo never showed in web headers, sign-in or sidebars. Every place an
        emulator names must be a live surface, and the old fixed marks are gone."""
        surfaces = {x["id"]: x for x in json.load(open(os.path.join(ROOT, "brand", "surfaces.v1.json"), encoding="utf-8"))["surfaces"]}
        for f in SOURCES + [os.path.join(ROOT, "ts", "src", "emulator.ts")]:
            txt = read(f)
            self.assertNotRegex(txt, r"brand\.top(Light|Dark)", f"{f}: ask brandMark/markFor for a place")
            for place in re.findall(r"(?:brandMark|markFor)\(DATA\.brand\.places, \"([a-z-]+)\"", txt):
                self.assertIn(place, surfaces, f"{f}: {place} is not a brand place")
                self.assertEqual(surfaces[place]["status"], "live", f"{f}: {place} is used, so brand/surfaces.v1.json must mark it live")

    def test_every_css_variable_is_a_real_token(self):
        """A misspelled or invented token silently falls back to another colour (found in build section 3: --text-on-brand
        gave dark text on the brand colour in the dark theme). Every var(--x) must be a design token, set in the same file,
        or one of the values the runtime sets (RUNTIME_VARS)."""
        tokens = set(re.findall(r"(--[\w-]+)\s*:", read(os.path.join(ROOT, "design", "generated", "tokens.css"))))
        RUNTIME_VARS = {"--fit",         # emulator.ts fitToWidth: how much a device is shown smaller to fit the window
                        "--mp-under",    # mapview.ts: how tall the next-turn card is, so nothing on the map stands under it
                        "--pf-at", "--pf-n",   # planfilm.ts: where a short film stands, and which picture of a row this is
                        "--mp-tools"}   # fleetmap.ts: how tall the tools under a narrow map are
        files = SOURCES + glob.glob(os.path.join(ROOT, "web", "device", "*.css")) + glob.glob(os.path.join(ROOT, "web", "shell", "*.css")) + [os.path.join(ROOT, "ts", "src", "emulator.ts")]
        for f in files:
            txt = read(f); own = set(re.findall(r"(--[\w-]+)\s*:", txt))
            unknown = set(re.findall(r"var\((--[\w-]+)", txt)) - tokens - own - RUNTIME_VARS
            self.assertEqual(unknown, set(), f"{f}: not a design token")

    def test_no_fake_provider_or_maker_marks(self):
        for f in SOURCES:
            m = FAKE_MARKS.search(read(f))
            self.assertIsNone(m, f"{f}: {m and m.group(0)} (never show provider or device-maker names or marks)")

    def test_built_files_are_offline_and_honest(self):
        self.assertTrue(BUILT)
        for f in BUILT:
            txt = built_text(f)
            urls = set(re.findall(r"https?://[^\s\"')<\\]+", txt)) - {"http://www.w3.org/2000/svg", "http://www.w3.org/1999/xlink"}
            urls = {u for u in urls if not re.match(r"https://([a-z]+\.)?lynkomni\.com(/|\$|$)", u)}   # LynkOmni addresses may be shown (address bar, deep links), never loaded
            urls -= OFFICIAL_SOCIAL   # the footer links to LynkOmni's own official accounts (section 26 A); a link, never a load
            urls = {u for u in urls if not u.startswith("https://${QUERY_REG.guests.address}")}   # the guest link of LynkQuery, on LynkOmni's own host (catalog/query.v1.json guests); shown and copied, never loaded
            urls = {u for u in urls if not u.startswith("http://localhost")}   # a developer's own computer, in the words of LynkDev's command line (ts/src/devcli.ts); never loaded
            urls -= {"https://${s}`"}   # LynkAds reads the site name out of an address a person typed without https:// (ts/src/adsiteview.ts new URL); never loaded
            urls -= {"https://schema.org"}   # the name of the page-data vocabulary search engines read (website, section 5); never loaded
            urls -= {"http://www.w3.org/2005/Atom", "https://jsonfeed.org/version/1.1"}   # names inside the Atom and JSON feeds LynkBlog writes (ts/src/bloglive.ts feeds, v0.205.0); never loaded
            urls -= {"http://www.opengis.net/kml/2.2", "http://www.topografix.com/GPX/1/1"}   # names inside the KML and GPX map files LynkMap writes (ts/src/mapwork.ts, MAP); never loaded
            urls -= {"https://roadco.example/track/{ref}"}   # the example and the sample carrier's page address in LynkTrace (ts/src/traceview.ts, 7B); opened only by a person through the leaving notice, never loaded
            urls = {u for u in urls if not u.startswith("http://schemas.openxmlformats.org/")}   # names inside the Word and Excel files a page makes (ts/src/outputs.ts, v0.151.0); never loaded
            # the example address of a typing box and of sample apps, on the domains reserved for examples (PLT-01, v0.318.0; the Partner Hub's ways, v0.320.0), and the pattern
            # a typed address is checked with ("https://" and then not a space); never loaded
            urls = {u for u in urls if not re.match(r"https://([a-z]+\.)?example\.(com|org)(/|$)", u) and u != "https://[^"}
            urls = {u for u in urls if not re.match(r"https://[a-z0-9-]+\.example(/|$)", u)}   # a sample shop's own website and an address in a sample chat, on the reserved .example ending; opened only through the leaving notice, never loaded
            urls = {u for u in urls if not re.match(r"https://[a-z-]+\.example(/|$)", u) and u != "https://your-page"}   # the made-up bakery of LynkQuery's samples, on the ending reserved for examples (RFC 2606); never loaded
            urls = {u for u in urls if not re.match(r"http://(www\.)?(adlnet\.(org|gov)|imsproject\.org|imsglobal\.org)/(xsd|expapi)/", u)}   # names inside the course, result and question files LynkAcademy writes for other learning systems (ts/src/academystd.ts); never loaded
            urls = {u for u in urls if not u.startswith("https://${QUERY_REG.guests.address}")}   # a guest report's own LynkOmni address, read from catalog/query.v1.json (ts/src/queryview.ts); never loaded
            urls -= {"https://${s}`"}   # how LynkAds reads the site name of an address a person typed (ts/src/adsiteview.ts); never loaded
            urls = {u for u in urls if not re.match(r"http://localhost(:|,|$)", u)}   # the developer's own computer, named in the help of LynkDev's command line (ts/src/devcli.ts); never loaded
            self.assertEqual(urls, set(), f"{f}: must not load anything from the web")
            self.assertNotRegex(txt, r"""(src|href)=["']https?://|url\(["']?https?://|fetch\(|XMLHttpRequest|navigator\.sendBeacon""", f"{f}: must not load anything from the web")
            # the only <link> allowed is the favicon, built in as data (brand surface favicon: the emblem for light and for dark)
            self.assertNotRegex(txt, r"<img|@import|fonts\.googleapis|<link (?!rel=\"icon\" type=\"image/svg\+xml\" media=\"\(prefers-color-scheme: (light|dark)\)\" href=\"data:)", f)
            self.assertEqual(len(re.findall(r'<link rel="icon"', txt)), 2, f"{f}: one favicon for light browsers and one for dark")
            self.assertIn("Draft design", txt, f"{f}: must say it is a draft until a designer reviews it")
            self.assertNotRegex(txt.lower(), r"todo image|lorem ipsum", f)
            budget = BUDGETS["emulators"].get(os.path.basename(f)[len("lynkomni-"):-len(".html")], {}).get("file_kb", BUDGETS["defaults"]["file_kb"])
            self.assertLess(len(read(f).encode()), budget * 1024, f"{f}: over its {budget} KB size budget (web/budgets.v1.json)")

    def test_terminal_never_claims_a_tax_receipt_or_end_to_end_encryption(self):
        txt = built_text(os.path.join(WEB, "dist", "lynkomni-pos-terminal.html")).lower()
        self.assertIn("not a tax receipt", txt)
        self.assertIn("provisional receipt", txt)
        self.assertNotIn("end-to-end", txt)

    @unittest.skipUnless(shutil.which("node") and shutil.which("tsc"), "node and tsc are needed to rebuild")
    @unittest.skipIf(os.environ.get("LYNK_PAGES_CHECKED") == "typescript", "GitHub's TypeScript job builds every page and compares it; half an hour once is enough")
    def test_built_files_are_up_to_date(self):
        r = subprocess.run(["node", os.path.join(ROOT, "web", "build.mjs"), "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()


class SampleIds(unittest.TestCase):
    """Every public identifier written in an emulator or shared screen code uses the one format of core/ids.py, check digit
    included (leftover fixed 9 November 2026: sample ids had made-up digits)."""
    def test_every_written_id_passes_the_registry(self):
        import glob, re
        from core import ids
        bad = []
        files = glob.glob(os.path.join(ROOT, "web", "emulators", "*", "*.ts")) + glob.glob(os.path.join(ROOT, "ts", "src", "*.ts"))
        for f in files:
            for m in re.finditer(r"LO[A-Z]{2,4}-\d{4}-\d{4}-\d{4}", open(f, encoding="utf-8").read()):
                try:
                    ids.parse(m.group(0))
                except Exception as e:      # noqa: BLE001
                    bad.append(f"{os.path.relpath(f, ROOT)}: {m.group(0)} ({e})")
        self.assertEqual(bad, [])


class ScriptRules(unittest.TestCase):
    """Owner check, 19 November 2026: every emulator carries the font register's script rules (design/fonts.css), so letters that
    join (Arabic, Devanagari, Bengali, Tamil, Thai) are never spaced or capitalised and ideographs are never spaced, on any screen."""
    def test_every_built_emulator_carries_the_script_rules(self):
        import glob
        files = glob.glob(os.path.join(ROOT, "web", "emulators", "dist", "*.html"))
        self.assertTrue(files)
        for f in files:
            html = open(f, encoding="utf-8").read()
            name = os.path.basename(f)
            joined = re.search(r"^((?:\[lang\|=\"[\w-]+\"\](?:, )?)+) \{ letter-spacing: 0 !important; text-transform: none !important; \}$", html, re.M)
            spaced = re.search(r"^((?:\[lang\|=\"[\w-]+\"\](?:, )?)+) \{ letter-spacing: 0 !important; text-spacing-trim: space-all; \}$", html, re.M)
            self.assertTrue(joined and spaced, f"{name} lacks the script rules")
            for lang in ("ar", "fa", "ur", "hi", "bn", "ta", "th"):
                self.assertIn(f'[lang|="{lang}"]', joined.group(1), f"{name}: {lang} letters may be spaced or capitalised")
            for lang in ("zh-Hans", "zh-Hant", "ja", "ko"):
                self.assertIn(f'[lang|="{lang}"]', spaced.group(1), f"{name}: {lang} may be letter-spaced")
            rules = html.split("/* script cover */\n", 1)[1].split("\n")[:2] if "/* script cover */" in html else ["", ""]
            cover = [[x.strip() for x in m.group(1).split(",")] if (m := re.match(r"^:is\([^)]*\) :is\((.*)\) \{", r)) else [] for r in rules]
            # every selector of the page that spaces out or capitalises letters is covered for both groups (web/build.mjs withScriptCover)
            css = re.sub(r"/\*[\s\S]*?\*/", "", "\n".join(re.findall(r"<style[^>]*>([\s\S]*?)</style>", html)))
            for sel, decl in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
                sel = sel.strip()
                if sel.startswith("@") or re.match(r"^(from|to|[\d.]+%)", sel) or "[lang|=" in sel:
                    continue
                if re.search(r"letter-spacing\s*:\s*(?!0\b|0\s*!|normal)[^;]+", decl) or re.search(r"text-transform\s*:\s*(uppercase|capitalize)", decl):
                    for one in filter(None, (x.strip() for x in sel.split(","))):
                        for listed in cover:
                            self.assertIn(one, listed, f"{name}: {one} spaces or capitalises letters without the script cover")
