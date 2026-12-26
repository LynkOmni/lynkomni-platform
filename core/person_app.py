"""The personal side of the LynkOmni app (INTERFACE UPDATE, master blueprint 73; catalog/person-app.v1.json): the place of each
page in the person's bottom bar, and what the one Scan opens. The reference for ts/src/personscan.ts;
contract/vectors/person-app.v1.json (tools/person_register.py) proves the two agree.

Reading a code never does anything by itself: it only says which step the person may go on with."""
import json, os, re

from core import ids, navigation, short_pay, usernames
from core.outlinks import INSIDE, classify
from core.queue_tickets import ALPHABET, CODE_LENGTH

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "person-app.v1.json"), encoding="utf-8") as _f:
    APP = json.load(_f)
SCAN = APP["scan"]
_PRIVATE = re.compile(r"^[A-Za-z0-9._-]{4,200}$")
_ADDRESS = re.compile(r"^(?:https://)?([a-z0-9.-]+)((?:/[a-z0-9._-]*)*)(?:\?([a-z0-9=_-]+))?$", re.I)


def place_of(page):
    """The bottom-bar place a page belongs to, or None."""
    return next((p for p, pages in APP["places"].items() if page in pages), None)


def _token(name, value):
    """True when a value is well formed for a pattern's {token}: a public id with its check digit, a username or a Lynk Code."""
    if name == "username":
        c = usernames.check(value)
        return c["ok"] and c["username"] == value
    if name == "lynk_code":
        return len(value) == CODE_LENGTH and all(ch in ALPHABET for ch in value)
    try:
        return "LO" + ids.parse(value)[0] == name
    except ValueError:
        return False


def _match(pattern, text):
    """[(token, value)] when the text has the pattern's shape, else None."""
    want, got = re.split(r"([/=])", pattern), re.split(r"([/=])", text)
    if len(want) != len(got):
        return None
    out = []
    for w, g in zip(want, got):
        if w.startswith("{"):
            out.append((w[1:-1], g))
        elif w != g:
            return None
    return out


def read_code(text):
    """{"kind", "host", "path", "value", "look_alike"} for what a camera read or a person typed. kind is one of scan.results."""
    no = {"kind": "unknown", "host": "", "path": "", "value": "", "look_alike": False}
    text = (text or "").strip()
    short = short_pay.read(text)                              # the QR code of a printed receipt, invoice or quote, in capitals
    if short:
        k = short_pay.KINDS[short["kind"]]
        return {**no, "kind": k.get("opens", "pay"), "host": short_pay.SHORT["host"], "path": short["path"], "value": short["id"]}
    if not text or len(text) > SCAN["max_length"]:
        return no
    whole, sep, private = text.partition("#")                 # a ballot's private code stands only after the #, and is never given back
    if sep:
        m = _ADDRESS.match(whole)
        c = next((c for c in SCAN["codes"] if c.get("private") and m and not m.group(3) and c["host"] == m.group(1).lower() and c["path"] == m.group(2)), None)
        if c and _PRIVATE.match(private):
            return {**no, "kind": c["kind"], "host": m.group(1).lower(), "path": m.group(2)}
        return no if m and m.group(1).lower() in SCAN["open_hosts"] else _outside(text, no)
    m = _ADDRESS.match(text)
    host = m.group(1).lower() if m else ""
    if host in SCAN["open_hosts"]:
        path, query = m.group(2) or "/", m.group(3)
        if "//" in path or any(seg in (".", "..") for seg in path.split("/")):
            return no
        damaged = False
        for c in SCAN["codes"]:
            if c.get("private") or c["host"] != host or bool(c.get("query")) != bool(query):
                continue
            got = _match(c["path"], path)
            more = _match(c["query"], query) if query else []
            if got is None or more is None:
                continue
            tokens = got + more
            if all(_token(n, v) for n, v in tokens):
                return {"kind": c["kind"], "host": host, "path": path, "value": tokens[-1][1], "look_alike": False}
            damaged = True                                  # the shape of a LynkOmni code, but the id is damaged or changed
        if query or damaged:
            return no
        return {**no, "kind": "open", "host": host, "path": path}
    return _outside(text, no)


def _outside(text, no):
    out = classify(text)
    if out["ok"] and out["host"] and not out["inside"]:
        return {**no, "kind": "outside", "host": out["shown"], "look_alike": out["look_alike"]}
    return no


def problems():
    """Register self-check against the menus, the address map and the build sections."""
    out = []
    tabs = navigation.NAV["bottom_bar"]["person"]["tabs"]
    if list(APP["places"]) != tabs:
        out.append("places are the person's tabs, in order")
    pages = [p for v in APP["places"].values() for p in v]
    out += [f"{p} is in two places" for p in set(pages) if pages.count(p) > 1]
    with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
        a = json.load(f)
    paths = {"pay.lynkomni.com": a["pay_paths"], "shop.lynkomni.com": a["shop_paths"], "account.lynkomni.com": a["account_paths"], "app.lynkomni.com": [p if isinstance(p, str) else p["path"] for p in a["app_paths"]]}
    with open(os.path.join(ROOT, "catalog", "vote.v1.json"), encoding="utf-8") as f:
        paths["vote.lynkomni.com"] = [v for k, v in json.load(f)["voter"]["address"].items() if k not in ("host", "rule")]
    for c in SCAN["codes"]:
        if c["path"] not in paths.get(c["host"], []):
            out.append(f"{c['host']}{c['path']} is not in the address map")
    out += [f"{h} is not a LynkOmni host" for h in SCAN["open_hosts"] if h not in INSIDE]
    kinds = navigation.NAV["bottom_bar"]["scan_kinds"]
    have = {c["kind"] for c in SCAN["codes"]} - {"open"} | set(SCAN["planned"])
    if have != set(kinds):
        out.append(f"scan kinds differ from the menu register: {sorted(have ^ set(kinds))}")
    return out
