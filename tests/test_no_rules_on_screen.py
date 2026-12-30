"""No rule of ours, and no note on how something works inside, stands on a screen (owner, 30 December 2026, 09:29: who sees a rating "is
not supposed to be stated"; no "code works as text on screen"; "Ensure this does not happen again"). A screen says what a person can do,
what happened and what to do next. How LynkOmni keeps, checks, hides or approves something belongs in the rules, the code and the help.

The texts that stood on screens on that day are on a list that only gets shorter: catalog/screen-rules.v1.json `left`. Each session takes
out its own. A text that a person truly needs there (a warning, a limit, what a form asks for) goes to `kept` with its reason."""
import glob
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RULE_KEY = re.compile(r"(^|_)rule(s|$|_)")
NOT_A_NOTE = re.compile(r"(why|need|err)_")                        # an error says what to do, so it stays
INSIDE = re.compile(r"(?i)\blynkomni staff (can )?(only )?sees?\b|only lynkomni('s)? (staff|servers)|\bonly .{0,30} sees? (it|this|them|ratings?|your)|never shown to"
                    r"|hidden below 5|groups (of|below|under) (5|fewer)|practice partner|build section|nobody (else )?(approves|sees)|\bposts? once\b|reach the books once"
                    r"|is logged\b|never in an event|someone (other than|else).{0,40}approve|another (person )?approves")


def tells_a_rule(key, text):
    return bool((RULE_KEY.search(key) and len(text) > 30 and not NOT_A_NOTE.search(key)) or INSIDE.search(text))


def found():
    out = {}
    for f in sorted(glob.glob(os.path.join(ROOT, "web", "**", "strings.en.json"), recursive=True)):
        page = os.path.relpath(os.path.dirname(f), os.path.join(ROOT, "web")).replace(os.sep, "/")
        with open(f, encoding="utf-8") as h:
            keys = sorted(k for k, v in json.load(h).items() if tells_a_rule(k, str(v)))
        if keys:
            out[page] = keys
    return out


class NoRulesOnScreen(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT, "catalog", "screen-rules.v1.json"), encoding="utf-8") as h:
            self.reg = json.load(h)

    def test_no_new_text_tells_a_rule_of_ours(self):
        new = [f"web/{p}: {k}" for p, keys in found().items() for k in keys if k not in self.reg["left"].get(p, []) and k not in self.reg["kept"].get(p, {})]
        self.assertEqual(new, [], "take the text off the screen; never add it to `left`")

    def test_the_list_only_gets_shorter(self):
        now = found()
        gone = [f"web/{p}: {k}" for p, keys in self.reg["left"].items() for k in keys if k not in now.get(p, [])]
        self.assertEqual(gone, [], "taken out already: remove it from `left`")
        self.assertLessEqual(sum(map(len, self.reg["left"].values())), self.reg["left_at_most"])

    def test_what_is_kept_says_why(self):
        for p, keys in self.reg["kept"].items():
            for k, why in keys.items():
                self.assertGreater(len(why), 15, f"web/{p}: {k}")

    def test_the_rating_never_says_who_sees_it(self):
        with open(os.path.join(ROOT, "web", "ideas", "strings.en.json"), encoding="utf-8") as h:
            self.assertFalse([k for k, v in json.load(h).items() if re.search(r"(?i)\bstaff\b", v)])


if __name__ == "__main__":
    unittest.main()
