"""The open tracking pass (MAP improvement 54; build section 11; rules in catalog/tracking-pass.v1.json). One file follows goods from company to
company and from one tracking system to another. Anyone checks it without LynkOmni and without the internet: each line is signed (Ed25519) by the
company that wrote it and sealed to the line before it. It is also read and written as EPCIS 2.0, the open standard other tracking systems use.
The TypeScript port is ts/src/trackpass.ts; contract/vectors/tracking-pass.v1.json holds both together (python3 tools/tracking_pass_vectors.py)."""
import base64, calendar, hashlib, json, os, re, time

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "tracking-pass.v1.json"), encoding="utf-8") as f: REG = json.load(f)
STEPS, LIM, FORMAT = REG["steps"], REG["limits"], REG["format"]
LINE = {"n", "step", "at", "by", "prev", "sig"}; MORE = {"country", "place", "to", "source"}


def text(v): return json.dumps(v, sort_keys=True, separators=(",", ":"))
def seal(v): return hashlib.sha256(text(v).encode()).hexdigest()
def _b64(v, n):
    try: b = base64.b64decode(v, validate=True) if isinstance(v, str) else b""
    except ValueError: return None
    return b if len(b) == n and base64.b64encode(b).decode() == v else None
def when(at):
    if not isinstance(at, str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", at, re.A): return None
    try: return calendar.timegm(time.strptime(at, "%Y-%m-%dT%H:%M:%SZ")) if at[17:19] < "60" else None
    except ValueError: return None
def stamp(t): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))
def _words(v, n): return isinstance(v, str) and v == v.strip() and 0 < len(v) <= n and v.replace("\u200c", "").replace("\u200d", "").isprintable()          # the two joiners belong to the spelling of many languages
def _whole(v, lo, hi): return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi


def goods_ok(g):
    if not isinstance(g, dict) or set(g) - set(REG["goods"]): return False
    lo, hi = LIM["tenths"]
    return all(_whole(v, 1, LIM[k]) if k in ("pieces", "weight_g") else _whole(v, lo, hi) for k, v in g.items()) and ("cold_low_tenths" in g) == ("cold_high_tenths" in g) and g.get("cold_low_tenths", 0) <= g.get("cold_high_tenths", 0)
def id_ok(i): return isinstance(i, str) and len(i) <= LIM["id"] and re.fullmatch(r"(https://[a-z0-9.-]+/|urn:[a-z0-9][a-z0-9-]*:)[!-~]+", i) is not None
def line_ok(e, n):
    if not isinstance(e, dict) or not LINE <= set(e) <= LINE | MORE or type(e["n"]) is not int or e["n"] != n: return False
    by = e["by"]
    return isinstance(e["step"], str) and e["step"] in STEPS and when(e["at"]) is not None and isinstance(by, dict) and set(by) == {"name", "key"} and _words(by["name"], LIM["name"]) and _b64(by["key"], 32) is not None and _b64(e["sig"], 64) is not None \
        and ("country" not in e or isinstance(e["country"], str) and re.fullmatch("[A-Z]{2}", e["country"]) is not None) and ("place" not in e or _words(e["place"], LIM["place"])) and ("source" not in e or e["source"] == "epcis") \
        and (("to" in e) == (e["step"] == "handed_over" and "source" not in e)) and ("to" not in e or _b64(e["to"], 32) is not None)


def new_key():
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    return base64.b64encode(Ed25519PrivateKey.generate().private_bytes_raw()).decode()
def _private(key):
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    return Ed25519PrivateKey.from_private_bytes(base64.b64decode(key))
def public(key): return base64.b64encode(_private(key).public_key().public_bytes_raw()).decode()
def _signed(e):
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    try: Ed25519PublicKey.from_public_bytes(base64.b64decode(e["by"]["key"])).verify(base64.b64decode(e["sig"]), text({k: v for k, v in e.items() if k != "sig"}).encode()); return True
    except (InvalidSignature, ValueError): return False


def head(p): return {"format": p["format"], "id": p["id"], "goods": p["goods"]}
def start(id_, goods): return {"format": FORMAT, "id": id_, "goods": goods, "lines": []}
def add(p, key, name, step, at, **more):
    """The pass with one more line, signed with this company's key. The pass that came in is not touched."""
    lines = p["lines"]; e = {"n": len(lines) + 1, "step": step, "at": at, "by": {"name": name, "key": public(key)}, "prev": seal(lines[-1] if lines else head(p)), **{k: v for k, v in more.items() if v is not None}}
    e["sig"] = base64.b64encode(_private(key).sign(text(e).encode())).decode()
    out = {**p, "lines": [*lines, e]}
    if not id_ok(p["id"]) or not goods_ok(p["goods"]): raise ValueError("shape")
    if len(out["lines"]) > LIM["lines"]: raise ValueError("long")
    if not line_ok(e, e["n"]): raise ValueError("line")
    if lines and any(STEPS[x["step"]]["ends"] for x in lines): raise ValueError("after_end")
    return out


def check(p, now):
    """What anyone can say of a pass by itself: intact, look (a person should look) or broken, why and at which lines, and where the goods are."""
    bad = lambda w, n=0: {"result": "broken", "why": [[w, n]], "state": None, "lines": n, "holder": None, "last": None}
    if not isinstance(p, dict) or set(p) != {"format", "id", "goods", "lines"} or p["format"] != FORMAT or not id_ok(p["id"]) or not goods_ok(p["goods"]) or not isinstance(p["lines"], list): return bad("shape")
    if not 1 <= len(p["lines"]) <= LIM["lines"]: return bad("long")
    prev, holder, last_t, ended, why, newest = seal(head(p)), None, None, False, [], (0, None)
    for n, e in enumerate(p["lines"], 1):
        if not line_ok(e, n): return bad("line", n)
        if e["prev"] != prev: return bad("sealed", n)
        if not _signed(e): return bad("signature", n)
        if ended: return bad("after_end", n)
        t = when(e["at"])
        if holder and e["by"]["key"] != holder: why.append(["gap", n])
        if "source" not in e and last_t is not None and t < last_t:                 # what another system reported may well be older: it is history that arrived late
            why.append(["time_back", n])
        if t > now + LIM["ahead_s"]: why.append(["ahead", n])
        if "source" in e: why.append(["reported", n])
        prev, holder, last_t, ended = seal(e), e.get("to", e["by"]["key"]), last_t if "source" in e else t, STEPS[e["step"]]["ends"]
        if t >= newest[0] or ended: newest = (t, e)
    return {"result": "look" if any(w != "reported" for w, _ in why) else "intact", "why": why, "state": newest[1]["step"], "lines": len(p["lines"]), "holder": holder, "last": newest[1]["at"]}


def join(a, b):
    """The newer of two good copies of one pass; ValueError 'split' with the line where they part, or 'other' when they are for different goods."""
    if head(a) != head(b): raise ValueError("other")
    for n, (x, y) in enumerate(zip(a["lines"], b["lines"]), 1):
        if x != y: raise ValueError("split", n)
    return a if len(a["lines"]) >= len(b["lines"]) else b


# ---- EPCIS 2.0: the open standard of supply chain events (GS1), so other tracking systems read a pass, and theirs join one
def to_epcis(p):
    ev = [{"type": "ObjectEvent", "eventTime": e["at"], "eventTimeZoneOffset": "+00:00", "epcList": [p["id"]], "action": "ADD" if e["n"] == 1 else "OBSERVE", "bizStep": STEPS[e["step"]]["epcis"][0], "disposition": STEPS[e["step"]]["epcis"][1], REG["epcis"]["ours"]: e} for e in p["lines"]]
    return {"@context": [REG["epcis"]["context"]], "type": "EPCISDocument", "schemaVersion": REG["epcis"]["schema"], "creationDate": p["lines"][-1]["at"], "epcisBody": {"eventList": ev}}


def _bare(v):
    """A standard word, written alone, as a web address or in the older urn form."""
    return re.split(r"[:/]", v)[-1].replace("BizStep-", "").replace("Disp-", "") if isinstance(v, str) else ""


def from_epcis(doc):
    """What another system says happened: ({goods address: [[step, at], ...]}, how many events said nothing a pass can hold). Nothing is guessed: a time
    without its zone, a step nobody here knows or an event about no goods is counted, not taken."""
    body = doc.get("epcisBody") if isinstance(doc, dict) and doc.get("type") == "EPCISDocument" else None; l = body.get("eventList") if isinstance(body, dict) else None
    if not isinstance(l, list): raise ValueError("shape")
    both = {tuple(s["epcis"]): k for k, s in STEPS.items()}; one = {}
    for k, s in STEPS.items(): one.setdefault(s["epcis"][0], k)
    one = {k: v for k, v in {**one, **REG["epcis_also"]}.items() if k != "other"}; out, left = {}, 0
    for e in l:
        e = e if isinstance(e, dict) else {}; b, d = _bare(e.get("bizStep")), _bare(e.get("disposition")); step = both.get((b, d)) or one.get(b); at = _utc(e.get("eventTime")); ids = [i for i in e.get("epcList") or [] if id_ok(i)] if isinstance(e.get("epcList") or [], list) else []
        if e.get("type") != "ObjectEvent" or not step or at is None or not ids: left += 1; continue
        for i in ids: out.setdefault(i, []).append([step, at])
    return {i: [x for _, x in sorted(enumerate(v), key=lambda y: (y[1][1], y[0]))] for i, v in out.items()}, left


def _utc(v):
    m = re.fullmatch(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d{1,9})?(Z|[+-]\d\d:\d\d)", v, re.A) if isinstance(v, str) else None
    t = when(m[1] + "Z") if m else None
    if t is None: return None
    z = m[2]; h, mi = (0, 0) if z == "Z" else (int(z[1:3]), int(z[4:6]))
    return stamp(t - (1 if z[0] == "+" else -1) * (h * 60 + mi) * 60) if h < 15 and mi < 60 else None
