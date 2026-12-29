"""The records of services that live on a business's own devices, kept in the cloud for the business's other tools (build section 11): gates, cameras, vehicles,
vessels, aircraft, parcels, protected things, a school's figures, homes and campaigns. The rules are core/device_records.py; LynkAPI reads them through
services/api_routes.py with the business's yes for each permission; taking an app off ends its reading at once. A tool may ask for a gate pass, a shipment or a repair; only the service on the device makes it. Nothing here opens a gate, moves money or changes a record."""
import re
import secrets
import time

from core import device_records as DR
from services.improvements import Table


class DeviceRecords:
    def __init__(s, platform): s.p, s.rows, s.asks = platform, Table(platform.c.store.db, "dr_rows"), Table(platform.c.store.db, "dr_asks")

    def _may(s, role):
        if role not in DR.REG["roles"]: raise PermissionError("the owner or a manager decides what other tools may read")

    def take(s, m, role, device, scope, at, rows, whole=False):
        """Rows of one kind as they were at a time: the newest of each stays, whatever order they come in. whole: these are all of them, so a row that is not
        there any more leaves too."""
        s._may(role)
        if scope not in DR.SCOPES: raise ValueError("no such kind of record")
        if isinstance(at, bool) or not isinstance(at, int) or at < 0: raise ValueError("at")
        if len(rows) > DR.REG["most_at_once"]: raise ValueError("too many records at once")
        out = {"joined": 0, "again": 0, "refused": [], "left": 0}
        for i, x in enumerate(rows):
            if not DR.fits(scope, x): out["refused"].append(i); continue
            k = f"{m}|{scope}|{x['id']}"; was = s.rows.get(k)
            if was is not None and (was["at"], was["device"]) >= (at, device): out["again"] += 1; continue
            s.rows.put(k, {"at": at, "device": device, "row": x}); out["joined"] += 1
        if whole and not out["refused"]:
            here = {x["id"] for x in rows}
            for k, x in s.rows.items():
                if k.startswith(f"{m}|{scope}|") and x["row"]["id"] not in here and x["at"] < at: s.rows.pop(k); out["left"] += 1
        return out

    def all(s, m, scope): return [dict(x["row"]) for k, x in s.rows.items() if k.startswith(f"{m}|{scope}|")]

    # ---- what another tool asks for: the service on the business's own device makes it, or says why not
    def ask(s, m, scope, body, now=None):
        why = DR.ask_problem(scope, body)
        if why: raise ValueError(DR.REG["asks"]["says"][why])
        if sum(x["m"] == m and x["state"] == "asked" for _, x in s.asks.items()) >= DR.REG["asks"]["most_waiting"]: raise ValueError(DR.REG["asks"]["says"]["full"])
        i = f"ask-{secrets.token_hex(6)}"
        s.asks.put(i, {"m": m, "scope": scope, "body": body, "row": DR.asked_row(scope, i, body, "asked"), "state": "asked", "made": None, "at": int(time.time() if now is None else now)}); return i
    def waiting(s, m, role):
        s._may(role); return [{"id": i, "scope": x["scope"], "body": x["body"]} for i, x in s.asks.items() if x["m"] == m and x["state"] == "asked"]
    def answered(s, m, role, i, made=None, why=None):
        """The device's answer: the record it made, or the service's own reason. The first answer stands; the words of the request are erased."""
        s._may(role); x = s.asks.get(i)
        if not x or x["m"] != m: raise KeyError("there is no such request")
        if (made is None) == (why is None) or not re.fullmatch(r"[A-Za-z0-9._:-]{1,120}", made or why): raise ValueError("either what was made or why not")
        if x["state"] != "asked": return False
        state = "made" if made else "refused"; b = x["body"]; s.asks.put(i, {**x, "state": state, "made": made, "body": None, "row": DR.asked_row(x["scope"], i, b, state, why)}); return True
    def with_asks(s, m, rows, scope):
        """The records, each with the request it came from, and the requests that have no record yet."""
        mine = [x for _, x in s.asks.items() if x["m"] == m and x["scope"] == scope]; made = {x["made"]: x["row"]["id"] for x in mine if x["made"]}; here = {r["id"] for r in rows}
        return [{**r, "asked": made.get(r["id"]), "why": None} for r in rows] + [dict(x["row"]) for x in mine if x["made"] not in here]
    def tick(s, now=None):
        t = int(time.time() if now is None else now)
        for i, x in s.asks.items():
            if t - x["at"] > DR.REG["asks"]["keep_days"] * 86400: s.asks.pop(i)
