"""The plan finder (catalog/automations.v1.json plan-finder, build section 5): the cheapest plans that cover what a business needs.

Pure: prices, bundles and inclusions come only from services/billing.py, in whole US cents. A bundle at a tier covers its members
at that tier (the highest tier wins: a member needed higher is bought on its own beside it); LynkSuite also replaces LynkOps; a tier
that includes another product's tier (billing INCLUDES) is never paid twice. The TypeScript port is ts/src/planfinder.ts and both
must agree with contract/vectors/plan-finder.v1.json (`python3 tools/plan_finder_vectors.py` after a change)."""
from services import billing

OPTIONS = [None] + [(b, t) for b in ("lynkops", "lynksuite") for t in (1, 2, 3)]


def data():
    """Everything the finder reads, as plain data (the same data the TypeScript port is given)."""
    fams = {k: {"tiers": list(v[2]), "cents": [int(round(p * 100)) for p in v[3]], "kind": v[4]} for k, v in billing.FAMILIES.items() if len(v[2]) == 4}
    inc = [{"src": s, "tier": t, "gives": dict(g)} for (s, t), g in sorted(billing.INCLUDES.items())]
    return {"families": fams, "bundles": {k: list(v) for k, v in billing.BUNDLES.items()}, "ops": list(billing.OPS_MEMBERS),
            "kinds": list(billing.BUNDLE_KINDS), "includes": inc, "yearly_months": billing.YEARLY_MONTHS}


def problems(needs, d=None):
    d = d or data(); bad = []
    for fam, tier in sorted(needs.items()):
        f = d["families"].get(fam)
        if f is None or f["kind"] in d["kinds"]: bad.append(f"{fam}: not a product a plan can be found for")
        elif tier not in f["tiers"]: bad.append(f"{fam}: no plan called {tier}")
    return bad


def _members(d, bundle):
    out = []
    for m in d["bundles"][bundle]:
        out += d["ops"] if m == "lynkops" else [m]
    return sorted(set(out))


def _try(d, need, option):
    """One way to buy: an optional bundle, then every need it leaves open on its own. need is family -> tier index (1 to 3)."""
    fams, picks, have = d["families"], [], {}
    if option:
        b, t = option
        picks.append({"family": b, "tier": fams[b]["tiers"][t], "cents": fams[b]["cents"][t]})
        for m in _members(d, b): have[m] = t
    open_ = {f: n for f, n in need.items() if have.get(f, 0) < n}
    def given(held):
        g = {}
        for inc in d["includes"]:
            src = fams[inc["src"]]
            if held.get(inc["src"], 0) >= src["tiers"].index(inc["tier"]):
                for fam, tier in inc["gives"].items(): g[fam] = max(g.get(fam, 0), fams[fam]["tiers"].index(tier))
        return g
    # what the bundle and the plans bought on their own already include is never bought again
    held = dict(have)
    for f, n in open_.items(): held[f] = max(held.get(f, 0), n)
    g = given(held)
    for f in sorted(open_):
        if g.get(f, 0) >= open_[f]: continue
        picks.append({"family": f, "tier": fams[f]["tiers"][open_[f]], "cents": fams[f]["cents"][open_[f]]})
    extra = sorted(m for m in have if m not in need) if option else []
    return {"picks": sorted(picks, key=lambda p: p["family"]), "total_cents": sum(p["cents"] for p in picks), "extra": extra}


def find(needs, yearly=False, d=None):
    """needs: family -> the plan needed (free needs nothing). Returns the cheapest way and how each bundle compares."""
    d = d or data()
    bad = problems(needs, d)
    if bad: return {"ok": False, "problems": bad}
    fams = d["families"]
    need = {f: fams[f]["tiers"].index(t) for f, t in needs.items() if fams[f]["tiers"].index(t) > 0}
    times = d["yearly_months"] if yearly else 1
    ways = []
    for i, opt in enumerate(OPTIONS):
        w = _try(d, need, opt)
        ways.append((w["total_cents"], len(w["picks"]), i, opt, w))
    ways.sort(key=lambda x: x[:3])
    best = ways[0][4]
    separate = sum(fams[f]["cents"][n] for f, n in need.items())
    scale = lambda ps: [{**p, "cents": p["cents"] * times} for p in ps]
    options = [{"bundle": o[0], "tier": fams[o[0]]["tiers"][o[1]], "total_cents": w["total_cents"] * times, "more_cents": (w["total_cents"] - best["total_cents"]) * times, "extra": w["extra"]}
               for _, _, _, o, w in ways if o]
    return {"ok": True, "currency": billing.PRICE_CURRENCY, "period": "year" if yearly else "month", "picks": scale(best["picks"]), "total_cents": best["total_cents"] * times,
            "separate_cents": separate * times, "saves_cents": (separate - best["total_cents"]) * times, "options": options}
