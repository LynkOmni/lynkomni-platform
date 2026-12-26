"""LynkRian's one-tap tasks on a business's own records (owner, 25 December 2026; improvement 12; catalog/rian-tasks.v1.json).

Each task turns records into the figures of a draft or a Confirm card. No model is asked and nothing is sent, ordered, paid or changed
here. Amounts are whole minor units; days are "2026-12-25". The Python reference; ts/src/riantasks.ts must agree on every case of
contract/vectors/rian-tasks.v1.json (python3 tools/rian_tasks_vectors.py)."""
import json, os
from datetime import date

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-tasks.v1.json"), encoding="utf-8") as _f:
    TASKS = json.load(_f)


def _day(s):
    """A real calendar day as a number, or None."""
    try:
        return date.fromisoformat(s).toordinal() if isinstance(s, str) and len(s) == 10 else None
    except ValueError:
        return None


def _whole(v):
    return isinstance(v, int) and not isinstance(v, bool) and v >= 0


def chase_late(invoices, today):
    """invoices: [{"id", "customer", "due", "left", "currency", "held": None | "dispute" | "plan"}]. One draft for each customer and currency."""
    now, rows, out = _day(today), {}, {k: 0 for k in TASKS["chase_late"]["left_out"]}
    for i in invoices:
        due = _day(i.get("due"))
        if due is None or not _whole(i.get("left")) or not i.get("customer") or not i.get("currency"):
            out["incomplete"] += 1
        elif i["left"] and due < now:
            if i.get("held") in out:
                out[i["held"]] += 1
                continue
            r = rows.setdefault((i["customer"], i["currency"]), {"customer": i["customer"], "currency": i["currency"], "total": 0, "days": 0, "invoices": []})
            r["total"] += i["left"]
            r["days"] = max(r["days"], now - due)
            r["invoices"].append({"id": i["id"], "due": i["due"], "days": now - due, "left": i["left"]})
    for r in rows.values():
        r["invoices"].sort(key=lambda x: (-x["days"], x["id"]))
    return {"drafts": sorted(rows.values(), key=lambda r: (-r["days"], r["customer"], r["currency"])), "left_out": out}


def tomorrow_stock(items, sales, today):
    """items: [{"id", "on_hand", "arriving": [{"day", "quantity"}]}]; sales: [{"item", "day", "quantity"}] (quantities in whole thousandths).
    What to order, and what is too new to say."""
    r, tomorrow = TASKS["tomorrow_stock"], _day(today) + 1
    days = [tomorrow - 7 * w for w in range(1, r["weeks"] + 1)]
    sold, first = {}, {}
    for s in sales:
        d = _day(s.get("day"))
        if d is not None and _whole(s.get("quantity")):
            sold[s["item"], d] = sold.get((s["item"], d), 0) + s["quantity"]
            first[s["item"]] = min(first.get(s["item"], d), d)
    order, new = [], []
    for i in items:
        known = [d for d in days if first.get(i["id"], tomorrow) <= d]
        if len(known) < r["weeks_min"]:
            new.append(i["id"])
            continue
        total = sum(sold.get((i["id"], d), 0) for d in known)
        need = -(-total // len(known))
        there = i["on_hand"] + sum(a["quantity"] for a in i.get("arriving", []) if _day(a["day"]) is not None and _day(a["day"]) <= tomorrow)
        if need > there:
            order.append({"item": i["id"], "need": need, "there": there, "order": need - max(0, there), "weeks": len(known)})
    return {"order": sorted(order, key=lambda x: (-x["order"], x["item"])), "too_new": new}


def week_summary(sales, costs, today):
    """sales and costs: [{"day", "amount", "currency"}], an amount below nothing where money went back. The last seven full days beside the seven before."""
    now, out, skipped = _day(today), {}, 0
    for kind, rows in (("sales", sales), ("costs", costs)):
        for s in rows:
            d = _day(s.get("day"))
            if d is None or not isinstance(s.get("amount"), int) or isinstance(s["amount"], bool) or not s.get("currency"):
                skipped += 1
                continue
            back = now - d
            if not 1 <= back <= 14:
                continue
            r = out.setdefault(s["currency"], {"currency": s["currency"], "sales": 0, "costs": 0, "before": 0, "costs_before": 0, "days": {}})
            if back <= 7:
                r[kind] += s["amount"]
                if kind == "sales":
                    r["days"][s["day"]] = r["days"].get(s["day"], 0) + s["amount"]
            else:
                r["before" if kind == "sales" else "costs_before"] += s["amount"]
    for r in out.values():
        days = r.pop("days")
        r["left"] = r["sales"] - r["costs"]
        r["change_bp"] = _half_away(10000 * (r["sales"] - r["before"]), r["before"]) if r["before"] > 0 else None
        r["best"] = max(sorted(days), key=lambda k: days[k]) if any(v > 0 for v in days.values()) else None
    return {"weeks": [out[k] for k in sorted(out)], "left_out": skipped}


def _half_away(n, d):
    """n / d to the nearest whole number, a half away from zero."""
    q = (2 * abs(n) + d) // (2 * d)
    return -q if n < 0 else q


def tomorrow_bookings(bookings, today):
    """bookings: [{"id", "day", "start", "end" (minutes of the day), "with", "state": "booked" | "confirmed" | "cancelled"}]; "clash" where the booking service knows it itself
    (several people may well share one class or one kind of room), otherwise two at once with the same one clash."""
    tomorrow = _day(today) + 1
    rows = sorted((b for b in bookings if _day(b.get("day")) == tomorrow and b["state"] != "cancelled"), key=lambda b: (b["start"], b["end"], b["id"]))
    clash = {x for n, a in enumerate(rows) for b in rows[n + 1:] if "clash" not in a and "clash" not in b and a["with"] and a["with"] == b["with"] and b["start"] < a["end"] and a["start"] < b["end"] for x in (a["id"], b["id"])} | {b["id"] for b in rows if b.get("clash")}
    return {"rows": [{"id": b["id"], "start": b["start"], "end": b["end"], "with": b["with"], "clash": b["id"] in clash, "to_confirm": b["state"] != "confirmed"} for b in rows], "clashes": len(clash)}


def rent_due(rents, today):
    """rents: [{"id", "tenant", "due", "left", "currency"}]."""
    now, rows, skipped = _day(today), [], 0
    for r in rents:
        due = _day(r.get("due"))
        if due is None or not _whole(r.get("left")) or not r.get("currency"):
            skipped += 1
        elif r["left"] and due <= now + TASKS["rent_due"]["ahead_days"]:
            rows.append({"id": r["id"], "tenant": r["tenant"], "due": r["due"], "days": now - due, "left": r["left"], "currency": r["currency"]})
    totals = {}
    for r in rows:
        totals[r["currency"]] = totals.get(r["currency"], 0) + r["left"]
    return {"rows": sorted(rows, key=lambda r: (-r["days"], r["tenant"], r["id"])), "totals": [{"currency": k, "left": totals[k]} for k in sorted(totals)], "left_out": skipped}


def price_change(old, new, cost):
    """Whole minor units of one currency; cost may be None (not known). A Confirm card, or why there is none."""
    if not _whole(new) or not new:
        return {"ok": False, "why": "not_a_price"}
    if new == old:
        return {"ok": False, "why": "same_price"}
    return {"ok": True, "why": None, "old": old, "new": new, "change": new - old, "change_bp": _half_away(10000 * (new - old), old) if old else None,
            "above_cost": None if cost is None else new - cost, "below_cost": cost is not None and new < cost}
