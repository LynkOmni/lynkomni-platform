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


def folders():
    """Language folders that differ from the language's own code, because that code is a product's address (/hr is LynkHR)."""
    with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
        return json.load(f)["system"]["languages"]["folders"]


FOLDERS = folders()


def lang_url(url, lang):
    """The address of a page in one language: the main website carries the language as its first step; English has none (ts/src/pagehead.ts)."""
    path = url[len(ORIGIN):] or "/"
    return url if lang == "en" else f"{ORIGIN}/{FOLDERS.get(lang, lang.lower())}{'' if path == '/' else path}"


def docs_urls():
    """LynkDoc's pages (tools/devdocs_register.py): the guides, the lists and the APIs that already answer; an API that does not yet is not
    offered to search engines."""
    sys.path.insert(0, ROOT)
    from core import developers as D
    with open(os.path.join(ROOT, "catalog", "devdocs.v1.json"), encoding="utf-8") as f: guides = [g["id"] for g in json.load(f)["guides"]]
    return [f"{ORIGIN}/developers/docs/{i}" for i in guides + ["errors", "events", "changes"]] + [f"{ORIGIN}/developers/api/{a}" for a in sorted({k.split(".")[0] for k in D.REG["practice"]["kinds"]})]


def files():
    with open(os.path.join(ROOT, "catalog", "search.v1.json"), encoding="utf-8") as f:
        pages = [p for p in json.load(f)["pages"] if p["url"].startswith(ORIGIN) and p["status"] == "built"]
    L = langs()
    # Each page's language versions are named in its own head (ts/src/pagehead.ts: one alternate per language and x-default), so
    # the sitemap lists every address once and stays small.
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    with open(os.path.join(ROOT, "catalog", "site.v1.json"), encoding="utf-8") as f:
        own_pricing = json.load(f)["product_pages"]["pricing"]
    urls = [p["url"] for p in pages] + [f'{p["url"]}/pricing' for p in pages if own_pricing and p["kind"] == "product"]   # each product's own Pricing page
    urls += docs_urls()
    for u in sorted(urls):
        for l in L:
            out.append(f'<url><loc>{escape(lang_url(u, l))}</loc></url>')
    out.append("</urlset>")
    robots = ("# lynkomni.com: every public page may be read; app, account, pay, staff, partner and API hosts are separate and never indexed.\n"
              "User-agent: *\nAllow: /\n\nSitemap: https://lynkomni.com/sitemap.xml\n")
    sys.path.insert(0, ROOT)
    from core import storage as ST
    head = "# The static host's headers for every public page (core/storage.py public_headers): cached close to the reader, never a cookie.\n/*\n"
    headers = head + "".join(f"  {k}: {v}\n" for k, v in ST.public_headers().items())
    return {"sitemap.xml": "\n".join(out) + "\n", "robots.txt": robots, "_headers": headers, "llms.txt": llms(pages)}


def llms(pages):
    """lynkomni.com/llms.txt: the short summary of the website for AI assistants (llmstxt.org), from the registers only: the locked
    tag phrase and plain line, every built page with its English title, and every Lynk name with its plain word and what it does."""
    def words(folder):
        with open(os.path.join(ROOT, "web", folder, "strings.en.json"), encoding="utf-8") as f:
            return json.load(f)
    ws, nm, na = words("emulators/website"), words("names"), words("nameinfo")
    with open(os.path.join(ROOT, "catalog", "names.v1.json"), encoding="utf-8") as f:
        names = sorted((n for n in json.load(f)["names"] if n.get("kind") != "engine"), key=lambda n: n["name"].lower())   # engines are never promoted
    out = ["# LynkOmni", "", f"> {ws['ws_tagline']} {ws['ws_plain_line']}", "",
           ws["ws_ab_made"], ws["ws_profile_trust"], *(ws[f"ws_fx_n{i}"] for i in range(1, 6)), "", "Facts to quote: https://lynkomni.com/about/facts", "", "## Pages", ""]
    sys.path.insert(0, ROOT)
    from services import billing
    with open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8") as f:
        product_at = {x["page"]: billing.FAMILIES[x["family"]][1] for x in json.load(f)["products"]}
    by_name = {}
    for n in names:
        by_name[n["name"]] = n
        for fam in n.get("families", []):
            by_name[billing.FAMILIES[fam][1]] = n
    for p in sorted(pages, key=lambda x: x["url"]):
        path = p["breadcrumb"][-1]
        if path in product_at:   # a product page leads with its Lynk name and plain word, like its title
            short = product_at[path]
            n = by_name.get(short)
            plain = nm.get(f"nm_{n['id']}", "") if n else ""
            title = f"{short}: {plain}" if plain else short
        else:
            title = ws.get(p["title_key"], "") or path
        out.append(f"- [{title}]({p['url']})")
    out += ["", "## Names", ""]
    for n in names:
        plain, about = nm.get(f"nm_{n['id']}", ""), na.get(f"nma_{n['id']}", "")
        out.append(f"- {n['name']} ({plain}): {about}" if about else f"- {n['name']} ({plain})")
    return "\n".join(out) + "\n"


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
    print("website files are current" if check else "wrote web/site/sitemap.xml, robots.txt, _headers and llms.txt")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
