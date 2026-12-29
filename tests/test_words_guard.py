"""No screen ever shows a raw word name such as "ppl_at_way_whatsapp" (owner report 2026-11-19: the LynkQueue phone page showed
two, because it borrowed LynkAttend's words and the page builder left LynkAttend's words out). For every emulator: every word
name its own code, or any code it imports, writes out must be packed into that emulator's file, in English and in every
language pack it carries. Runs without a browser, so it runs in every check."""
import json, os, re, unittest
from web.emulators import build_data as B

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EMULATORS = sorted(d for d in os.listdir(os.path.join(ROOT, "web", "emulators")) if os.path.isfile(os.path.join(ROOT, "web", "emulators", d, "app.ts")))
IMPORT = re.compile(r'^import\s+(?!type\b)[^;]*?from\s+"[./]*(?:ts/src/)?([a-z]+)\.js";', re.M)
LITERAL = re.compile(r"[\"'`]([a-z][a-z0-9]*_[a-z0-9_]+)[\"'`]")


def imported_sources(emulator):
    """The emulator's app.ts and every TypeScript module it imports, directly or through another module."""
    seen, todo, out = set(), [os.path.join(ROOT, "web", "emulators", emulator, "app.ts")], []
    while todo:
        path = todo.pop()
        if path in seen or not os.path.isfile(path):
            continue
        seen.add(path)
        with open(path, encoding="utf-8") as f:
            src = B.with_late(f.read(), path)
        out.append(src)
        todo += [os.path.join(ROOT, "ts", "src", f"{n}.ts") for n in IMPORT.findall(src)]
    return "\n".join(out)


def word_names(emulator):
    """Every word name in the word lists this page carries: its own and the shared lists it uses (a code that merely looks like a
    word name elsewhere, such as the payment method "bank_transfer", is data, not a word on screen)."""
    import json
    names = set()
    folders = [os.path.join(ROOT, "web", "emulators", emulator)] + [os.path.join(ROOT, f) for f in B.shared_folders(emulator)]
    for folder in folders:
        p = os.path.join(folder, "strings.en.json")
        if os.path.isfile(p):
            with open(p, encoding="utf-8") as f:
                names |= set(json.load(f))
    return names


with open(os.path.join(B.ROOT, "web", "essential", "strings.en.json"), encoding="utf-8") as _f: ESSENTIAL = json.load(_f)
with open(os.path.join(B.ROOT, "web", "betting", "strings.en.json"), encoding="utf-8") as _f: BETTING = json.load(_f)


class WordsGuard(unittest.TestCase):
    def test_a_word_name_means_one_thing(self):
        """Shared words travel together in one page: the same name with two texts shows a person the wrong one."""
        import glob, json
        seen = {}
        for path in sorted(glob.glob(os.path.join(ROOT, "web", "*", "strings.en.json"))):
            with open(path, encoding="utf-8") as f:
                for key, text in json.load(f).items(): seen.setdefault(key, {}).setdefault(text, []).append(os.path.basename(os.path.dirname(path)))
        self.assertEqual({k: v for k, v in seen.items() if len(v) > 1 and k != "offline"}, {})      # "offline": a till says that it still works, on purpose

    def test_every_reason_the_exchange_phone_gives_has_its_words(self):
        """A reason is written as a pair of word names in a table, so it is checked by itself (owner's rule: no raw word name)."""
        with open(os.path.join(ROOT, "ts", "src", "xcphone.ts"), encoding="utf-8") as f:
            table = re.search(r"const XV_WHY[^\n]*", f.read()).group(0)
        keys = set(re.findall(r'"([a-z]+_[a-z_]+)"', table)); self.assertGreater(len(keys), 10)
        import json
        have = set()
        for folder in ("exchange", "fields", "pos", os.path.join("emulators", "exchange-phone")):
            path = os.path.join(ROOT, "web", folder, "strings.en.json")
            if os.path.isfile(path):
                with open(path, encoding="utf-8") as f:
                    have |= set(json.load(f))
        self.assertEqual(sorted(keys - have), [])

    def test_every_word_a_page_uses_is_packed_into_it(self):
        missing = {}
        for emu in EMULATORS:
            used = set(B.imported_literals(emu)) & word_names(emu)
            if emu in B.ONE_TRACKER: used -= {w for w in used if w.startswith(("trk_", "tl_", "tw_")) and w not in B.tracker_words(B.ONE_TRACKER[emu])}          # the tower's words: this page never draws it
            if emu == "account-site": used -= {w for w in used if B.account_leaves(w)}   # the business's Brand look page and the public ideas board: this page never draws them
            if emu in B.STEP_UP_ONLY: used -= {w for w in used if w.startswith("wy_") and not B.step_up_word(w)}   # the step-up card alone: this page never draws the sign-in pages
            packs = B.language_packs(emu)
            if B.imports_part(emu, "essentialview.ts"): used -= {w for w in used if w.startswith("es_") and w not in B.essential_words(emu, ESSENTIAL)}      # Pay a provider: a counter and a kiosk never draw a person's own part, an account never the cash lines
            if B.imports_part(emu, "betself.ts"): used -= {w for w in used if w in BETTING and w not in B.betting_words(emu, BETTING)}      # LynkBet: a kiosk never draws a person's own tickets, the board never a slip
            for lang, pack in packs.items():
                gone = sorted(used - set(pack["texts"]))
                if gone:
                    missing[f"{emu} ({lang})"] = gone
        self.assertEqual(missing, {}, "\n".join(f"{k}: {v[:8]}{' ...' if len(v) > 8 else ''}" for k, v in missing.items()))


if __name__ == "__main__":
    unittest.main()
