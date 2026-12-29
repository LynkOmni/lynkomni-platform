"""The address system (ADDRESS SYSTEM, owner approved 9 December 2026, master blueprint section 110).

catalog/addresses.v1.json is the one map of every host, path, side, redirect and search status. This module reads it, says where an
old address now lives (one step, permanent) and lists every problem with the map: a capital, an underscore, a file ending, a
trailing slash, a path deeper than four levels, a private word, a redirect chain or a redirect to nowhere, a retired host without
its forward address, a product whose word differs between the website and the app, or an app path without its Storefront status.
tests/test_address_system.py fails on any of them."""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as _f:
    ADDR = json.load(_f)
with open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8") as _f:
    PRODUCTS = json.load(_f)["products"]
SYSTEM = ADDR["system"]
PREFIX = ADDR["storefront"]["prefix"]
PATHS = {"lynkomni.com": "website_paths", "app.lynkomni.com": "app_paths", "account.lynkomni.com": "account_paths",
         "pay.lynkomni.com": "pay_paths", "shop.lynkomni.com": "shop_paths", "staff.lynkomni.com": "staff_paths"}
REDIRECTS = {"lynkomni.com": "redirects", "app.lynkomni.com": "app_redirects"}
_HOLE = re.compile(r"\{[^}]+\}")


def _bare(path):
    """The path with its placeholders filled by a plain word, so a placeholder's own capitals never count."""
    return _HOLE.sub("x", path)


def path_problems(path):
    """What is wrong with one path by the address rules (an empty list when nothing is)."""
    out = []
    if path in SYSTEM["allowed_files"]:
        return out
    bare = _bare(path)
    if not bare.startswith("/"):
        out.append("does not start with /")
    if bare != bare.lower():
        out.append("capital letter")
    if "_" in bare:
        out.append("underscore")
    if path != "/" and path.endswith("/"):
        out.append("trailing slash")
    if "." in bare:
        out.append("file ending or dot")
    rest = bare[len(PREFIX):] if bare == PREFIX or bare.startswith(PREFIX + "/") else bare
    segs = [s for s in rest.split("/") if s]
    if len(segs) > SYSTEM["max_depth"]:
        out.append(f"{len(segs)} levels deep")
    holes = {w for h in _HOLE.findall(path) for w in h.strip("{}").lower().replace("_", "-").split("-")}
    private = sorted(w for w in SYSTEM["private_words"] if w in holes)
    if private:
        out.append("private value " + ", ".join(private))
    if "@" in path or re.search(r"\d{7,}", path):
        out.append("private value in the address")
    if re.search(r"/\d{4}-\d{2}-\d{2}(/|$)", bare):
        out.append("date")
    return out


def redirect(host, path):
    """Where an old address lives now, in one step, or None when it never moved. A retired host forwards as a whole. An app
    address under a retired side prefix (/external, /ext) moves to /e, and its own word moves in the same step. The ? part and
    the # part go along. The answer is always a path on the same host, so an address never leads out of LynkOmni."""
    for h in ADDR["hosts"]:
        if h["host"] == host and h.get("retired"):
            return h["forward"]
    table = ADDR.get(REDIRECTS.get(host, ""), {})
    if path in table:
        return table[path]
    if host == "app.lynkomni.com":                                    # an app path moves with everything below it, on both sides
        from core import sides
        now = sides.current_path(path)
        bare, tail = sides.cut(now)
        side = PREFIX if sides.under(PREFIX, bare) else ""
        rest = bare[len(side):]
        for old, new in sorted(table.items(), key=lambda kv: -len(kv[0])):
            if sides.under(old, rest):
                return side + new + rest[len(old):] + tail
        return now if now != path else None
    return None


def well_known(host, path):
    """What a password or passkey manager finds at a standard address: {"status": 302, "to": page} or {"status": 200, "json": ...}, else None."""
    to = SYSTEM["well_known"].get(host, {}).get(path) if host != "rule" else None
    if to is None: return None
    return {"status": 200, "json": to} if isinstance(to, dict) else {"status": 302, "to": to}


def _app_word(app):
    return app.replace("https://", "").replace("app.lynkomni.com", "", 1)


def problems():
    """Every problem with the address map, as plain lines."""
    out = []
    for host, key in PATHS.items():
        seen = set()
        for p in ADDR[key]:
            if p in seen:
                out.append(f"{host}{p}: listed twice")
            seen.add(p)
            out += [f"{host}{p}: {x}" for x in path_problems(p)]
    for host, key in REDIRECTS.items():
        known = set(ADDR[PATHS[host]])
        for old, new in ADDR.get(key, {}).items():
            out += [f"{host}{old} (old): {x}" for x in path_problems(old) if x != "file ending or dot"]
            if new in ADDR[key]:
                out.append(f"{host}{old}: redirect chain through {new}")
            if old in known:
                out.append(f"{host}{old}: still a page and a redirect")
            if host == "lynkomni.com" and new not in known:
                out.append(f"{host}{old}: redirects to {new}, which is not a page")
            if host == "app.lynkomni.com" and not any(x == new or x.startswith(new + "/") for x in known):
                out.append(f"{host}{old}: redirects to {new}, which is not a path")
            if host == "app.lynkomni.com" and any(x == old or x.startswith(old + "/") or x == PREFIX + old or x.startswith(PREFIX + old + "/") for x in known):
                out.append(f"{host}{old}: an old app path is still listed")
    hosts = {h["host"] for h in ADDR["hosts"]}
    for h in ADDR["hosts"]:
        if h.get("retired"):
            fwd = h.get("forward", "")
            if not fwd.startswith("https://"):
                out.append(f"{h['host']}: retired without a forward address")
                continue
            fhost, _, rest = fwd[len("https://"):].partition("/")
            if fhost not in hosts or fhost == h["host"]:
                out.append(f"{h['host']}: forwards to an unknown host {fhost}")
            elif fhost in PATHS and "/" + rest not in ADDR[PATHS[fhost]]:
                out.append(f"{h['host']}: forwards to {fwd}, which is not a page")
            if h.get("indexed"):
                out.append(f"{h['host']}: a retired host is never in search")
    bundles = set(SYSTEM["plans_not_words"]["families"])
    for p in PRODUCTS:
        page, app = p.get("page", ""), _app_word(p.get("app") or "")
        if not page.startswith("/"):
            out.append(f"{p['family']}: its page {page} is not on lynkomni.com")
        elif page not in ADDR["website_paths"]:
            out.append(f"{p['family']}: its page {page} is not in the address map")
        if p["family"] not in bundles and app != page:
            out.append(f"{p['family']}: the website says {page} and the app says {app}")
        if (p.get("app") or "").startswith("https://") or (p.get("sides") or {}).get("internal", "").startswith("https://"):
            out.append(f"{p['family']}: lives on a host of its own")
    for f in SYSTEM["word_fixes"]:
        prod = next((p for p in PRODUCTS if p["family"] == f["family"]), None)
        if not prod or prod["page"] != f["now"] or _app_word(prod["app"]) != f["now"]:
            out.append(f"{f['family']}: word fix to {f['now']} not applied")
    from core import sides
    for old in sides.RETIRED:                                         # a retired side prefix is only a redirect, never a page or a link
        named = [("app_paths", p) for p in ADDR["app_paths"]] + [("app_redirects", p) for kv in ADDR["app_redirects"].items() for p in kv]
        named += [("storefront", p) for k in ("mirrors", "storefront_only", "shared", "workspace_only") for p in ADDR["storefront"][k]]
        named += [(p["family"], _app_word(a)) for p in PRODUCTS for a in [p.get("app"), *(p.get("sides") or {}).values()] if isinstance(a, str)]
        out += [f"{where}: {p} is under the retired side prefix {old}, write {PREFIX}" for where, p in named if sides.under(old, p)]
        if old == PREFIX:
            out.append(f"{old}: the side prefix in use is also listed as retired")
    for ap in ADDR["app_paths"]:
        try:
            sides.kind(ap)
        except ValueError:
            out.append(f"app.lynkomni.com{ap}: no Storefront status")
    return out
