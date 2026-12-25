"""Own apps and spaces: the Python reference of ts/src/studiolive.ts (rules in catalog/studio.v1.json; the same stories run on both in
contract/vectors/studio.v1.json). A business's own small apps: tables with checked fields, exact sums and totals, steps with their own rights,
versions tried and approved by someone else, a history, and spaces. Nothing here gives anyone more than their role allows. Whole numbers only; a sum
is an exact fraction, rounded once at the end."""
import copy, datetime as dt, json, os, re, time
from fractions import Fraction

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "studio.v1.json"), encoding="utf-8") as _f: REG = json.load(_f)
L, ROLES, FAR = REG["limits"], REG["roles"], 2 ** 53 - 1
no = lambda why, bad=None: {"ok": False, "why": why, **({"bad": bad} if bad is not None else {})}
CALC, EMPTY = ("formula", "rollup"), (None, "")
calc = lambda f: f["kind"] in CALC
id_ok = lambda s: isinstance(s, str) and bool(re.fullmatch(r"[a-z][a-z0-9_]{0,39}", s))
places = lambda f: 0 if f["kind"] == "money" or f.get("money") else f.get("places") or 0
whole = lambda v: isinstance(v, int) and not isinstance(v, bool) and abs(v) <= FAR
find = lambda rows, i, key="id": next((x for x in rows if x[key] == i), None)
TOKEN = re.compile(r"\s*(?:([0-9]+(?:\.[0-9]+)?)|\{([a-z0-9_]+)\}|(days)\b|([-+*/(),]))")


# ---- sums: read whole or not at all, exact, rounded once
def rounded(q): n = (2 * abs(q.numerator) + q.denominator) // (2 * q.denominator); return -n if q < 0 else n
def tokens(expr):
    out, i, s = [], 0, expr.rstrip()
    while i < len(s):
        m = TOKEN.match(s, i)
        if not m: return None
        i = m.end()
        if m[1]:
            if len(m[1].replace(".", "")) > 15: return None
            out.append(("n", Fraction(m[1])))
        else: out.append(("f", m[2]) if m[2] else ("days", None) if m[3] else ("o", m[4]))
    return out
def run(t, val, day):
    """The answer, "none" (a field is empty or something is divided by nothing) or "broken" (it cannot be read)."""
    s = {"p": 0, "none": False, "broken": False}; zero = Fraction(0); at = lambda: t[s["p"]] if s["p"] < len(t) else (None, None)
    def op(o):
        if at() == ("o", o): s["p"] += 1; return True
        return False
    def need(o):
        if not op(o): s["broken"] = True
    def day_of():
        k, i = at(); s["p"] += 1
        if k != "f": s["broken"] = True; return 0
        v = day(i)
        if v is None: s["none"] = True; return 0
        return v
    def atom(deep):
        k, x = at()
        if deep > 40 or k is None: s["broken"] = True; return zero
        if op("("): v = add(deep + 1); need(")"); return v
        if op("-"): return -atom(deep + 1)
        s["p"] += 1
        if k == "n": return x
        if k == "f":
            v = val(x)
            if v is None: s["none"] = True; return zero
            return v
        if k == "days" and op("("): a = day_of(); need(","); b = day_of(); need(")"); return Fraction(b - a)
        s["broken"] = True; return zero
    def mul(deep):
        v = atom(deep)
        while True:
            if op("*"): v = v * atom(deep)
            elif op("/"):
                r = atom(deep)
                if r == 0: s["none"] = True
                else: v = v / r
            else: return v
    def add(deep):
        v = mul(deep)
        while True:
            if op("+"): v = v + mul(deep)
            elif op("-"): v = v - mul(deep)
            else: return v
    v = add(0)
    return "broken" if s["broken"] or s["p"] != len(t) else "none" if s["none"] else v
def names(expr):
    t = tokens(expr) if len(expr) <= L["formula"] else None
    if not t or run(t, lambda i: Fraction(1), lambda i: 1) == "broken": return None
    return list(dict.fromkeys(x for k, x in t if k == "f"))
def day_no(v):
    if not isinstance(v, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", v): return None
    try: return dt.date.fromisoformat(v).toordinal()
    except ValueError: return None


# ---- a plan
_TEXT, _LIST = (lambda x: isinstance(x, str)), (lambda x: isinstance(x, list) and all(isinstance(y, str) for y in x))
_INT, _YES = whole, (lambda x: isinstance(x, bool))
FIELD = {"id": _TEXT, "name": _TEXT, "kind": _TEXT, "required": _YES, "unique": _YES, "hidden": _LIST, "places": _INT, "min": _INT, "max": _INT, "choices": _LIST, "to": _TEXT, "expr": _TEXT, "money": _YES, "from": _TEXT, "via": _TEXT, "sum": _TEXT}
STEP = {"id": _TEXT, "name": _TEXT, "to": _LIST, "who": _LIST, "approve": _YES, "needs": _LIST}
def shaped(d):
    """Is this a plan at all: the right parts, each of the right kind, and nothing else beside them? A plan from outside is asked this first."""
    of = lambda x, want, must: isinstance(x, dict) and all(k in x for k in must) and all(k in want and want[k](v) for k, v in x.items())
    each = lambda want, must: lambda l: isinstance(l, list) and len(l) <= 200 and all(of(x, want, must) for x in l)
    see = lambda x: isinstance(x, dict) and set(x) == set(ROLES) and all(_TEXT(v) for v in x.values())
    table = {"id": _TEXT, "name": _TEXT, "fields": each(FIELD, ("id", "name", "kind")), "steps": each(STEP, ("id", "name", "to", "who")), "see": see, "edit": _LIST}
    return isinstance(d, dict) and set(d) == {"tables"} and each(table, tuple(table))(d["tables"])


def problems(d):
    """Everything wrong with an app's plan, each with its place."""
    bad, T = [], d["tables"]; add = lambda t, f, why: bad.append({"table": t, "field": f, "why": why})
    doubles = lambda l: [x for i, x in enumerate(l) if l.index(x) != i]; name = lambda s: 1 <= len(s.strip()) <= L["name"]; low = lambda l: [x["name"].strip().lower() for x in l]
    if not T: add("", "", "empty")
    if len(T) > L["tables"]: add("", "", "limit")
    for x in doubles([t["id"] for t in T]) + doubles(low(T)): add(x, "", "double")
    for t in T:
        F, i = t["fields"], t["id"]
        if not id_ok(i) or not name(t["name"]): add(i, "", "name")
        if not any(not calc(f) for f in F): add(i, "", "empty")
        if len(F) > L["fields"] or len(t["steps"]) > L["steps"]: add(i, "", "limit")
        for x in doubles([f["id"] for f in F]) + doubles(low(F)): add(i, x, "double")
        if not t["edit"] or any(t["see"].get(r) not in ("all", "own", "none") for r in ROLES) or any(t["see"].get(r) == "none" for r in t["edit"]): add(i, "", "roles")
        for f in F:
            k, hid, say = f["kind"], f.get("hidden") or [], lambda why, f=f: add(i, f["id"], why)
            if not id_ok(f["id"]) or not name(f["name"]): say("name")
            if k not in REG["fields"]: say("field")
            if "owner" in hid: say("roles")
            if f.get("required") and any(r in t["edit"] for r in hid): say("roles")
            lo, hi = f.get("min"), f.get("max")
            if (f.get("places") or 0) not in (0, 1, 2, 3) or (lo is not None and hi is not None and lo > hi) or (calc(f) and (f.get("required") or f.get("unique"))): say("field")
            if k == "choice":
                c = [x.strip() for x in f.get("choices") or []]
                if not c or len(c) > L["choices"] or any(not x or len(x) > L["name"] for x in c) or doubles(c): say("choices")
            if k == "link" and not find(T, f.get("to")) and f.get("to") not in REG["links"]: say("link")
            if k == "rollup":
                o = find(T, f.get("from")); v = o and find(o["fields"], f.get("via")); s = o and find(o["fields"], f.get("sum"))
                if not v or v["kind"] != "link" or v.get("to") != i or (f.get("sum") and (not s or s["kind"] not in ("number", "money", "formula"))): say("link")
            if k == "formula":
                n = names(f.get("expr") or "")
                if n is None or any(not (g := find(F, x)) or g["kind"] not in ("number", "money", "formula", "rollup", "date") for x in n): say("formula")
                for x in n or []:                                          # a sum over something a role may not see would give it away
                    if any(r not in hid for r in (find(F, x) or {}).get("hidden") or []): say("roles")
            if k == "rollup" and f.get("sum"):
                s = find((find(T, f.get("from")) or {"fields": []})["fields"], f["sum"])
                if any(r not in hid for r in (s or {}).get("hidden") or []): say("roles")
        S = t["steps"]; ids = [s["id"] for s in S]
        wrong = lambda s: not id_ok(s["id"]) or not name(s["name"]) or any(x not in ids or x == s["id"] for x in s["to"]) or (s["to"] and not s["who"]) or any(not find(F, x) or calc(find(F, x)) for x in s.get("needs") or [])
        if doubles(ids) or any(wrong(s) for s in S): add(i, "", "steps")
        if S:
            seen, grew = {ids[0]}, True
            while grew: more = {x for s in S if s["id"] in seen for x in s["to"]} - seen; seen |= more; grew = bool(more)
            if any(x not in seen for x in ids): add(i, "", "steps")
    def deps(t, f):
        if f["kind"] == "formula": return [(t, g) for x in names(f["expr"]) for g in [find(t["fields"], x)] if g]
        return [(o, g) for o in T if f["kind"] == "rollup" and f.get("sum") and o["id"] == f["from"] for g in o["fields"] if g["id"] == f["sum"]]
    def walk(t, f, path): k = (t["id"], f["id"]); return k in path or any(walk(a, b, path + (k,)) for a, b in deps(t, f))
    if not bad:                                                            # sums may stand on each other, never in a circle
        for t in T:
            for f in t["fields"]:
                if calc(f) and walk(t, f, ()): add(t["id"], f["id"], "circle")
    return bad


def value_bad(f, v):
    """Does a value fit a field? The reason, or "" when it fits."""
    if v in EMPTY and not isinstance(v, bool): return "needed" if f.get("required") else ""
    k = f["kind"]
    if k == "text": return "" if isinstance(v, str) and len(v) <= L["text"] and "\n" not in v and "\r" not in v else "text"
    if k == "long": return "" if isinstance(v, str) and len(v) <= L["long"] else "text"
    if k in ("number", "money"): return "number" if not whole(v) else "low" if f.get("min") is not None and v < f["min"] else "high" if f.get("max") is not None and v > f["max"] else ""
    if k == "date": return "" if day_no(v) is not None else "date"
    if k == "yes_no": return "" if isinstance(v, bool) else "yes_no"
    if k == "choice": return "" if isinstance(v, str) and v in f["choices"] else "choice"
    return ("" if isinstance(v, str) else "link") if k in ("person", "link") else "worked_out"


class Studio:
    """One business's own apps. Records, apps and spaces are plain objects, the same as on a device."""
    def __init__(s, door=None, new_id=None, now=None):
        s.apps, s.rows, s.notes, s.clashes, s.spaces, s.people = [], [], [], [], [], []
        s.digits, s.seq = 0, 0; s.door = door or (lambda kind, who: []); s._new = new_id; s.now = now or (lambda: int(time.time()))
        s._links, s._mark = {}, None; s.on, s.may = (lambda e: None), (lambda role, service: True)
    def _id(s, p): s.seq += 1; return s._new(p) if s._new else f"{p}{s.seq}"
    def person(s, i): return find(s.people, i)
    def role(s, who): p = s.person(who); return p["role"] if p else None
    def app(s, i): return find(s.apps, i)
    def _builds(s, who): return s.role(who) in REG["builders"]
    @staticmethod
    def live(a): return find(a["versions"], "live", "state")
    @staticmethod
    def draft(a): return next((v for v in a["versions"] if v["state"] in ("draft", "sent")), None)

    # ---- making an app
    def make(s, who, name, icon="", d=None):
        n = name.strip()
        if not s._builds(who): return no("role")
        if len(s.apps) >= L["apps"]: return no("limit")
        if not 1 <= len(n) <= L["name"]: return no("name")
        if any(a["name"].lower() == n.lower() for a in s.apps): return no("double")
        a = {"id": s._id("a"), "name": n, "icon": icon, "versions": [{"n": 1, "state": "draft", "def": copy.deepcopy(d or {"tables": []}), "by": who, "approved": "", "tried": ""}]}; s.apps.append(a); return {"ok": True, "app": a}
    def edit(s, i, who, d):
        a = s.app(i)
        if not a: return no("unknown")
        if not s._builds(who): return no("role")
        v = s.draft(a)
        if v and v["state"] == "sent": return no("state")
        if not v: v = {"n": max(x["n"] for x in a["versions"]) + 1, "state": "draft"}; a["versions"].append(v)
        v.update({"def": copy.deepcopy(d), "by": who, "approved": "", "tried": ""}); return {"ok": True, "bad": problems(v["def"])}
    def _draft_for(s, i, who):
        a = s.app(i); v = a and s.draft(a); return a, v, (no("unknown") if not v else None if s._builds(who) else no("role"))
    @staticmethod
    def print_(d): return json.dumps(d, sort_keys=True, ensure_ascii=False)
    def try_out(s, i, who):
        a, v, why = s._draft_for(i, who)
        if why: return why
        if bad := problems(v["def"]): return no("field", bad)
        if left := s._fits(a, v["def"]): return no("fits", left)
        v["tried"] = s.print_(v["def"]); return {"ok": True, "rows": sum(r["app"] == i and not r["gone"] for r in s.rows)}
    def _fits(s, a, d):
        out = []
        for r in s.rows:
            if r["app"] != a["id"] or r["gone"]: continue
            t, why = find(d["tables"], r["table"]), f"row:{r['no']}"
            if not t: out.append({"table": r["table"], "field": "", "why": why}); continue
            out += [{"table": t["id"], "field": f["id"], "why": why} for f in t["fields"] if not calc(f) and f["id"] in r["v"] and value_bad({**f, "required": False}, r["v"][f["id"]])]
            if r["step"] and not find(t["steps"], r["step"]): out.append({"table": t["id"], "field": "", "why": why})
        return out
    def send(s, i, who):
        a, v, why = s._draft_for(i, who)
        if why: return why
        if v["state"] != "draft": return no("state")
        if v["tried"] != s.print_(v["def"]): return no("tried")
        v["state"] = "sent"; return {"ok": True}
    def back(s, i, who):
        a = s.app(i); v = a and s.draft(a)
        if not v or v["state"] != "sent": return no("state")
        if not s._builds(who): return no("role")
        v.update(state="draft", tried=""); return {"ok": True}
    def approve(s, i, who):
        a = s.app(i); v = a and s.draft(a)
        if not v or v["state"] != "sent": return no("state")
        if s.role(who) not in REG["approvers"]: return no("role")
        if v["by"] == who: return no("own")
        if bad := s._fits(a, v["def"]): return no("fits", bad)
        if was := s.live(a): was["state"] = "old"
        v.update(state="live", approved=who)
        for r in s.rows:
            if r["app"] == i and not r["step"]: t = find(v["def"]["tables"], r["table"]); r["step"] = t["steps"][0]["id"] if t and t["steps"] else ""
        return {"ok": True}

    # ---- using it
    def at(s, app, table): a = s.app(app); v = a and s.live(a); return find(v["def"]["tables"], table) if v else None
    def table_of(s, r): return s.at(r["app"], r["table"])
    def sees(s, t, r, who):
        role = s.role(who); see = t["see"].get(role)
        return bool(role) and (role == "owner" or see == "all" or (see == "own" and (r["by"] == who or any(f["kind"] == "person" and r["v"].get(f["id"]) == who for f in t["fields"]))))
    def edits(s, t, who): return s.role(who) in t["edit"]
    def shown_fields(s, t, who): role = s.role(who); return [f for f in t["fields"] if role and role not in (f.get("hidden") or [])]
    def _rows(s, app, table): return [r for r in s.rows if r["app"] == app and r["table"] == table and not r["gone"]]
    def _pointing(s, app, table, via):
        """Which records point to which through a link field, kept until the next change, so a total over many thousand records stays quick."""
        mark = (len(s.notes), len(s.rows), len(s.apps))
        if mark != s._mark: s._links, s._mark = {}, mark
        if (app, table, via) not in s._links:
            m = s._links[app, table, via] = {}
            for x in s._rows(app, table):
                if x["v"].get(via): m.setdefault(x["v"][via], []).append(x)
        return s._links[app, table, via]
    def value(s, r, f):
        """A field's value; a worked-out one is worked out now, exactly, and rounded once."""
        safe = lambda n: n if abs(n) <= FAR else None
        if f["kind"] == "rollup":
            l = s._pointing(r["app"], f["from"], f["via"]).get(r["id"], [])
            if not f.get("sum"): return len(l)
            t = s.at(r["app"], f["from"]); g = t and find(t["fields"], f["sum"])
            return safe(sum(v for x in l if whole(v := s.value(x, g)))) if g else None
        if f["kind"] != "formula": return r["v"].get(f["id"])
        t = s.table_of(r)
        def val(i): g = find(t["fields"], i); x = s.value(r, g); return Fraction(x, 10 ** (s.digits if s.is_money(r["app"], g) else s.places_of(r["app"], g))) if whole(x) else None
        v = run(tokens(f["expr"]), val, lambda i: day_no(s.value(r, find(t["fields"], i))))
        return None if isinstance(v, str) else safe(rounded(v * 10 ** (s.digits if f.get("money") else places(f))))
    def _summed(s, app, f): t = f.get("sum") and s.at(app, f["from"]); return find(t["fields"], f["sum"]) if t else None
    def places_of(s, app, f):
        if f["kind"] != "rollup": return places(f)
        g = s._summed(app, f); return places(g) if g else 0
    def is_money(s, app, f):
        if f["kind"] != "rollup": return f["kind"] == "money" or (f["kind"] == "formula" and bool(f.get("money")))
        g = s._summed(app, f); return bool(g) and s.is_money(app, g)
    def targets(s, app, f, who):
        if f["kind"] == "person": return [{"id": p["id"], "name": p["name"]} for p in s.people]
        t = s.at(app, f["to"])
        if not t: return list(s.door(f["to"], who)) if f["to"] in REG["links"] else []
        return [{"id": r["id"], "name": s.name_of(r, who)} for r in s._rows(app, t["id"]) if s.sees(t, r, who)]
    def name_of(s, r, who):
        t = s.table_of(r); f = t and find(s.shown_fields(t, who), "text", "kind"); return (f and r["v"].get(f["id"])) or str(r["no"])
    def _check(s, t, app, who, v, me, every):
        seen = {f["id"] for f in s.shown_fields(t, who)}; bad = [{"table": t["id"], "field": k, "why": "unknown"} for k in v if k not in seen]; add = lambda f, why: bad.append({"table": t["id"], "field": f["id"], "why": why})
        text = lambda x: ("true" if x else "false") if isinstance(x, bool) else "" if x is None else str(x)
        for f in t["fields"]:
            i = f["id"]
            if i not in v and (calc(f) or not every): continue
            x = v.get(i)
            if why := value_bad(f, x): add(f, why); continue
            if x is None or x == "": continue
            if f["kind"] in ("link", "person") and not (me and me["v"].get(i) == x) and not find(s.targets(app, f, who), x): add(f, "link")
            if f.get("unique") and any(r is not me and text(r["v"].get(i)).strip().lower() == text(x).strip().lower() for r in s._rows(app, t["id"])): add(f, "double")
        return bad
    def add(s, app, table, who, v):
        t = s.at(app, table)
        if not t: return no("live")
        if not s.edits(t, who): return no("role")
        if sum(r["app"] == app for r in s.rows) >= L["rows"]: return no("limit")
        if bad := s._check(t, app, who, v, None, True): return no("needs", bad)
        r = {"id": s._id("r"), "app": app, "table": table, "no": max([0, *(r["no"] for r in s.rows if r["app"] == app and r["table"] == table)]) + 1, "by": who, "at": s.now(), "step": t["steps"][0]["id"] if t["steps"] else "", "rev": 1, "gone": False, "v": dict(v), "revs": {k: 1 for k in v}}
        s.rows.append(r); s._said(r, who, "added"); return {"ok": True, "row": r}
    def add_many(s, app, table, who, rows):
        added, left = [], []
        for i, v in enumerate(rows):
            r = s.add(app, table, who, v) if i < L["many"] else no("limit")
            if r["ok"]: added.append(r["row"])
            else: left.append({"at": i, "bad": r.get("bad", []), "why": r["why"]})
        return {"added": added, "left": left}
    def _said(s, r, who, what, field="", was=None, now=None):
        s.notes.append({"row": r["id"], "at": s.now(), "who": who, "what": what, "field": field, "from": was, "to": now})
        if not field: s.on({"app": r["app"], "table": r["table"], "row": r["id"], "what": what, "step": r["step"]})
    def reach(s, i, who): r = find(s.rows, i); t = r and s.table_of(r); return (r, t) if t and s.sees(t, r, who) else (None, None)
    @staticmethod
    def _closed(t, r): x = find(t["steps"], r["step"]); return bool(x) and not x["to"]
    def _hand(s, i, who):
        """The record and its table when this person may change it now, or why not."""
        r, t = s.reach(i, who); return r, t, no("unknown") if not r else no("gone") if r["gone"] else no("role") if not s.edits(t, who) else no("locked") if s._closed(t, r) else None
    def change(s, i, who, v, rev):
        """A person's own later change follows their earlier one. Two people's changes to different fields both stay; to the same field both are kept, for a person to settle."""
        r, t, why = s._hand(i, who)
        if why: return why
        if bad := s._check(t, r["app"], who, v, r, False): return no("needs", bad)
        out, good = [], []; by = {n["field"]: n["who"] for n in s.notes if n["row"] == i and n["field"]}      # who touched each field last
        for k, y in v.items():
            if r["v"].get(k) == y and isinstance(r["v"].get(k), bool) == isinstance(y, bool): continue
            if r["revs"].get(k, 0) > rev and by.get(k) != who: s.seq += 1; c = {"id": s.seq, "row": i, "field": k, "mine": y, "theirs": r["v"].get(k), "by": who, "settled": ""}; s.clashes.append(c); out.append(c)
            else: good.append((k, y))
        if good:
            r["rev"] += 1
            for k, y in good: s._set(r, who, k, y)
            s._said(r, who, "changed")
        return {"ok": True, "clashes": out}
    def _set(s, r, who, k, y): s._said(r, who, "changed", k, r["v"].get(k), y); r["v"][k] = y; r["revs"][k] = r["rev"]
    def settle(s, i, who, take):
        c = next((x for x in s.clashes if x["id"] == i and not x["settled"]), None); r = c and find(s.rows, c["row"])
        if not r: return no("unknown")
        if not s._builds(who): return no("role")
        last = next((n for n in reversed(s.notes) if n["row"] == r["id"] and n["field"] == c["field"]), None)
        if who in (c["by"], last and last["who"]): return no("own")
        if take == "mine":
            t = s.table_of(r); f = t and find(t["fields"], c["field"])
            if not f or value_bad(f, c["mine"]): return no("changed")
            r["rev"] += 1; s._set(r, who, c["field"], c["mine"]); s._said(r, who, "changed")
        c["settled"] = who; return {"ok": True}
    def move(s, i, who, to):
        r, t = s.reach(i, who)
        if not r: return no("unknown")
        if r["gone"]: return no("gone")
        x = find(t["steps"], r["step"])
        if not x or to not in x["to"]: return no("step")
        if s.role(who) not in x["who"]: return no("role")
        if x.get("approve") and r["by"] == who: return no("own")
        empty = [f for f in t["fields"] if (f.get("required") or f["id"] in (x.get("needs") or [])) and not calc(f) and r["v"].get(f["id"]) in EMPTY and r["v"].get(f["id"]) is not False]
        if empty: return no("needs", [{"table": t["id"], "field": f["id"], "why": "needed"} for f in empty])
        r["step"] = to; r["rev"] += 1; s._said(r, who, "moved"); return {"ok": True}
    def remove(s, i, who):
        """To the bin, never away: it can come back, and nothing that others point to goes."""
        r, t, why = s._hand(i, who)
        if why: return why
        d = s.live(s.app(r["app"]))["def"]
        if any(f["kind"] == "link" and f["to"] == t["id"] and any(y["v"].get(f["id"]) == i for y in s._rows(r["app"], o["id"])) for o in d["tables"] for f in o["fields"]): return no("linked")
        r["gone"] = True; s._said(r, who, "removed"); return {"ok": True}
    def restore(s, i, who):
        r, t = s.reach(i, who)
        if not r or not r["gone"]: return no("unknown")
        if not s.edits(t, who): return no("role")
        if bad := s._check(t, r["app"], who, {f["id"]: r["v"][f["id"]] for f in t["fields"] if f.get("unique") and f["id"] in r["v"]}, r, False): return no("needs", bad)
        r["gone"] = False; s._said(r, who, "restored"); return {"ok": True}
    def list(s, app, table, who, q="", gone=False):
        """What this person may see of a table; a hidden field is not in the answer at all."""
        t = s.at(app, table)
        if not t: return []
        F, w = s.shown_fields(t, who), q.strip().lower()
        out = [{"row": r, "v": {f["id"]: s.value(r, f) for f in F}} for r in s.rows if r["app"] == app and r["table"] == table and r["gone"] == gone and s.sees(t, r, who)]
        return [x for x in out if not w or any(f["kind"] in ("text", "long", "choice") and w in (x["v"][f["id"]] or "").lower() for f in F)]
    def history(s, i, who):
        r, t = s.reach(i, who)
        if not r: return []
        f = {y["id"] for y in s.shown_fields(t, who)}; return [n for n in s.notes if n["row"] == i and (n["what"] != "changed" if n["field"] == "" else n["field"] in f)]
    def waiting(s, who):
        out, role = [], s.role(who)
        for r in s.rows:
            t = None if r["gone"] or not role else s.table_of(r); x = t and find(t["steps"], r["step"])
            if x and x["to"] and x.get("approve") and role in x["who"] and r["by"] != who and s.sees(t, r, who): out.append({"app": s.app(r["app"]), "row": r, "step": x})
        return out
    def opens(s, a, who): role, v = s.role(who), s.live(a); return bool(role and v) and any(role == "owner" or t["see"][role] != "none" for t in v["def"]["tables"])

    # ---- spaces
    def save_space(s, who, x):
        n = x["name"].strip(); i = x.get("id")
        if not s._builds(who): return no("role")
        if not 1 <= len(n) <= L["name"]: return no("name")
        if any(y["id"] != i and y["name"].lower() == n.lower() for y in s.spaces): return no("double")
        if len(x["note"]) > L["text"]: return no("limit")
        if not x["items"]: return no("empty")
        if len(x["items"]) > L["space_items"] or (not i and len(s.spaces) >= L["spaces"]): return no("limit")
        if len({(y["kind"], y["id"]) for y in x["items"]}) != len(x["items"]) or any(y["kind"] == "own" and not s.app(y["id"]) for y in x["items"]): return no("double")
        if not x["roles"] and not x["teams"] and not x["people"]: return no("roles")
        space = {**copy.deepcopy(x), "name": n, "id": i or s._id("s")}; was = next((k for k, y in enumerate(s.spaces) if y["id"] == space["id"]), None)
        if was is None: s.spaces.append(space)
        else: s.spaces[was] = space
        return {"ok": True, "space": space}
    def drop_space(s, who, i):
        if not s._builds(who): return no("role")
        if not find(s.spaces, i): return no("unknown")
        s.spaces = [x for x in s.spaces if x["id"] != i]; return {"ok": True}
    def my_spaces(s, who):
        p = s.person(who)
        if not p: return []
        mine = [x for x in s.spaces if who in x["people"] or p["role"] in x["roles"] or set(x["teams"]) & set(p["teams"])]
        out = [{**x, "items": [y for y in x["items"] if (bool(s.app(y["id"])) and s.opens(s.app(y["id"]), who) if y["kind"] == "own" else s.may(p["role"], y["id"]))]} for x in mine]
        return [x for x in out if x["items"]]


# ---- what one person's device holds
def held(x, who):
    """What this person's device is held against: when it changes, the device gets everything again. Role, teams and the live plans decide it."""
    p = x.person(who); return json.dumps([p["role"], p["teams"], [[a["id"], v["n"]] for a in x.apps if (v := x.live(a))]], separators=(",", ":"), ensure_ascii=False)
def feed(x, who, mark=""):
    """What changed since a mark, for one person: only the apps, tables, fields and records they may see, with worked-out values as the cloud has
    them. A mark that no longer fits brings everything."""
    p, builds = x.person(who), x._builds(who); fp = held(x, who); was, _, n = mark.rpartition("~"); full = was != fp or not n.isdigit() or int(n) > len(x.notes); start = 0 if full else int(n)
    def seen(v): return {**v, "tried": bool(v["tried"]), "def": v["def"] if builds else {"tables": [{**t, "fields": x.shown_fields(t, who)} for t in v["def"]["tables"] if t["see"][p["role"]] != "none"]}}
    apps = [{**a, "versions": [seen(v) for v in a["versions"] if builds or v["state"] == "live"]} for a in x.apps if builds or x.opens(a, who)]
    ids = {r["id"]: r for r in x.rows}; todo = list(ids) if full else list(dict.fromkeys(y["row"] for y in x.notes[start:])); hit = {}
    old = {}
    for y in x.notes[start:]:
        if y["field"] and isinstance(y["from"], str): old.setdefault(y["row"], []).append(y["from"])
    while todo:                                                            # a changed record also changes the totals of what it points to, now or before
        i = todo.pop()
        if i in hit or i not in ids: continue
        r = hit[i] = ids[i]; t = x.table_of(r); todo += [v for f in (t["fields"] if t else ()) if f["kind"] == "link" and (v := r["v"].get(f["id"]))] + old.get(i, [])
    rows, gone = [], []
    for r in x.rows:
        if r["id"] not in hit: continue
        t = x.table_of(r)
        if not t or not x.sees(t, r, who): gone.append(r["id"]); continue
        F = x.shown_fields(t, who); keep = {f["id"] for f in F if not calc(f)}
        rows.append({**r, "v": {k: v for k, v in r["v"].items() if k in keep}, "revs": {k: v for k, v in r["revs"].items() if k in keep}, "given": {f["id"]: x.value(r, f) for f in F if calc(f)}})
    here = {r["id"]: {f["id"] for f in x.shown_fields(x.table_of(r), who)} for r in rows}; notes = [y for y in x.notes[start:] if y["row"] in here and (not y["field"] or y["field"] in here[y["row"]])]
    return {"mark": f"{fp}~{len(x.notes)}", "full": full, "apps": apps, "rows": rows, "gone": gone, "notes": notes, "clashes": [c for c in x.clashes if not c["settled"]] if builds else [], "spaces": x.spaces if builds else x.my_spaces(who), "people": x.people, "digits": x.digits}


# ---- what an outside app may see and do: the same for a real business and a practice place
APP, SAYS = "app", REG["outside"]["says"]
def as_app(x):
    """The business's people with the app among them, as a member of staff."""
    if not x.person(APP): x.people.append({"id": APP, "name": "App", "role": REG["outside"]["role"], "teams": []})
    return x
def app_shown(x, a):
    """A live app's plan as an app sees it: only the tables and fields staff may see."""
    F = lambda f: {"id": f["id"], "name": f["name"], "kind": f["kind"], "required": bool(f.get("required")), "places": places(f), "choices": list(f.get("choices") or []), "to": f.get("to"), "worked_out": calc(f)}
    S = lambda t, y: {"id": y["id"], "name": y["name"], "to": list(y["to"]), "waits_for_person": bool(y.get("approve")) or REG["outside"]["role"] not in y["who"] and bool(y["to"])}
    v = x.live(a); return {"name": a["name"], "version": v["n"], "tables": [{"id": t["id"], "name": t["name"], "can_write": x.edits(t, APP), "fields": [F(f) for f in x.shown_fields(t, APP)], "steps": [S(t, y) for y in t["steps"]]} for t in v["def"]["tables"] if t["see"][REG["outside"]["role"]] != "none"]}
def row_shown(x, r): t = x.table_of(r); return {"id": r["id"], "app": r["app"], "table": r["table"], "number": r["no"], "step": r["step"] or None, "version": r["rev"], "fields": {f["id"]: x.value(r, f) for f in x.shown_fields(t, APP)}}
def app_writes(x, body, i=None):
    """Adds a record, or changes one as it stands now. Gives the record, or raises: KeyError when it is not there for an app, ValueError with the reason."""
    def why(r):
        if r.get("bad"): raise ValueError("; ".join(f"{b['field']} {SAYS[b['why']]}" for b in r["bad"][:20]))
        raise ValueError(SAYS[r["why"]])
    gone = KeyError(SAYS["missing"])
    if i is None:
        t = x.at(body["app"], body["table"])
        if not t or t["see"][REG["outside"]["role"]] == "none": raise gone
        r = x.add(body["app"], body["table"], APP, body["fields"]); return r["row"] if r["ok"] else why(r)
    r, t = x.reach(i, APP); step = body.get("step")
    if not r or r["gone"]: raise gone
    if body["version"] != r["rev"]: raise ValueError(SAYS["changed"])
    if (body.get("fields") is None) == (step is None): raise ValueError(SAYS["one"])
    if step is not None and (find(t["steps"], r["step"]) or {}).get("approve"): raise ValueError(SAYS["person"])
    did = x.move(i, APP, step) if step is not None else x.change(i, APP, body["fields"], r["rev"]); return r if did["ok"] else why(did)
