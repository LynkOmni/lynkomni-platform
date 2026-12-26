"""The leaders are compared again every quarter (CHAT improvement 75; catalog/leaders.v1.json). LynkChat's comparison with its field's leader
carries the day it was made; when it is older than a quarter, LynkOmni's own team is told which one, how old it is and which of its gaps are
still open. It only informs: a person compares, builds and writes the new day. Leaders' names stay inside LynkOmni, so this is for staff only."""
import datetime
import json
import os

QUARTER = 90
WATCHED = ("lynkchat",)
_HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def entries():
    with open(os.path.join(_HERE, "catalog", "leaders.v1.json"), encoding="utf-8") as f: return json.load(f)["entries"]


def due(today, rows=None, watched=WATCHED):
    """Comparisons older than a quarter on this day, the oldest first."""
    day, out = datetime.date.fromisoformat(today), []
    for e in entries() if rows is None else rows:
        if e["id"] not in watched: continue
        age = (day - datetime.date.fromisoformat(e["compared"])).days if e.get("compared") else None
        if age is None or age >= QUARTER: out.append({"id": e["id"], "compared": e.get("compared"), "days": age, "open": sorted(g["id"] for g in e["gaps"] if not g["built"]) if e.get("gaps") else []})
    return sorted(out, key=lambda x: (x["compared"] or "", x["id"]))


def register(flow, platform):
    def run(f, m, pl, now):
        rows = due(datetime.datetime.fromtimestamp(now, datetime.timezone.utc).date().isoformat())
        return {"due": rows, "why": "a quarter has passed since the last comparison"} if m == "lynkomni" and rows else None
    flow.handle("chat-leaders-check", run)
