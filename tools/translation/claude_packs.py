#!/usr/bin/env python3
"""Writes the screen-text language packs that Claude translated (owner decision 2026-11-07).

    python tools/translation/claude_packs.py <emulator> <folder with <lang>.json files of {key: translation}> [<lang>,<lang>...]

With a list of languages (a new language wave), only those languages' files are read and only their packs are written; every
other language's pack stays exactly as it is.

Each input file must have exactly the keys of web/emulators/<emulator>/strings.en.json (or web/shell/strings.en.json when
the emulator is "shell": the shared shell's own words, merged into every emulator that uses the shell). Every translation passes the
automatic checks of services/translation.run (names, {placeholders} and numbers unchanged; no repetition; no added
words or sentences) and must be written in its language's script, or the tool stops and writes nothing. The packs go
to web/emulators/<emulator>/i18n/<lang>.json with engine "claude-opus-5-5" and the fingerprint of the English, so
tests/test_translation_packs.py catches any pack made from older English. When English screen text changes, Claude
translates the changed keys for every language and runs this tool again."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from services import translation as t  # noqa: E402


def main(emulator, folder, only=None):
    SHARED = {"votestation": os.path.join(ROOT, "web", "votestation"), "schoolkiosk": os.path.join(ROOT, "web", "schoolkiosk"), "classroom": os.path.join(ROOT, "web", "classroom"), "saver": os.path.join(ROOT, "web", "saver"), "ownroles": os.path.join(ROOT, "web", "ownroles"), "realhere": os.path.join(ROOT, "web", "realhere"), "mapwall": os.path.join(ROOT, "web", "mapwall"), "betting": os.path.join(ROOT, "web", "betting"), "essential": os.path.join(ROOT, "web", "essential"), "notice": os.path.join(ROOT, "web", "notice"), "sounds": os.path.join(ROOT, "web", "sounds"), "people": os.path.join(ROOT, "web", "people"), "exchange": os.path.join(ROOT, "web", "exchange"), "cards": os.path.join(ROOT, "web", "cards"), "wallet": os.path.join(ROOT, "web", "wallet"), "rewards": os.path.join(ROOT, "web", "rewards"), "passes": os.path.join(ROOT, "web", "passes"), "academy": os.path.join(ROOT, "web", "academy"), "vote": os.path.join(ROOT, "web", "vote"), "devdocs": os.path.join(ROOT, "web", "devdocs"), "shell": os.path.join(ROOT, "web", "shell"), "pos": os.path.join(ROOT, "web", "pos"), "footer": os.path.join(ROOT, "web", "footer"), "tracking": os.path.join(ROOT, "web", "tracking"), "navigation": os.path.join(ROOT, "web", "navigation"), "chat": os.path.join(ROOT, "web", "chat"), "assist": os.path.join(ROOT, "web", "assist"), "office": os.path.join(ROOT, "web", "office"), "names": os.path.join(ROOT, "web", "names"), "nameinfo": os.path.join(ROOT, "web", "nameinfo"), "map": os.path.join(ROOT, "web", "map"), "wait": os.path.join(ROOT, "web", "wait"), "shared": os.path.join(ROOT, "web", "shared"), "work": os.path.join(ROOT, "web", "work"), "fields": os.path.join(ROOT, "web", "fields"), "plans": os.path.join(ROOT, "web", "plans"), "waysin": os.path.join(ROOT, "web", "waysin"), "outlink": os.path.join(ROOT, "web", "outlink"), "permissions": os.path.join(ROOT, "web", "permissions"), "portal": os.path.join(ROOT, "web", "portal"), "suggest": os.path.join(ROOT, "web", "suggest"), "advert": os.path.join(ROOT, "web", "advert"), "blog": os.path.join(ROOT, "web", "blog"), "ideas": os.path.join(ROOT, "web", "ideas"), "menuorder": os.path.join(ROOT, "web", "menuorder"), "person": os.path.join(ROOT, "web", "person"), "market": os.path.join(ROOT, "web", "market"), "check": os.path.join(ROOT, "web", "check"), "checkout": os.path.join(ROOT, "web", "checkout"), "email": os.path.join(ROOT, "web", "email"), "hardware": os.path.join(ROOT, "web", "hardware"), "query": os.path.join(ROOT, "web", "query"), "querychecks": os.path.join(ROOT, "web", "querychecks"), "rian": os.path.join(ROOT, "web", "rian"), "orderboard": os.path.join(ROOT, "web", "orderboard"), "screenshow": os.path.join(ROOT, "web", "screenshow"), "visits": os.path.join(ROOT, "web", "visits"), "visitend": os.path.join(ROOT, "web", "visitend"), "askhere": os.path.join(ROOT, "web", "askhere"), "placechat": os.path.join(ROOT, "web", "placechat"), "arriveboard": os.path.join(ROOT, "web", "arriveboard"), "scansteps": os.path.join(ROOT, "web", "scansteps"), "screenplan": os.path.join(ROOT, "web", "screenplan"), "trackhere": os.path.join(ROOT, "web", "trackhere"), "occupancy": os.path.join(ROOT, "web", "occupancy"), "alerts": os.path.join(ROOT, "web", "alerts"), "gate": os.path.join(ROOT, "web", "gate"), "cctv": os.path.join(ROOT, "web", "cctv"), "reportform": os.path.join(ROOT, "web", "reportform"), "statusline": os.path.join(ROOT, "web", "statusline"), "exchange": os.path.join(ROOT, "web", "exchange"), "bookhouse": os.path.join(ROOT, "web", "bookhouse"), "bookcust": os.path.join(ROOT, "web", "bookcust"), "todo": os.path.join(ROOT, "web", "todo")}   # shared word packs: the shell's, the POS devices' and the footer's words
    base = SHARED.get(emulator) or next(d for d in (os.path.join(ROOT, "web", "emulators", emulator), os.path.join(ROOT, "web", emulator)) if os.path.isfile(os.path.join(d, "strings.en.json")))          # a shared part by its folder's name
    catalog = json.load(open(os.path.join(base, "strings.en.json"), encoding="utf-8"))
    table, mine, errors = {}, {}, []
    wanted = [x for x in only.split(",") if x] if only else None
    for lang in t.languages():
        if lang == "en" or (wanted and lang not in wanted):
            continue
        path = os.path.join(folder, f"{lang}.json")
        if not os.path.isfile(path):
            errors.append(f"{lang}: missing {path}")
            continue
        tr = json.load(open(path, encoding="utf-8"))
        if set(tr) != set(catalog):
            errors.append(f"{lang}: keys differ from strings.en.json: {sorted(set(tr) ^ set(catalog))}")
            continue
        table[lang] = {catalog[k]: tr[k] for k in catalog}; mine[lang] = tr
        for k in catalog:
            why = t.problems(catalog[k], t.ascii_digits(tr[k]).strip())
            if why:
                errors.append(f"{lang}/{k}: {why}: {tr[k]!r}")
            elif not t.in_own_script(tr[k], lang):
                errors.append(f"{lang}/{k}: not written in its own script: {tr[k]!r}")
    if errors:
        print("\n".join(errors))
        return 1
    engine = t.TableTranslator(table)
    os.makedirs(os.path.join(base, "i18n"), exist_ok=True)
    for lang in t.languages():
        if wanted and lang not in wanted:
            continue
        why = {}
        pack = t.build_pack(catalog, lang, engine, reasons=why)
        # one English text may be two different words elsewhere ("On" a day, "On" for a switch): each key keeps its own translation
        left = {k: v for k, v in catalog.items() if lang != "en" and not why and table[lang][v] != mine[lang][k]}
        while left:
            turn = {v: k for k, v in left.items()}; sub = {k: v for v, k in turn.items()}
            pack["texts"].update(t.build_pack(sub, lang, t.TableTranslator({lang: {v: mine[lang][k] for k, v in sub.items()}}), reasons=why)["texts"])
            left = {k: v for k, v in left.items() if k not in sub}
        if why:
            print(f"{lang}: refused {why}")
            return 1
        with open(os.path.join(base, "i18n", f"{lang}.json"), "w", encoding="utf-8") as f:
            json.dump(pack, f, indent=1, ensure_ascii=False, sort_keys=True)
            f.write("\n")
    print(f"wrote {len(wanted) if wanted else len(t.languages())} packs for {emulator}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    sys.exit(main(*sys.argv[1:]))
