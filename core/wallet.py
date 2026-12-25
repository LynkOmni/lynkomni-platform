"""A person's gift cards, scan and pay yourself and orders waiting for goods (catalog/wallet.v1.json; SERVICES UPDATE 67.2)."""
import hashlib, hmac, json, os

from core import checkout as C

R = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "wallet.v1.json"), encoding="utf-8"))


def show_code(secret, card, now):
    """The code a kept card shows at the till, new every minute."""
    w = R["show"]; return f"{int.from_bytes(hmac.new(secret.encode(), f'{card}:{int(now) // w['window_s']}'.encode(), hashlib.sha256).digest()[:8], 'big') % 10 ** w['digits']:0{w['digits']}d}"


def show_ok(secret, card, code, now):
    """This minute's code or the one before it (a slow till)."""
    return any(hmac.compare_digest(show_code(secret, card, now - k * R["show"]["window_s"]), str(code)) for k in (0, 1))


def staff_item(item):
    """Why an item waits for staff, or None."""
    return "no_price" if item.get("price") is None else "age" if item.get("age") else "weigh" if item.get("unit") not in (None, "each") else None


def trip(lines):
    """What a trip comes to: whole minor units, and what still waits for staff."""
    ok = [x for x in lines if x.get("cleared") or not x.get("staff")]
    return {"total": C.basket_total([{"price": x["price"], "qty": x["qty"]} for x in ok]) if ok else 0, "items": sum(-(-x["qty"] // 1000) for x in lines), "waits": [x["code"] for x in lines if x.get("staff") and not x.get("cleared")]}


def still_waiting(need, have): return max(0, need - have)
