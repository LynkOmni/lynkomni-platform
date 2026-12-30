"""EMAIL (owner locked 2026-12-27): the mail engine in mail/ that makes two apps. The engine's own tests are in
mail/test; here its register is held to the plan, its folder is kept apart, and private lists stay out."""
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIL = os.path.join(ROOT, "mail")


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return f.read()


def code(*dirs):
    for top in dirs:
        for d, sub, names in os.walk(os.path.join(MAIL, top)):
            for n in names:
                if n.endswith(".ts"):
                    yield os.path.join(d, n)


class Plan(unittest.TestCase):
    P = json.loads(read("mail", "plan.v1.json"))

    def test_the_plan_holds_every_function_and_tier_the_owner_locked(self):
        f = self.P["functions"]
        self.assertEqual(len(f), 164)
        self.assertEqual([sum(1 for x in f if x["tiers"][i] is not False) for i in range(4)], [84, 123, 152, 164])
        self.assertEqual(len({x["id"] for x in f}), 164)
        self.assertTrue(all(x["step"] in (1, 2, 3) and x["state"] in ("to_build", "part", "engine", "built") for x in f))
        self.assertTrue(all(x["tiers"][3] is not False for x in f), "Max has everything")

    def test_safety_is_never_sold(self):
        f = {x["id"]: x["tiers"] for x in self.P["functions"]}
        for k in ("spam_and_virus_checks", "fake_sender_check", "money_guard", "two_step_sign_in", "getting_back_in", "tracker_blocking", "no_ads", "take_your_data"):
            self.assertIs(f[k][0], True, k)

    def test_limits_never_go_down_with_a_higher_tier(self):
        for k, v in self.P["limits"].items():
            n = [float("inf") if x is None else x for x in v]
            self.assertEqual(n, sorted(n), k)


class OneLook(unittest.TestCase):
    def test_a_page_shows_the_full_logo(self):
        """The owner's rule: the emblem alone stands only where there is no room for the name (the app's icon, an alert), never on a page."""
        for f in sorted(os.listdir(os.path.join(ROOT, "mail", "app"))):
            if f.endswith((".ts", ".mjs", ".css")): self.assertNotRegex(read("mail", "app", f), r"\bemblem\b", f)

    def test_a_name_in_the_style_belongs_to_one_part(self):
        """A second part that takes the same class name lays the first one out anew: the head of the month once broke the head of every email."""
        css = re.sub(r"/\*.*?\*/", "", read("mail", "app", "style.css"), flags=re.S)
        seen = {}
        for sel, body in re.findall(r"([^{}]+)\{([^{}]*)\}", re.sub(r"@media[^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}", "", css)):
            grid = re.search(r"grid-template-columns:", body)
            shown = re.search(r"(?:^|[;\s])display:\s*([a-z-]+)", body)
            if not shown or shown.group(1) == "none":
                continue
            for one in re.split(r",(?![^(]*\))", sel):
                seen.setdefault(one.strip(), set()).add(shown.group(1) + (" columns" if grid else ""))
        self.assertEqual({}, {k: sorted(v) for k, v in seen.items() if len(v) > 1})

    def test_the_names_of_the_frame_belong_to_the_frame(self):
        """A part of a page with the name of a part of the frame takes its size and place, or is hidden with it: on a phone the answer that led in a question was once gone with the bar at the top."""
        frame = {"top", "bar", "form", "field", "side", "base", "body", "list", "read", "talk", "head", "find", "win", "wing", "full", "rail", "rows", "tools", "line", "hours", "count"}
        for f in sorted(os.listdir(os.path.join(ROOT, "mail", "app"))):
            if not f.endswith(".ts") or f in ("app.ts", "words.ts") or f.startswith("sample"):
                continue
            for attr in re.findall(r'class="((?:\$\{[^}]*\}|[^"$])*)"', read("mail", "app", f)):
                names = set(re.sub(r"\$\{[^}]*\}", " ", attr).split())
                for part in re.findall(r"\$\{([^}]*)\}", attr):
                    names |= {w for said in re.findall(r'[?:] "([a-z][a-z0-9 -]*)"', part) for w in said.split()}
                self.assertEqual(set(), names & frame, f"{f}: {attr[:80]}")
        for f in ("cals.ts", "booking.ts", "event.ts"):
            self.assertRegex(read("mail", "app", f), r"get mark\(\): string \{ return `([a-z]+) \1-\$\{this\.view\}`", f)

    def test_what_floats_over_a_page_shares_its_name_with_nothing(self):
        """The arrows that turn round for right-to-left once had the name of the side menu, and vanished with it on phones and tablets; the row of buttons under a signature had the name of what stands behind a swiped email."""
        css = re.sub(r"/\*.*?\*/", "", read("mail", "app", "style.css"), flags=re.S)
        own, floats = {}, set()
        for sel, rule in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
            for one in re.split(r",(?![^(]*\))", sel):
                m = re.fullmatch(r"(?:\[dir=rtl\] )?\.(mail|tools2|signin|security|gate|wing)\S* \.([a-z][\w-]*)", one.strip())
                if m:
                    own.setdefault(m.group(2), set()).add(m.group(1))
                    if re.search(r"position:\s*(?:absolute|fixed)|visibility:\s*hidden", rule):
                        floats.add(m.group(2))
        self.assertEqual({}, {k: sorted(own[k]) for k in sorted(floats) if len(own[k]) > 1})
        for f in ("app.ts", "gate.ts"):
            for name in re.findall(r'class="i[^`]*?" ([a-z-]+)"', read("mail", "app", f)):
                self.assertNotIn(name, own, f + ": a drawing has the name of a part")

    def test_a_name_at_the_top_of_a_page_never_breaks_inside_a_word(self):
        """A row full of buttons once let the name shrink to two letters a line; then it wraps between words instead."""
        css = read("mail", "app", "style.css")
        for sel, rule in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
            if re.search(r"(header|\.ahead|\.whead)[^,]*\bh2\b", sel):
                self.assertNotRegex(rule, r"overflow-wrap:\s*anywhere|word-break:\s*break-all", sel.strip())

    def test_words_on_the_accent_change_with_the_theme(self):
        """The accent is light in the dark theme, so white words on it can't be read there: one colour is right in both."""
        css = read("mail", "app", "style.css")
        for sel, rule in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
            if re.search(r"background(-color)?:[^;]*var\(--brand-ink\)", rule) and re.search(r"(^|;)\s*color:", rule):
                self.assertIn("color: var(--on-ink)", rule, sel.strip())

    def test_an_arrow_is_turned_once(self):
        """Two rules that each turn it half round leave it pointing the wrong way."""
        css = read("mail", "app", "style.css")
        turned = [s.strip() for s, r in re.findall(r"([^{}]+)\{([^{}]*)\}", css) if "rotate(180deg)" in r and "hue-rotate" not in r]
        self.assertEqual(sorted(turned), [".mail .mhead .arrow.up .i", ".mail .note.stands[open] summary > .i:last-child", ".mail .pollcard .still[open] > summary > .i", ".mail .turn", ".tools2 .bmore[aria-expanded=true] > .i", ".tools2 .services details[open] > summary > .i"])
        for p in code("app"):
            with open(p, encoding="utf-8") as f:
                self.assertNotRegex(f.read(), r'<span class="turn[ "]', p)


class Apart(unittest.TestCase):
    def test_the_engine_needs_nothing_else_of_lynkomni(self):
        """Our mail must work while the rest of LynkOmni is switched off, so mail/ never brings in code from outside itself, and the engine never knows which machine it runs on.
        One rule is shared as source and built in: LynkOmni's password rule, which is plain arithmetic on words and calls nothing."""
        shared = {os.path.join("hosts", "rule.ts"): "../../ts/src/waysin.js"}
        for p in code("src", "apps", "hosts"):
            here = os.path.relpath(p, MAIL)
            with open(p, encoding="utf-8") as f:
                src = f.read()
            for m in re.findall(r'(?:from|import)\s+"([^"]+)"', src):
                if m.startswith("node:"):
                    self.assertTrue(here.startswith("hosts" + os.sep + "node"), f"{here}: {m}")
                    continue
                if shared.get(here) == m:
                    continue
                self.assertTrue(m.startswith("."), f"{here}: {m}")
                to = os.path.normpath(os.path.join(os.path.dirname(p), m))
                self.assertTrue(to.startswith(MAIL + os.sep), f"{here}: {m}")
                if here.startswith("src" + os.sep):
                    self.assertTrue(to.startswith(os.path.join(MAIL, "src")), f"the engine never knows its apps or hosts: {here}: {m}")

    def test_the_shared_rule_calls_nothing(self):
        for f in ("waysin.ts",):
            self.assertIsNone(re.search(r"\bfetch\(|XMLHttpRequest|WebSocket|EventSource", read("ts", "src", f)), f)

    def test_private_lists_stay_out_of_the_repository(self):
        """Who has which mailbox and who forwards to whom is each company's own: it is never kept with the code."""
        self.assertIn("mail/private/", read(".gitignore").splitlines())
        for p in code("src", "hosts", "test"):
            with open(p, encoding="utf-8") as f:
                self.assertIsNone(re.search(r"@[a-z0-9.-]*omni\.com|@[a-z0-9.-]*shi\.com", f.read()), p)

    def test_no_question_compares_what_is_locked(self):
        """Under our own lock the same words look different every time, so the database can't compare them: it would find nothing and say nothing."""
        locked = {t: re.findall(r'(\w+): "(?:all|file)"', cols) for t, cols in re.findall(r"(\w+): \{([^{}]*)\}", read("mail", "src", "hush.ts"))}
        locked = {t: c for t, c in locked.items() if c}
        self.assertGreater(len(locked), 50)
        for p in code("src"):
            if p.endswith("hush.ts"):
                continue
            with open(p, encoding="utf-8") as f:
                for m in re.finditer(r"\b(?:FROM|UPDATE)\s+(" + "|".join(locked) + r")\b[^\"`]*?\bWHERE([^\"`]*)", f.read()):
                    for c in locked[m.group(1)]:
                        self.assertIsNone(re.search(r"\b" + c + r"\s*(?:=|!=|LIKE\b|IN\b)(?!\s*'')", m.group(2)), f"{os.path.basename(p)}: {m.group(0)[:160]}")


if __name__ == "__main__":
    unittest.main()
