"""LynkFAQ register (build section 6): catalog/help.v1.json keeps its promises and the TypeScript copy is current."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)
import help_register  # noqa: E402

with open(os.path.join(ROOT, "catalog", "help.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)


class HelpRegister(unittest.TestCase):
    def test_the_register_is_sound_and_the_copy_is_current(self):
        self.assertEqual(help_register.problems(REG), [])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "help_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_broken_register_is_refused(self):
        def broken(change):
            r = copy.deepcopy(REG)
            change(r)
            return help_register.problems(r)
        self.assertTrue(broken(lambda r: r["roles"]["writer"].append("approve")))            # a writer never approves
        self.assertTrue(broken(lambda r: r["moves"]["draft"].append("published")))           # nothing published before approval
        self.assertTrue(broken(lambda r: r["helpful"].update(hide_below=3)))                 # hidden below 5
        self.assertTrue(broken(lambda r: r["search"].update(title=1)))                       # a title counts most
        self.assertTrue(broken(lambda r: r["kinds"].update(money=400)))                      # money is reviewed soonest
        self.assertTrue(broken(lambda r: r["answer"].update(min_score=1)))
        self.assertTrue(broken(lambda r: r["kinds"].update(about=1.5)))                      # no decimals
        self.assertTrue(broken(lambda r: r["articles"].append({**r["articles"][0], "id": "ghost"})))   # listed but never written
        self.assertTrue(broken(lambda r: r["articles"].pop()))                               # written but not listed
        self.assertTrue(broken(lambda r: r["articles"][0].update(topic="nowhere")))

    def test_the_structured_data_is_current_and_only_for_everyone(self):
        import help_site_data
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "help_site_data.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)
        everyone = [a["id"] for a in REG["articles"] if a["audience"] == "everyone"]
        with open(os.path.join(ROOT, REG["articles_from"], "strings.en.json"), encoding="utf-8") as f:
            words = json.load(f)
        en = json.loads(help_site_data.files()["en.json"])
        self.assertEqual([q["name"] for q in en["mainEntity"]], [words[f"hp_a_{i}_t"] for i in everyone])
        text = json.dumps(en, ensure_ascii=False)
        for a in REG["articles"]:
            if a["audience"] != "everyone":
                self.assertNotIn(words[f"hp_a_{a['id']}_t"], text)
        self.assertNotIn("{", "".join(q["name"] + q["acceptedAnswer"]["text"] for q in en["mainEntity"]))


class HelpOfLynkMap(unittest.TestCase):
    """LynkMap's articles (MAP, build section 6) name each button exactly as LynkMap's own page names it, in every language."""
    BUTTONS = {"way_s": ["mp_find", "mp_go_here"], "offline_s": ["mp_more", "mp_o_save"], "mistake_s": ["mp_renamed", "mp_report"], "send_s": ["mp_save", "mp_s_share"], "here_s": ["mp_me"], "here_b1": ["mp_start_here"]}

    def test_every_button_is_named_as_it_is_on_the_map(self):
        for path in sorted(os.listdir(os.path.join(ROOT, "web", "map", "i18n"))):
            with open(os.path.join(ROOT, "web", "map", "i18n", path), encoding="utf-8") as f:
                on_map = json.load(f)["texts"]
            with open(os.path.join(ROOT, REG["articles_from"], "i18n", path), encoding="utf-8") as f:
                said = json.load(f)["texts"]
            for part, names in self.BUTTONS.items():
                for n in names:
                    self.assertIn(on_map[n], said[f"hp_a_map_{part}"], (path, part, n))


class HelpOffline(unittest.TestCase):
    """The public articles in the signed offline pack, on the pages the register names and on the basic phone's help menu."""

    def test_every_language_holds_the_public_articles_and_no_other(self):
        from tools.assist import knowledge_pack as KP
        with open(os.path.join(ROOT, "catalog", "help.v1.json"), encoding="utf-8") as f:
            reg = json.load(f)
        public = [f"help-{a['id']}" for a in reg["articles"] if a["audience"] == "everyone"]
        self.assertTrue(0 < len(public) < len(reg["articles"]))
        english = {a["id"]: a["a"] for a in KP.articles("en")}
        for lang in KP.LANGS:
            pack = KP.build("2026-12-23", lang)
            got = [e for e in pack["entries"] if e["id"].startswith("help-")]
            self.assertEqual([e["id"] for e in got], public, lang)
            self.assertEqual(pack["built_on"], "2026-12-23")
            for e in got:
                self.assertNotIn("{", e["a"], (lang, e["id"]))
                if lang != "en":
                    self.assertNotEqual(e["a"], english[e["id"][5:]], (lang, e["id"]))

    def test_a_question_typed_offline_finds_its_article(self):
        from tools.assist import knowledge_pack as KP
        self.assertEqual(KP.lookup(KP.build("2026-12-23", "en"), "keep selling without internet")[0]["id"], "help-offline")
        self.assertEqual(KP.lookup(KP.build("2026-12-23", "en"), "I cannot sign in")[0]["id"], "help-cant_sign_in")

    def test_the_basic_phone_reads_every_article_and_sends_the_rest_as_a_link(self):
        from identity import basic_phone as B
        from tools.assist import knowledge_pack as KP
        arts = [(a["id"], a["q"], a["short"]) for a in KP.articles("sw")]
        ctx, seen = {"articles": arts, "lines": []}, []
        s = B.step(B.step(B.start(), "3", ctx)[0], "6", ctx)[0]
        for i in range(0, len(arts), B.ARTICLES_SHOWN):
            for n in range(1, len(arts[i:i + B.ARTICLES_SHOWN]) + 1):
                a, ends, _ = B.step(s, str(n), ctx)
                self.assertFalse(ends)
                seen.append(B.page(a, ctx)[0][1]["title"])
                self.assertEqual(B.step(a, "1", ctx)[1:], (True, {"send_link": arts[i + n - 1][0]}))
                self.assertEqual(B.step(a, "0", ctx)[0]["screen"], "articles")
            s = B.step(s, "9", ctx)[0]
        self.assertEqual(seen, [a[2] for a in arts])
        self.assertEqual(s["at"], 0, "after the last page, the first again")

    def test_the_pages_that_carry_them_are_real(self):
        with open(os.path.join(ROOT, "catalog", "help.v1.json"), encoding="utf-8") as f:
            pages = json.load(f)["offline"]["pages"]
        for page, level in pages.items():
            self.assertIn(level, ("full", "short", "safety"))
            self.assertTrue(os.path.isdir(os.path.join(ROOT, "web", "emulators", page)), page)


if __name__ == "__main__":
    unittest.main()
