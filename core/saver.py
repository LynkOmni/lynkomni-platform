"""LynkSaver's sum (SAVER, locked by the owner 26 December 2026): one sum for LynkOmni's own plans and for every shop, till and service.

For each number of things counted at the discount, the step for that number applies to them and every other counted thing costs its
least share; the price is the HIGHEST of all these results. So a thing added always costs at least its least share and never more
than its own price, and taking it back gives the same amount back. A bigger discount a thing already has stays and never adds up; a
lowest price is never passed. Whole minor units only; everything is worked out in ten-thousandths and rounded once, to the smallest
coin, and the lines always add up. ts/src/saver.ts gives the same figures (contract/vectors/saver.v1.json)."""
import json, os

U = 10_000                                                                    # one whole, in basis points
MOST = (2 ** 53 - 1) // U // 2                                                # the largest sum a device can work out exactly

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "saver.v1.json"), encoding="utf-8") as _f:
    REGISTER = json.load(_f)
LEAST = REGISTER["least_share_bps"]


def step_of(steps, n):
    """The discount, in basis points, for n counted things."""
    d = 0
    for at, bps in steps:
        if n >= at:
            d = bps
    return d


def problems(steps, least=LEAST):
    """Why a seller's steps cannot be used; empty when they are fine."""
    out, last_n, last_d = [], 1, 0
    if not steps:
        out.append("no_steps")
    for at, bps in steps:
        if not (isinstance(at, int) and isinstance(bps, int)) or at <= last_n or bps <= last_d:
            out.append("steps_must_rise")
            break
        last_n, last_d = at, bps
    if not isinstance(least, int) or not REGISTER["least_share_bps"] <= least <= U:
        out.append("least_share_out_of_range")
    elif steps and max(b for _, b in steps) + least > U:
        out.append("step_and_least_share_above_one")
    return out


def deal_of(rules, item, group):
    """The bigger discount an item gets from another deal inside this group (a list of items, the item itself included).
    A rule: off (ids it lowers), with (ids that switch it on), others (how many), bps; with `kinds` (id: product) the others are of
    other products, all different, and at least one is dearer. More plans in a group can only make a deal bigger, never smaller."""
    best = 0
    for r in rules:
        if r["bps"] <= best or item["id"] not in r["off"]:
            continue
        kinds = r.get("kinds")
        mates = [x for x in group if x is not item and x["id"] in r["with"]]
        if kinds:
            mine = kinds[item["id"]]
            mates = [x for x in mates if kinds[x["id"]] != mine]
            if not any((x["price"], x["id"]) > (item["price"], item["id"]) for x in mates):
                continue
            n = len({kinds[x["id"]] for x in mates})
        else:
            n = len(mates)
        if n >= r["others"]:
            best = r["bps"]
    return best


def _best(E, steps, rules, own, full, low):
    """The highest price over every way of splitting the counted things: {index: value} in ten-thousandths."""
    n = len(E)
    tied = [i for i in range(n) if any(E[i]["id"] in r["off"] or E[i]["id"] in r["with"] for r in rules)]
    free = [i for i in range(n) if i not in set(tied)]
    marks = [1] + [at for at, _ in steps]
    levels = []                                                               # (discount, the most things that still have it)
    for j, at in enumerate(marks):
        top = marks[j + 1] - 1 if j + 1 < len(marks) else n
        levels.append((step_of(steps, at), min(top, n)))
        if top >= n:
            break
    best, took = -1, ()
    base = sum(low)
    # What everything together gives at the highest step, where no other deal is bigger: a safe line below which no other way counts.
    last, plain = levels[-1][0], all(r["bps"] <= levels[-1][0] for r in rules)
    sea = sum(full(i, last, 0) for i in range(n)) if plain else -1
    for d, cap in levels:
        gain = [full(i, d, 0) - low[i] for i in range(n)]
        order = sorted(free, key=lambda i: (-gain[i], i))
        pre = [0]
        for i in order:
            pre.append(pre[-1] + gain[i])
        ts = sorted(tied, key=lambda i: (-gain[i], i))
        if plain and d == last and cap >= n:                                  # everything counts and nothing else is bigger
            if sea > best:
                best, took = sea, (d, tuple(ts), tuple(order))
            continue
        rest = [0] * (len(ts) + 1)
        for j in range(len(ts) - 1, -1, -1):
            rest[j] = rest[j + 1] + gain[ts[j]]

        def look(j, T):
            nonlocal best, took
            group = [E[i] for i in T]
            sure = sum(full(i, d, deal_of(rules, E[i], group)) - low[i] for i in T)
            room = cap - len(T)
            most = base + sure + (rest[j] - rest[min(len(ts), j + room)]) + pre[min(room, len(order))]
            if most <= best or most < sea:
                return
            v = base + sure + pre[min(room, len(order))]
            if v > best:
                best, took = v, (d, tuple(T), tuple(order[:room]))
            if room == 0:
                return
            for q in range(j, len(ts)):
                look(q + 1, T + [ts[q]])
        look(0, [])
    d, T, F = took
    group = [E[i] for i in T]
    out = list(low)
    for i in T:
        out[i] = full(i, d, deal_of(rules, E[i], group))
    for i in F:
        out[i] = full(i, d, 0)
    return out


def price(items, steps, least=LEAST, rules=(), coin=1):
    """What a set costs. Each item: id, price (whole minor units), and where they apply counts (False: sold at its own price, not
    counted), min (the lowest price), deal (another discount it has anyway, in basis points). `coin` is the smallest coin."""
    for x in items:
        if not isinstance(x["price"], int) or x["price"] < 0:
            raise ValueError("a price is whole minor units")
    if sum(x["price"] for x in items) > MOST:
        raise ValueError("too large to work out exactly")
    E = [i for i, x in enumerate(items) if x.get("counts", True) and x["price"] > 0]
    own = [x["price"] * (U - x.get("deal", 0)) for x in items]
    line = list(own)
    held = [items[i] for i in E]
    everyone = [deal_of(rules, x, held) for x in held]

    def full(j, d, g):
        x = held[j]
        g = max(g, x.get("deal", 0))
        return min(x["price"] * (U - g), max(x.get("min", 0) * U, x["price"] * (U - max(d, g))))
    if E:
        low = [min(own[i], max(items[i].get("min", 0) * U, items[i]["price"] * min(least, U - items[i].get("deal", 0)))) for i in E]
        for j, v in enumerate(_best(held, steps, list(rules), own, full, low)):
            line[E[j]] = v
    unit, run, done, lines = coin * U, 0, 0, []
    for v in line:                                                            # rounded once: each line takes what the running total adds
        run += v
        now = (run + unit // 2) // unit * coin
        lines.append(now - done)
        done = now
    normal = sum(x["price"] for x in items)
    without = own[:]                                                          # what the other deals alone would give
    for j, i in enumerate(E):
        without[i] = held[j]["price"] * (U - max(everyone[j], held[j].get("deal", 0)))
    before = max(done, (sum(without) + unit // 2) // unit * coin)
    top = max(range(len(E)), key=lambda j: (held[j]["price"], -j)) if E else None
    return {"count": len(E), "normal": normal, "without_saver": before, "pay": done, "lines": lines,
            "saved": normal - done, "saved_bps": (normal - done) * U // normal if normal else 0, "by_saver": before - done,
            "beyond_dearest": sum(lines[i] for i in E) - lines[E[top]] if E else 0,
            "next": next(({"more": at - len(E), "up_to_bps": bps} for at, bps in steps if at > len(E)), None)}


def plans(held, steps, least=LEAST, rules=(), includes=None, coin=1):
    """What a set of plans costs when one plan carries another inside it. Each: id, tier, tiers ({tier: price}), and deal where it has
    one. A plan fully inside another costs nothing and is not counted; one held above that tier pays only what is above it. A plan that
    carries another still costs at least its least share when it is added, and the set never costs more than its own prices."""
    asked, held = [x["id"] for x in held], sorted(held, key=lambda x: x["id"])   # one order for every screen, so each line is the same everywhere
    includes, carried, inside = includes or {}, set(), {}
    by = {x["id"]: x for x in held}
    for x in held:
        for q, t in includes.get((x["id"], x["tier"]), {}).items():
            if q in by:
                part = min(by[q]["tiers"][by[q]["tier"]], by[q]["tiers"].get(t, 0))
                inside[q] = max(inside.get(q, 0), part)
                if part < by[q]["tiers"][by[q]["tier"]]:
                    carried.add(x["id"])
    items = [{"id": x["id"], "price": x["tiers"][x["tier"]] - inside.get(x["id"], 0), "deal": x.get("deal", 0)} for x in held]
    r = price(items, steps, least, rules, coin)
    if len(carried) > 4:                                                       # several companies together (core/plan_clock.py join)
        return _together(held, asked, steps, least, rules, includes, coin, carried, r, items)
    for p in sorted(carried):
        rest = plans([x for x in held if x["id"] != p], steps, least, rules, includes, coin)["pay"]
        want = min(r["normal"], rest + by[p]["tiers"][by[p]["tier"]] * least // (U * coin) * coin)
        for i in sorted(range(len(items)), key=lambda i: (held[i]["id"] != p, i)):
            up = min(max(0, want - r["pay"]), items[i]["price"] - r["lines"][i])
            r["lines"][i] += up
            r["pay"] += up
    r["saved"] = r["normal"] - r["pay"]
    r["saved_bps"] = r["saved"] * U // r["normal"] if r["normal"] else 0
    r["by_saver"] = max(0, r["without_saver"] - r["pay"])
    r["without_saver"] = max(r["without_saver"], r["pay"])
    at = {x["id"]: i for i, x in enumerate(items)}
    r["prices"], r["lines"] = [items[at[i]]["price"] for i in asked], [r["lines"][at[i]] for i in asked]
    return r


def split(amount, weights, coin=1):
    """An amount shared by whole weights (branches, departments, projects): rounded once along the running total, so the parts always add up."""
    if any(not isinstance(w, int) or w < 0 for w in weights) or not sum(weights) or amount % coin:
        raise ValueError("give whole shares, at least one above nothing")
    whole, run, done, out = sum(weights), 0, 0, []
    for w in weights:
        run += w
        now = (2 * amount // coin * run + whole) // (2 * whole) * coin
        out.append(now - done)
        done = now
    return out


def _together(held, asked, steps, least, rules, includes, coin, carried, r, items):
    """Many plans that carry another, in different companies: each such pair is worked out by itself at the highest step, which the whole set
    has with or without any of them, so the sum is the same as trying every way."""
    top, at = steps[-1][1], {x["id"]: i for i, x in enumerate(items)}
    if sum(x["price"] > 0 for x in items) - len(carried) < steps[-1][0] or any(q["bps"] > top for q in rules):
        raise ValueError("too many plans inside each other to work out exactly")
    for p in sorted(carried):
        mine = {p, *(q for q in includes.get((p, next(x["tier"] for x in held if x["id"] == p)), {}) if q in at)}
        one = plans([x for x in held if x["id"] in mine], [[1, top]], least, rules, includes, coin)
        for x, v in zip([x for x in held if x["id"] in mine], one["lines"]):
            i = at[x["id"]]
            r["pay"] += v - r["lines"][i]
            r["lines"][i] = v
    r["saved"] = r["normal"] - r["pay"]
    r["saved_bps"] = r["saved"] * U // r["normal"] if r["normal"] else 0
    r["by_saver"] = max(0, r["without_saver"] - r["pay"])
    r["without_saver"] = max(r["without_saver"], r["pay"])
    r["prices"], r["lines"] = [items[at[x]]["price"] for x in asked], [r["lines"][at[x]] for x in asked]
    return r


def units(n, each, steps, coin=1):
    """Extra units of one kind: each unit from a line on gets that line's discount, the units below keep theirs."""
    if n < 0 or each < 0 or n * each > MOST:
        raise ValueError("too large to work out exactly")
    marks, v = [(1, 0)] + [tuple(s) for s in steps], 0
    for j, (at, bps) in enumerate(marks):
        end = marks[j + 1][0] - 1 if j + 1 < len(marks) else n
        v += max(0, min(end, n) - at + 1) * each * (U - bps)
    pay = (v + coin * U // 2) // (coin * U) * coin
    return {"count": n, "normal": n * each, "pay": pay, "saved": n * each - pay}


def give_back(paid, kept):
    """The refund when things come back: what was paid minus the price of what is kept."""
    return paid - kept["pay"]


def cut(result, group, tier, ceiling, before=None):
    """LynkOmni's cut on what another seller sold with LynkSaver, in whole minor units, rounded down. `ceiling` is the register's
    ceiling in the sale's own currency; `before` is the cut already taken: after a return it stays or goes down."""
    if result["by_saver"] <= 0:
        c = 0
    else:
        c = min(result["beyond_dearest"] * REGISTER["cut"]["rates_bps"][group][tier] // U, ceiling)
    return c if before is None else min(before, c)


def with_tax(amount, rate_bp, inside=False, coin=1):
    """Tax comes last, on the price after LynkSaver, rounded once to the smallest coin: added to the price, or already inside it."""
    unit = coin * ((U + rate_bp) if inside else U)
    tax = (2 * amount * rate_bp + unit) // (2 * unit) * coin
    return {"net": amount - tax, "tax": tax, "total": amount} if inside else {"net": amount, "tax": tax, "total": amount + tax}


def shown_percent(result):
    """The whole percent a screen may show: what this customer really saves, rounded down."""
    return result["saved_bps"] // 100
