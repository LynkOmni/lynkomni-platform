"""Charging for drivers of other networks, in the open standard OCPI 2.2.1 (STATION UPDATE, blueprint 88.5): what a station tells a roaming
hub or a driver's own network, and what it reads back. The figures are the finished bill's own whole minor units and the legal meter's own
watt-hours, written as exact decimals and never worked out again; time in hours is the one figure the standard cannot always hold exactly
and is rounded to four places. The driver is only ever the token their own network gave them, never a name.

Only that network says whether its driver may charge. No answer is no: the driver is offered the station's own ways to pay."""
import base64
import datetime
import json
import re

OK = 1000
_MARK = "\ue000"                                                          # wraps an exact number until it is written; no text may hold it
ALLOWED = ("ALLOWED", "BLOCKED", "EXPIRED", "NO_CREDIT", "NOT_ALLOWED")
TOKENS = ("AD_HOC_USER", "APP_USER", "OTHER", "RFID")


def exact(whole, places):
    """A whole number as a decimal number with so many places: 1062, 2 is written 10.62."""
    if type(whole) is not int or whole < 0:
        raise ValueError("whole numbers only")
    q, r = divmod(whole, 10 ** places)
    return f"{_MARK}{q}.{r:0{places}d}{_MARK}" if places and r else f"{_MARK}{q}{_MARK}"


def write(obj):
    """The object as JSON, its exact numbers as plain decimals and never through a float."""
    def clean(x):
        if isinstance(x, float):
            raise ValueError("no floats")
        if isinstance(x, str) and _MARK in x and not re.fullmatch(f"{_MARK}\\d+(\\.\\d+)?{_MARK}", x):
            raise ValueError("a text with our own mark in it")
        return {k: clean(v) for k, v in x.items()} if isinstance(x, dict) else [clean(v) for v in x] if isinstance(x, list) else x
    return re.sub(f'"{_MARK}(\\d+(?:\\.\\d+)?){_MARK}"', r"\1", json.dumps(clean(obj), ensure_ascii=False, separators=(",", ":")))


def said(t):
    return datetime.datetime.fromtimestamp(t, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def headers(token, request_id, correlation_id, frm, to=None):
    """frm and to: (country, party) of the station and of the driver's network; through a hub `to` may be left out."""
    h = {"Authorization": "Token " + base64.b64encode(token.encode()).decode(), "X-Request-ID": request_id, "X-Correlation-ID": correlation_id, "OCPI-from-country-code": frm[0], "OCPI-from-party-id": frm[1]}
    return {**h, **({"OCPI-to-country-code": to[0], "OCPI-to-party-id": to[1]} if to else {})}


def answer(status, body):
    """(True, data) only for the standard's own yes; anything else is (False, its code or None)."""
    try:
        a = json.loads(body, parse_float=str)
    except (ValueError, TypeError, RecursionError):
        return False, None
    code = a.get("status_code") if isinstance(a, dict) else None
    return (True, a.get("data")) if status in (200, 201) and code == OK else (False, code)


def may_charge(status, body, location, evse):
    """{"ok", "why", "ref", "token"}: whether the driver's own network says yes, for this very charge point."""
    good, d = answer(status, body)
    if not good or not isinstance(d, dict) or d.get("allowed") not in ALLOWED:
        return {"ok": False, "why": "no_answer", "ref": None, "token": None}
    where = d.get("location") or {}
    if d["allowed"] == "ALLOWED" and where and (where.get("location_id") != location or where.get("evse_uids") and evse not in where["evse_uids"]):
        return {"ok": False, "why": "not_here", "ref": None, "token": None}
    return {"ok": d["allowed"] == "ALLOWED", "why": d["allowed"].lower(), "ref": d.get("authorization_reference"), "token": d.get("token") if d["allowed"] == "ALLOWED" else None}


def missing(o):
    """What a finished record still lacks, by name."""
    out = [k for k in ("id", "party", "currency", "token", "place", "bill", "start", "end") if not o.get(k)]
    out += [f"token_{k}" for k in ("country_code", "party_id", "uid", "type", "contract_id") if not (o.get("token") or {}).get(k)]
    out += [f"place_{k}" for k in ("id", "address", "city", "country", "coordinates", "evse_uid", "evse_id", "connector_id", "connector_standard", "connector_format", "connector_power_type") if not (o.get("place") or {}).get(k)]
    return out


def record(o, places):
    """The charge detail record of a finished charge. o: {"id", "party": (country, party), "session", "currency", "tax_bp", "token", "how", "ref",
    "place", "start", "end", "charged_until", "bill"}; bill is what core/station.py charge_bill gave, with tax inside its amounts;
    places: how many decimals the currency has. The network gets the same id every time, so a record sent again is the same record."""
    lacks = missing(o)
    if lacks:
        raise ValueError("missing " + lacks[0])
    b, bp = o["bill"], o["tax_bp"]
    if b["total"] != sum(x["amount"] for x in b["lines"]) + b["start"] + b["time"] + b["idle"] or o["token"]["type"] not in TOKENS or not o["start"] <= o["charged_until"] <= o["end"]:
        raise ValueError("the bill does not add up")
    net = lambda n: (2 * n * 10_000 + 10_000 + bp) // (2 * (10_000 + bp))
    price = lambda n: {"excl_vat": exact(net(n), places), "incl_vat": exact(n, places)}
    hours = lambda s: exact((2 * s * 10_000 + 3600) // 7200, 4)
    wh, energy = sum(x["wh"] for x in b["lines"]), sum(x["amount"] for x in b["lines"])
    parked = o["end"] - o["charged_until"]
    periods = [{"start_date_time": said(o["start"]), "dimensions": [{"type": "ENERGY", "volume": exact(wh, 3)}, {"type": "TIME", "volume": hours(o["charged_until"] - o["start"])}]}]
    if parked:
        periods.append({"start_date_time": said(o["charged_until"]), "dimensions": [{"type": "PARKING_TIME", "volume": hours(parked)}]})
    p = o["place"]
    return {"country_code": o["party"][0], "party_id": o["party"][1], "id": o["id"], "start_date_time": said(o["start"]), "end_date_time": said(o["end"]), **({"session_id": o["session"]} if o.get("session") else {}),
            "cdr_token": {k: o["token"][k] for k in ("country_code", "party_id", "uid", "type", "contract_id")}, "auth_method": o.get("how", "AUTH_REQUEST"), **({"authorization_reference": o["ref"]} if o.get("ref") else {}),
            "cdr_location": {k: p[k] for k in ("id", "name", "address", "city", "postal_code", "country", "coordinates", "evse_uid", "evse_id", "connector_id", "connector_standard", "connector_format", "connector_power_type") if p.get(k)},
            "currency": o["currency"], "charging_periods": periods, "total_cost": price(b["total"]), **({"total_fixed_cost": price(b["start"])} if b["start"] else {}), "total_energy": exact(wh, 3), "total_energy_cost": price(energy),
            "total_time": hours(o["end"] - o["start"]), **({"total_time_cost": price(b["time"])} if b["time"] else {}), **({"total_parking_time": hours(parked), "total_parking_cost": price(b["idle"])} if parked else {}), "last_updated": said(o["end"])}
