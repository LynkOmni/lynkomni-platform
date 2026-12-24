#!/usr/bin/env python3
"""FAQ structured data for search engines (build section 6; SEO UPDATE 97.6; catalog/help.v1.json): one file per language with every
help question everyone may read and its short answer, from the same words as the help page. An article for signed-in people, business
staff or partners is never in it. Never edit the files by hand:

    python3 tools/help_site_data.py          writes web/site/faq/<language>.json
    python3 tools/help_site_data.py --check  fails when one is out of date (tests/test_help_register.py)"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "site", "faq")


def _load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


def files():
    reg, langs = _load("catalog", "help.v1.json"), sorted(_load("design", "fonts", "scripts.v1.json")["languages"])
    facts = {"languages": str(len(langs))}
    open_to_all = [a["id"] for a in reg["articles"] if a["audience"] == "everyone"]
    out = {}
    for lang in langs:
        w = _load(reg["articles_from"], "strings.en.json") if lang == "en" else _load(reg["articles_from"], "i18n", f"{lang}.json")
        w = w.get("texts", w)

        def said(key):
            t = re.sub(r"\{fact:([a-z0-9_]+)\}", lambda m: facts[m[1]], w[key])      # an unknown fact stops here, never published as written
            return t
        out[f"{lang}.json"] = json.dumps({"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": lang, "mainEntity": [
            {"@type": "Question", "name": said(f"hp_a_{a}_t"), "acceptedAnswer": {"@type": "Answer", "text": said(f"hp_a_{a}_s")}} for a in open_to_all]}, ensure_ascii=False, indent=1) + "\n"
    return out


def main(argv):
    want = files()
    if "--check" in argv:
        have = {n: open(os.path.join(OUT, n), encoding="utf-8").read() for n in os.listdir(OUT)} if os.path.isdir(OUT) else {}
        return 0 if have == want else (print("web/site/faq is stale: run python3 tools/help_site_data.py") or 1)
    os.makedirs(OUT, exist_ok=True)
    for n in os.listdir(OUT):
        if n not in want:
            os.remove(os.path.join(OUT, n))
    for n, t in want.items():
        with open(os.path.join(OUT, n), "w", encoding="utf-8") as f:
            f.write(t)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
