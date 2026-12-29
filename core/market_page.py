"""An item's own page on LynkMarket (catalog/market.v1.json page): its details in the reader's language, a longer page in parts, words
LynkAssist drafts only from what the shop filled in, and two versions of a name or a first picture compared by totals only. The same
rules as ts/src/marketpage.ts; contract/vectors/market.v1.json (page) proves both agree."""
from core import market as M

R = M.MARKET["page"]


def asked(category):
    """The details buyers of this kind of item look for first."""
    c = M.MARKET["categories"].get(category); return R["ask"][c["group"]] if c else []


def missing(category, details): return [k for k in asked(category) if not str(details.get(k) or "").strip()]


def _bad(text, longest):
    t = str(text or "").strip()
    if len(t) > longest: return "long"
    return "contact" if t and M.review_problem(1, t[:M.MARKET["reviews"]["longest_text"]]) == "contact_details" else None


def page_problems(details, parts, pictures):
    """[[where, why]]: where is a detail's name or part:n; why: kind, long, contact, empty, picture, many. pictures: the item's own."""
    out = [[k, "kind"] for k in details if k not in R["details"]] + [[k, b] for k in R["details"] for b in [_bad(details.get(k), R["longest_detail"])] if b]
    for n, p in enumerate(parts):
        b = _bad(p.get("head"), R["longest_head"]) or _bad(p.get("text"), R["longest_part"])
        if b: out.append([f"part:{n}", b])
        elif not str(p.get("head") or "").strip() or not (str(p.get("text") or "").strip() or p.get("picture")): out.append([f"part:{n}", "empty"])
        elif p.get("picture") and p["picture"] not in pictures: out.append([f"part:{n}", "picture"])
    return out + ([["parts", "many"]] if len(parts) > R["most_parts"] else [])


def draft(name, details, labels):
    """Words for an item made only from what the shop filled in: its name and one line for each detail. {text, used, lacks a line for nothing said}."""
    used = [k for k in R["details"] if str(details.get(k) or "").strip()]
    if not used or not str(name or "").strip(): return {"text": "", "used": []}
    lines, longest = [str(name).strip()], M.MARKET["items"]["longest_text"]
    for k in used:
        l = f"{labels[k]}: {' '.join(str(details[k]).split())}"
        if len("\n".join([*lines, l])) > longest: break
        lines.append(l)
    return {"text": "\n".join(lines), "used": used[:len(lines) - 1]}


# ---- two versions
def version_problem(v, name, pictures):
    """Why this cannot be compared, or None: what, name, picture. Never a price: everybody pays the same."""
    if v.get("what") not in R["versions"]["what"]: return "what"
    if v["what"] == "picture": return None if v.get("picture") in pictures[1:] else "picture"
    n = " ".join(str(v.get("name") or "").split())
    return "name" if not n or n == name or len(n) > M.MARKET["items"]["longest_name"] or _bad(n, 9999) else None


def turn(started, now):
    """Which one everybody sees in this hour: they take turns, and each hour of the day has both. Nobody is put in a group."""
    h = int(now // 3600) - int(started // 3600); return "b" if h >= 0 and (h + h // 24) % 2 else "a"


def compare(a, b):
    """{enough, better}: a and b are {seen, orders}. better is None while the difference could be chance."""
    V = R["versions"]
    if min(a["seen"], b["seen"]) < V["visits_least"]: return {"enough": False, "better": None}
    x, y, n, k = min(a["orders"], a["seen"]), min(b["orders"], b["seen"]), a["seen"], b["seen"]; both = x + y
    top, low = (x * k - y * n) ** 2 * (n + k) * 100, n * k * both * (n + k - both)
    return {"enough": True, "better": ("a" if x * k > y * n else "b") if low and top >= V["sure"] * low else None}
