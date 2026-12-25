"""Practice places (build section 11, LynkDev; catalog/developers.v1.json practice): a small made-up business of an app's own, with its
records, its clock and what an app would be told. Pure rules on one plain document, the same as ts/src/devplaces.ts (shared cases:
contract/vectors/practice.v1.json, tools/developers_vectors.py). Whole numbers only. A record here is never copied to a real business,
its number always starts with "sample-", and nothing that looks like a real card number is ever kept."""
from core import developers as D

P = D.REG["practice"]
DAY = 86400


def kind_of(scope):
    """invoicing:invoices.write is the kind invoicing.invoices; a permission that reads no records has none."""
    api, _, name = scope.partition(":"); base = name.rsplit(".", 1)[0]
    return None if "." not in name or base in P["not_records"] else f"{api}.{base}"


def asked(scope, method, path):
    """What a request to a practice place wants: read a list or one record, make one, or change one. The record's number is what follows the kind
    of record in the address, so a wrong number is said to be wrong and never becomes a list or a new record."""
    parts = [x for x in (path or "").split("?")[0].split("/") if x]; api, rec = scope.split(":")[0], scope.split(":")[1].rsplit(".", 1)[0]
    if parts[:1] == ["v1"]: parts = parts[1:]
    if parts[:2] == [api, rec]: parts = parts[1:]                                # /v1/stock/stock/(record) and /v1/stock/(record) both name one record
    id_ = parts[1] if len(parts) > 1 and parts[0] == rec else None
    if not D.is_write(scope): return ("one" if id_ else "list", id_) if method == "GET" else (None, None)
    return ("make", None) if method == "POST" and not id_ else ("change", id_) if method == "PATCH" and id_ else (None, None)
def new(name, t): return {"name": name, "ahead": 0, "n": 0, "records": []}
def time_of(place, t): return t + place["ahead"]
def find(place, id_): return next((r for r in place["records"] if r["id"] == id_), None)


def looks_like_card(text):
    """13 to 19 digits, with spaces or dashes between them at most, starting as cards do, that pass the check digit every real card number passes."""
    run = ""
    for ch in text + ".":
        if "0" <= ch <= "9": run += ch; continue
        if ch in " -" and run: continue
        if 13 <= len(run) <= 19 and run[0] in "23456" and sum(int(d) if i % 2 == 0 else (int(d) * 2 - 9 if int(d) > 4 else int(d) * 2) for i, d in enumerate(reversed(run))) % 10 == 0: return True
        run = ""
    return False


def fields_problem(fields):
    """Why these fields may not be kept, or None: few, short, whole numbers and made up; lists and the fields inside them count too."""
    if fields == {}: return "no_fields"
    if not isinstance(fields, dict) or len(fields) > P["fields"]: return "too_big"
    left = [P["values"]]
    def bad(v, deep):
        left[0] -= 1
        if left[0] < 0 or isinstance(v, float) or deep > P["deep"]: return "too_big"
        if isinstance(v, list): return next((w for x in v if (w := bad(x, deep + 1))), None)
        if isinstance(v, dict): return next((w for k, x in v.items() if (w := "too_big" if len(k) > 60 else "practice_only" if looks_like_card(k) else None if k == "barcode" and isinstance(x, str) and len(x) <= 13 else bad(x, deep + 1))), None)          # a product's own number has 13 digits at most here; no card in use does
        if isinstance(v, str) and len(v) > P["longest_text"] or isinstance(v, int) and not isinstance(v, bool) and abs(v) > 2**53 - 1: return "too_big"
        return "practice_only" if not isinstance(v, bool) and v is not None and looks_like_card(str(v)) else None
    return bad(fields, 0)
def words_in(v):
    """Every text in a record's fields, also inside its lists."""
    return [v] if isinstance(v, str) else [w for x in (v if isinstance(v, list) else v.values()) for w in words_in(x)] if isinstance(v, (list, dict)) else []


def make(place, kind, fields, by, t):
    bad = fields_problem(fields)
    if bad: return bad, None
    if len(place["records"]) >= P["records"]: return "too_big", None
    place["n"] += 1; at = time_of(place, t); kept = D.clean(fields)
    r = {"id": f"sample-{place['n']}", "kind": kind, "fields": kept, "at": at, "history": [{"at": at, "by": by, "did": "made", "fields": sorted(kept)}]}
    place["records"].append(r); return None, r


def change(place, id_, kind, fields, by, t):
    """Only the fields that really differ are written, and the history says which and by whom. An issued record never changes."""
    r = find(place, id_)
    if not r or r["kind"] != kind: return "not_found", None, []
    if P["kinds"].get(kind, {}).get("fixed"): return "never_changes", None, []
    bad = fields_problem(fields)
    if bad: return bad, None, []
    kept = D.clean(fields); names = sorted(k for k, v in kept.items() if k not in r["fields"] or type(r["fields"][k]) is not type(v) or r["fields"][k] != v)
    if len({**r["fields"], **kept}) > P["fields"]: return "too_big", None, []
    if names: r["fields"].update(kept); r["history"].append({"at": time_of(place, t), "by": by, "did": "changed", "fields": names})
    return None, r, names


def shown(r): return {"id": r["id"], **{"made_at": r["at"], "changed_at": r["history"][-1]["at"]}, **{k: v for k, v in r["fields"].items() if k not in ("id", "made_at", "changed_at")}}
def page(place, kind, after=None, look=shown, keep=None):
    """The records of a kind in the order they were made, a page at a time; `next` is where the following page starts."""
    rows = [r for r in place["records"] if r["kind"] == kind and (keep is None or keep(r))]
    if after is not None:
        i = next((i for i, r in enumerate(rows) if r["id"] == after), None)
        if i is None: return "not_found", None
        rows = rows[i + 1:]
    cut = rows[:P["page"]]; return None, {"records": [look(r) for r in cut], "next": cut[-1]["id"] if len(rows) > len(cut) else None}


def event_of(kind, did):
    k = P["kinds"].get(kind, {}); return k.get("new" if did == "made" else "change")


def forward(place, seconds):
    """The place's own clock goes forward, never back, so what happens over days is seen in a moment."""
    if type(seconds) is not int or not 1 <= seconds <= P["longest_step_days"] * DAY: return "time"
    place["ahead"] += seconds; return None


def fill(place, rows, by, t):
    """Adds many records at once from a list of [kind, fields]. All of them or none: every problem is named by its row."""
    bad = []
    for i, row in enumerate(rows):
        ok = isinstance(row, (list, tuple)) and len(row) == 2 and isinstance(row[0], str) and known_kind(row[0])
        why = fields_problem(row[1]) if ok else "unknown_scope"
        if why: bad.append({"row": i + 1, "why": why})
    if not bad and len(place["records"]) + len(rows) > P["records"]: bad = [{"row": P["records"] - len(place["records"]) + 1, "why": "too_big"}]
    if bad: return bad, 0
    for k, f in rows: make(place, k, f, by, t)
    return [], len(rows)
def known_kind(kind):
    api, _, base = kind.partition("."); return api in D.APIS and any(kind_of(f"{api}:{s}") == kind for s in D.APIS[api]["scopes"])


def with_currency(fields, currency):
    """An amount in a sample is in the money the caller names; with none named, the sample gives only the figure."""
    return {**fields, "currency": currency} if currency and any(k.endswith("_minor") for k in fields) else dict(fields)


def reset(place, sample, by, t, currency=None):
    """Empties the place, brings its clock back to today and fills it again with a sample when one is chosen. Numbers start again at 1."""
    if sample not in P["samples"]: return "sample"
    place.update(ahead=0, n=0, records=[], **({"currency": currency} if currency else {})); fill(place, [[k, with_currency(f, currency)] for k, f in P["samples"][sample]], by, t); return None


def related(place, id_):
    """Records this one names, and records that name it: found by their numbers, whatever the field is called."""
    r = find(place, id_)
    if not r: return []
    mine = set(words_in(r["fields"]))
    return [{"id": x["id"], "kind": x["kind"], "how": "names" if x["id"] in mine else "named_by"} for x in place["records"] if x["id"] != id_ and (x["id"] in mine or id_ in words_in(x["fields"]))]


def problems():
    out = []
    for k, x in P["kinds"].items():
        if not known_kind(k): out.append(f"{k}: no such kind")
        for e in (x.get("new"), x.get("change")):
            if e and (e not in D.EVENTS or D.EVENTS[e]["api"] != k.split(".")[0]): out.append(f"{k}: {e} is not an event of this product")
        if x.get("fixed") and x.get("change"): out.append(f"{k}: a record that never changes has no change event")
    for n, rows in P["samples"].items():
        place = new(n, 0); bad, _ = fill(place, rows, "sample", 0)
        out += [f"sample {n}, row {b['row']}: {b['why']}" for b in bad]
        ids = {r["id"] for r in place["records"]}
        out += [f"sample {n}: {v} is not in it" for r in place["records"] for v in r["fields"].values() if isinstance(v, str) and v.startswith("sample-") and v not in ids]
    return out
