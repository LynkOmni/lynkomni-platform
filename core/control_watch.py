"""What LynkOmni's Control Center watches (catalog/control.v1.json; build section 12): income, orders delivered, emails delivered and
each partner's answers, this week against the week before. Whole numbers only. ts/src/controlwatch.ts is the same; both are held to
contract/vectors/control-watch.v1.json (run `python3 tools/control_vectors.py` after a change)."""
import json, os

RULES = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "control.v1.json"), encoding="utf-8"))
W = RULES["watch"]


def bp(good, total):
    """A share in basis points, rounded down, so a figure is never made to look better than it is."""
    return good * 10_000 // total


def judge(row):
    """One figure: {"kind", "id", "now", "before"}. Income: now and before are {"cents", "businesses"}; a rate: {"good", "all"}.
    Answers state (fine, look or few), now and before (cents or basis points, before None when it cannot be compared) and drop."""
    r, n, b = W[row["kind"]], row["now"], row["before"]
    out = {"kind": row["kind"], "id": row["id"]}
    if row["kind"] == "revenue":
        if min(n["businesses"], b["businesses"]) < r["min_businesses"] or b["cents"] <= 0:
            return {**out, "state": "few", "now": None, "before": None, "drop": 0}      # neither week is shown: a small group could be told apart
        drop = max(0, bp(b["cents"] - n["cents"], b["cents"])) if n["cents"] < b["cents"] else 0
        return {**out, "state": "look" if drop >= r["drop_bp"] else "fine", "now": n["cents"], "before": b["cents"], "drop": drop}
    if n["all"] < r["min"]:
        return {**out, "state": "few", "now": None, "before": None, "drop": 0}
    now, before = bp(n["good"], n["all"]), bp(b["good"], b["all"]) if b["all"] >= r["min"] else None
    drop = max(0, before - now) if before is not None else 0
    return {**out, "state": "look" if now < r["low_bp"] or drop >= r["drop_bp"] else "fine", "now": now, "before": before, "drop": drop}


class Watch:
    """Tells a fall once, and that it is over once. Too few to judge changes nothing."""
    def __init__(self):
        self.open = set()

    def look(self, rows):
        told, over = [], []
        for x in (judge(r) for r in rows):
            key = f"{x['kind']}:{x['id']}"
            if x["state"] == "look" and key not in self.open:
                self.open.add(key); told.append(x)
            elif x["state"] == "fine" and key in self.open:
                self.open.discard(key); over.append(x)
        return {"told": told, "over": over}


def may(role, part):
    return role in RULES["parts"].get(part, [])
