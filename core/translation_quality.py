"""Full translation testing (owner 2026-12-10, master blueprint 111.4; catalog/translation-quality.v1.json).

No native-speaker review: every interface language is translated by the system and fully tested to be correct. The eleven checks
live in the register. Automatic checks run here on every pack in every build; recorded checks (meaning by back-translation, two
independent passes, glossary, counts, voice, crucial texts) are done when a language is translated or changed and are proven by a
record per language and pack in contract/translation-checks/<lang>.json that carries the fingerprint of the exact texts checked.
Any later change to a text makes that pack's record stale, so the language is no longer fully tested until it is checked again."""
import datetime, glob, hashlib, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REGISTER = json.load(open(os.path.join(ROOT, "catalog", "translation-quality.v1.json"), encoding="utf-8"))
RECORDS = os.path.join(ROOT, REGISTER["records_dir"])
          "work", "people", "fields", "waysin", "plans", "outlink", "permissions", "suggest", "advert", "blog", "ideas", "menuorder", "portal", "checkout", "market", "bookhouse", "bookcust", "bookhouse", "bookcust", "email", "hardware", "gate", "exchange", "check", "vote", "academy", "rewards", "wallet", "cards", "gate", "cctv", "exchange", "check", "vote", "academy", "rewards", "wallet", "cards", "devdocs", "passes", "alerts", "rian", "passes", "alerts")
>>=======
SHARED = ("map", "shell", "person", "pos", "footer", "tracking", "navigation", "chat", "assist", "office", "names", "nameinfo", "wait", "shared",
          "work", "fields", "waysin", "plans", "outlink", "permissions", "suggest", "blog", "ideas", "menuorder", "portal", "checkout", "market", "bookhouse", "bookcust", "email", "hardware", "query", "querychecks", "gate", "exchange", "check", "vote", "academy", "rewards", "wallet", "cards", "devdocs", "passes", "alerts")
>>>>>>> /tmp/tmpjhsqwdyc/t
AUTOMATIC = [c["id"] for c in REGISTER["checks"] if c["how"] == "automatic"]
RECORDED = [c["id"] for c in REGISTER["checks"] if c["how"] == "recorded"]


def packs():
    """Every word pack: its id and folder (each emulator's own words and every shared word pack)."""
    out = {}
    for src in sorted(glob.glob(os.path.join(ROOT, "web", "emulators", "*", "strings.en.json"))):
        out[os.path.basename(os.path.dirname(src))] = os.path.dirname(src)
    for d in SHARED:
        out[d] = os.path.join(ROOT, "web", d)
    for src in sorted(glob.glob(os.path.join(ROOT, "web", "*", "strings.en.json"))):          # a new shared list joins the testing by itself
        out.setdefault(os.path.basename(os.path.dirname(src)), os.path.dirname(src))
    return out


def languages():
    from services import translation as t
    return [l for l in t.languages() if l != "en"]


def _load(folder, lang):
    path = os.path.join(folder, "i18n", f"{lang}.json")
    return json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else None


def fingerprint(pack):
    """The fingerprint a record keeps: the English it came from and every translated text, so a change to either is seen."""
    body = json.dumps({"source": pack["source_sha256"], "texts": pack["texts"]}, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(body.encode("utf-8")).hexdigest()


_WORD = r"[^\W\d_]"
_APOS = re.compile(rf"{_WORD}['’]{_WORD}|(?:^|\s)['’]{_WORD}")


def _crucial_re():
    return re.compile(r"\b(" + "|".join(re.escape(w) for w in REGISTER["crucial_words"]) + r")\b", re.IGNORECASE)


def crucial(english):
    return bool(_crucial_re().search(english))


def counted(english):
    return any("{" + p + "}" in english for p in REGISTER["count_placeholders"])


_EN = {}


def _english(folder):
    """The English catalog of a word pack and the fingerprint its packs must be made from (read once per run)."""
    if folder not in _EN:
        from services import translation as t
        catalog = json.load(open(os.path.join(folder, "strings.en.json"), encoding="utf-8"))
        _EN[folder] = (catalog, t.build_pack(catalog, "en")["source_sha256"], {k: t.protect(v)[1] for k, v in catalog.items()})
    return _EN[folder]


def automatic_problems(lang, folder, deep=True):
    """The automatic checks (complete, untouched, alphabet) on one language's pack of one word pack; empty when it passes.
    deep=False checks completeness and the apostrophe rule only (the full per-text checks also run in tests/test_translation_packs.py)."""
    from services import translation as t
    catalog, source, tokens_of = _english(folder)
    pack = _load(folder, lang)
    if pack is None:
        return ["complete: no pack"]
    out = []
    if pack["source_sha256"] != source:
        out.append("complete: made from older English")
    if set(pack["texts"]) != set(catalog):
        out.append(f"complete: keys differ {sorted(set(pack['texts']) ^ set(catalog))[:5]}")
    if pack.get("kept_in_english"):
        out.append(f"complete: left in English {pack['kept_in_english'][:5]}")
    letter = REGISTER["apostrophe_letters"].get(lang)
    for k, en in catalog.items():
        text = pack["texts"].get(k)
        if text is None:
            continue
        tokens = tokens_of[k]
        if deep:
            for tok in tokens:
                if text.count(tok) != en.count(tok):
                    out.append(f"untouched: {k}: {tok!r}")
            why = t.problems(en, text)
            if why:
                out.append(f"untouched: {k}: {why}")
            if not t.in_own_script(text, lang):
                out.append(f"alphabet: {k}: not in its own script")
        if letter:
            bare = text
            for tok in tokens:
                bare = bare.replace(tok, " ")
            if _APOS.search(bare):
                out.append(f"alphabet: {k}: an apostrophe where the letter {letter} belongs")
    return out


def record_of(lang):
    path = os.path.join(RECORDS, f"{lang}.json")
    return json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {"lang": lang, "packs": {}}


def pack_state(lang, pid, folder):
    """current (recorded checks done on exactly these texts), stale (texts changed since) or missing."""
    pack = _load(folder, lang)
    rec = record_of(lang)["packs"].get(pid)
    if pack is None or rec is None:
        return "missing"
    if rec.get("fingerprint") != fingerprint(pack) or sorted(rec.get("checks", [])) != sorted(RECORDED):
        return "stale"
    return "current"


def tested(lang):
    """Fully tested: every pack passes the automatic checks and has a current record of the recorded checks."""
    for pid, folder in packs().items():
        if automatic_problems(lang, folder, deep=False) or pack_state(lang, pid, folder) != "current":
            return False
    rec = record_of(lang)
    return bool(rec.get("voice")) and set(rec.get("glossary", {})) == set(REGISTER["glossary_terms"])


def due_section(lang):
    """The build section where a language not yet fully tested is due: its wave's section, or 5 for waves 1 to 3."""
    waves = json.load(open(os.path.join(ROOT, "design", "fonts", "language_waves.v1.json"), encoding="utf-8"))
    for w in waves["waves"]:
        if w["wave"] >= 4 and any(x["code"] == lang for x in w["languages"]):
            return w["section"]
    return "5"


def work(lang):
    """What the recorded checks still have to cover for one language: texts, crucial texts and texts with counts, by pack."""
    out = {}
    for pid, folder in packs().items():
        if pack_state(lang, pid, folder) == "current":
            continue
        catalog = json.load(open(os.path.join(folder, "strings.en.json"), encoding="utf-8"))
        out[pid] = {"texts": len(catalog), "crucial": sum(crucial(v) for v in catalog.values()),
                    "counted": sum(counted(v) for v in catalog.values())}
    return out


def write_record(lang, pid, retranslated, voice=None, glossary=None, checks=None):
    """Kept only after the recorded checks are done for this pack; refused while an automatic check fails."""
    folder = packs()[pid]
    problems = automatic_problems(lang, folder)
    if problems:
        raise ValueError(f"{lang}/{pid}: automatic checks fail first: {problems[:3]}")
    done = sorted(checks or RECORDED)
    if done != sorted(RECORDED):
        raise ValueError(f"{lang}/{pid}: every recorded check is needed: {sorted(set(RECORDED) - set(done))}")
    pack = _load(folder, lang)
    rec = record_of(lang)
    if voice:
        rec["voice"] = voice
    if glossary is not None:
        missing = set(REGISTER["glossary_terms"]) - set(glossary)
        if missing:
            raise ValueError(f"{lang}: glossary lacks {sorted(missing)}")
        rec["glossary"] = {k: glossary[k] for k in REGISTER["glossary_terms"]}
    rec["packs"][pid] = {"fingerprint": fingerprint(pack), "texts": len(pack["texts"]), "retranslated": int(retranslated),
                         "checks": done, "date": datetime.date.today().isoformat()}
    os.makedirs(RECORDS, exist_ok=True)
    with open(os.path.join(RECORDS, f"{lang}.json"), "w", encoding="utf-8") as f:
        json.dump(rec, f, indent=1, ensure_ascii=False, sort_keys=True)
        f.write("\n")
    return rec
