"""A button's word is a command, never a state or a thing: "Open" on a button is "Ouvrir", never "Ouvert" (is open).

English uses one word for both, so a translation copied from a state chip or a table heading reads wrongly on a button
(found 2026-12-25: the button that opens a paid file said "is open" in almost every language)."""
import glob
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# English word -> the forms that are a state or a thing, never a command, in languages that tell them apart
NOT_A_COMMAND = {
    "Open": {"fr": {"Ouvert", "Ouverte"}, "de": {"Offen"}, "es": {"Abierto", "Abierta"}, "ja": {"受付中", "営業中"}, "pl": {"Otwarte"}},
    "Move": {"fr": {"Transfert"}, "de": {"Umzug"}, "es": {"Traslado"}, "it": {"Trasferimento"}},
    "Start": {"fr": {"Début"}, "de": {"Beginn"}, "es": {"Inicio"}, "it": {"Inizio"}},
    "Check": {"fr": {"Contrôle", "Vérification"}, "de": {"Prüfung"}},
    "Change": {"fr": {"Changement"}, "de": {"Änderung"}},
    "Score": {"fr": {"Note"}, "de": {"Bewertung"}, "es": {"Puntuación"}},
    "Record": {"fr": {"Fiche"}, "de": {"Datensatz"}, "es": {"Ficha"}},
    "Void": {"fr": {"Annulée"}, "de": {"Storniert"}, "es": {"Anulada"}, "it": {"Annullata"}, "pl": {"Anulowana"}, "nl": {"Geannuleerd"}},
    "Run": {"fr": {"Calcul"}, "de": {"Lauf"}, "es": {"Cálculo"}, "it": {"Calcolo"}, "ja": {"計算"}},
    "Draft": {"fr": {"Brouillon"}, "de": {"Entwurf"}, "es": {"Borrador"}},
}
SETS_A_STATE = {"ppl_counter_open", "draft"}   # a switch between two states (a counter, a shop) and a figure's name


def button_keys():
    """The word keys used as the text of a button: btn("act", "key") and <button ...>...t("key")."""
    found = set()
    for path in glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")) + glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts")):
        if "generated" in path:
            continue
        with open(path, encoding="utf-8") as f:
            text = f.read()
        for m in re.finditer(r'\bbtn\((?:`[^`\n]*`|"[^"\n]*"),([^)\n]{0,120})', text):
            found.update(re.findall(r'"([a-z][a-z0-9]*_[a-z0-9_]+)"', m[1]))
        for m in re.finditer(r"<button[^\n]{0,300}?</button>", text):
            found.update(re.findall(r't\("([a-z][a-z0-9_]+)"', m[0]))
    return found


class ButtonWords(unittest.TestCase):
    def test_a_button_says_what_to_do_not_what_is(self):
        keys, wrong, seen = button_keys(), [], 0
        self.assertGreater(len(keys), 500)
        for path in sorted(glob.glob(os.path.join(ROOT, "web", "**", "strings.en.json"), recursive=True)):
            if not os.path.isdir(os.path.join(os.path.dirname(path), "i18n")): continue      # English only so far, and on no page: its languages come with its session's next hand-over
            with open(path, encoding="utf-8") as f:
                english = json.load(f)
            english = english.get("texts", english.get("strings", english))
            for key, word in english.items():
                if key not in keys or key in SETS_A_STATE or word not in NOT_A_COMMAND:
                    continue
                seen += 1
                for lang, bad in NOT_A_COMMAND[word].items():
                    with open(os.path.join(os.path.dirname(path), "i18n", f"{lang}.json"), encoding="utf-8") as f:
                        said = json.load(f)["texts"].get(key)
                    if said in bad:
                        wrong.append(f"{key} ({word}) in {lang}: {said}")
        self.assertGreater(seen, 20)
        self.assertEqual(wrong, [], "a button needs the command, not the state or the thing")


if __name__ == "__main__":
    unittest.main()
