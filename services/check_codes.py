"""LynkCheck's check codes in the cloud (CHECK UPDATE, blueprint 117.3 C to E and H; section 7), on core/checkcodes.py.

- Every code is signed when it is issued. What happened to it afterwards (replaced, cancelled, used, recalled) is news: a device asks for the
  news since the last it heard, and a check made offline says how old its news is.
- A document LynkOmni itself issues never counts against LynkCheck's plan; sealed files, badges and product labels do. Work already started is
  finished; a new batch that does not fit is refused before a single label is made.
- Checking is free for everyone and leaves only a count: never who checked. A label's scans keep only digests of devices, for the copy sign.
- Nothing here holds a person's name: a name on the paper is only a digest bound to that one code."""
import hashlib
import hmac
import secrets
import time

from core import checkcodes as C
from core import checks as CK

MAY = ("owner", "manager")
MONTH_DAYS, KEY_DAYS, DEVICE_DAYS = 31, 400, 30
_N, _MAC = 24, 16                                   # a label's typed code: 4 characters of its batch, then the item and a check only LynkOmni can make


def _now(n): return int(time.time() if n is None else n)
def _month(t): return time.strftime("%Y-%m", time.gmtime(t))
def _num(chars):
    n = 0
    for c in chars: n = n * len(C.ALPHABET) + C.ALPHABET.index(c)
    return n


class CheckCodes:
    def __init__(s, platform):
        s.p = platform; s.keys = []                 # [{key, since}], newest last; an old one still checks what it signed
        s.codes, s.batches, s.by_head, s.counted = {}, {}, {}, {}
        s.news_log = []                             # [(seq, merchant, code, news)]
        s.asked = {}                                # (merchant, key) -> code: a request sent twice makes one code

    # ---- keys
    def _key(s, t):
        if not s.keys or t - s.keys[-1]["since"] >= KEY_DAYS * 86400: s.keys.append({"key": C.new_key(), "since": t})
        return s.keys[-1]["key"]

    def public_keys(s): return [C.public(k["key"]) for k in s.keys]

    def device_paper(s, m, pub, now=None):
        """A till may sign its own receipts with no internet, for this business and for thirty days at a time."""
        t = _now(now); return C.device_paper(s._key(t), pub, s._by(m), t, t + DEVICE_DAYS * 86400)

    # ---- who issues
    def _by(s, m): return s.p.business.db.execute("select username from biz where lynkoid=?", (m,)).fetchone()[0] or m
    def _name(s, m):
        r = s.p.business.db.execute("select name from biz where lynkoid=?", (m,)).fetchone()
        if not r: raise ValueError("unknown business")
        return r[0]

    def _count(s, m, n, t):
        most = s.p.billing.entitlement(m, "lynkcheck")["codes_per_month"]; k = (m, _month(t))
        if most is not None and s.counted.get(k, 0) + n > most: raise PermissionError("plan_limit")
        s.counted[k] = s.counted.get(k, 0) + n

    def used_of_plan(s, m, now=None): return s.counted.get((m, _month(_now(now))), 0), s.p.billing.entitlement(m, "lynkcheck")["codes_per_month"]

    def _signal(s, m, type_, payload, t): s.p.cloud.signal(m, type_, payload, now=t)
    @staticmethod
    def _ref(code): return hashlib.sha256(f"lynkcheck-ref|{code}".encode()).hexdigest()[:16]          # an event never carries a code that opens a page

    # ---- issue
    def issue(s, m, what, facts=None, holder=None, file=None, until=None, place=None, day=None, key=None, own=True, now=None):
        """A new code: {code, token, page}. `own`: a document LynkOmni itself issues; anything else counts against the plan."""
        t = _now(now)
        if key is not None and (m, key) in s.asked: return s._out(s.codes[s.asked[(m, key)]])
        if what not in C.KIND or what == "label": raise ValueError("unknown kind of code")
        code = C.format_code(secrets.randbits(60))
        while code in s.codes or code[:4] in s.by_head: code = C.format_code(secrets.randbits(60))
        p = {"v": C.VERSION, "code": code, "what": what, "by": s._by(m), "name": s._name(m), "at": t, "facts": dict(facts or {}), "file": file, "holder": C.holder(code, holder), "until": until, "place": place, "day": day}
        tok = C.token(s._key(t), p)                                                       # refuses a fact it does not know before anything is counted
        if not own: s._count(m, 1, t)
        s.codes[code] = {"merchant": m, "payload": C.read(tok, s.public_keys()), "token": tok, "news": {}, "seen": 0, "uses": []}
        if key is not None: s.asked[(m, key)] = code
        s._signal(m, "CheckCodeIssued", {"ref": s._ref(code), "what": what}, t)
        return s._out(s.codes[code])

    def _out(s, r): return {"code": r["payload"]["code"], "token": r["token"], "page": f"{C.CODES['page']}#{r['token']}"}

    def seal_file(s, m, raw, title="", until=None, now=None):
        """A check code for any file: only its digest is kept, never the file."""
        return s.issue(m, "file", {"title": title} if title else {}, file=C.file_digest(raw), until=until, own=False, now=now)

    def take_offline(s, m, token, now=None):
        """A code a till made with no internet arrives: its signature decides, and it joins once."""
        p = C.read(token, s.public_keys())
        if not p or p["by"] != s._by(m): raise ValueError("not_real")
        if p["code"] not in s.codes:
            s.codes[p["code"]] = {"merchant": m, "payload": p, "token": token, "news": {}, "seen": 0, "uses": []}; s._signal(m, "CheckCodeIssued", {"ref": s._ref(p["code"]), "what": p["what"]}, _now(now))
        return p["code"]

    # ---- what happens to a code afterwards
    def _tell(s, m, code, news): s.news_log.append((len(s.news_log) + 1, m, code, news))

    def _mine(s, m, role, code):
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        r = s.codes.get(C.tidy(code))
        if not r or r["merchant"] != m: raise ValueError("unknown code")
        return r

    def replace(s, m, role, code, reason, facts=None, holder=None, file=None, now=None):
        """A corrected paper: the old code says Replaced with the reason and shows the new one."""
        r, t = s._mine(m, role, code), _now(now); p = r["payload"]
        if reason not in C.CODES["reasons"]: raise ValueError("say why")
        if r["news"].get("state"): raise ValueError("already_changed")
        if p.get("holder") and not holder: raise ValueError("write the name again")
        new = s.issue(m, p["what"], facts if facts is not None else p.get("facts"), holder=holder, file=file, until=p.get("until"), place=p.get("place"), day=p.get("day"), now=t)
        r["news"] = {"state": "replaced", "reason": reason, "to": new["code"], "at": t}; s._tell(m, p["code"], r["news"])
        s._signal(m, "CheckCodeReplaced", {"ref": s._ref(p["code"]), "state": "replaced", "reason": reason}, t); return new

    def cancel(s, m, role, code, reason, now=None):
        r, t = s._mine(m, role, code), _now(now)
        if reason not in C.CODES["reasons"]: raise ValueError("say why")
        if r["news"].get("state"): raise ValueError("already_changed")
        r["news"] = {"state": "cancelled", "reason": reason, "at": t}; s._tell(m, r["payload"]["code"], r["news"])
        s._signal(m, "CheckCodeReplaced", {"ref": s._ref(r["payload"]["code"]), "state": "cancelled", "reason": reason}, t)

    def news(s, after=0, m=None):
        """What a device has not heard yet: (the number to ask from next time, the changes)."""
        rows = [x for x in s.news_log[after:] if m is None or x[1] == m]; return len(s.news_log), [{"code": c, "news": n} for _, _, c, n in rows]

    # ---- labels for products: one row for each batch, however many items
    def batch(s, m, title, batch, items, until=None, now=None):
        t = _now(now)
        if not isinstance(items, int) or isinstance(items, bool) or not 0 < items < 1 << _N: raise ValueError("a batch has between 1 and 16,777,215 items")
        s._count(m, items, t); head = C.format_code(secrets.randbits(60))[:4]
        while head in s.by_head or any(c.startswith(head) for c in s.codes): head = C.format_code(secrets.randbits(60))[:4]
        bid = secrets.token_hex(8); s.by_head[head] = bid
        s.batches[bid] = {"merchant": m, "head": head, "items": items, "at": t, "secret": secrets.token_bytes(32), "facts": {"title": title, "batch": str(batch)}, "until": until, "name": s._name(m), "by": s._by(m), "recalled": None, "scans": {}, "flags": set()}
        s._signal(m, "CheckCodeIssued", {"ref": s._ref(bid), "what": "label", "items": items}, t); return bid

    @staticmethod
    def _mac(b, n, use): return int.from_bytes(hmac.new(b["secret"], f"{use}|{n}".encode(), "sha256").digest()[:5], "big")
    def _label_code(s, b, n):
        mac = s._mac(b, n, "check") & 0xFFFF; mask = s._mac(b, mac, "mask") >> 16                  # neighbours do not look like neighbours
        v = ((n ^ mask) << _MAC) | mac; chars = []
        for _ in range(8): v, r = divmod(v, 32); chars.append(C.ALPHABET[r])
        x = "".join(reversed(chars)); return f"{b['head']}-{x[:4]}-{x[4:]}"

    def label(s, bid, n):
        """The n-th item's label (1 to items), made when it is printed."""
        b = s.batches[bid]
        if not 1 <= n <= b["items"]: raise ValueError("no such item in this batch")
        code = s._label_code(b, n)
        p = {"v": C.VERSION, "code": code, "what": "label", "by": b["by"], "name": b["name"], "at": b["at"], "facts": {**b["facts"], "serial": n}, "until": b["until"]}
        tok = C.token(s._key(b["at"]), p); return {"code": code, "token": tok, "page": f"{C.CODES['page']}#{tok}"}

    def _of_label(s, code):
        """(batch, item) of a typed label code, or None when LynkOmni never made it."""
        b = s.batches.get(s.by_head.get(code[:4]))
        if not b: return None
        v = _num(code[5:].replace("-", "")); mac, n = v & 0xFFFF, (v >> _MAC) ^ (s._mac(b, v & 0xFFFF, "mask") >> 16)
        return (b, n) if 1 <= n <= b["items"] and s._mac(b, n, "check") & 0xFFFF == mac else None

    def recall(s, m, role, bid, reason, now=None):
        b, t = s.batches.get(bid), _now(now)
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        if not b or b["merchant"] != m: raise ValueError("unknown batch")
        if not str(reason).strip(): raise ValueError("say why, so buyers know what to do")
        if b["recalled"]: return
        b["recalled"] = {"reason": str(reason).strip(), "at": t}; s._tell(m, b["head"], {"recalled": b["recalled"]["reason"], "at": t})
        s._signal(m, "CheckCodeReplaced", {"ref": s._ref(bid), "state": "recalled", "reason": "recalled"}, t)

    # ---- check
    def check(s, text, seen=None, here=None, today=None, device=None, now=None):
        """What anyone sees: the result, why, who issued it and its figures. Free, and it leaves only a count."""
        t = _now(now); code = C.tidy(text) if "." not in str(text) else None
        p = None if code else C.read(text, s.public_keys())
        if not code and not p: return s._say("not_real", None)
        code = code or p["code"]; r = s.codes.get(code)
        if r:
            r["seen"] += 1; news = dict(r["news"])
            if C.KIND[r["payload"]["what"]] == "ticket.used_once" and r["uses"]: news["used"] = C.first_use(r["uses"])
            return s._say(C.state(r["payload"], news, t, seen, here, today), r["payload"], news, C.altered(r["payload"], seen) if seen else [])
        lab = s._of_label(code)
        if not lab: return s._say("not_real" if p else "not_found", None)
        b, n = lab; q = b["scans"].setdefault(n, [0, set()]); q[0] += 1
        if device: q[1].add(hashlib.sha256(b["secret"] + str(device).encode()).digest()[:6])
        many = C.too_often(q[0], len(q[1]))
        if many and n not in b["flags"]: b["flags"].add(n); s._signal(b["merchant"], "CheckFlagRaised", {"ref": s._ref(code), "sign": "scanned_too_often"}, t)
        x = {"v": 1, "code": code, "what": "label", "by": b["by"], "name": b["name"], "at": b["at"], "facts": {**b["facts"], "serial": n}, "until": b["until"]}
        news = {**({"recalled": b["recalled"]["reason"]} if b["recalled"] else {}), "too_often": many}; return s._say(C.state(x, news, t), x, news)

    def _say(s, native, p, news=None, differs=()):
        o = CK.outcome(C.KIND[p["what"]] if p else "document.code", native); n = news or {}
        out = {"result": o["result"], "native": native, "person_decides": o["person_decides"]}
        if p: out.update(what=p["what"], by=p["by"], name=p["name"], at=p["at"], until=p.get("until"), facts=dict(p.get("facts") or {}), asks_name=bool(p.get("holder")))
        if differs and native == "altered": out["differs"] = list(differs)
        if n.get("reason"): out["reason"] = n["reason"]
        if n.get("recalled"): out["recall"] = n["recalled"]
        if n.get("to"): out["to"] = s._out(s.codes[n["to"]])["page"]
        if native == "used": out["used"] = {"at": n["used"]["at"], "where": n["used"]["where"]}
        return out

    def check_many(s, rows, now=None):
        """A file of papers at once: [{code, facts, name}], each answered on its own."""
        return [s.check(x.get("code"), {k: x[k] for k in ("facts", "name", "file") if x.get(k) is not None} or None, now=now) for x in rows]

    # ---- tickets used once
    def use(s, m, code, where, device, at=None, now=None, today=None):
        """One scan at a gate. A scan made offline arrives later with its own time: the earliest stands, and the gate that let someone in on a
        later one is told of the clash."""
        t = _now(now); at = t if at is None else at; c = C.tidy(code) or (C.read(code, s.public_keys()) or {}).get("code"); r = s.codes.get(c)
        if not r or r["merchant"] != m or C.KIND[r["payload"]["what"]] != "ticket.used_once": return s._say("not_found", None)
        p, u = r["payload"], {"at": at, "device": device, "where": where}
        why = C.state(p, r["news"], t, here=where, today=today)
        if why != "first_use": return s._say(why, p, r["news"])
        if u in r["uses"]: return s._say("first_use" if C.first_use(r["uses"]) == u else "used", p, {"used": C.first_use(r["uses"])})           # the same scan sent twice
        before = C.first_use(r["uses"]); r["uses"].append(u); first = C.first_use(r["uses"]); again = before is not None
        s._signal(m, "CheckCodeUsed", {"ref": s._ref(c), "again": again, "where": where}, t)
        if first is not before: s._tell(m, c, {"used": first})
        return s._say("used" if first is not u else "first_use", p, {"used": first})

    def clashes(s, m):
        """Tickets let in more than once while gates were offline: which use stands and which came later. Never an accusation."""
        out = []
        for c, r in s.codes.items():
            if r["merchant"] == m and len(r["uses"]) > 1:
                first = C.first_use(r["uses"]); out.append({"code": c, "stands": first, "later": sorted((u for u in r["uses"] if u is not first), key=lambda u: (u["at"], u["device"]))})
        return sorted(out, key=lambda x: (x["stands"]["at"], x["code"]))

    # ---- what the issuer sees
    def seen(s, m, code):
        """How often a paper was checked: a count and nothing about who."""
        return s._mine(m, "owner", code)["seen"]

    def please_check(s, m):
        """Labels to look at, for the one list (services/checks.py)."""
        return [{"batch": bid, "code": s._label_code(b, n), "sign": "scanned_too_often", "scans": b["scans"][n][0], "check": CK.result("thing.label", "scanned_too_often")} for bid, b in s.batches.items() if b["merchant"] == m for n in sorted(b["flags"])]
