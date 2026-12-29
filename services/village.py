"""A family of a village checks its own share on a basic phone (section 8; task HOM-28; core/channels.py share menu). The desk keeps the families, their work and the prices (services/desk_records.py);
this only works out the month and answers the number that calls: its own part, and of the others only the sum, so that the part can be checked and nobody's figures are told to another family.
"This is not right" goes to the desk as a question once a month for each family; nothing is changed by it, and it is never an accusation."""
import datetime
import re

from core import bookings as B
from core import village as V


def digits(x): return re.sub(r"[^\d+]", "", str(x or ""))


class Village:
    def __init__(s, platform): s.p = platform
    def _all(s, m, c): return s.p.desk_records.all(m, "homes", c)
    def _zone(s, m): return next((p["zone"] for p in s.p.bookings.engine(m).s["places"].values()), "UTC")
    def _family(s, m, number): n = digits(number); return next((i for i, f in sorted(s._all(m, "families").items()) if len(n) > 7 and digits(f["phone"]) == n), None)

    def months(s, m, now):
        """This month and the one before, by the village's own calendar."""
        d = datetime.date.fromisoformat(B.date_of(now, s._zone(m))).replace(day=1); return [d.isoformat()[:7], (d - datetime.timedelta(days=1)).isoformat()[:7]]

    def look(s, m, number, now):
        """What the menu reads out: None when this number is no family of this village."""
        i = s._family(m, number)
        if i is None: return None
        f, works, price, out = s._all(m, "families"), list(s._all(m, "works").values()), s._all(m, "fund").get("village"), []
        for x in s.months(m, now): r = V.month(f, works, price, x); out.append({"month": x, "income": r["income"], "fund": r["fund"], **{k: v for k, v in next(y for y in r["families"] if y["family"] == i).items() if k != "family"}})
        return {"name": f[i]["name"], "months": out}

    def doubt(s, m, number, month, now):
        i = s._family(m, number)
        if i is None or month not in s.months(m, now): return B.no("none")
        k = f"{i}\x1f{month}"
        if not s._all(m, "doubts").get(k): s.p.desk_records._put(m, "homes", "doubts", k, {"family": i, "month": month, "t": now, "state": "asked", "by": None})
        return {"ok": True}
