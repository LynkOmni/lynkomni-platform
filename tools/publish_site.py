#!/usr/bin/env python3
"""The website as pages to host (LynkReach 97.6 and ADDRESS SYSTEM 110.9, build section 5): every page of lynkomni.com in every
language as its own file, drawn by the website itself in a browser, so what search engines, AI assistants and visitors without
scripts read is exactly what everyone sees. The app then takes the same page over (web/litesite.mjs).

    python3 tools/publish_site.py <folder> [--langs en,fr] [--paths /,/pricing] [--before pages.json] [--date YYYY-MM-DD]

Beside the pages it writes: a sitemap for each language and kind with real dates (a page's date moves only when its words change;
--before is the last published _lynk/pages.json), the list of changed addresses for search engines (_lynk/changed.json, sent only
by the deploy step), the IndexNow key file, robots.txt, llms.txt, the permanent redirects, and the headers of every file."""
import argparse, datetime, functools, hashlib, html as H, http.server, json, os, re, shutil, subprocess, sys, threading
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [ROOT, os.path.join(ROOT, "tools")]
import site_files as SF  # noqa: E402
ORIGIN = SF.ORIGIN


def load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f: return json.load(f)


def pages():
    """Every page to publish: {path: {kind, search}}; search is whether search engines are offered it."""
    out, site = {}, load("catalog", "site.v1.json")
    for p in load("catalog", "search.v1.json")["pages"]:
        if not p["url"].startswith(ORIGIN + "/") and p["url"] != ORIGIN: continue
        path = p["url"][len(ORIGIN):] or "/"
        out[path] = {"kind": p["kind"], "search": p["status"] == "built"}
        if p["kind"] == "product" and site["product_pages"]["pricing"]: out[path + "/pricing"] = {"kind": "pricing", "search": p["status"] == "built"}
    for x in site.get("glossary", {}).get("terms", []): out["/glossary/" + x["id"].replace("_", "-")] = {"kind": "glossary", "search": False}   # its main address is /glossary
    return out


def file_of(path, lang):
    """/fr/pricing is the file fr/pricing.html; the host serves it without the ending and without a trailing slash."""
    u = SF.lang_url(ORIGIN + ("" if path == "/" else path), lang)[len(ORIGIN):].strip("/")
    return (u or "index") + ".html"


TAKE = """() => {
  const s = document.getElementById("screen").cloneNode(true);
  for (const a of [...s.attributes]) if (!["id", "class", "lang", "dir"].includes(a.name)) s.removeAttribute(a.name);
  s.querySelectorAll("[data-act='site:app']").forEach((b) => { const a = document.createElement("a"); a.className = b.className; a.innerHTML = b.innerHTML; a.href = "https://app.lynkomni.com"; b.replaceWith(a); });
  s.querySelectorAll("textarea,input").forEach((x) => x.removeAttribute("value"));
  const dd = [...document.querySelectorAll("#facts dl dd")].map((x) => x.textContent);
  const crumbs = [...s.querySelectorAll(".ws-crumbs li")].map((x) => [x.textContent.trim(), x.querySelector("a")?.getAttribute("href") ?? ""]);
  return { screen: s.outerHTML, words: s.querySelector("main")?.innerText ?? "", title: dd[0] ?? "", description: dd[1] ?? "", canonical: dd[2] ?? "", data: dd[4] ?? "null", crumbs, lang: s.lang, dir: s.dir };
}"""
GO = "(p) => { const a = document.createElement('button'); a.setAttribute('data-go', p); document.getElementById('screen').appendChild(a); a.click(); a.remove(); }"


def head(got, path, langs, search, card):
    """The head of one page: what search engines and sharing cards read, from the page's own facts."""
    e = lambda s: H.escape(s, quote=True)
    base = ORIGIN + ("" if path == "/" else path)
    out = [f"<title>{e(got['title'])}</title>", f'<meta name="description" content="{e(got["description"])}">', f'<link rel="canonical" href="{e(got["canonical"].rstrip("/") if got["canonical"] != ORIGIN + "/" else got["canonical"])}">']
    if search:
        out += [f'<link rel="alternate" hreflang="{e(l)}" href="{e(SF.lang_url(base, l))}">' for l in langs] + [f'<link rel="alternate" hreflang="x-default" href="{e(base)}">']
    out += [f'<meta name="robots" content="{"index, follow" if search else "noindex, follow"}">', '<meta property="og:type" content="website">', '<meta property="og:site_name" content="LynkOmni">', f'<meta property="og:title" content="{e(got["title"])}">',
            f'<meta property="og:description" content="{e(got["description"])}">', f'<meta property="og:url" content="{e(got["canonical"])}">', f'<meta property="og:image" content="{ORIGIN}/{card}">', f'<meta property="og:locale" content="{e(got["lang"])}">', '<meta name="twitter:card" content="summary_large_image">']
    data = [json.loads(got["data"])] if got["data"] not in ("null", "") else []
    if len(got["crumbs"]) > 1:
        data.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n, **({"item": ORIGIN + h} if h else {"item": got["canonical"]})} for i, (n, h) in enumerate(got["crumbs"])]})
    out += [f'<script type="application/ld+json">{json.dumps(d, ensure_ascii=False).replace("<", chr(92) + "u003c")}</script>' for d in data]
    return "\n".join(out)


class Shell(http.server.SimpleHTTPRequestHandler):
    """The app's own files, and its empty page for every address, while the pages are drawn."""
    def do_GET(self):
        if "." not in os.path.basename(self.path): self.path = "/_lynk/shell.html"
        super().do_GET()

    def log_message(self, *a): pass


def draw(port, lang, paths):
    """Every page of one language, drawn by the website and taken as it stands."""
    from playwright.sync_api import sync_playwright
    out = {}
    with sync_playwright() as pw:
        b = pw.chromium.launch(); ctx = b.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce", service_workers="block"); pg = ctx.new_page(); wrong = []
        pg.on("pageerror", lambda e: wrong.append(str(e)))
        pg.goto(f"http://127.0.0.1:{port}{SF.lang_url(ORIGIN, lang)[len(ORIGIN):] or '/'}"); pg.wait_for_selector(f'#screen[lang="{lang}"] h1', timeout=60000)
        pg.evaluate("() => globalThis.__lynkLateGet?.()")                                     # the later part is always there when a page is taken, so the same page is always written the same way
        for path in paths:
            pg.evaluate(GO, path); pg.wait_for_timeout(60); pg.wait_for_selector("#screen [data-due]", state="detached", timeout=60000); pg.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
            out[path] = pg.evaluate(TAKE)
        b.close()
    if wrong: raise SystemExit(f"{lang}: {wrong[0]}")
    return out


def publish(folder, langs, only=None, before=None, date=None, jobs=2):
    from core import claims
    wrong = claims.problems()                                                              # an untrue or unproven sentence never goes online
    if wrong: raise SystemExit("nothing is published: " + "; ".join(wrong[:5]))
    subprocess.run(["node", os.path.join(ROOT, "web", "litesite.mjs"), folder], check=True, stdout=subprocess.DEVNULL)
    date = date or datetime.date.today().isoformat(); all_langs = SF.langs(); reg = pages(); P = {k: v for k, v in reg.items() if not only or k in only}
    with open(os.path.join(folder, "_lynk", "shell.html"), encoding="utf-8") as f: shell = f.read()
    with open(os.path.join(ROOT, "brand", "vendor", "web", "og-1200x630.png"), "rb") as f: art = f.read()
    card = f"_lynk/card.{hashlib.sha256(art).hexdigest()[:10]}.png"
    with open(os.path.join(folder, card), "wb") as f: f.write(art)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Shell, directory=folder)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    lost = "/this-page-does-not-exist"
    try:
        with ThreadPoolExecutor(jobs) as ex: drawn = dict(zip(langs, ex.map(lambda l: draw(srv.server_address[1], l, [*P, lost]), langs)))
    finally: srv.shutdown(); srv.server_close()
    was = before or {}; now = {p: dict(x) for p, x in was.items() if p in reg}; changed = []
    def write(name, text):
        path = os.path.join(folder, name); os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        with open(path, "w", encoding="utf-8") as f: f.write(text)
    for lang, got in drawn.items():
        for path, g in got.items():
            if path == lost: g["crumbs"] = []                                       # a page that is not there has no place in the site
            search = path != lost and P[path]["search"]
            page = shell.replace("<title>LynkOmni</title>", head(g, path, all_langs, search, card), 1).replace('<html lang="en"', f'<html lang="{g["lang"]}" dir="{g["dir"]}"', 1).replace('<div class="pscreen light" id="screen"></div>', g["screen"], 1)
            if path == lost: page = re.sub(r"<li>(?:(?!</li>).)*" + lost + r"(?:(?!</li>).)*</li>", "", page); write(os.path.join(os.path.dirname(file_of("/x", lang)), "404.html"), page.replace(f"{ORIGIN}{lost}", ORIGIN)); continue
            write(file_of(path, lang), page)
            mark = hashlib.sha256("\n".join([g["title"], g["description"], " ".join(g["words"].split())]).encode()).hexdigest()[:16]; old = was.get(path, {}).get(lang)
            if not old or old[0] != mark: now.setdefault(path, {})[lang] = [mark, date]; changed += [SF.lang_url(ORIGIN + ("" if path == "/" else path), lang)] if search else []
    write("_lynk/pages.json", json.dumps(now, sort_keys=True, separators=(",", ":"))); write("_lynk/changed.json", json.dumps(sorted(changed), indent=1))
    maps = []
    for lang in langs:
        for kind in sorted({v["kind"] for v in P.values()}):
            rows = [(SF.lang_url(ORIGIN + ("" if p == "/" else p), lang), now[p][lang][1]) for p in sorted(P) if P[p]["kind"] == kind and P[p]["search"]]
            if not rows: continue
            name = f"sitemaps/{kind}-{lang.lower()}.xml"; maps.append((name, max(d for _, d in rows)))
            write(name, '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{H.escape(u)}</loc><lastmod>{d}</lastmod></url>\n" for u, d in rows) + "</urlset>\n")
    write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<sitemap><loc>{ORIGIN}/{n}</loc><lastmod>{d}</lastmod></sitemap>\n" for n, d in maps) + "</sitemapindex>\n")
    own = SF.files()
    for n in ("robots.txt", "llms.txt"): write(n, own[n])
    given = os.path.join(ROOT, "web", "site", "developers")                                  # the documentation as text, the API description, the kits and the vote checking tool, exactly as they are
    for at, _, names in os.walk(given):
        for n in names:
            to = os.path.join(folder, "developers", os.path.relpath(os.path.join(at, n), given)); os.makedirs(os.path.dirname(to), exist_ok=True)
            if os.path.exists(to): raise SystemExit(f"two files for one address: {to}")
            shutil.copyfile(os.path.join(at, n), to)
    site = load("catalog", "site.v1.json")["publish"]; write(f"{site['indexnow_key']}.txt", site["indexnow_key"])
    addr = load("catalog", "addresses.v1.json"); folders = [""] + ["/" + SF.lang_url(ORIGIN, l)[len(ORIGIN) + 1:] for l in all_langs if l != "en"]
    rules = [f"{f}{a} {f}{b} 301" for f in folders for a, b in addr["redirects"].items()] + [f"{f}{g} {f}/404.html 410" for f in folders for g in addr["system"]["gone"]["paths"]]
    rules += [f"{f}{p}/features/* /_lynk/shell.html 200" for f in folders for p in reg if reg[p]["kind"] == "product"]                  # one line of a plan table each: opened by the app, never offered to search
    private = [re.sub(r"\{[^}]*\}", "*", p) for p in addr["website_private_paths"]["paths"]]                                                    # search, one idea, a letter's own link: drawn by the app, never indexed
    rules += [f"{f}{p} /_lynk/shell.html 200" for f in folders for p in private]
    write("_redirects", "# Permanent moves, pages removed for good, and the plan-feature pages the app draws (catalog/addresses.v1.json).\n" + "\n".join(rules) + "\n")
    from core import pagesafety, storage
    safe = {**storage.public_headers(), **{k: v for k, v in pagesafety.HEADERS.items() if k != "Content-Security-Policy"}, "Content-Security-Policy": "frame-ancestors 'none'; upgrade-insecure-requests"}
    write("_headers", "/*\n" + "".join(f"  {k}: {v}\n" for k, v in safe.items()) + "".join(f"{f}{p}\n  X-Robots-Tag: noindex\n" for f in folders for p in private) + "/_lynk/*\n  Cache-Control: public, max-age=31536000, immutable\n/_lynk/shell.html\n  Cache-Control: no-cache\n/_lynk/pages.json\n  Cache-Control: no-cache\n/sw.js\n  Cache-Control: no-cache\n")
    return {"pages": sum(len(g) - 1 for g in drawn.values()), "sitemaps": len(maps), "changed": len(changed)}


def notice(changed, key, endpoint):
    """What the deploy step sends to search engines (IndexNow): at most 10,000 addresses at a time, never anything private."""
    host = ORIGIN.split("//")[1]
    return [{"url": endpoint, "body": {"host": host, "key": key, "keyLocation": f"{ORIGIN}/{key}.txt", "urlList": changed[i:i + 10000]}} for i in range(0, len(changed), 10000)]


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0]); a.add_argument("folder"); a.add_argument("--langs"); a.add_argument("--paths"); a.add_argument("--before"); a.add_argument("--date"); a.add_argument("--jobs", type=int, default=2)
    o = a.parse_args(); prev = json.load(open(o.before, encoding="utf-8")) if o.before else None
    print(json.dumps(publish(o.folder, o.langs.split(",") if o.langs else SF.langs(), set(o.paths.split(",")) if o.paths else None, prev, o.date, o.jobs)))
