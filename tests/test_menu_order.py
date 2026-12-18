"""MENU ORDER (owner rule 2026-12-18, master blueprint section 116): every menu, drop-down and list of links is alphabetical in
the reader's language; only the reasons of catalog/navigation.v1.json menu_order keep a fixed order, each marked with its why.

The sorter is core/navigation.py menu_order with its exact TypeScript port ts/src/navigation.ts menuOrder (cases in
contract/vectors/menu-order.v1.json); the alphabets are catalog/collation.v1.json (tools/menu_order_tables.py). The browser part
opens real pages in several languages and checks that every list marked alpha is in order and every navigation has an order mark."""
import glob
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import navigation as N  # noqa: E402
from services.menu_finds import MenuFinds  # noqa: E402

DIST = os.path.join(ROOT, "web", "emulators", "dist")
REG = json.load(open(os.path.join(ROOT, "catalog", "navigation.v1.json"), encoding="utf-8"))["menu_order"]
try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover - the CI layout job has it
    sync_playwright = None

SOURCES = [p for p in glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")) + glob.glob(os.path.join(ROOT, "web", "emulators", "*", "*.ts"))
           + glob.glob(os.path.join(ROOT, "web", "emulators", "*", "shell.html")) if "generated" not in p]


def items(labels, places=None):
    places = places or {}
    return [{"id": f"i{n:03d}", "label": x, "place": places.get(x)} for n, x in enumerate(labels)]


def labels_of(order, its):
    by = {x["id"]: x["label"] for x in its}
    return [by[i] for i in order]


class Register(unittest.TestCase):
    def test_numbers_and_reasons(self):
        self.assertEqual(REG["find_over"], 10)
        self.assertEqual(REG["headings_over"], 25)
        self.assertEqual(REG["pinned_max"], 5)
        self.assertEqual(REG["recent_max"], 3)
        self.assertEqual(REG["moved_dot_days"], 14)
        self.assertEqual(REG["finds_min_group"], 5)
        self.assertEqual(REG["basic_phone"]["more_key"], "9")
        for f in REG["fixed"]:
            self.assertIn(f["reason"], REG["reasons"], f)
            self.assertTrue(f["why"].strip(), f)
        self.assertIn("home", REG["anchors"]["first"])
        self.assertIn("settings", REG["anchors"]["last"])

    def test_every_fixed_list_names_its_reason(self):
        tag = re.compile(r"<[a-z]+[^<>]*data-order=\"fixed\"[^<>]*>")
        for p in SOURCES:
            for m in tag.finditer(open(p, encoding="utf-8").read()):
                why = re.search(r'data-why="([a-z_]+)"', m.group(0))
                if why is None and "${" in m.group(0):
                    continue  # the reason is filled in by code (checked in the browser)
                self.assertIsNotNone(why, f"{os.path.relpath(p, ROOT)}: {m.group(0)[:90]}")
                self.assertIn(why.group(1), REG["reasons"], f"{os.path.relpath(p, ROOT)}: {m.group(0)[:90]}")

    def test_every_order_mark_is_alpha_or_fixed(self):
        for p in SOURCES:
            for v in re.findall(r'data-order="([^"$]+)"', open(p, encoding="utf-8").read()):
                self.assertIn(v, ("alpha", "fixed"), os.path.relpath(p, ROOT))

    def test_kept_values_are_listed(self):
        store = json.load(open(os.path.join(ROOT, "catalog", "storage.v1.json"), encoding="utf-8"))
        ids = {i["id"] for i in store["items"]}
        self.assertTrue({"menu_pins", "menu_seen"} <= ids)
        src = open(os.path.join(ROOT, "ts", "src", "menuorder.ts"), encoding="utf-8").read()
        keys = {i["key"] for i in store["items"] if i["id"] in ("menu_pins", "menu_seen")}
        for k in keys:
            self.assertIn(f'"{k}"', src)


class Sorter(unittest.TestCase):
    def test_letters_of_each_language(self):
        its = items(["Zebra", "apple", "Äpfel", "Banana"])
        self.assertEqual(labels_of(N.menu_order(its, "de"), its), ["Äpfel", "apple", "Banana", "Zebra"])
        its = items(["Öl", "Zucker", "Ost"])
        self.assertEqual(labels_of(N.menu_order(its, "sv"), its), ["Ost", "Zucker", "Öl"])          # Swedish ö after z
        its = items(["Ünlü", "Ufuk", "Ilık", "İnce"])
        self.assertEqual(labels_of(N.menu_order(its, "tr"), its), ["Ilık", "İnce", "Ufuk", "Ünlü"])   # Turkish ı before i
        its = items(["csak", "cukor", "dzseki"])
        self.assertEqual(labels_of(N.menu_order(its, "hu"), its), ["cukor", "csak", "dzseki"])        # cs is one letter

    def test_numbers_by_value_and_own_script_first(self):
        its = items(["10 items", "2 items", "Zoo", "Ангел"])
        self.assertEqual(labels_of(N.menu_order(its, "en"), its), ["2 items", "10 items", "Zoo", "Ангел"])
        self.assertEqual(labels_of(N.menu_order(its, "ru"), its), ["2 items", "10 items", "Ангел", "Zoo"])

    def test_anchors_stay_put(self):
        its = items(["Settings", "Books", "Home", "Accounts"], {"Home": "first", "Settings": "last"})
        self.assertEqual(labels_of(N.menu_order(its, "en"), its), ["Home", "Accounts", "Books", "Settings"])

    def test_fixed_is_left_alone(self):
        its = items(["Free", "Plus", "Pro", "Max"])
        self.assertEqual(labels_of(N.menu_order(its, "en", fixed=True), its), ["Free", "Plus", "Pro", "Max"])

    def test_letter_headings(self):
        self.assertEqual(N.menu_letter("éclair", "fr"), "E")
        self.assertEqual(N.menu_letter("7 days", "en"), "#")
        self.assertEqual(N.menu_letter("ilık", "tr"), "İ")

    def test_vectors_and_tables_are_current(self):
        for tool in ("tools/navigation_vectors.py", "tools/menu_order_tables.py"):
            r = subprocess.run([sys.executable, os.path.join(ROOT, tool), "--check"], capture_output=True, text=True, cwd=ROOT)
            self.assertEqual(r.returncode, 0, f"{tool}: {r.stdout}{r.stderr}")

    def test_vectors_agree(self):
        vec = json.load(open(os.path.join(ROOT, "contract", "vectors", "menu-order.v1.json"), encoding="utf-8"))
        for c in vec["cases"]:
            self.assertEqual(N.menu_order(c["items"], c["lang"]), c["expect"], f"{c['lang']} {c['set']}")
        self.assertGreater(len(vec["cases"]), 100)


class Finds(unittest.TestCase):
    def test_totals_from_five_and_no_personal_data(self):
        f = MenuFinds()
        f.receive("2026-12-18", {"fr": {"taxes": 3, "x@y.com": 9, "0788123456": 9}})
        f.receive("2026-12-18", {"fr": {"taxes": 2}, "zz": {"nothing": 9}})
        rep = f.report()
        self.assertEqual(rep, [{"language": "fr", "word": "taxes", "finds": 5}])
        f2 = MenuFinds()
        f2.receive("2026-12-18", {"fr": {"rare": 4}})
        self.assertEqual(f2.report(), [])


class BasicPhone(unittest.TestCase):
    def test_nine_more_and_spoken_names(self):
        from core import channels as C
        self.assertEqual(C.MORE, "9")
        self.assertEqual(C.PER_PAGE, REG["basic_phone"]["per_page"])
        self.assertEqual(C.heard("milk", ("Bread", "Milk")), "2")


JS = r"""() => {
 const lab = (el) => { const own = el.dataset.label; if (own) return own; const inner = el.querySelector('[data-label]'); if (inner) return inner.dataset.label;
   const span = el.querySelector(".nm, .lname, span:not(.dot):not(.badge):not(.ic):not(.mo-dot):not([aria-hidden='true'])"); return ((span ?? el).textContent ?? '').replace(/\s+/g,' ').trim(); };
 const out = [];
 for (const box of document.querySelectorAll('[data-order="alpha"]')) {
   const kids = [...box.children].filter((c) => !c.classList.contains('mo-part') && !c.classList.contains('mo-letter') && !c.hasAttribute('data-mo-extra'));
   const lang = box.closest('[lang]')?.getAttribute('lang') || document.documentElement.lang || 'en';
   out.push({ menu: box.dataset.menu || box.className, lang, items: kids.map((el) => ({ label: lab(el), place: el.dataset.place || el.querySelector('[data-place]')?.dataset.place || null })) });
 }
 const bare = [...document.querySelectorAll('nav')].filter((n) => !n.matches('[data-order]') && !n.querySelector('[data-order]')).map((n) => n.className || n.getAttribute('aria-label'));
 return { out, bare };
}"""


@unittest.skipUnless(sync_playwright and os.path.isdir(DIST), "needs the browser and built pages")
class InTheBrowser(unittest.TestCase):
    def check(self, pg, where):
        r = pg.evaluate(JS)
        for b in r["out"]:
            its = [{"id": f"{i:05d}", "label": x["label"], "place": x["place"]} for i, x in enumerate(b["items"])]
            self.assertEqual(N.menu_order(its, b["lang"]), [x["id"] for x in its], f"{where} {b['menu']} {b['lang']}: {[x['label'] for x in its][:10]}")
        self.assertEqual(r["bare"], [], f"{where}: navigation without an order mark")
        return len(r["out"])

    def test_pages_in_several_languages(self):
        with sync_playwright() as p:
            br = p.chromium.launch()
            try:
                for page, states in (("website", ["/", "/pos", "/blog"]), ("owner-web", [])):
                    for lang in ("en", "fr", "ar", "zh-Hans", "tr"):
                        pg = br.new_page(viewport={"width": 1280, "height": 900})
                        pg.goto("file://" + os.path.join(DIST, f"lynkomni-{page}.html"))
                        pg.wait_for_selector("html[data-ready]", state="attached")
                        pg.evaluate("(l) => { const s = document.querySelector('select[data-ctl=lang], #cLang'); if (s) { s.value = l; s.dispatchEvent(new Event('change', { bubbles: true })); } }", lang)
                        pg.wait_for_timeout(300)
                        n = self.check(pg, f"{page} {lang}")
                        for st in states:
                            pg.click(f'[data-state="{st}"]')
                            pg.wait_for_timeout(300)
                            n += self.check(pg, f"{page} {lang} {st}")
                        self.assertGreater(n, 5, f"{page} {lang}")
                        pg.close()
            finally:
                br.close()

    def test_long_list_gets_find_headings_and_strip(self):
        with sync_playwright() as p:
            br = p.chromium.launch()
            try:
                pg = br.new_page(viewport={"width": 1280, "height": 900})
                pg.goto("file://" + os.path.join(DIST, "lynkomni-owner-web.html"))
                pg.wait_for_selector("html[data-ready]", state="attached")
                pg.evaluate("""() => { const ul = document.createElement('ul'); ul.dataset.order = 'alpha'; ul.dataset.menu = 'test';
                  for (let i = 0; i < 30; i++) { const li = document.createElement('li'); li.innerHTML = `<button type="button">${String.fromCharCode(90 - (i % 26))}item ${i}</button>`; ul.append(li); }
                  document.querySelector('main').prepend(ul); }""")
                pg.wait_for_timeout(200)
                got = pg.evaluate("""() => { const ul = document.querySelector('ul[data-menu=test]'); const box = ul.closest('.mo-hasstrip') ?? ul.parentElement;
                  return { find: !!box.querySelector('.mo-find'), letters: ul.querySelectorAll('.mo-letter').length, strip: !!box.querySelector('.mo-strip') }; }""")
                self.assertTrue(got["find"], got)
                self.assertGreater(got["letters"], 5, got)
                self.assertTrue(got["strip"], got)
                pg.close()
            finally:
                br.close()


if __name__ == "__main__":
    unittest.main()
