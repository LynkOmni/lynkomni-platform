"""The records of services that live on a business's own devices, kept in the cloud for the business's other tools (build section 11): gates, cameras, vehicles,
vessels, aircraft, parcels, protected things, a school's figures, homes and campaigns. The rules are core/device_records.py; LynkAPI reads them through
services/api_routes.py with the business's yes for each permission; taking an app off ends its reading at once. Nothing here can open, move, pay or change anything."""
from core import device_records as DR
from services.improvements import Table


class DeviceRecords:
    def __init__(s, platform): s.p, s.rows = platform, Table(platform.c.store.db, "dr_rows")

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
