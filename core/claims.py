"""The claims check of LynkReach (SEO UPDATE, blueprint 97): nothing on a public page claims something untrue.

The register is catalog/claims.v1.json. problems() reads every English word of the public pages and says, in plain words:
a word that is never used, a leader's or a replaced name, a typed price, a number or a promise with no proof, a proof that is not
there any more, and a claim whose words are gone. tests/test_claims.py runs it, and tools/publish_site.py refuses to publish while
it finds anything."""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CUR = r"\b(?:USD|EUR|GBP|RWF|KES|NGN|GHS|XAF|XOF|ZAR)\b"
TYPED = re.compile(rf"(?:[$€£¥₦₵]|{CUR})\s?\d|\d[\d.,]*\s?(?:[$€£¥₦₵]|{CUR})")


def load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


def has(text, word):
    """A whole word or phrase in a text, whatever its capitals."""
    return re.search(rf"(?<![^\W_]){re.escape(word)}(?![^\W_])", text, re.I) is not None


def leaders(reg):
    """The leaders' names of catalog/leaders.v1.json, kept internal and never on a public page."""
    import sys
    sys.path.insert(0, os.path.join(ROOT, "tools"))
    import blog_register
    return blog_register.leaders(), blog_register.retired()


def words(reg):
    """Every public word: (folder, key, text)."""
    for folder in reg["public_words"]:
        staff = tuple(reg["desk_only"].get(folder, []))
        for k, v in load(*folder.split("/"), "strings.en.json").items():
            if not (staff and k.startswith(staff)):
                yield folder, k, v


def needs_proof(reg, text):
    """Why a sentence needs a proof: it holds a number, or a word that promises or compares. None when it needs none."""
    t = re.sub(r"\{\w+\}", " ", text)
    if re.search(r"\d", t):
        return "a number"
    return next((w for w in reg["promise_words"] if has(t, w)), None)


def check_text(reg, key, text, names=((), ())):
    """What may never stand in one public sentence, whatever its proof."""
    out, ok = [], {(a["key"], a["word"]) for a in reg["allowed"]}
    for g in reg["never_say"]:
        out += [f"{key}: never say \"{w}\". {g['why']}" for w in g["words"] if has(text, w) and (key, w) not in ok]
    out += [f"{key}: names {c}, which is another company" for c in names[0] if c not in reg["partners_named_ok"] and has(text, c)]
    out += [f"{key}: uses the replaced name {r}" for r in names[1] if has(text, r)]
    if TYPED.search(text):
        out.append(f"{key}: a typed price; prices come from the price list")
    return out


def counts():
    """The figures a sentence may round down to ("more than 50 connected services")."""
    names = load("catalog", "names.v1.json")["names"]
    return {"services": sum(1 for n in names if n.get("kind") in ("product", "service"))}


def problems(reg=None):
    reg = reg or load("catalog", "claims.v1.json")
    out, names, used, seen = [], leaders(reg), set(), set()
    for pid, p in reg["proofs"].items():
        for w in p["where"]:
            path = os.path.join(ROOT, w["file"])
            if not os.path.isfile(path):
                out.append(f"proof {pid}: {w['file']} is gone")
                continue
            with open(path, encoding="utf-8") as f:
                if w["marker"] not in f.read():
                    out.append(f"proof {pid}: \"{w['marker']}\" is no longer in {w['file']}")
        if not p["where"] and pid != "plain_words":
            out.append(f"proof {pid}: names no test, register or rule")
    for folder, key, text in words(reg):
        out += check_text(reg, key, text, names)
        seen.add((folder, key))
        why, given = needs_proof(reg, text), reg["claims"].get(folder, {}).get(key)
        if why and not given:
            out.append(f"{key}: says {why} and names no proof: \"{text[:90]}\"")
        for pid in given or []:
            used.add(pid)
            if pid not in reg["proofs"]:
                out.append(f"{key}: unknown proof {pid}")
        m = re.search(r"more than (\d+) connected services", text)
        if m and counts()["services"] <= int(m.group(1)):
            out.append(f"{key}: says more than {m.group(1)} services; there are {counts()['services']}")
    for folder, got in reg["claims"].items():
        out += [f"{k}: the claim's words are gone from {folder}" for k in got if (folder, k) not in seen]
    out += [f"proof {p}: no claim uses it" for p in reg["proofs"] if p not in used]
    return out


if __name__ == "__main__":
    import sys
    bad = problems()
    print("\n".join(bad) if bad else "every public claim has its proof")
    sys.exit(bool(bad))
