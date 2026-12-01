#!/usr/bin/env python3
"""The website's files for search engines (build section 5; catalog/site.v1.json, catalog/search.v1.json): the sitemap with every
built page of lynkomni.com in every language, and robots.txt. Only built pages are listed; a planned
page joins when its step builds it. Never edit the files by hand: change the registers and run

    python3 tools/site_files.py          writes web/site/sitemap.xml, robots.txt and _headers
    python3 tools/site_files.py --check  fails when either is out of date (tests/test_site.py)"""
import json, os, sys
from xml.sax.saxutils import escape

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "site")
ORIGIN = "https://lynkomni.com"


def langs():
    with open(os.path.join(ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8") as f:
        return sorted(json.load(f)["languages"])


def lang_url(url, lang):
    """The address of a page in one language: the main website carries the language as its first step; English has none (ts/src/pagehead.ts)."""
    path = url[len(ORIGIN):] or "/"
    return url if lang == "en" else f"{ORIGIN}/{lang}{'' if path == '/' else path}"


def files():
    with open(os.path.join(ROOT, "catalog", "search.v1.json"), encoding="utf-8") as f:
        pages = [p for p in json.load(f)["pages"] if p["url"].startswith(ORIGIN) and p["status"] == "built"]
    L = langs()
    # Each page's language versions are named in its own head (ts/src/pagehead.ts: one alternate per language and x-default), so
    # the sitemap lists every address once and stays small.
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for p in sorted(pages, key=lambda x: x["url"]):
        for l in L:
            out.append(f'<url><loc>{escape(lang_url(p["url"], l))}</loc></url>')
    out.append("</urlset>")
    robots = ("# lynkomni.com: every public page may be read; app, account, pay, staff, partner and API hosts are separate and never indexed.\n"
              "User-agent: *\nAllow: /\n\nSitemap: https://lynkomni.com/sitemap.xml\n")
    sys.path.insert(0, ROOT)
    from core import storage as ST
    head = "# The static host's headers for every public page (core/storage.py public_headers): cached close to the reader, never a cookie.\n/*\n"
    headers = head + "".join(f"  {k}: {v}\n" for k, v in ST.public_headers().items())
    return {"sitemap.xml": "\n".join(out) + "\n", "robots.txt": robots, "_headers": headers}


def main(check=False):
    bad = []
    os.makedirs(OUT, exist_ok=True)
    for name, text in files().items():
        path = os.path.join(OUT, name)
        if check:
            if not os.path.isfile(path) or open(path, encoding="utf-8").read() != text: bad.append(name)
        else:
            open(path, "w", encoding="utf-8").write(text)
    if bad:
        print("out of date: " + ", ".join(bad) + " (run python3 tools/site_files.py)"); return 1
    print("website files are current" if check else "wrote web/site/sitemap.xml, robots.txt and _headers")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
