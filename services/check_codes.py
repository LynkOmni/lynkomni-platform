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
from services.check_cases import plan_told

MAY = ("owner", "manager")
KEY_DAYS, LEAD_DAYS, DEVICE_DAYS = 400, 60, 30
_N, _MAC = 24, 16                                   # an item's typed code: 4 characters of its series, then the item and a check only LynkOmni can make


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
        s.ears = {}                                 # devices online now
        s.asked = {}                                # (merchant, key) -> code: a request sent twice makes one code

    # ---- keys: a new one is announced LEAD_DAYS before it signs, so a device that was offline already knows it
    def _key(s, t):
        if not s.keys: s.keys.append({"key": C.new_key(), "since": t})
        if t >= s.keys[-1]["since"] + (KEY_DAYS - LEAD_DAYS) * 86400: s.keys.append({"key": C.new_key(), "since": max(t, s.keys[-1]["since"]) + LEAD_DAYS * 86400})
        return next((k["key"] for k in reversed(s.keys) if k["since"] <= t), s.keys[0]["key"])

    def public_keys(s, now=None):
        """Every key that ever signed, and the next one when its time is near: an old paper stays checkable."""
        s._key(_now(now)); return [C.public(k["key"]) for k in s.keys]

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
        s.counted[k] = s.counted.get(k, 0) + n; plan_told(s.p, m, "codes", s.counted[k] - n, s.counted[k], most, t)

    def used_of_plan(s, m, now=None): return s.counted.get((m, _month(_now(now))), 0), s.p.billing.entitlement(m, "lynkcheck")["codes_per_month"]

    def _signal(s, m, type_, payload, t): s.p.cloud.write(m, type_, payload, now=t)
    @staticmethod
    def _ref(code): return hashlib.sha256(f"lynkcheck-ref|{code}".encode()).hexdigest()[:16]          # an event never carries a code that opens a page

    # ---- issue
    def issue(s, m, what, facts=None, holder=None, file=None, until=None, place=None, day=None, key=None, own=True, now=None, quiet=False):
        """A new code: {code, token, page}. `own`: a document LynkOmni itself issues; anything else counts against the plan."""
        t = _now(now)
        if key is not None and (m, key) in s.asked: return s._out(s.codes[s.asked[(m, key)]])
        if what not in C.KIND or what == "label": raise ValueError("unknown kind of code")
        code = C.format_code(secrets.randbits(60))
        while code in s.codes or code[:4] in s.by_head: code = C.format_code(secrets.randbits(60))
        p = {"v": C.VERSION, "code": code, "what": what, "by": s._by(m), "name": s._name(m), "at": t, "facts": dict(facts or {}), "file": file, "holder": C.holder(code, holder), "until": until, "place": place, "day": day}
        tok = C.token(s._key(t), p)                                                       # refuses a fact it does not know before anything is counted
        if not own: s._count(m, 1, t)
        s.codes[code] = {"merchant": m, "payload": C.read(tok, s.public_keys(t)), "token": tok, "news": {}, "seen": 0, "uses": []}
        if key is not None: s.asked[(m, key)] = code
        if not quiet: s._signal(m, "CheckCodeIssued", {"ref": s._ref(code), "what": what}, t)
        return s._out(s.codes[code])

    def issue_many(s, m, what, rows, own=False, now=None):
        """Many papers at once, such as a year's certificates: all fit the plan or none is made, and they are told as one."""
        t = _now(now)
        if not own: s._count(m, len(rows), t)
        out = [s.issue(m, what, x.get("facts"), x.get("holder"), x.get("file"), x.get("until"), now=t, quiet=True) for x in rows]
        s._signal(m, "CheckCodeIssued", {"ref": s._ref(out[0]["code"] if out else ""), "what": what, "items": len(out)}, t); return out

    def _out(s, r): return {"code": r["payload"]["code"], "token": r["token"], "page": f"{C.CODES['page']}#{r['token']}"}

    def seal_file(s, m, raw, title="", until=None, now=None):
        """A check code for any file: only its digest is kept, never the file."""
        return s.issue(m, "file", {"title": title} if title else {}, file=C.file_digest(raw), until=until, own=False, now=now)

    def take_offline(s, m, token, now=None):
        """A code a till made with no internet arrives: its signature decides, and it joins once."""
        t = _now(now); p = C.read(token, s.public_keys(t))
        if not p or p["by"] != s._by(m): raise ValueError("not_real")
        if p["code"] not in s.codes:
            s.codes[p["code"]] = {"merchant": m, "payload": p, "token": token, "news": {}, "seen": 0, "uses": []}; s._signal(m, "CheckCodeIssued", {"ref": s._ref(p["code"]), "what": p["what"]}, t)
        return p["code"]

    # ---- what happens to a code afterwards
    def _tell(s, m, code, news): s.news_log.append((len(s.news_log) + 1, m, code, news))

    def _mine(s, m, role, code):
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        r = s._row(C.tidy(code) or "")[0]
        if not r or r["merchant"] != m: raise ValueError("unknown code")
        return r

    def replace(s, m, role, code, reason, facts=None, holder=None, file=None, now=None):
        """A corrected paper: the old code says Replaced with the reason and shows the new one."""
        r, t = s._mine(m, role, code), _now(now); p = r["payload"]
        if reason not in C.CODES["reasons"]: raise ValueError("say why")
        if r["news"].get("state"): raise ValueError("already_changed")
        if p["what"] == "label": raise ValueError("a label is not replaced: recall its batch")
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

    def listen(s, device, m=None):
        """A till, gate or kiosk that is online now hears each change at once; one that was away asks for the news it missed."""
        s.ears[device] = {"m": m, "after": len(s.news_log), "inbox": []}

    def push(s, m):
        """The changes since each listening device last heard, once each: how many devices heard something."""
        n = 0
        for e in s.ears.values():
            if e["m"] not in (None, m): continue
            e["after"], rows = s.news(e["after"], e["m"]); e["inbox"] += rows; n += bool(rows)
        return n

    # ---- a series: the labels of one batch or the tickets of one event, one row however many items; an item gets its own row when something happens to it
    def series(s, m, what, facts, items, until=None, place=None, day=None, own=False, now=None):
        """`own`: tickets another LynkOmni service sells are inside that service's plan; labels and a business's own tickets count here."""
        t = _now(now)
        if what not in ("label", "ticket"): raise ValueError("unknown kind of code")
        if not isinstance(items, int) or isinstance(items, bool) or not 0 < items < 1 << _N: raise ValueError("between 1 and 16,777,215 items")
        why = C.payload_problem({"v": C.VERSION, "code": "2222-2222-2222", "what": what, "by": s._by(m), "name": s._name(m), "at": t, "facts": {**facts, "serial": items}})
        if why: raise ValueError(why)
        if not own: s._count(m, items, t)
        head = C.format_code(secrets.randbits(60))[:4]
        while head in s.by_head or any(c.startswith(head) for c in s.codes): head = C.format_code(secrets.randbits(60))[:4]
        bid = secrets.token_hex(8); s.by_head[head] = bid
        s.batches[bid] = {"merchant": m, "what": what, "head": head, "items": items, "at": t, "secret": secrets.token_bytes(32), "facts": dict(facts), "until": until, "place": place, "day": day, "name": s._name(m), "by": s._by(m), "recalled": None, "rows": {}, "flags": set()}
        s._signal(m, "CheckCodeIssued", {"ref": s._ref(bid), "what": what, "items": items}, t); return bid

    def batch(s, m, title, batch, items, until=None, now=None): return s.series(m, "label", {"title": title, "batch": str(batch)}, items, until, now=now)

    @staticmethod
    def _mac(b, n, use): return int.from_bytes(hmac.new(b["secret"], f"{use}|{n}".encode(), "sha256").digest()[:5], "big")
    def _item_code(s, b, n):
        mac = s._mac(b, n, "check") & 0xFFFF; mask = s._mac(b, mac, "mask") >> 16                  # neighbours do not look like neighbours
        v = ((n ^ mask) << _MAC) | mac; chars = []
        for _ in range(8): v, r = divmod(v, 32); chars.append(C.ALPHABET[r])
        x = "".join(reversed(chars)); return f"{b['head']}-{x[:4]}-{x[4:]}"

    def _item(s, b, n):
        p = {"v": C.VERSION, "code": s._item_code(b, n), "what": b["what"], "by": b["by"], "name": b["name"], "at": b["at"], "facts": {**b["facts"], "serial": n}, "until": b["until"], "place": b["place"], "day": b["day"]}
        return {k: v for k, v in p.items() if v is not None}

    def item(s, bid, n):
        """The n-th label or ticket (1 to items), made when it is printed or sent."""
        b = s.batches[bid]
        if not 1 <= n <= b["items"]: raise ValueError("no such item")
        p = s._item(b, n); tok = C.token(s._key(b["at"]), p); return {"code": p["code"], "token": tok, "page": f"{C.CODES['page']}#{tok}"}

    def _row(s, code):
        """What is known of a code: its own row, or its item in a series; None when LynkOmni never made it."""
        if code in s.codes: return s.codes[code], None, 0
        b = s.batches.get(s.by_head.get((code or "")[:4]))
        if not b: return None, None, 0
        v = _num(code[5:].replace("-", "")); mac, n = v & 0xFFFF, (v >> _MAC) ^ (s._mac(b, v & 0xFFFF, "mask") >> 16)
        if not 1 <= n <= b["items"] or s._mac(b, n, "check") & 0xFFFF != mac: return None, None, 0
        if n not in b["rows"]: b["rows"][n] = {"merchant": b["merchant"], "payload": s._item(b, n), "token": None, "news": {}, "seen": 0, "uses": [], "devices": set()}
        return b["rows"][n], b, n

    def recall(s, m, role, bid, reason, now=None):
        b, t = s.batches.get(bid), _now(now)
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        if not b or b["merchant"] != m or b["what"] != "label": raise ValueError("unknown batch")
        if not str(reason).strip(): raise ValueError("say why, so buyers know what to do")
        if b["recalled"]: return
        b["recalled"] = {"reason": str(reason).strip(), "at": t}; s._tell(m, b["head"], {"recalled": b["recalled"]["reason"], "at": t})
        s._signal(m, "CheckCodeReplaced", {"ref": s._ref(bid), "state": "recalled", "reason": "recalled"}, t)

    # ---- check
    def check(s, text, seen=None, here=None, today=None, device=None, now=None):
        """What anyone sees: the result, why, who issued it and its figures. Free, and it leaves only a count."""
        t = _now(now); code, p = C.tidy(text) if "." not in str(text) else None, None
        if not code:
            p = C.read(text, s.public_keys(t))
            if not p: return s._say("not_real", None)
        r, b, n = s._row(code or p["code"])
        if not r: return s._say("not_real" if p else "not_found", None)
        r["seen"] += 1; news = dict(r["news"]); x = r["payload"]
        if b and b["what"] == "label":
            if device: r["devices"].add(hashlib.sha256(b["secret"] + str(device).encode()).digest()[:6])
            news["too_often"] = C.too_often(r["seen"], len(r["devices"]))
            if b["recalled"]: news["recalled"] = b["recalled"]["reason"]
            if news["too_often"] and n not in b["flags"]: b["flags"].add(n); s._signal(b["merchant"], "CheckFlagRaised", {"ref": s._ref(x["code"]), "sign": "scanned_too_often"}, t); s.p.flow.metric("check_label_scans", b["merchant"], {"ref": s._ref(x["code"]), "scans": r["seen"]}, s._ref(x["code"]), now=t)
        if r["uses"]: news["used"] = C.first_use(r["uses"])
        return s._say(C.state(x, news, t, seen, here, today), x, news, C.altered(x, seen) if seen else [])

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
        """One scan at a gate, with the internet."""
        r, _ = s._use(m, code, where, device, _now(now) if at is None else at, _now(now), today); return r

    def _use(s, m, code, where, device, at, t, today):
        c = C.tidy(code) or (C.read(code, s.public_keys(t)) or {}).get("code"); r = s._row(c)[0]
        if not r or r["merchant"] != m or C.KIND[r["payload"]["what"]] != "ticket.used_once": return s._say("not_found", None), None
        p, u = r["payload"], {"at": at, "device": device, "where": where}
        why = C.state(p, r["news"], t, here=where, today=today)
        if why != "first_use": return s._say(why, p, r["news"]), None
        before = C.first_use(r["uses"])
        if u in r["uses"]: return s._say("first_use" if before == u else "used", p, {"used": before}), None                                     # the same scan sent twice
        r["uses"].append(u); first = C.first_use(r["uses"])
        if first is not before: s._tell(m, p["code"], {"used": first})
        if before is not None: s._signal(m, "CheckCodeUsed", {"ref": s._ref(p["code"]), "again": True, "where": str(where)[:40]}, t)
        return s._say("used" if first is not u else "first_use", p, {"used": first}), "again" if before is not None else "first"

    def arrive(s, m, device, scans, now=None):
        """The scans a gate made with no internet, with their own times: the earliest use stands. Told as one count, and each clash on its own."""
        t = _now(now); got = [s._use(m, x["code"], x["where"], device, x["at"], t, None)[1] for x in scans]; n = {"scans": len(scans), "first": got.count("first"), "again": got.count("again")}
        if n["first"] or n["again"]: s._signal(m, "CheckCodesArrived", n, t)
        return n

    def clashes(s, m):
        """Tickets let in more than once while gates were offline: which use stands and which came later. Never an accusation."""
        rows = [(c, r) for c, r in s.codes.items()] + [(r["payload"]["code"], r) for b in s.batches.values() for r in b["rows"].values()]; out = []
        for c, r in rows:
            if r["merchant"] == m and len(r["uses"]) > 1:
                first = C.first_use(r["uses"]); out.append({"code": c, "stands": first, "later": sorted((u for u in r["uses"] if u is not first), key=lambda u: (u["at"], u["device"]))})
        return sorted(out, key=lambda x: (x["stands"]["at"], x["code"]))

    # ---- what the issuer sees
    def seen(s, m, code):
        """How often a paper was checked: a count and nothing about who."""
        return s._mine(m, "owner", code)["seen"]

    def please_check(s, m):
        """Labels to look at, for the one list (services/checks.py)."""
        return [{"batch": bid, "code": s._item_code(b, n), "sign": "scanned_too_often", "scans": b["rows"][n]["seen"], "check": CK.result("thing.label", "scanned_too_often")} for bid, b in s.batches.items() if b["merchant"] == m for n in sorted(b["flags"])]
