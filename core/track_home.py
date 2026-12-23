"""The Track home (TRACKING UPDATE, blueprint 72.3; section 7 row 72.9): everything a person waits on, from every service and every
business, in one list: what needs them first, then what is in progress (late first), then what ended lately. The rules live only in
catalog/track-home.v1.json; the steps come only from the trackers of catalog/tracking.v1.json. The TypeScript port is
ts/src/trackhome.ts and contract/vectors/track-home.v1.json proves both agree (`python3 tools/track_home_vectors.py`).

An item is a plain dict: ref (the host's own word for it, never shown), kind, step, ended, late, eta and at (epoch seconds of the
newest step, or None), child_kinds (kinds followed inside it) and inside (True when it is followed inside another item)."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "track-home.v1.json"), encoding="utf-8") as f:
    HOME = json.load(f)
DAY = 86400
FAR = 1 << 52


def need(item):
    """The one button an item asks for ({act, page}), or None."""
    n = HOME["needs"].get(item["kind"], {}).get(item["step"] or "")
    if not n or n.get("unless_child") in (item.get("child_kinds") or []):
        return None
    return {"act": n["act"], "page": n["page"]}


def group(item, now):
    """needs_you, in_progress or earlier; None when it is no longer listed."""
    recent = item["at"] is not None and now - item["at"] <= HOME["earlier_days"] * DAY
    if need(item) and (not item["ended"] or recent):
        return "needs_you"
    if not item["ended"]:
        return "in_progress"
    return "earlier" if recent else None


def rank(item):
    """Late first, then the soonest promise, then the newest; the ref settles a tie, so every device shows one order."""
    return (0 if item["late"] else 1, item["eta"] if item["eta"] is not None else FAR, -(item["at"] or 0), item["ref"])


def home(items, now, kind=None):
    """{groups: {needs_you, in_progress, earlier: [{ref, need, late}]}, kinds: [every kind listed, for the filter]}."""
    listed = [(i, group(i, now)) for i in items if not i.get("inside")]
    listed = [(i, g) for i, g in listed if g]
    kinds = sorted({i["kind"] for i, _ in listed})
    pick = kind if kind in kinds else None
    out = {}
    for g in HOME["groups"]:
        rows = [i for i, x in listed if x == g and (pick is None or i["kind"] == pick)]
        rows.sort(key=(lambda i: (-(i["at"] or 0), i["ref"])) if g == "earlier" else rank)
        if g == "earlier":
            rows = rows[:HOME["earlier_max"]]
        out[g] = [{"ref": i["ref"], "need": need(i) if g == "needs_you" else None, "late": bool(i["late"])} for i in rows]
    return {"groups": out, "kinds": kinds if len(kinds) >= HOME["filter_from_kinds"] else [], "kind": pick}


def problems(tracking, account_paths):
    """What is wrong with the register against the tracking register and the address map (none allowed)."""
    out, kinds = [], {k["id"]: k for k in tracking["kinds"]}
    for k, steps in HOME["needs"].items():
        if k not in kinds:
            out.append(f"{k}: not a tracked kind")
            continue
        ids = {s["id"]: s for s in kinds[k]["steps"]}
        for s, n in steps.items():
            if s not in ids:
                out.append(f"{k}.{s}: not a step")
            elif not ids[s]["customer"]:
                out.append(f"{k}.{s}: the person never sees this step")
            if n["act"] not in HOME["acts"]:
                out.append(f"{k}.{s}: no words for {n['act']}")
            if n["page"] not in account_paths:
                out.append(f"{k}.{s}: {n['page']} is not a page of the account")
            if n.get("unless_child") and n["unless_child"] not in kinds:
                out.append(f"{k}.{s}: {n['unless_child']} is not a tracked kind")
    for k in tracking["kinds"]:
        if "person" in k["viewers"] or "customer" in k["viewers"]:
            for s in k.get("waits_on_customer") or []:
                if s not in HOME["needs"].get(k["id"], {}):
                    out.append(f"{k['id']}.{s} waits on the person but has no button")
    return out
