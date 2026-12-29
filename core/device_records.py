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
    want = AF.F["gives"].get(scope) if scope in SCOPES else None
    return want is not None and isinstance(row, dict) and set(row) == set(want) and bool(re.fullmatch(r"[A-Za-z0-9._:-]{1,120}", str(row["id"]))) and all((row[k] is None and t.endswith("?")) or KIND[t.rstrip("?")](row[k]) for k, t in want.items())


def problems():
    from core import developers as D
    out = [f"{x}: no fields" for x in SCOPES if x not in AF.F["gives"]] + [f"{x}: no such permission" for x in SCOPES if x not in {f"{a['id']}:{y}" for a in D.APIS.values() for y in a["scopes"]}]
    out += [f"{x}: {k} says who, where or what somebody wrote" for x in SCOPES for k in AF.F["gives"].get(x, {}) if k in REG_NEVER]
    return out + [f"{x}: {k} is {t}" for x in SCOPES for k, t in AF.F["gives"].get(x, {}).items() if t.rstrip("?") not in KIND]
REG_NEVER = {"plate", "person", "driver", "tenant", "guardian", "learner", "lat", "lon", "latitude_udeg", "longitude_udeg", "address", "phone", "email", "note", "picture", "code", "pin"}
