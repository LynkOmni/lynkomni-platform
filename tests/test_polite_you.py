"""Dutch, German, Spanish, Italian, Romanian and Yoruba speak to people politely, in every word list.

The voice rule is in catalog/translation-quality.v1.json. Found 2026-12-25: the newer lists (academy, check,
vote, market, account-site and others) used the familiar "you" while the older ones used the polite one.
Hungarian has its own test (tests/test_hungarian_polite.py)."""
import glob
import json
import os
import re
import unicodedata
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARK = "[\u0300\u0301\u0323]"
# words that are only ever the familiar form; a new familiar word found on a screen joins the list
FAMILIAR = {
    "nl": r"\b(je|jij|jou|jouw|jullie|jezelf)\b",
    "de": r"\b(du|dich|dir|dein|deine|deinen|deinem|deiner|deines|euch|euer|eure|kannst|willst|musst|hast|bist)\b",
    "es": r"\b(tú|tu|tus|tuyo|tuya|tuyos|tuyas|ti|contigo|puedes|pon|tienes|quieres|eres|debes|has|te)\b",
    "it": r"\b(tu|tuo|tua|tuoi|tue|puoi|hai|vuoi|devi|ti|sei stato|ti serve)\b",
    "ro": r"\b(te|îți|tu|tău|ta|tăi|tale|tine|ție|poți|vrei|ești|trebuie să faci|știi|vezi|primești|folosești)\b",
    "yo": rf"(?<![\w\u0300\u0301\u0323])(rẹ|ìwọ|tìrẹ|wàá)(?!\w)(?!{MARK})",
}


def texts(lang):
    for path in sorted(glob.glob(os.path.join(ROOT, "web", "**", "i18n", f"{lang}.json"), recursive=True)):
        if f"{os.sep}dist{os.sep}" in path:
            continue
        with open(path, encoding="utf-8") as fh:
            for key, text in json.load(fh)["texts"].items():
                yield os.path.relpath(path, ROOT), key, unicodedata.normalize("NFC", text)


class PoliteYou(unittest.TestCase):
    def test_never_the_familiar_form(self):
        for lang, pattern in FAMILIAR.items():
            word = re.compile(pattern, re.IGNORECASE)
            wrong = [f"{p}: {k}: {t[:90]}" for p, k, t in texts(lang) if word.search(re.sub(r"\{\w+\}|\S+@\S+", " ", t))]
            with self.subTest(lang=lang):
                self.assertEqual(wrong, [], f"{lang}: {len(wrong)} texts use the familiar form; write the polite one")


if __name__ == "__main__":
    unittest.main()
