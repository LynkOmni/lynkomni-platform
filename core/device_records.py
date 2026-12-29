"""What a business's own devices may send for its other tools (build section 11, catalog/device-records.v1.json): the exact fields and types of
catalog/api-fields.v1.json. Pure functions; the store is services/device_records.py."""
import datetime as dt
import json
import os
import re

from core import api_fields as AF

REG = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "device-records.v1.json"), encoding="utf-8"))
SCOPES = frozenset(REG["scopes"])


def _whole(v): return isinstance(v, int) and not isinstance(v, bool) and abs(v) < 2 ** 53
def _text(v): return isinstance(v, str) and len(v) <= REG["most_text"]
def _day(v):
    try: return dt.date.fromisoformat(v).isoformat() == v
    except (TypeError, ValueError): return False
def _flat(v): return v is None or isinstance(v, bool) or _whole(v) or _text(v)
def _list(v): return isinstance(v, list) and len(v) <= 500 and all(_flat(x) or isinstance(x, dict) and all(_text(k) and _flat(y) for k, y in x.items()) for x in v)
KIND = {"text": _text, "whole": _whole, "money": _whole, "time": lambda v: _whole(v) and v >= 0, "yesno": lambda v: isinstance(v, bool), "day": _day, "list": _list}


def fits(scope, row):
    """A row with exactly this scope's fields, each of its type, and a plain id."""
    want = {k: t for k, t in AF.F["gives"][scope].items() if k not in REG["added"]} if scope in SCOPES else None      # what was asked, and why it was refused, the cloud adds itself
    return want is not None and isinstance(row, dict) and set(row) == set(want) and bool(re.fullmatch(r"[A-Za-z0-9._:-]{1,120}", str(row["id"]))) and all((row[k] is None and t.endswith("?")) or KIND[t.rstrip("?")](row[k]) for k, t in want.items())


def ask_problem(scope, b):
    """Why a request cannot wait for the business's devices, for real and practice alike, or None. The service itself checks the rest."""
    short = lambda v, most: 1 <= len(v.strip()) <= most
    if scope == "gate:passes.write": return None if short(b["label"], 60) and 0 <= b["starts"] < b["until"] and (b.get("entries") is None or 1 <= b["entries"] <= 1000) else "pass"
    if scope == "property:repairs.write": return None if short(b["what"], 1000) else "repair"
    if scope == "stock:transfers.write": return None if short(b["leaves_from"], 60) and short(b["goes_to"], 60) and b["leaves_from"] != b["goes_to"] and len(b["lines"]) <= 100 and all(short(l["item"], 60) and l["quantity_thousandths"] > 0 for l in b["lines"]) else "transfer"
    if scope == "crm:tasks.write": return None if short(b["deal"], 60) and short(b["owner"], 60) and short(b["text"], 300) else "task"
    w, legs = b["weights_g"], b["legs"]
    ok = short(b["ref"], 60) and 1 <= len(w) <= 500 and all(isinstance(x, int) and not isinstance(x, bool) and x > 0 for x in w) and 1 <= len(legs) <= 50 and (b.get("promised") is None or b["promised"] >= 0)
    return None if ok and all(l["arrive"] > l["leave"] >= 0 and l["cost_minor"] >= 0 and (i == 0 or l["leave"] >= legs[i - 1]["arrive"]) for i, l in enumerate(legs)) else "shipment"


def asked_row(scope, i, b, state, why=None):
    """A request as it shows among the records until the record itself is there."""
    more = {"asked": i, "why": why}
    if scope == "gate:passes.write": return {"id": i, "kind": b["kind"], "site": b["site"], "starts": b["starts"], "until": b["until"], "entries": b.get("entries"), "used": 0, "state": state, **more}
    if scope == "property:repairs.write": return {"id": i, "place": b["place"], "state": state, **more}
    if scope == "stock:transfers.write": return {"id": i, "leaves_from": b["leaves_from"], "goes_to": b["goes_to"], "day": None, "items": len(b["lines"]), "state": state, **more}
    if scope == "crm:tasks.write": return {"id": i, "deal": b["deal"], "due": b["due"], "state": state, **more}
    return {"id": i, "ref": b["ref"], "pieces": len(b["weights_g"]), "delivered": 0, "step": state, "arrive": None, "early": None, "late": None, "problems_open": [], **more}


def problems():
    from core import developers as D
    out = [f"{x}: no fields" for x in SCOPES if x not in AF.F["gives"]] + [f"{x}: no such permission" for x in SCOPES if x not in {f"{a['id']}:{y}" for a in D.APIS.values() for y in a["scopes"]}]
    out += [f"{x}: {k} says who, where or what somebody wrote" for x in SCOPES for k in AF.F["gives"].get(x, {}) if k in REG_NEVER]
    return out + [f"{x}: {k} is {t}" for x in SCOPES for k, t in AF.F["gives"].get(x, {}).items() if t.rstrip("?") not in KIND]
REG_NEVER = {"plate", "person", "driver", "tenant", "guardian", "learner", "lat", "lon", "latitude_udeg", "longitude_udeg", "address", "phone", "email", "note", "picture", "code", "pin"}
