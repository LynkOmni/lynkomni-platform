"""The attachment engine (ATTACH UPDATE, master blueprint 94; build section 6): catalog/attachments.v1.json.

This module is the Python reference; ts/src/attachments.ts must agree on every case of contract/vectors/attachments.v1.json
(python3 tools/attachment_vectors.py after a change). Pure rules only: which + menu items a person sees, what a file is by its bytes,
whether it may go, how it travels in pieces, which badges it carries, whether it was sent before, and when a request for files is done.
What a judgement means as a check is asked of core/checks.py (kind attachment.scan)."""
import json, os, re

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "attachments.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)

MB, KB = 1024 * 1024, 1024
STRICT = ("allow", "warn", "hold", "refuse")                 # from loose to strict: a business's own policy only ever goes right
ITEMS = {i["id"]: i for i in REG["items"]}
_FAMILY = {e: f["id"] for f in REG["families"] for e in f["ext"]}
JUDGED = {"allow": "safe", "warn": "warned", "hold": "held", "refuse": "refused"}


# ---- the + menu ------------------------------------------------------------------------------------------------------------------------
def menu(place, role, online=True, built=(), has=()):
    """The + menu for a place and a role, in the register's group order: [{id, group, state}]. built: the build sections that are finished,
    so an item never shows before it works. has: what this device has (camera, microphone, screen). An item that needs the network says
    waits; one that may never start offline is left out while offline. The view sorts each group A to Z in the reader's language."""
    if place not in REG["places"] or role not in REG["roles"]:
        raise ValueError("unknown place or role")
    out = []
    for g in REG["groups"]:
        for i in REG["items"]:
            if i["group"] != g or place not in i["places"] or role not in i["roles"] or i["build_section"] not in built: continue
            if i.get("needs") and i["needs"] not in has: continue
            if not online and i["offline"] == "not_offered": continue
            out.append({"id": i["id"], "group": g, "state": "ready" if online or i["offline"] in ("queued", "works") else "waits"})
    return out


# ---- what a file is, and whether it may go ---------------------------------------------------------------------------------------------
def ext(name):
    """The last ending of a name in small letters, or "" (a name that only starts with a full stop has none)."""
    base = name.replace("\\", "/").split("/")[-1].rstrip(". ")
    i = base.rfind(".")
    return base[i + 1:].lower() if i > 0 else ""


def family(name):
    """The family of a file by its name's ending, for its picture only; what it really is comes from its bytes."""
    return _FAMILY.get(ext(name), "unknown")


def tile(name):
    """What a file's picture shows: its family, its band and the short name printed on it (at most five letters)."""
    fam, e = family(name), ext(name)
    band = next(f["band"] for f in REG["families"] if f["id"] == fam)
    return {"family": fam, "band": band, "short": e.upper()[:5] if fam != "unknown" else "FILE"}


def kind_of(head):
    """What the first bytes say: "program", a kind of the register, "text", or None when they say nothing known."""
    h = bytes(head[:64])
    x = h.hex()
    for kind, sig, at in REG["signatures"]:                    # sound, film and pictures first: AMR sound also begins with #!
        if x[at * 2:at * 2 + len(sig)] == sig: return kind
    if any(x.startswith(p) for p in REG["programs"]): return "program"
    if not h: return None
    if x.startswith(("fffe", "feff")): return "text"             # text saved with two bytes a letter, as some spreadsheets do
    if any(b < 32 and b not in (9, 10, 13) or b == 127 for b in h): return None
    return "text"


def policy(own=None):
    """The rules in force: LynkOmni's own, or the business's where it is stricter."""
    base = {k: v for k, v in REG["policy"].items() if k != "rule"}
    for k, v in (own or {}).items():
        if k in base and v in STRICT and STRICT.index(v) > STRICT.index(base[k]): base[k] = v
    return base


def limit_mb(role, tier=None):
    return REG["limits_mb"]["staff"][tier or "free"] if role == "staff" else REG["limits_mb"]["person"]


def judge(name, head, size, limit, own=None):
    """Whether a file may go: {result, why}. result is safe, warned, held or refused (a kind of core/checks.py attachment.scan). The first
    reason that applies, strictest first: empty; a program, whatever its name; a name that says program; bytes that do not match the name;
    hidden macros; too big for a direct file (it goes as a LynkFiles link, so it is refused here with that way named); active content; an archive."""
    if size <= 0: return {"result": "refused", "why": "empty"}
    k, e, p = kind_of(head), ext(name), policy(own)
    if k == "program" and not (e in REG["risky"]["active"] and bytes(head[:2]) == b"#!"): return {"result": "refused", "why": "program"}
    if family(name) == "app": return {"result": "refused", "why": "program"}
    known = {x for v in REG["holds"].values() for x in v}
    if k in REG["holds"] and e in known and e not in REG["holds"][k]: return {"result": "held", "why": "mismatch"}
    if k is None and e in known and e not in ("raw", "ai", "stl", "tar", "mobi", "aac"): return {"result": "held", "why": "mismatch"}
    if e in REG["risky"]["macros"]: return _by(p["macros"], "macros")
    if size > limit * MB: return {"result": "refused", "why": "too_big"}
    if e in REG["risky"]["active"]: return _by(p["active"], "active")
    if e in REG["risky"]["archive"]: return _by(p["archive"], "archive")
    return {"result": "safe", "why": None}


def _by(step, why):
    return {"result": JUDGED[step], "why": None if step == "allow" else why}


# ---- the journey in pieces -------------------------------------------------------------------------------------------------------------
def pieces(size):
    """How many pieces a file of this many bytes travels in."""
    p = REG["upload"]["piece_kb"] * KB
    return max(1, (size + p - 1) // p)


def upload(size, got, failed=0):
    """Where an upload stands: the next pieces to send (never one the cloud already has), the whole percent, done or not, and how long to
    wait after failed tries in a row (None: it stops and a person taps Retry). 100 is shown only when the cloud has every piece."""
    n, u = pieces(size), REG["upload"]
    have = {g for g in got if 0 <= g < n}
    nxt = [i for i in range(n) if i not in have][:u["parallel"]]
    if failed >= u["tries"]: return {"pieces": n, "next": [], "percent": len(have) * 100 // n, "done": not nxt, "wait_s": None}
    return {"pieces": n, "next": nxt, "percent": len(have) * 100 // n, "done": not nxt, "wait_s": u["wait_s"][failed - 1] if failed else 0}


def asks_wifi(size, wifi, chosen):
    """True when a big file should wait for Wi-Fi: only when the person chose so and the device is on mobile data."""
    return bool(chosen and not wifi and size > REG["upload"]["wifi_only_over_mb"] * MB)


# ---- badges, versions, sent before ----------------------------------------------------------------------------------------------------
def badges(f, today):
    """The badges a file carries, in the register's order. today and until are whole days since 1970. A file the scanner has not looked at
    yet never says it is safe."""
    on = {"uploading": f.get("uploading"), "held": f.get("result") == "held", "safe": f.get("result") in ("safe", "warned") and not f.get("uploading") and f.get("scan") != "not_scanned", "view_only": f.get("view_only"),
          "no_download": f.get("no_download"), "ends_soon": f.get("until") is not None and 0 <= f["until"] - today <= REG["ends_soon_days"], "signed": f.get("signed"), "sealed": f.get("sealed"),
          "kept_offline": f.get("kept_offline"), "new_version": f.get("version", 1) > 1 and not f.get("replaced"), "replaced": f.get("replaced")}
    return [b for b in REG["badges"] if on[b]]


def sent_before(sha256, sent):
    """The newest earlier sending of the very same file in this conversation ({sha256, at}), or None."""
    hits = [s["at"] for s in sent if s["sha256"] == sha256]
    return max(hits) if hits else None


def versions(files):
    """Files of one conversation with new versions in their place: [{id, version, replaced}]. replaces names the file before it; a file may be
    replaced once, and a chain never turns back on itself."""
    by, nxt = {f["id"]: f for f in files}, {}
    for f in files:
        r = f.get("replaces")
        if r is None: continue
        if r not in by or r in nxt or r == f["id"]: raise ValueError("a new version replaces one file of this conversation, once")
        nxt[r] = f["id"]
    out = []
    for f in files:
        n, cur, seen = 1, f, {f["id"]}
        while cur.get("replaces") is not None:
            cur = by[cur["replaces"]]
            if cur["id"] in seen: raise ValueError("versions never go round")
            seen.add(cur["id"]); n += 1
        out.append({"id": f["id"], "version": n, "replaced": f["id"] in nxt})
    return out


# ---- asking for files -----------------------------------------------------------------------------------------------------------------
def request_state(needs, got, asked, today, until=None, cancelled=False):
    """Where a request for files stands. needs: the things asked for, in order; got: {thing: result} of the newest file for each. A thing counts
    only when its file passed its check; a refused one is asked for again. Returns {state, left, again, remind}: remind is True on a reminder day."""
    if not needs or len(needs) > REG["requests"]["max_items"] or len(set(needs)) != len(needs): raise ValueError("a request names one to ten different things")
    left = [n for n in needs if got.get(n) not in ("safe", "warned", "held")]
    again = [n for n in left if got.get(n) == "refused"]
    looking = [n for n in needs if got.get(n) == "held"]
    state = "cancelled" if cancelled else "looking" if not left and looking else "done" if not left else "ended" if until is not None and today >= until else "partly" if len(left) < len(needs) else "asked"
    return {"state": state, "left": left, "again": again, "remind": state in ("asked", "partly") and (today - asked) in REG["requests"]["remind_days"]}


# ---- what a person adds for LynkSupport -----------------------------------------------------------------------------------------------
_ADDRESS, _PLAIN = re.compile(r"[a-z0-9./_-]{1,80}"), re.compile(r"[^<>{}\\?&=]+")


def context_problems(kind, facts, consent=False):
    """Why these facts may not go with a request, or an empty list: only the kind's own facts, short, with nothing secret in them, and the
    person's yes for what comes from their device."""
    c, out = REG["context"], []
    if kind not in ("device_details", "this_screen", "pick_payment"): return ["kind"]
    if not facts: out.append("empty")
    if next(i for i in REG["items"] if i["id"] == kind).get("consent") and consent is not True: out.append("consent")
    for k in sorted(facts):
        v = facts[k]
        if k not in c[kind]: out.append(k); continue
        if k == "errors":
            if not isinstance(v, list) or len(v) > c["max_errors"] or not all(isinstance(x, str) and re.fullmatch(r"[A-Z0-9_-]{1,24}", x) for x in v): out.append(k)
        elif not isinstance(v, str) or not 0 < len(v) <= c["max_letters"] or not _PLAIN.fullmatch(v) or len(re.sub(r"[^0-9]", "", v)) >= 13 and k not in ("record", "payment") or k == "address" and not _ADDRESS.fullmatch(v): out.append(k)
    return out


def secret_rule(name):
    """What a card number found in this file means: "refuse", "ask" the sender, or None when the file is not read as text."""
    e = ext(name)
    return "refuse" if e in REG["secrets"]["refuse"] else "ask" if e in REG["secrets"]["ask"] else None


# ---- the register itself ----------------------------------------------------------------------------------------------------------------
def problems(cards, icons):
    """What is wrong with the register. cards: the chat register's cards; icons: the ids the icon release holds."""
    out, ids = [], [i["id"] for i in REG["items"]]
    if len(set(ids)) != len(ids): out.append("an item is listed twice")
    for i in REG["items"]:
        if i["group"] not in REG["groups"] or not set(i["places"]) <= set(REG["places"]) or not set(i["roles"]) <= set(REG["roles"]): out.append(f"{i['id']}: unknown group, place or role")
        if i["sends"].startswith("card:") and i["sends"][5:] not in cards: out.append(f"{i['id']}: no such card in the chat register")
        if i["offline"] not in ("queued", "works", "waits", "not_offered"): out.append(f"{i['id']}: say what happens offline")
        if i["group"] == "support" and i["places"] != ["support"]: out.append(f"{i['id']}: a support tool shows in support only")
    seen = [e for f in REG["families"] for e in f["ext"]]
    if len(set(seen)) != len(seen): out.append("a file ending belongs to one family")
    for v in REG["holds"].values():
        for e in v:
            if e not in seen: out.append(f"{e}: no family")
    if any(v not in STRICT for k, v in REG["policy"].items() if k != "rule"): out.append("a policy is allow, warn, hold or refuse")
    lim = REG["limits_mb"]["staff"]
    if list(lim) != ["free", "plus", "pro", "max"] or sorted(lim.values()) != list(lim.values()): out.append("a higher plan never sends less")
    for i in sorted({x["icon"] for x in REG["items"]} | set(REG["badges"].values())):
        if i not in icons: out.append(f"icon {i} is not in the release")
    return out
