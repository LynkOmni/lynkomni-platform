"""COPY (owner, 29 December 2026): the copy icon stands inside the field at its end, drawn only by ts/src/copyfield.ts. This refuses a Copy
button of a screen's own, any other use of the clipboard, a copy icon a screen draws itself, and a square behind it."""
import glob, json, os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return f.read()


def screens():
    for p in sorted(glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")) + glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts"))):
        rel = os.path.relpath(p, ROOT).replace(os.sep, "/")
        if rel != "ts/src/copyfield.ts" and ".generated." not in rel:
            yield rel, read(rel)


class Rule(unittest.TestCase):
    def test_only_the_copy_part_uses_the_clipboard(self):
        self.assertEqual([rel for rel, s in screens() if re.search(r"navigator\.clipboard|execCommand\(\"copy\"", s)], [], "use ts/src/copyfield.ts")

    def test_no_copy_button_of_a_screens_own(self):
        words = {k for p in glob.glob(os.path.join(ROOT, "web", "**", "strings.en.json"), recursive=True) for k, v in json.load(open(p, encoding="utf-8")).items()
                 if isinstance(v, str) and re.fullmatch(r"Cop(?:y|ied)(?: (?:the )?(?:link|code|coordinates|address|key))?\.?", v)} - {"fd_copy", "fd_copied", "crumbs_copy", "copy", "copied"}   # copy, copied: also names of acts, looked for by t("...") below; # crumbs_copy: a line of the breadcrumbs' menu, not a field
        bad = []
        for rel, s in screens():
            bad += [(rel, k) for k in ("copy", "copied") if re.search(rf'\bt\("{k}"\)', s)]
            for k in words:
                if (rel, k) == ("ts/src/planview.ts", "dp_copy"):     # there Copy makes a second table or part on the picture
                    continue
                for m in re.finditer(rf'"{k}"', s):
                    near = s[max(0, m.start() - 200):m.start()]
                    if re.search(r"<button[^`]*$|[bB]tn\([^)]*$|iconB\([^)]*$", near):
                        bad.append((rel, k))
        self.assertEqual(bad, [], "the icon of ts/src/copyfield.ts takes the place of a Copy button")

    def test_no_screen_draws_the_icon_itself(self):
        self.assertEqual([rel for rel, s in screens() if re.search(r'"ui-copy|lo-copy-pic|M5 15\.3A2\.4', s)], [])

    def test_never_on_a_password_a_pin_or_card_details(self):
        for f in ("devicekit.ts", "signin.ts", "codefield.ts", "basicphone.ts", "eye.ts"):
            self.assertNotIn("copyfield.js", read("ts", "src", f), f)
        for e in ("vcard-card", "button-phone"):
            self.assertNotRegex(read("web", "emulators", e, "app.ts"), r"copy(?:Icon|Field|Lines)Html", e)

    def test_never_a_square_behind_it(self):
        css = read("web", "shell", "copyfield.css")
        rule = re.search(r"button\.lo-copy[^{]*:is\(:hover, :active, :focus, \.on\) \{([^}]*)\}", css).group(1)
        self.assertIn("background: transparent;", rule); self.assertIn("border: 0;", rule); self.assertIn("48px", rule)


if __name__ == "__main__":
    unittest.main()
