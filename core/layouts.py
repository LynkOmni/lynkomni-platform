"""LynkLayout in the cloud (locked as SEAT, owner 25 December 2026; section 8; blueprint 64.12.12; catalog/layouts.v1.json): the few rules the cloud must know of a layout, the same as
ts/src/placeplan.ts keeps them (contract/vectors/layouts.v1.json, `python3 tools/layouts_vectors.py` after a change): what each place is called, how many there are, what is
wrong in a book somebody sent, and what everybody may see of it. The cloud never draws and never moves a part."""
import datetime
import json
import re
import os

LAYOUTS = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "layouts.v1.json"), encoding="utf-8"))
KINDS = ("rows", "table", "area", "thing")
MARKS = ("wheelchair", "sofa", "closed", "gone", "kept", "companion", "poor", "women")
PRIVATE = {"guests": [], "at_table": {}, "answers": {}, "most": 0, "priv": False}


def letter(i):
    """The name of a row: 0 is A, 26 is AA."""
    return ("" if i < 26 else letter(i // 26 - 1)) + chr(65 + i % 26)


def _whole(n, a, b): return isinstance(n, int) and not isinstance(n, bool) and a <= n <= b


def problems(book):
    """Why a layout cannot be kept; an empty list when it can. The cloud never trusts what a device sent."""
    L, out = LAYOUTS["limits"], []
    if not isinstance(book, dict) or not all(isinstance(book.get(k), t) for k, t in (("parts", list), ("sections", list), ("name", str), ("kind", str))): return ["not_a_layout"]
    if book["kind"] not in LAYOUTS["kinds"]: out.append("kind")
    if not book["name"].strip() or len(book["name"]) > 60: out.append("name")
    if len(book["parts"]) > 2000 or len(book["sections"]) > 2000 or len(book.get("guests") or []) > 5000: out.append("too_large")
    secs = {s.get("id") for s in book["sections"] if isinstance(s, dict)}
    if any(not isinstance(s, dict) or not _whole(s.get("price"), 0, 2 ** 53 - 1) for s in book["sections"]): out.append("price")
    ids = set()
    for p in book["parts"]:
        if not isinstance(p, dict) or p.get("kind") not in KINDS or not isinstance(p.get("id"), str) or p["id"] in ids: out.append("part"); break
        ids.add(p["id"])
        if p["kind"] != "thing" and p.get("section") not in secs: out.append("section"); break
        if p["kind"] == "rows" and (not 1 <= len(p.get("seats") or []) <= L["rows"] or any(not _whole(n, 1, 200) for n in p["seats"])): out.append("rows"); break
        if p["kind"] == "table" and not _whole(p.get("chairs"), 1, L["chairs"]): out.append("chairs"); break
        if p["kind"] == "area" and not _whole(p.get("room"), 0, 1000000): out.append("room"); break
        if any(m not in MARKS for m in (p.get("marks") or {}).values()): out.append("mark"); break
        if not isinstance(p.get("called") or {}, dict) or any(not isinstance(w, str) or not 0 < len(w) <= 160 for w in (p.get("called") or {}).values()): out.append("name"); break
    return out


def _aside(book, now):
    until = (book.get("kept") or {}).get("until")
    return not until or now < datetime.datetime.strptime(until, "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc).timestamp()


def places(book, now=0):
    """Every place: its id, part, label, section and whether it can be sold now, in the order of ts/src/placeplan.ts places()."""
    out, aside = [], _aside(book, now)
    for p in book["parts"]:
        def put(k, label):
            own = (p.get("marks") or {}).get(k, "")
            if own != "gone": out.append({"id": f"{p['id']}:{k}", "part": p["id"], "label": label, "section": p.get("section", ""), "mark": ("closed" if aside else "") if own == "kept" else own})
        if p["kind"] == "rows":
            for r, n in enumerate(p["seats"]):
                row = letter(r + (p.get("from") or 0)) if p.get("by", "letter") == "letter" else str(r + 1 + (p.get("from") or 0))
                for no in range(1, n + 1): put(f"{r}-{no}", f"{row}{letter(no - 1)}" if p.get("by") == "vehicle" else f"{row}{'-' if p.get('by') == 'number' else ''}{no}")
        elif p["kind"] == "table":
            for i in range(1, p["chairs"] + 1): put(str(i), f"{p['name']}-{i}")
    return out


def _title(p, secs): return (secs.get(p.get("section"), {}).get("name") or p.get("name", "")) if p["kind"] == "rows" else p.get("name", "")


def names(book, now=0):
    """The name that belongs to one place alone. Where two sections both have an A1, their own name comes first, in the whole row; and a name that
    somebody was given before the layout changed (keep_names) stays."""
    l, many, used, out = places(book, now), {}, set(), {}
    parts, secs = {p["id"]: p for p in book["parts"]}, {s["id"]: s for s in book["sections"]}; row = lambda x: (x["part"], x["id"].split(":")[1].split("-")[0] if parts[x["part"]]["kind"] == "rows" else x["id"])
    for x in l: many[x["label"]] = many.get(x["label"], 0) + 1
    long = {row(x) for x in l if many[x["label"]] > 1}
    for x in l:
        w = (parts[x["part"]].get("called") or {}).get(x["id"].split(":")[1])
        if w and w not in used: used.add(w); out[x["id"]] = w
    for x in l:
        if x["id"] in out: continue
        title = _title(parts[x["part"]], secs); w, i = f"{title} {x['label']}".strip() if row(x) in long else x["label"], 2
        while w in used: w = f"{title} {i} {x['label']}".strip(); i += 1
        used.add(w); out[x["id"]] = w
    return {x["id"]: out[x["id"]] for x in l}


def keep_names(was, book):
    """The next version of a layout: every place that stays keeps its name, also when a section beside it came or went, so that nobody's ticket names another place."""
    book = json.loads(json.dumps(book))
    for p in book["parts"]: p.pop("called", None)
    if not was: return book
    old, had, os, ns = names(was), {p["id"]: p for p in was["parts"]}, {s["id"]: s for s in was["sections"]}, {s["id"]: s for s in book["sections"]}
    lab, key, used = {x["id"]: x["label"] for x in places(was)}, lambda p, secs: (p["kind"], _title(p, secs)), set(); by, now, new, pair = {}, names(book), {}, {}
    for p in was["parts"]: by.setdefault(key(p, os), []).append(p["id"])
    for x in places(book): new.setdefault(x["part"], []).append(x)
    for p in book["parts"]:
        if p["id"] in had and key(had[p["id"]], os) == key(p, ns): pair[p["id"]] = p["id"]; used.add(p["id"])
    for p in book["parts"]:
        l = [i for i in by.get(key(p, ns), []) if i not in used]
        if p["id"] not in pair and len(l) == 1: pair[p["id"]] = l[0]; used.add(l[0])
    for p in book["parts"]:
        c = {}
        for x in new.get(p["id"], []) if p["id"] in pair else []:
            k = x["id"].split(":")[1]; o = f"{pair[p['id']]}:{k}"
            if lab.get(o) == x["label"] and old[o] != now[x["id"]]: c[k] = old[o]
        if c: p["called"] = c
    return book


def capacity(book, now=0):
    """How many people it holds: the places that can be sold and the open areas."""
    return sum(1 for x in places(book, now) if x["mark"] != "closed") + sum(p["room"] for p in book["parts"] if p["kind"] == "area")


def gone(book, sold, now=0):
    """The names of sold places that would not be there any more, or could not be used."""
    ids = {w: i for i, w in names(book, now).items()}; marks = {x["id"]: x["mark"] for x in places(book, now)}
    return [s for s in sold if s not in ids or marks[ids[s]] == "closed"]


def offers(book, section, n, taken=(), now=0):
    """Free places together for a phone with no screen for a layout: each offer is n places side by side in one row or at one table, first rows first,
    and no place is in two offers. Places kept for a wheelchair, a companion or women are never given out unasked."""
    called, taken, rows, out = names(book, now), set(taken), {}, []
    for x in places(book, now):
        part, k = x["id"].split(":"); row, no = k.split("-") if "-" in k else ("", k)
        if x["section"] == section and not x["mark"] and called[x["id"]] not in taken: rows.setdefault((part, row), []).append((int(no), called[x["id"]]))
    for l in rows.values():
        run = []
        for no, name in l:
            run = [*run, (no, name)] if run and run[-1][0] == no - 1 else [(no, name)]
            if len(run) == n: out.append([w for _, w in run]); run = []
    return out


def public(book):
    """What everybody may see: no guest, no table of a guest, no answer and no note of its maker."""
    b = {**json.loads(json.dumps(book)), **json.loads(json.dumps(PRIVATE))}; b.pop("kept", None); return b


# ---- two people, or one person without internet, changed the same layout (ts/src/planmerge.ts is the port; catalog/shared.v1.json offline_clash "layout")
WHOLE = ("name", "kind", "answers", "priv", "most", "floors", "kept", "feet")


def _number(i): return int(re.search(r"\d*$", i)[0] or 0)


def _apart(base, mine, theirs):
    """Both added something under the same id: mine gets the next free number, everywhere it is named."""
    m, to, lists = json.loads(json.dumps(mine)), {}, ("parts", "sections", "guests")
    n = max([0, *(_number(x["id"]) for b in (base, mine, theirs) for k in lists for x in b.get(k) or [])])
    for k in lists:
        b, t = {x["id"] for x in base.get(k) or []}, {x["id"]: x for x in theirs.get(k) or []}
        for x in m.get(k) or []:
            if x["id"] not in b and x["id"] in t and t[x["id"]] != x: n += 1; to[x["id"]] = re.sub(r"\d+$", "", x["id"]) + str(n)
    def w(i): return to.get(i, i)
    if to:
        for x in m["parts"]: x["id"], x["section"] = w(x["id"]), w(x["section"])
        for x in m["sections"]: x["id"] = w(x["id"])
        for x in m.get("guests") or []:
            x["id"] = w(x["id"])
            for k in ("near", "apart"):
                if k in x: x[k] = [w(i) for i in x[k]]
        m["at_table"] = {w(a): w(b) for a, b in (m.get("at_table") or {}).items()}
    return m


def merge(base, mine, theirs, keep=None):
    """One layout from two changes of the same version. What one side changed stays, both new parts stay, and what both changed is a clash for a
    person ({what, id, gone}); keep holds what a person decided: {"part:p2": "mine"}. Until then theirs shows, and the layout is not confirmed."""
    mine, out, clashes = _apart(base, mine, theirs), json.loads(json.dumps(theirs)), []
    def one(what, i, b, m, t):
        if m == t or m == b: return t
        if t == b: return m
        said = (keep or {}).get(f"{what}:{i}")
        if said: return m if said == "mine" else t
        clashes.append({"what": what, "id": i, "gone": "mine" if m is None else "theirs" if t is None else ""}); return m if t is None else t
    def each(what, k):
        B, M, T = ({x["id"]: x for x in b.get(k) or []} for b in (base, mine, theirs))
        return [json.loads(json.dumps(v)) for i in dict.fromkeys([*T, *M]) if (v := one(what, i, B.get(i), M.get(i), T.get(i))) is not None]
    out["parts"], out["sections"], out["guests"] = each("part", "parts"), each("section", "sections"), each("guest", "guests")
    here = {x["id"] for x in out["sections"]}
    for p in out["parts"]:
        if p["kind"] != "thing" and p["section"] not in here:
            s = next((x for x in [*mine["sections"], *theirs["sections"], *base["sections"]] if x["id"] == p["section"]), None)
            if s: out["sections"].append(dict(s)); here.add(s["id"])
    ids, who, seats = {p["id"] for p in out["parts"]}, {g["id"] for g in out["guests"]}, {}
    B, M, T = (b.get("at_table") or {} for b in (base, mine, theirs))
    for g in dict.fromkeys([*T, *M]):
        v = one("seat", g, B.get(g), M.get(g), T.get(g))
        if v is not None and v in ids and g in who: seats[g] = v
    out["at_table"] = seats
    for k in WHOLE:
        v = one(k, "", base.get(k), mine.get(k), theirs.get(k))
        if v is None: out.pop(k, None)
        else: out[k] = json.loads(json.dumps(v))
    out["ok"] = bool(mine.get("ok") and theirs.get("ok") and not clashes)
    return {"book": out, "clashes": clashes}
