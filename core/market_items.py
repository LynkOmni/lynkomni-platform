"""The shop's own items on LynkMarket (catalog/market.v1.json items). The same rules as ts/src/marketitems.ts;
contract/vectors/market.v1.json (items) proves both agree."""
from core import market as M

R = M.MARKET["items"]


def item_problems(x):
    """Everything to put right at once, [] when the item may go on sale: name, name_long, category, price, stock, unit, ways, code, text_long.
    x: {name, category, price, text?, on_hand_milli?, unit?, ways?, code?}."""
    out, name = [], str(x.get("name") or "").strip()
    if not name: out.append("name")
    elif len(name) > R["longest_name"]: out.append("name_long")
    if x.get("category") not in M.open_categories(): out.append("category")
    if not M.whole(x.get("price")) or not x["price"]: out.append("price")
    if x.get("on_hand_milli") is not None and not M.whole(x["on_hand_milli"]): out.append("stock")
    u = x.get("unit")
    if u is not None and (u.get("per") not in M.MARKET["compare"]["units"] or not M.whole(u.get("qty_milli")) or not u["qty_milli"]): out.append("unit")
    if "category" not in out and not M.ways_of({"category": x["category"], "ways": x.get("ways"), "open": True}): out.append("ways")
    if x.get("code") and not M.product_code(x["code"]): out.append("code")
    if len(str(x.get("text") or "").strip()) > R["longest_text"]: out.append("text_long")
    return out


def rows_problems(rows):
    """One reason list for each row; the second row with the same name in one category is a double."""
    seen, out = set(), []
    for x in rows:
        p, key = item_problems(x), (" ".join(M.words(str(x.get("name") or ""))), x.get("category"))
        if not p and key in seen: p = ["double"]
        if not p: seen.add(key)
        out.append(p)
    return out


def change_problem(c):
    """Why a change to many cannot be made, or None: what, by. c: {what, by?}: percent and amount up or down, stock in thousandths or None."""
    if c.get("what") not in R["changes"]: return "what"
    by, whole = c.get("by"), lambda n: isinstance(n, int) and not isinstance(n, bool)
    if c["what"] == "percent": return None if whole(by) and by and abs(by) <= R["percent_most"] else "by"
    if c["what"] == "amount": return None if whole(by) and by else "by"
    return ("by" if by is not None and not M.whole(by) else None) if c["what"] == "stock" else None


def changed(x, c):
    """What the item would be: {price} or {on_hand_milli} or {live}; None when nothing changes or the price would fall below one."""
    if c["what"] in ("percent", "amount"):
        n = x["price"] + (c["by"] if c["what"] == "amount" else (1 if c["by"] > 0 else -1) * M.half_up(x["price"] * abs(c["by"]), 100))
        return {"price": n} if n >= 1 and n != x["price"] else None
    if c["what"] == "stock": return {"on_hand_milli": c["by"]} if c["by"] != x.get("on_hand_milli") else None
    live = c["what"] == "on"; return {"live": live} if live != x["live"] else None
