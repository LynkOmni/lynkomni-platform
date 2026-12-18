#!/usr/bin/env python3
"""The alphabet of every interface language for MENU ORDER (owner rule 2026-12-18, project doc claude/lynkomni-menu-order.md).

Every menu, drop-down and list of links is sorted in the reader's own language by that language's own alphabet. The order of
each letter (and of the letters that count as one, such as Hungarian "cs" or Croatian "lj") is worked out once from the Unicode
collation of the language (ICU, through Node's Intl.Collator) and kept here as a table, so the Python reference, the TypeScript
apps, Lite and offline devices all sort exactly the same and nothing is downloaded at run time (part 6 point 17).

The letters looked at are the language's own letters (design/fonts/scripts.v1.json), the basic Latin letters every language
meets in Lynk names, and every letter its word packs use (which covers the Chinese and Japanese characters on LynkOmni's screens).
Hangul syllables are left out: their code point order is the Korean alphabet order already.

  python3 tools/menu_order_tables.py           writes catalog/collation.v1.json and ts/src/collation.generated.ts (needs node)
  python3 tools/menu_order_tables.py --check   fails when ts/src/collation.generated.ts no longer matches the register"""
import glob, json, os, subprocess, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = os.path.join(ROOT, "catalog", "collation.v1.json")
TS = os.path.join(ROOT, "ts", "src", "collation.generated.ts")
SCRIPTS = json.load(open(os.path.join(ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8"))
LATIN = "abcdefghijklmnopqrstuvwxyz"

NODE = r"""
const input = JSON.parse(require("fs").readFileSync(0, "utf8"));
const out = {};
for (const [lang, o] of Object.entries(input)) {
  const coll = new Intl.Collator(o.locale, { sensitivity: "base" });
  // a mark that does not count at the alphabet level (an accent, a Thai tone mark) is left out, so it is passed over
  const singles = [...new Set(o.chars)].filter((c) => coll.compare(c, "") !== 0);
  // letters that count as one: a pair (or three) that sorts after its first letter followed by the last letter of the alphabet
  // a letter made of two or three (Hungarian "cs", Croatian "lj"): it sorts differently once a combining grapheme joiner
  // (U+034F, which blocks such letters and is otherwise ignored) is put between its parts
  const CGJ = "\u034f";
  const multi = [];
  for (const x of o.base) for (const y of o.base) if (coll.compare(x + y, x + CGJ + y) !== 0) multi.push(x + y);
  for (const m of [...multi]) for (const z of o.base) if (coll.compare(m + z, m + CGJ + z) !== 0) multi.push(m + z);
  const all = [...singles, ...multi];
  all.sort((a, b) => coll.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0));
  const classes = [];
  for (const c of all) {
    const prev = classes[classes.length - 1];
    if (prev && coll.compare(prev[0], c) === 0) prev.push(c); else classes.push([c]);
  }
  out[lang] = classes.map((k) => k.join(" "));
}
process.stdout.write(JSON.stringify(out));
"""


def pack_letters():
    """Every letter each language's word packs use, lowered."""
    out = {}
    for f in glob.glob(os.path.join(ROOT, "web", "**", "i18n", "*.json"), recursive=True):
        lang = os.path.basename(f)[:-5]
        try:
            texts = json.load(open(f, encoding="utf-8"))["texts"]
        except Exception:
            continue
        s = out.setdefault(lang, set())
        for v in texts.values():
            for c in unicodedata.normalize("NFC", str(v)).lower():
                if (c.isalpha() or unicodedata.category(c).startswith("M")) and not ("\uac00" <= c <= "\ud7a3"):
                    s.add(c)
    return out


def build():
    letters = pack_letters()
    ask = {}
    for lang, info in SCRIPTS["languages"].items():
        own = "".join(c for c in unicodedata.normalize("NFC", info.get("letters", "")).lower() if not ("\uac00" <= c <= "\ud7a3"))
        chars = sorted(set(LATIN) | set(own) | letters.get(lang, set()) | letters.get(info.get("form_of", ""), set()))
        script = info["script"]
        if script in ("han-simplified", "han-traditional", "japanese", "korean"):
            base = []
        elif script in ("latin", "vietnamese", "cyrillic", "greek"):
            base = sorted(c for c in (set(LATIN) | set(own)) if c.isalpha() and len(c) == 1)
        else:   # Arabic, Hebrew, Indic, Thai, Ethiopic: the language's own letters and marks, where letters made of two are common
            base = sorted(c for c in (set(own) | letters.get(lang, set())) if len(c) == 1 and not c.isascii())
        ask[lang] = {"locale": lang, "chars": chars, "base": base}
    r = subprocess.run(["node", "-e", NODE], input=json.dumps(ask), capture_output=True, text=True, check=True)
    tables = json.loads(r.stdout)
    return {"version": 1,
            "rule": "MENU ORDER (owner 2026-12-18): every menu, drop-down and list of links is in the reader's own alphabetical order. Each language's letters in order, from the Unicode collation of that language; letters in one entry count as the same letter (case and accents never split the order); an entry with two or three letters is one letter of that alphabet. Read through core/navigation.py menu_order and ts/src/navigation.ts menuOrder; tools/menu_order_tables.py writes it.",
            "script_order": ["latin", "greek", "cyrillic", "hebrew", "arabic", "devanagari", "bengali", "tamil", "thai", "ethiopic", "hangul", "kana", "han", "other"],
            "prevowels": {},
            "languages": {lang: {"script": SCRIPTS["languages"][lang]["script"], "letters": tables[lang]} for lang in sorted(tables)}}


def ts_text(reg):
    return ("// Generated by tools/menu_order_tables.py from catalog/collation.v1.json. Do not edit.\n"
            f"export const COLLATION: {{ script_order: readonly string[]; prevowels: Record<string, string>; languages: Record<string, {{ script: string; letters: readonly string[] }}> }} = {json.dumps({k: reg[k] for k in ('script_order', 'prevowels', 'languages')}, ensure_ascii=False, separators=(',', ':'))};\n")


def main():
    if "--check" in sys.argv:
        reg = json.load(open(REG, encoding="utf-8"))
        cur = open(TS, encoding="utf-8").read() if os.path.exists(TS) else ""
        if cur != ts_text(reg):
            print("ts/src/collation.generated.ts is stale: run python3 tools/menu_order_tables.py")
            sys.exit(1)
        return
    reg = build()
    with open(REG, "w", encoding="utf-8") as f:
        json.dump(reg, f, ensure_ascii=False, indent=1)
        f.write("\n")
    with open(TS, "w", encoding="utf-8") as f:
        f.write(ts_text(reg))
    print(f"{len(reg['languages'])} alphabets -> catalog/collation.v1.json and ts/src/collation.generated.ts")


if __name__ == "__main__":
    main()
