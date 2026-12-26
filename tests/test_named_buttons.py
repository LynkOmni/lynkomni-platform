"""When a text tells a person which button to press, it uses that button's own words, in every language; and one button has one name on every screen.

Found 2026-12-25: the help said "Impossible de se connecter ?" where the button says "Impossible de vous connecter ?"; about 90 texts in 40 languages had
drifted apart like that, and the help called the secret word in our emails a "safety word"."""
import glob
import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HELP, SUPPORT = "web/emulators/help-center", "web/emulators/support-page"
# (the text that names a button), (the button)
NAMED = [
    ((HELP, "hp_a_cant_sign_in_s"), ("web/waysin", "wy_cant_sign_in")),
    ((HELP, "hp_a_device_keeps_b1"), ("web/emulators/website", "ws_ck_clear")),
    ((HELP, "hp_a_assist_how_b1"), ("web/assist", "aw_btn")),
    ((HELP, "hp_a_ad_report_s"), ("web/pos", "ad_report")),
    ((HELP, "hp_a_identity_stolen_b1"), ("web/waysin", "wy_lock_now")),
    ((SUPPORT, "sck_also"), ("web/waysin", "wy_lock_now")),
    ((HELP, "hp_none_next"), (HELP, "hp_stuck")),
    ((HELP, "hp_a_reach_person_s"), (HELP, "hp_stuck")),
    ((HELP, "hp_a_check_failed_b1"), ("web/shell", "ppl_at_please_check")),
]
# the same button on several screens
SAME = [[("web/waysin", "wy_lock_now"), (SUPPORT, "sck_lock"), ("web/emulators/account-site", "lock_title")], [("web/assist", "aw_btn"), (SUPPORT, "sck_btn")],
        [("web/waysin", "wy_cant_sign_in"), ("web/waysin", "wy_recover_title")]]


def words(folder, lang):
    with open(os.path.join(ROOT, folder, "i18n", lang + ".json"), encoding="utf-8") as f:
        return json.load(f)["texts"]


def button(text):
    """The button's name: its first question or its whole text, without the marks around it."""
    for mark in "?？؟;":
        text = text.split(mark)[0]
    return text.strip(" ¿").lower()


class NamedButtons(unittest.TestCase):
    LANGS = sorted(os.path.basename(p)[:-5] for p in glob.glob(os.path.join(ROOT, HELP, "i18n", "*.json")))

    def test_a_text_names_the_button_as_the_button_is_named(self):
        self.assertGreaterEqual(len(self.LANGS), 50)
        wrong = [f"{lang} {key}: {words(d, lang)[k]!r} is not in {words(folder, lang)[key][:90]!r}" for lang in self.LANGS for (folder, key), (d, k) in NAMED
                 if button(words(d, lang)[k]) not in words(folder, lang)[key].lower()]
        self.assertEqual(wrong, [], "\n".join(wrong))

    def test_one_button_has_one_name(self):
        wrong = [f"{lang}: {sorted(names)}" for lang in self.LANGS for places in SAME if len(names := {words(d, lang)[k] for d, k in places}) > 1]
        self.assertEqual(wrong, [], "\n".join(wrong))


if __name__ == "__main__":
    unittest.main()
