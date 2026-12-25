"""LynkLayout in the cloud (locked as SEAT, owner 25 December 2026; section 8; blueprint 64.12.12; catalog/layouts.v1.json): the few rules the cloud must know of a layout, the same as
ts/src/placeplan.ts keeps them (contract/vectors/layouts.v1.json, `python3 tools/layouts_vectors.py` after a change): what each place is called, how many there are, what is
wrong in a book somebody sent, and what everybody may see of it. The cloud never draws and never moves a part."""
import datetime
import json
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


def names(book, now=0):
    """The name that belongs to one place alone; where two sections both have an A1, their own name comes first."""
    l, many, used, out = places(book, now), {}, set(), {}
    parts, secs = {p["id"]: p for p in book["parts"]}, {s["id"]: s for s in book["sections"]}
    for x in l: many[x["label"]] = many.get(x["label"], 0) + 1
    for x in l:
        p = parts[x["part"]]; title = (secs.get(p.get("section"), {}).get("name") or p.get("name", "")) if p["kind"] == "rows" else p.get("name", "")
        w, i = x["label"] if many[x["label"]] == 1 else f"{title} {x['label']}".strip(), 2
        while w in used: w = f"{title} {i} {x['label']}".strip(); i += 1
        used.add(w); out[x["id"]] = w
    return out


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
