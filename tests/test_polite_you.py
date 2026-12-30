"""Every language with a polite "you" that is checked here speaks to people politely, in every word list.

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
    "hr": r"\b(tvoj\w*|tebe|tebi|tobom|odlučuješ|možeš|želiš|imaš|nemaš|dobivaš|plaćaš|vidiš)\b",
    "bs": r"\b(tvoj\w*|tebe|tebi|tobom|odlučuješ|možeš|želiš|imaš|nemaš|dobijaš|plaćaš|vidiš)\b",
    "sr": r"\b(твој\w*|тебе|теби|тобом|одлучујеш|можеш|желиш|имаш|немаш|добијаш|плаћаш|видиш)\b",
    "tr": r"\b(sen|seni|sana|senin|sende|senden)\b",
    "yi": r"(?<!\w)(דו|דיר|דיך|דײַן|דײַנע|דיין|דיינע)(?!\w)",
    "zh-Hans": r"你",
    "zh-Hant": r"你",
    "he": r"(?<![א-ת'\"])(אתה|שאתה|אותך|שלך|אליך|ממך|עליך|איתך|אצלך|עבורך|בשבילך)(?![א-ת'\"])",
    "yo": rf"(?<![\w\u0300\u0301\u0323])(rẹ|ìwọ|tìrẹ|wàá)(?!\w)(?!{MARK})",
}

# short commands are fine on buttons, but a whole sentence speaks to a person: it never opens with a familiar command
SENTENCES = {
    "es": r"(?:^|[.;:!?] )(elige|escribe|añade|rellena|desconecta|contacta|haz|ponle|cámbialo|ábrelo|escríbelo|prueba con|sube el|acerca el|separa más)\b",
    "it": r"(?:^|[.;:!?] )(scegli|scrivi|compila|aggiungi|correggi|incolla|invia un|digita|guarda|chiedi|leggi|metti|sei offline|non inviarlo)\b",
}
PEOPLE_TYPE = {"hp_a_assist_how_w"}   # words people type to an assistant themselves
HE_OR_SHE = {"ah_rian_sums", "tl_gigs_rule"}   # Spanish: here the same word means "it writes" and "chooses"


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
            wrong = [f"{p}: {k}: {t[:90]}" for p, k, t in texts(lang) if k not in PEOPLE_TYPE and word.search(re.sub(r"\{\w+\}|\S+@\S+", " ", t))]
            with self.subTest(lang=lang):
                self.assertEqual(wrong, [], f"{lang}: {len(wrong)} texts use the familiar form; write the polite one")

    def test_a_sentence_never_opens_with_a_familiar_command(self):
        for lang, pattern in SENTENCES.items():
            word = re.compile(pattern, re.IGNORECASE)
            wrong = [f"{p}: {k}: {t[:90]}" for p, k, t in texts(lang) if k not in HE_OR_SHE and t.rstrip().endswith((".", "!", "?")) and word.search(t)]
            with self.subTest(lang=lang):
                self.assertEqual(wrong, [], f"{lang}: {len(wrong)} sentences use a familiar command; write the polite one")

    def test_the_storefront_has_its_own_word_in_every_language(self):
        # Storefront is a plain word (catalog/names.v1.json calls no product that): every language says its own
        for path in sorted(glob.glob(os.path.join(ROOT, "web", "shell", "i18n", "*.json"))):
            lang = os.path.basename(path)[:-5]
            if lang == "en":
                continue
            wrong = [f"{p}: {k}: {t[:90]}" for p, k, t in texts(lang) if "storefront" in t.lower()]
            with self.subTest(lang=lang):
                self.assertEqual(wrong, [], f"{lang}: write the language's own word for Storefront (web/shell side_storefront)")


if __name__ == "__main__":
    unittest.main()
