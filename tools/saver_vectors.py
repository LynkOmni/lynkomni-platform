"""Writes LynkSaver's register, plan deals and plan prices for devices (ts/src/saver.generated.ts) and the shared cases both languages
must agree on (contract/vectors/saver.v1.json). Run after a change to catalog/saver.v1.json, core/saver.py or a price or deal in billing."""
import json, os, random, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import saver as s
from services import billing as b


def rules():
    return [{k: (list(v) if isinstance(v, tuple) else v) for k, v in r.items()} for r in b.PLAN_DEALS]


def plan_items():
    """Every paid plan with a fixed price, in US cents a month, from billing only: {id: {tier: cents}}."""
    out = {}
    for f, v in b.FAMILIES.items():
        out[f] = {t: int(round(p * 100)) for t, p in zip(v[2], v[3]) if p and t != "enterprise"}
    out[b.BOOKING_BUSINESS] = {t: p * 100 for t, p in zip(b.BOOKING_BUSINESS_TIERS, b.BOOKING_BUSINESS_PRICES) if p}
    out["storefront"] = {t: p * 100 for t, p in zip(b.STOREFRONT_TIERS, b.STOREFRONT_PRICES) if p}
    return out


def includes():
    return [{"plan": p, "tier": t, "gives": g} for (p, t), g in b.INCLUDES.items()]


def sets():
    """Sets of plans where one carries another inside it."""
    r, out, plans = random.Random(7), [], plan_items()
    some = ["lynkpos", "lynkrewards", "lynkschool", "lynkacademy"]
    for _ in range(400):
        fams = r.sample(some, r.randint(1, 4)) + r.sample([f for f in sorted(plans) if f not in some], r.randint(0, 5))
        r.shuffle(fams)
        held = [{"id": f, "tier": r.choice(sorted(plans[f])), "tiers": plans[f]} for f in fams]
        out.append({"held": held, "price": s.plans(held, s.REGISTER["own"]["plans"]["steps"], rules=rules(), includes=b.INCLUDES)})
    return out


def cases():
    r, out, plans, deals = random.Random(20261226), [], plan_items(), rules()
    own = s.REGISTER["own"]["plans"]["steps"]
    kinds = [own, [[2, 500], [3, 1000]], [[3, 500], [5, 1000]], [[2, 500], [3, 800]], [[5, 500], [20, 1000]], [[2, 1000], [3, 1500]], [[4, 500], [10, 1000]], [[3, 500], [10, 1000]], [[2, 4000], [6, 5000]]]
    fixed = [[("lynkqueue", "pro"), ("lynkgate", "plus")], [("lynkattend", "plus"), ("lynkqueue", "plus"), ("lynkgate", "plus")], [(f, "max") for f in plans if "max" in plans[f]]]
    for n in range(330):
        if n < len(fixed):
            pick = fixed[n]
        else:
            fams = r.sample(sorted(plans), r.randint(1, 9 if n < 300 else 20))
            pick = [(f, r.choice(sorted(plans[f]))) for f in fams]
        items = [{"id": f, "price": plans[f][t]} for f, t in pick]
        if n % 5 == 4:
            for x in items:
                if x["id"] in b.SECTOR_FAMILIES:
                    x["deal"] = b.SECURITY_DISCOUNTS_BPS["sector"]
        out.append({"of": "plans", "items": items, "steps": own, "least": s.LEAST, "coin": 1})
    for n in range(900):
        steps, items, coin = r.choice(kinds), [], r.choice([1, 1, 1, 5, 100])
        for i in range(r.randint(0, 24)):
            x = {"id": f"i{i}", "price": coin * r.choice([r.randint(1, 60), r.randint(1, 5000), r.randint(1, 900000), 2000])}
            if r.random() < .15:
                x["counts"] = False
            if r.random() < .2:
                x["min"] = x["price"] * r.randint(40, 100) // 100 // coin * coin
            if r.random() < .15:
                x["deal"] = r.choice([500, 1000, 2000, 3000, 5000])
            items.append(x)
        out.append({"of": "goods", "items": items, "steps": steps, "least": r.choice([2500, 2500, 5000]) if steps[-1][1] <= 5000 else 2500, "coin": coin})
    for c in out:
        p = s.price(c["items"], c["steps"], c["least"], deals if c["of"] == "plans" else (), c["coin"])
        c["price"] = p
        c["cuts"] = [s.cut(p, g, t, 2500) for g in ("goods", "regular") for t in ("free", "plus", "pro", "max")]
    more = [{"n": n, "each": e, "steps": s.REGISTER["own"]["extra_units"]["steps"], "units": s.units(n, e, s.REGISTER["own"]["extra_units"]["steps"])} for n in (0, 1, 9, 10, 11, 24, 25, 26, 49, 50, 51, 400) for e in (1, 99, 300, 1000)]
    bad = [{"steps": x, "least": l, "problems": s.problems(x, l)} for x, l in [([], 2500), ([[2, 1000]], 2500), ([[1, 500]], 2500), ([[3, 500], [3, 900]], 2500), ([[2, 900], [4, 500]], 2500), ([[2, 8000]], 2500), ([[2, 500]], 1000), ([[2, 5000]], 6000)]]
    return {"about": "Shared cases for LynkSaver (tools/saver_vectors.py)", "deals": deals, "cases": out, "includes": includes(), "sets": sets(), "units": more, "problems": bad}


def clocks():
    """Invented months of buying, changing, dropping, late payment and returns: what is billed and what is shown on each day."""
    from datetime import date, timedelta
    from core.plan_clock import PlanClock
    r, out, plans = random.Random(11), [], plan_items()
    for n in range(60):
        fams = r.sample(sorted(plans), 6) + (["lynkpos", "lynkrewards"] if n % 3 == 0 else [])
        fams = sorted(set(fams))
        k, day, acts = PlanClock({f: plans[f] for f in fams}, b.PLAN_DEALS, includes=b.INCLUDES), date(2027, r.randint(1, 12), r.randint(1, 28)), []
        if n % 4 == 0:
            day = date(2027, 1, 31)
        for _ in range(28):
            day += timedelta(days=r.choice([0, 0, 1, 5, 17, 31, 95 if n % 5 == 0 else 9]))
            f = r.choice(fams)
            fails = [x for x in fams if r.random() < .06]
            k.run(day, fails=fails)
            act = [day.isoformat(), "run", fails]
            p = k.plans.get(f)
            if f in k.asleep and r.random() < .5:
                k.wake(day, f); act += ["wake", f]
            elif p is None:
                t, every = r.choice(sorted(plans[f])), r.choice(["month", "month", "year"])
                k.buy(day, f, t, every); act += ["buy", f, t, every]
            elif p["due"]:
                k.pay_late(day, f); act += ["pay_late", f]
            elif not p["on"]:
                w = "wake" if "nap" in p and r.random() < .5 else "keep"
                getattr(k, w)(day, f); act += [w, f]
            else:
                x = r.random()
                if x < .4:
                    k.drop(day, f); act += ["drop", f]
                elif x < .55 and any(g not in k.plans for g in fams):
                    g = r.choice([g for g in fams if g not in k.plans]); t = r.choice(sorted(plans[g])); k.swap(day, f, g, t); act += ["swap", f, g, t]
                elif x < .68:
                    u = p["end"] + timedelta(days=r.choice([1, 40, 100])) if r.random() < .7 else None; k.pause(day, f, u); act += ["pause", f, u.isoformat() if u else None]
                elif x < .75:
                    k.give_back(day, f); act += ["give_back", f]
                else:
                    t = r.choice(sorted(plans[f])); k.change(day, f, t); act += ["change", f, t]
            look = k.look(day)
            acts.append({"act": act, "charged": k.charged, "look": {a: (v.isoformat() if hasattr(v, "isoformat") else v) for a, v in look.items()}})
        out.append({"prices": {f: plans[f] for f in fams}, "acts": acts})
    return {"about": "Shared cases for LynkSaver over time (tools/saver_vectors.py)", "deals": rules(), "includes": includes(), "clocks": out, "groups": groups()}


def groups():
    """Companies of one owner that join and leave: what is billed and what is shown on each day. The first company keeps its plain plan names."""
    from datetime import date, timedelta
    from core.plan_clock import PlanClock
    r, out, plans = random.Random(23), [], plan_items()
    for n in range(24):
        fams = sorted({*r.sample(sorted(plans), 5), "lynkpos", "lynkrewards"})
        day, acts = date(2027, r.randint(1, 12), r.randint(1, 28)), []
        new = lambda: PlanClock({f: plans[f] for f in fams}, b.PLAN_DEALS, includes=b.INCLUDES)
        k, inside = new(), []
        for i in range(16):
            day += timedelta(days=r.choice([0, 1, 5, 17, 31]))
            k.run(day)
            x = r.random()
            free = [f for f in fams if f not in k.plans]
            if x < .3 and len(inside) < 6:
                c, held, start = f"c{i}", [], day - timedelta(days=r.choice([0, 3, 20]))
                o = new()
                for f in r.sample(fams, r.randint(1, 3)):
                    t, every = r.choice(sorted(plans[f])), r.choice(["month", "month", "year"])
                    o.buy(start, f, t, every)
                    held.append([f, t, every])
                k.join(day, o.named(c))
                inside.append(c)
                act = ["join", c, start.isoformat(), held]
            elif x < .45 and inside:
                c = inside.pop(r.randrange(len(inside)))
                k.leave(day, c)
                act = ["leave", c]
            elif x < .8 and free:
                f = r.choice(free)
                t, every = r.choice(sorted(plans[f])), r.choice(["month", "year"])
                k.buy(day, f, t, every)
                act = ["buy", f, t, every]
            elif x < .9 and k.plans:
                f = r.choice(sorted(k.plans))
                k.give_back(day, f)
                act = ["give_back", f]
            else:
                act = ["wait"]
            acts.append({"day": day.isoformat(), "act": act, "charged": k.charged, "look": {a: (v.isoformat() if hasattr(v, "isoformat") else v) for a, v in k.look(day).items()}})
        out.append({"prices": {f: plans[f] for f in fams}, "acts": acts})
    return out


def tool_cases():
    """Baskets under a seller's own rules, the cloud's answer (core/saver_tool.py); the device must give the same."""
    from core import saver_tool as R
    r, out = random.Random(20261226), []
    for n in range(400):
        tier, coin, ceiling, day = r.choice(["free", "plus", "pro", "max"]), r.choice([1, 1, 5, 100]), r.choice([2500, 40, None]), r.choice(["2027-01-10", "2027-03-05"]); rules_ = []
        for i in range(r.choice([1, 1, 2])):
            at = sorted(r.sample(range(2, 9), r.choice([1, 2, 3]))); off = sorted(r.sample(range(100, 5000, 50), len(at)))
            rules_.append({**R.start("lynkcheckout.basket", f"r{i}", "Sample"), "steps": [list(x) for x in zip(at, off)], "by": r.choice(["item", "group"]), "least": r.choice([2500, 4000]), "guard": r.random() < .7, "margin": r.choice([0, 500, 1500]),
                           "not": r.choice([[], ["i1"]]), "from": r.choice(["", "2027-02-01"]), "ceil_day": r.choice([0, 0, 3000]), "on": r.random() < .9})
        lines = []
        for j in range(r.randint(1, 9)):
            p = r.randint(1, 90) * 100 if coin == 100 else r.randint(20, 9000); l = {"id": f"i{r.randint(0, 7)}", "price": p}
            if r.random() < .5: l["cost"] = p * r.randint(20, 100) // 100
            if r.random() < .4: l["group"] = r.choice(["g1", "g2"])
            if r.random() < .15: l["deal"] = r.choice([500, 2000])
            if r.random() < .1: l["goods"] = r.choice(["medicines", "tobacco"])
            if r.random() < .1: l["partner"] = True
            if r.random() < .1: l["min"] = p * 9 // 10
            lines.append(l)
        out.append({"tier": tier, "coin": coin, "ceiling": ceiling, "day": day, "first": "2027-01-01", "rules": rules_, "lines": lines,
                    "expect": R.quote(rules_, lines, day=day, tier=tier, country="XX", practice=True, first="2027-01-01", ceiling=ceiling, coin=coin)})
    return {"about": "Shared cases for a business's own LynkSaver (tools/saver_vectors.py)", "cases": out}


def main():
    reg = {k: v for k, v in s.REGISTER.items() if k not in ("about", "if_costs_above_bps", "revenue")}
    reg["cut"] = {k: v for k, v in reg["cut"].items() if k != "rule"}
    reg["tool"] = {k: v for k, v in reg["tool"].items() if k != "rule"}
    j = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(ROOT, "ts", "src", "saver.generated.ts"), "w", encoding="utf-8") as f:
        f.write("// Written by tools/saver_vectors.py from catalog/saver.v1.json and services/billing.py. Do not edit.\n"
                'import type { SvIncludes, SvRule, SvSteps } from "./saver.js";\n'
                'type OwnKind = "plans" | "ads_places" | "dev_apis" | "extra_units" | "jobs_featured";\n'
                'type Rates = { free: number; plus: number; pro: number; max: number };\n'
                "export const SAVER_REGISTER: { name: string; least_share_bps: number; largest_together_bps: number; own: Record<OwnKind, { kind: string; counts: string; steps: SvSteps; open: boolean; waits?: string }>; cut: { rates_bps: { goods: Rates; regular: Rates }; ceiling_usd_cents: number; free_days: number }; tool: { tiers: Record<keyof Rates, { rules: number | null; branches: boolean; trials: boolean; joint: boolean; api: boolean }>; may: readonly string[]; most_steps: number; warn_after_days: number; trial_days: number; trial_lengths: readonly number[]; trial_sales: number } } = " + j(reg) + ";\n"
                "/** The other deals between LynkOmni's plans, from billing. */\nexport const SAVER_PLAN_DEALS: readonly SvRule[] = " + j(rules()) + ";\n"
                "/** What a plan carries inside it, from billing. */\nexport const SAVER_INCLUDES: SvIncludes = " + j(includes()) + ";\n")
    from core import saver_areas as areas
    tools = {k: {x: v[x] for x in ("group", "when", "steps")} for k, v in areas.areas().items() if v["state"] == "tool"}
    with open(os.path.join(ROOT, "ts", "src", "savertool.generated.ts"), "w", encoding="utf-8") as f:
        f.write("// Written by tools/saver_vectors.py from catalog/saver-areas.v1.json. Do not edit.\n"
                'import type { SvGroup, SvSteps } from "./saver.js";\n'
                '/** LynkMarket categories that may hold goods LynkSaver never touches. */\nexport const SAVER_MARKET_GOODS: Readonly<Record<string, string>> = ' + j(areas.MARKET_GOODS) + ";\n"
                'export const SAVER_AREAS: Readonly<Record<string, { group: SvGroup; when: "sale" | "day" | "visit" | "month"; steps: SvSteps }>> = ' + j(tools) + ";\n"
                "/** Goods that never take part, in any country. */\nexport const SAVER_NEVER_GOODS: readonly string[] = " + j(sorted(areas.NEVER_GOODS)) + ";\n"
                "/** The lawyer's list: country to the areas checked there. A country that is not here stays off. */\nexport const SAVER_LAW: Readonly<Record<string, readonly string[]>> = " + j(areas.REGISTER["law_checked"]) + ";\n")
    with open(os.path.join(ROOT, "contract", "vectors", "saver.v1.json"), "w", encoding="utf-8") as f:
        f.write(json.dumps(cases(), ensure_ascii=False, separators=(",", ":")) + "\n")
    with open(os.path.join(ROOT, "contract", "vectors", "saver-tool.v1.json"), "w", encoding="utf-8") as f:
        f.write(json.dumps(tool_cases(), ensure_ascii=False, separators=(",", ":")) + "\n")
    with open(os.path.join(ROOT, "contract", "vectors", "plan-clock.v1.json"), "w", encoding="utf-8") as f:
        f.write(json.dumps(clocks(), ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
    print("LynkSaver register and cases written")
