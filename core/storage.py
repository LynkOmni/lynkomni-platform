"""Everything LynkOmni keeps on a device (COOKIE UPDATE, owner 2026-11-29, master blueprint section 99; catalog/storage.v1.json).

The register lists every cookie, browser storage key, offline database, cache and app file. This module reads it, checks it, finds
the item a key belongs to, and builds the one sign-in cookie. Public hosts never set a cookie. The TypeScript side is
ts/src/storage.ts, the only code that touches browser storage (python3 tools/storage_register.py after a change)."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "storage.v1.json"), encoding="utf-8") as _f:
    R = json.load(_f)
ITEMS = {i["id"]: i for i in R["items"]}
KINDS = tuple(R["kinds"])
COOKIE = R["signin_cookie"]


def matches(pattern, key):
    """A key belongs to an item when it is the item's key, or starts with the part before a closing * (lynk.draft.*)."""
    return key.startswith(pattern[:-1]) if pattern.endswith("*") else key == pattern


def item_for(place, key):
    """The register item a kept key belongs to, or None (nothing unlisted may be kept)."""
    for i in R["items"]:
        if i["place"] == place and matches(i["key"], key):
            return i
    return None


def clearable():
    """What Clear my settings removes: only the person's own choices, never essential items (sign-in, queued records, drafts)."""
    return [i for i in R["items"] if i["kind"] == "your_choice"]


def problems():
    """Everything wrong with the register; an empty list means it is sound."""
    out = []
    seen = set()
    for i in R["items"]:
        for f in ("id", "place", "key", "kind", "owner", "keep", "max_bytes", "cleared", "synced", "hosts", "status"):
            if f not in i:
                out.append(f"{i.get('id')}: no {f}")
        if i["id"] in seen:
            out.append(f"{i['id']}: listed twice")
        seen.add(i["id"])
        if i["kind"] not in KINDS:
            out.append(f"{i['id']}: unknown kind {i['kind']}")
        if i["place"] not in R["places"]:
            out.append(f"{i['id']}: unknown place {i['place']}")
        if i["keep"] not in R["keeps"]:
            out.append(f"{i['id']}: unknown keep {i['keep']}")
        if i["status"] not in ("in_use", "planned") or (i["status"] == "planned" and not i.get("section")):
            out.append(f"{i['id']}: a planned item names its build section")
        if not isinstance(i["max_bytes"], int) or i["max_bytes"] <= 0:
            out.append(f"{i['id']}: max_bytes is a whole number above 0")
        if i["place"] == "cookie":
            if i["key"] != COOKIE["name"] or i["kind"] != "essential":
                out.append(f"{i['id']}: the only cookie is the essential sign-in cookie")
            if set(i["hosts"]) & set(R["public_hosts"]) or "*" in i["hosts"]:
                out.append(f"{i['id']}: a public host never sets a cookie")
        if i["kind"] == "optional":
            out.append(f"{i['id']}: no optional item exists until the owner agrees one (and it stays off until Yes)")
    if COOKIE["max_bytes"] > 200 or not COOKIE["name"].startswith("__Host-"):
        out.append("the sign-in cookie is __Host- and under 200 bytes")
    for h, same in COOKIE["hosts"].items():
        if h in R["public_hosts"] or same not in ("Lax", "Strict"):
            out.append(f"sign-in cookie on {h}: SameSite Lax or Strict, never a public host")
    for h in ("staff.lynkomni.com", "partners.lynkomni.com"):
        if COOKIE["hosts"].get(h) != "Strict":
            out.append(f"{h} needs SameSite Strict")
    return out


def signin_cookie(host, value, max_age_s=None):
    """The Set-Cookie value for a sign-in on this host (renewed at sign-in and step-up). value is an opaque random reference to the
    device-bound session; refused on a public host or when the whole cookie would pass 200 bytes."""
    same = COOKIE["hosts"].get(host)
    if same is None:
        raise ValueError(f"{host} never sets a cookie")
    if not value or any(c in value for c in ";,= \t\r\n"):
        raise ValueError("the cookie value is one opaque token")
    age = COOKIE["max_age_s"] if max_age_s is None else max_age_s
    cookie = f"{COOKIE['name']}={value}; Max-Age={int(age)}; " + "; ".join(COOKIE["attributes"]) + f"; SameSite={same}"
    if len(cookie.encode()) > COOKIE["max_bytes"]:
        raise ValueError("the sign-in cookie must stay under 200 bytes")
    return cookie


def clear_cookie(host):
    """The Set-Cookie value that removes the sign-in cookie (sign-out, Lock everything, account deleted)."""
    if host not in COOKIE["hosts"]:
        raise ValueError(f"{host} never sets a cookie")
    return f"{COOKIE['name']}=; Max-Age=0; " + "; ".join(COOKIE["attributes"]) + f"; SameSite={COOKIE['hosts'][host]}"


def public_headers():
    """The headers a public page is served with from the static host: cached close to the reader, never a cookie."""
    return {"Cache-Control": "public, max-age=600, stale-while-revalidate=86400", "Vary": "Accept-Encoding"}


def headers_allowed(host, headers):
    """False when a response for this host would set a cookie it may not (a public host, or anything but the sign-in cookie)."""
    for k, v in headers.items():
        if k.lower() != "set-cookie":
            continue
        if host in R["public_hosts"] or host not in COOKIE["hosts"]:
            return False
        if not v.startswith(COOKIE["name"] + "="):
            return False
    return True
