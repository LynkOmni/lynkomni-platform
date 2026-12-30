#!/usr/bin/env python3
"""Writes ts/src/adformats.generated.ts from catalog/ad-formats.v1.json, and the shared cases contract/vectors/ad-formats.v1.json
(core/ad_formats.py), contract/vectors/ad-reach.v1.json (core/ad_reach.py), contract/vectors/ad-campaign.v1.json (core/ad_campaign.py) and contract/vectors/ad-results.v1.json (core/ad_results.py).   python3 tools/ad_formats_vectors.py [--check]"""
import copy, json, os, random, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import ad_better as Z, ad_where as WH, ad_choices as CH, ad_detail as D, ad_extras as XT, ad_shopsum as SS, ad_facts as AF, ad_ready as Y, ad_areas as B, ad_credit as CR, ad_mix as MX, ad_letters as LE, ad_phone as PH, ad_cut as CT, ad_lent as E, ad_campaign as K, ad_results as T, ad_learn as L, ad_inbox as I, ad_control as O, ad_manage as M, ad_insight as N, ad_plan as P, ad_world as W, ad_share as S, ad_lift as X, ad_formats as F, ad_reach as Q  # noqa: E402

PL = [p for p in F.PLATFORM if p != "lynkomni"]


def brief(r):
    w = lambda n: "é" * n if r.random() < 0.2 else "Fresh bread every morning until six"[:n] if n < 35 else "x" * n  # noqa: E731
    return {"files": [{"w": r.choice([500, 600, 1080, 1920, 2400]), "h": r.choice([314, 600, 750, 1080, 1920]), **({"ms": r.choice([900, 5000, 6000, 6001, 15000, 61000])} if r.random() < 0.4 else {}),
                       **({"crop": {r.choice(list(F.R["ratios"])): [r.choice([0, 50, 100]), 30, r.choice([100, 200, 999])]}} if r.random() < 0.3 else {})} for _ in range(r.choice([0, 1, 1, 1, 2, 4, 11]))],
            "words": {k: [w(r.choice([5, 25, 30, 31, 90, 91, 126])) for _ in range(r.choice([1, 1, 3, 6, 16]))] + ([" "] if r.random() < 0.1 else []) for k in r.sample(["text", "headline", "description", "subject", "choice", "name"], 3)}, "products": r.choice([[], ["p1"]])}


def formats():
    r, out = random.Random(11), {"misses": [], "words": [], "status": [], "find": [], "spread": []}
    ids = list(F.FORMAT)
    for k in range(342):
        f, b = ids[k % len(ids)], brief(r); out["misses"].append({"f": f, "b": b, "out": F.misses(f, b)}); m = {"words": b["words"], "more": {"headline": ["One", "One", "x" * r.choice([20, 31, 60, 130]), "Two", " ", "Three", "Four"], "text": ["Text", "y" * r.choice([80, 130])]}}; out["words"].append([f, m, F.words(f, m)])
    for k in range(300):
        live = r.sample(PL, r.randrange(12)); a = [ids[r.randrange(len(ids))], r.choice(F.R["tiers"]), live, r.sample(live, r.randrange(len(live) + 1)), r.choice([[], ["apps"], ["search", "photo"]])]
        out["status"].append({"a": a, "out": F.status(*a)})
    for g in F.R["goals"]:
        for _ in range(8):
            a = [g, r.sample(["words", "photo", "video", "products", "sound"], r.randrange(1, 6)), r.choice(F.R["tiers"]), ["meta", "google", "tiktok"], r.sample(["meta", "google", "tiktok"], r.randrange(4))]
            out["find"].append({"a": a, "out": F.find(*a)})
    for _ in range(1): b = brief(r); out["spread"].append({"b": b, "out": F.spread(b, "max", PL, PL)})
    return out


def reach(seed):
    r = random.Random(seed); ks = r.sample(["meta", "google", "tiktok", "lynkomni", "x"], r.randrange(2, 6)); total = r.choice([1, 999, 100_000, 10_000_000_01])
    w = {k: r.randrange(1, 9) for k in ks}; q, steps = Q.Reach(total, Q.split(total, w)), []
    for n in range(60):
        do, k = r.choice(["ask", "ask", "ask", "answer", "answer", "answer", "spent", "spent", "move", "move", "lose", "back", "rest", "resize", "resize", "drop", "add", "add", "most", "join"] + (["stop"] if n > 40 else [])), r.choice(ks); a, res = [], None
        if do == "ask": res = q.ask()
        elif do == "answer": a = [k, r.random() < 0.85, "" if r.random() < 0.5 else "words"]; res = q.answer(*a)
        elif do == "spent": a = [k, min(q.p[k]["has"], q.p[k]["spent"] + r.randrange(max(1, q.p[k]["has"] // 6 + 1)))]; q.spent(*a)
        elif do == "move": a = [{x: r.choice([0, 3, 10, 40]) for x in ks}, {x: [r.randrange(1, 900), r.choice([0, 2, 11])] for x in ks if r.random() < 0.3}]; res = q.move(*a)
        elif do == "lose":
            if r.random() < 0.7: continue
            a = [k, "down"]; q.lose(*a)
        elif do == "back": a = [k]; q.back(*a)
        elif do == "rest": a = [r.random() < 0.5]; q.rest(*a)
        elif do == "resize": a = [r.choice([q.total // 2, q.total * 2, q.total * 3 // 4 + 1])]; res = q.resize(*a)
        elif do == "drop": a = [k]; res = q.drop(*a)
        elif do == "add": a = [r.choice([k, k, "radio"]), r.choice([100, total // 20, total])]; res = q.add(*a)
        elif do == "join": a = [{x: r.choice([100, total // 20, total]) for x in [*ks, "radio"] if x in q.off or x not in q.p}]; res = q.join(*a)
        elif do == "most": a = [k, r.choice([None, total // 5, total // 2])]; q.most(*a)
        else: q.stop()
        assert sum(map(q.held, q.p)) <= q.total, (do, a)
        steps.append({"do": do, "a": a, "res": res, "p": copy.deepcopy(q.p), "total": q.total})
    return {"total": total, "weights": w, "steps": steps}


def truths():
    r, out = random.Random(5), []
    for _ in range(20):
        o = [{"id": f"o{r.randrange(40)}", "by": r.choice(["", "meta", "google", "other"]), "state": r.choice(["confirmed"] * 5 + ["returned", "cancelled"])} for _ in range(50)]
        c = {"meta": r.randrange(60), "google": r.randrange(60)}; out.append({"o": o, "c": c, "out": Q.truth(o, c)})
    return out


def campaigns():
    r, out, ids, own = random.Random(3), {"hours": [], "problems": [], "shares": [], "spot": []}, list(F.FORMAT), ["lynk_photo", "lynk_listing", "lynk_words", "lynk_screen"]
    def hours(bad=0.2): return [[r.sample(range(7), r.randrange(0 if r.random() < bad else 1, 8)), r.choice([0, 480, 1320, 1439]), r.choice([0, 60, 480, 1020, 1440])] for _ in range(r.randrange(3))]  # noqa: E704
    for _ in range(300): h, m = hours(0), r.randrange(K.WEEK); out["hours"].append([h, m, K.on_now(h, m)])
    def who():  # noqa: E306
        w = {"countries": r.choice([[], ["RW"], ["RW"], ["RW", "KE"]])}
        if r.random() < 0.4: w["near"] = {"place": r.choice(["", "Huye"]), "km": r.choice([0, 1, 12, 81])}
        if r.random() < 0.2: w["age"] = "18-24"
        return w
    group = lambda: {"formats": r.sample(ids, r.randrange(5)), "weight": r.choice([0, 1, 1, 3]), "hours": hours(), "who": who()}  # noqa: E731
    for _ in range(120):
        s = r.choice([99, 100, 120]); c = {"name": r.choice(["", "Bread"]), "goal": r.choice(["visits", "sales", "fame"]), "total": r.choice([0, 99, 100, 5000]), "start": s, "end": s + r.choice([-1, 0, 365, 366]), "groups": [group() for _ in range(r.choice([0, 1, 2, 11]))]}
        out["problems"].append([c, 100, K.problems(c, 100)])
    for _ in range(150):
        g = [{**group(), "weight": r.randrange(1, 9), "formats": r.sample(ids, r.randrange(1, 6))} for _ in range(r.randrange(1, 5))]; t = r.choice([1, 99, 100, 250, 999, 100_001]); out["shares"].append([t, g, K.shares(t, g)])
    for g in F.R["goals"]:
        for _ in range(10):
            a = [g, r.sample(["words", "photo", "video", "products"], r.randrange(1, 5)), r.choice(F.R["tiers"]), ["meta", "google", "tiktok"], r.sample(["meta", "google", "tiktok"], r.randrange(4)), r.choice([100, 500, 1500, 9000]), r.sample(own, r.randrange(5))]
            out["spot"].append([a, K.spot(*a)])
    return out


def results():
    r, out = random.Random(9), []
    for _ in range(40):
        camps = []
        for c in range(r.randrange(1, 5)):
            ks, days, now = r.sample(["meta", "meta.2", "google", "lynkomni", "x"], r.randrange(1, 5)), {}, {}
            for d in range(100, 116):
                if r.random() < 0.25: continue
                for k in ks:
                    if r.random() < 0.8: s, n = now.get(k, [0, 0]); now[k] = [s + r.randrange(900), n + r.randrange(8)]
                days[d] = copy.deepcopy(now)
            camps.append({"id": f"c{c}", "days": days})
        a = r.randrange(98, 112); b = a + r.randrange(8); out.append({"camps": camps, "a": a, "b": b, **{by: T.table(camps, by, a, b) for by in ("platform", "campaign", "day")}, "total": T.total(camps, a, b)})
    return out


def learn():
    r, out = random.Random(12), {"tests": [], "guess": []}
    def run(ks, rate, a, b):
        days, now = {}, {}
        for d in range(a, b):
            if r.random() < 0.1: continue
            for k in ks:
                if r.random() < 0.9: s, n = now.get(k, [0, 0]); c = r.randrange(50, 900); now[k] = [s + c, n + sum(r.random() < rate for _ in range(c // 50))]
            days[d] = copy.deepcopy(now)
        return days
    for _ in range(60):
        ks = r.sample(["meta", "meta.2", "google", "lynkomni"], r.randrange(1, 5)); q = r.choice([0.05, 0.2, 0.3]); a, b = run(ks, q, 100, 114), run(ks, q * r.choice([1, 1, 1.6, 2.2]), 100, 114)
        p = L.pairs(a, b, 100, 113); out["tests"].append([a, b, 100, 113, p, L.verdict(p, True), L.verdict(p, False)])
    for _ in range(60):
        runs = [{"id": f"c{n}", "days": run(r.sample(["meta", "meta.2", "google", "tiktok"], r.randrange(1, 4)), r.choice([0.05, 0.3]), r.randrange(30, 90), 100)} for n in range(r.randrange(1, 3))]
        k = L.base(runs, 100); m = {x: r.choice([0, 100, 5000, 30_000, 2_000_000]) for x in r.sample(["meta", "meta.2", "google", "x"], r.randrange(1, 5))}; g = {x: r.randrange(200) for x in m}
        out["guess"].append([runs, 100, k, m, 7, L.guess(k, m, 7), g, L.check(k, m, g)])
    return out


def talks():
    r, out = random.Random(4), []
    for _ in range(40):
        rows = [{"id": f"c{n}", "at": r.randrange(6), "why": r.choice([[], [], ["link"]]), **{k: r.random() < 0.3 for k in ("looked", "answered", "done", "hidden")}} for n in range(r.randrange(9))]
        out.append([rows, [m["id"] for m in I.ordered(rows)]])
    return out


def control():
    r, out = random.Random(8), {"may": [], "needs": [], "rules": [], "lowered": []}
    for role in (*O.C["roles"], "x"):
        for act in ("pause", "stop", "draft", "start", "budget", "resume", "undo", "rule", "settings"): out["may"].append([role, act, O.may(role, act)])
        for more in (-5, 0, 100, 101): out["needs"] += [[role, more, line, O.needs(role, more, line)] for line in (None, 0, 100)]
    for _ in range(200):
        days, now = {}, {}
        for d in range(100, 112):
            if r.random() < 0.8:
                for k in ("meta", "x"): s, n = now.get(k, [0, 0]); now[k] = [s + r.randrange(500), n + (r.random() < 0.3)]
                days[d] = copy.deepcopy(now)
        rule = {"if": r.choice(O.C["if"]), "over": r.choice([1, 300, 700, 1500]), "days": r.randrange(1, 9), "then": "tell"}; t = r.randrange(100, 114); out["rules"].append([rule, days, 100, t, O.hits(rule, days, 100, t)])
        a = [r.randrange(100, 9999), r.randrange(100, 9999), 100]; out["lowered"].append([a, O.lowered(*a)])
    return out


def manage():
    r, out = random.Random(21), {"state": [], "dear": [], "cells": [], "rows": []}
    for _ in range(200):
        t = r.choice([500, 5000]); c = {"start": r.choice([98, 100, 101]), "end": r.choice([99, 100, 120]), "total": t, "spent": r.choice([0, 100, 500]), **({"out": r.choice([100, 400, t])} if r.random() < 0.3 else {}), "stopping": r.random() < 0.1, "why": r.choice([[], [], ["busy"]]), "rows": [{"state": r.choice(["confirmed", "confirmed", "sent", "failed", "stopped"]), "hours": r.choice([[], [[[0, 1], 480, 1020]]])} for _ in range(r.randrange(1, 4))]}
        m = r.randrange(K.WEEK); out["state"].append([c, 100, m, M.state(c, 100, m)])
    for a in ([0, 0, 100], [100, 0, 100], [101, 0, 100], [500, 5, 100], [501, 5, 100], [9, 0, None]): out["dear"].append([a, M.too_dear(*a)])
    for x in ("a,b", 'a,"b, c",d', '"say ""hi""";x,y', "a\tb,c\t", "", "a;;b"): out["cells"].append([x, M.cells(x)])
    known = {"tiktok": "tiktok", "facebook": "meta", "instagram": "meta", "lynkomni": "lynkomni"}
    for t in ("Name,Words,Platforms,Budget,First,Last\nBread,Fresh bread,Facebook/TikTok,50,2026-12-26,2026-12-31\n\nMilk,,Mars + TikTok,1.5,2026-12-01,2026-12-31",
              "Bread\tFresh, warm\tfacebook, INSTAGRAM\t1,200.50\t2026-12-26\t2026-12-26\r\n\tx\t\tabc\t2026-13-01\t2027-01-01\r\n", "A,B,TikTok,2,2026-12-30,2026-12-29\nA,B,TikTok,0.99,2026-12-30,2028-12-29\nonly", ""): out["rows"].append([t, known, 20_812, M.rows(t, known, 20_812)])
    return out


def insight():
    r, out = random.Random(31), {"left": [], "why": [], "path": [], "share": [], "customers": []}; ks = ["meta", "google", "x"]; rc = random.Random(105)
    for _ in range(40): o = [{"by": rc.choice([*ks, ""]), "state": rc.choice(["confirmed", "confirmed", "returned"]), "first": rc.choice([True, False, None])} for _ in range(rc.randrange(45))]; out["customers"].append([o, N.customers(o)])
    for _ in range(40):
        some = lambda n: None if r.random() < 0.1 else r.randrange(n)  # noqa: E731
        o = [{"by": r.choice([*ks, ""]), "state": r.choice(["confirmed"] * 4 + ["returned"]), "value": some(9000), "goods": some(5000), "delivery": some(500), "fees": some(300), "tax": some(900)} for _ in range(r.randrange(15))]
        s = {k: r.randrange(9000) for k in r.sample(ks, r.randrange(1, 4))}; x = N.left(o, s); out["left"].append([o, s, x, N.best(x)])
    for _ in range(80):
        a, b = ({k: [r.choice([0, r.randrange(1, 90_000)]), r.choice([0, r.randrange(300)])] for k in r.sample(ks, r.randrange(4))} for _ in range(2)); w = N.why(a, b); n = sum(v[1] for v in a.values()); out["why"].append([a, b, w, n, N.says(w, n)])
        p = {k: {"seen": some_(r), "clicks": some_(r)} for k in r.sample(ks, r.randrange(4))}; out["path"].append([p, list(N.path(p))]); q = [r.randrange(500), r.randrange(900)]; out["share"].append([q, N.of_ten_thousand(*q)])
    return out


def plans():
    r, out = random.Random(40), {"shares": [], "released": [], "wrong": [], "first": [], "base": [], "grant": [], "together": [], "clashes": [], "ahead": []}
    def stretches(a, b): return [[x := r.randrange(a, b + 1), min(b, x + r.randrange(4)), r.randrange(2, 6)] for _ in range(r.randrange(4))]
    def hours(): return r.choice([[], [[r.sample(range(7), 3), 480, 1080]], [[[r.randrange(7)], 1320, 120]], [[[0, 1], 60, 61], [[5, 6], 0, 1440]]])
    for _ in range(60):
        a = 20_800 + r.randrange(60); b = a + r.randrange(40); busy = stretches(a, b); t = r.choice([100, 101, 9_999, 50_000, 123_457]); d = r.randrange(a - 3, b + 4)
        out["shares"].append([t, a, b, busy, P.shares(t, a, b, busy)]); out["released"].append([t, a, b, busy, d, 100, P.released(t, a, b, busy, d, 100)])
        w = [[r.randrange(a - 2, b + 3), r.randrange(a - 2, b + 3), r.randrange(0, 7)] for _ in range(r.choice([1, 2, 13]))]; out["wrong"].append([w, a, b, P.busy_wrong(w, a, b)])
        out["first"].append([d, P.first_of("day", d), P.first_of("month", d)]); days = {k: r.randrange(900) for k in r.sample(range(a, b + 5), r.randrange(4))}; out["base"].append([days, d, P.base(days, d)])
        rows = {}
        for n in range(r.randrange(1, 5)):
            base = r.randrange(900); mon = r.randrange(base + 1); spent = base + r.randrange(400); now = spent + r.choice([0, r.randrange(900)]); rows[f"c{n}"] = {"plan": now + r.choice([0, r.randrange(900)]), "now": now, "most": now + r.choice([0, 0, r.randrange(300)]), "spent": spent, "base": {"day": base, "month": mon}, "open": r.random() < 0.85}
        caps = {s: r.choice([None, 0, 500, 2_000, 9_000]) for s in P.SPANS}; out["grant"].append([rows, caps, P.grant(rows, caps)])
        x, y = hours(), hours(); out["together"].append([x, y, P.together(x, y)])
        camps = []
        for n in range(r.randrange(5)):
            s = 100 + r.randrange(20); e = s + r.randrange(15); camps.append({"id": f"c{n}", "start": s, "end": e, "of": r.choice(["", "", "t"]), "total": r.randrange(100, 9_999), "busy": stretches(s, e), "groups": [{"places": r.sample(PL[:5], r.randrange(1, 4)), "countries": r.sample(["CM", "RW", "FR"], r.randrange(1, 3)), "near": r.choice(["", "", "Buea", "buea ", "Limbe"]), "hours": hours()} for _ in range(r.randrange(1, 3))]})
        out["clashes"].append([camps, P.clashes(camps)]); out["ahead"].append([camps, 98, 28, P.ahead(camps, 98, 28)])
    return out


def world():
    r, out = random.Random(95), {"waves": [], "went": [], "step": [], "host": [], "brand": [], "words": []}; land = ["CM", "RW", "FR", "KE", "JP"]
    for _ in range(80):
        n, after, v = r.choice([0, 1, 2, 3, 4]), 0, []
        for k in range(n): v.append({"countries": r.sample(land, r.choice([0, 1, 1, 2])), "after": after if r.random() < 0.9 else 3, "weight": r.choice([1, 1, 2, 5, 0] if r.random() < 0.3 else [1, 2])}); after += r.randrange(0, 5)
        t, d = r.choice([150, 1_000, 9_999]), r.choice([3, 8, 30]); out["waves"].append([v, t, d, W.waves_wrong(v, t, d), list(W.money(t, v).values())])
        x = {"spent": r.choice([0, 100, 500]), "results": r.choice([0, 1, 4]), "states": r.choice([["confirmed", "failed"], ["failed", "failed"], ["sent"], []]), "stopped": r.random() < 0.1}; m = r.choice([None, 100, 125, 499]); out["went"].append([x, m, W.went(x, m)])
        a = [v, r.randrange(5), 100, r.randrange(99, 112), r.choice(["", "", "dear"]), r.random() < 0.3]; out["step"].append([*a, W.step(*a)])
        b = {"must": r.sample(["Bakery", "ÉTÉ", "Since 1990"], r.randrange(3)), "never": r.sample(["Best", "cheap", "été"], r.randrange(3)), "sites": r.sample(["bread.example", "x.example"], r.randrange(3)), "most": {k: r.choice([500, 2_000]) for k in r.sample(land, r.randrange(3))}}
        a = [b, r.sample(["The best bakery", "L\u2019été", "since 1990", "fresh"], r.randrange(1, 4)), r.choice(["", "https://bread.example/a", "https://shop.bread.example", "https://evilbread.example/", "https://bread.example@x.org/"]), r.sample(land, r.randrange(1, 3)), 600, {"CM": 1_500}]; out["brand"].append([*a, W.brand_wrong(*a)])
    for u in ("https://A.example", " https://a.example:80/x?y", "http://a.example", "https://a.example@b.example/", "https://a_b.example", "x", "https://a.example?q"): out["host"].append([u, W.host(u)])
    for u in ("One\n two \n\nOne\nTwo", "", "\n".join(f"w{n}" for n in range(60))): out["words"].append([u, W.words(u)])
    return out


def shared():
    r, out = random.Random(154), {"wrong": [], "owed": [], "bills": []}
    for _ in range(80):
        ks = [f"s{n}" for n in range(r.randrange(1, 9))]; parts = {k: r.choice([1, 1, 2, 40, 60, 0] if r.random() < 0.2 else [1, 2, 60]) for k in ks}; most = {k: r.choice([1, 500, 3_000]) for k in r.sample(ks, r.randrange(len(ks)))}; p = r.choice([*ks, "s0", "x"])
        out["wrong"].append([p, parts, dict(most), S.wrong(p, parts, most)]); good = {k: max(1, n) for k, n in parts.items()}; cuts = [[r.randrange(20_000), {k: good[k] for k in r.sample(ks, r.randrange(1, len(ks) + 1))}] for _ in range(r.randrange(1, 4))]
        most.pop("s0", None); o = S.owed(cuts, "s0", most); out["owed"].append([cuts, "s0", most, o]); b = {k: max(0, n + r.choice([0, -200, 3, -n])) for k, n in o.items() if r.random() < 0.8}; e = r.random() < 0.3; out["bills"].append([o, b, "s0", e, S.bills(o, b, "s0", e)])
    return out


def lifts():
    r, out = random.Random(115), {"pairs": [], "wrong": [], "luck": [], "spread": [], "result": []}
    for _ in range(40):
        u = {f"p{n}": r.randrange(60) for n in range(r.randrange(2, 24))}; out["pairs"].append([u, "seed1", X.pairs(u, "seed1")]); out["wrong"].append([u, r.choice([7, 28, 200]), r.choice([7, 14, 91]), None]); a = out["wrong"][-1]; a[3] = X.wrong(*a[:3])
        d = [r.choice([-1, 1]) * r.randrange(1, 9) for _ in range(r.randrange(1, 14))]; out["luck"].append([d, X.luck(d)]); out["spread"].append([d, 500, X.spread(d, 500)])
        k = r.choice([5, 8, 12, 20]); up = r.choice([0, 0, 6, -5]); rows = []
        for _ in range(k): b = r.randrange(10, 40); rows.append([b + r.randrange(3), max(0, b // 2 + up + r.randrange(6)), b, b // 2 + r.randrange(6)])
        out["result"].append([rows, 28, 14, 50_000, X.result(rows, 28, 14, 50_000)])
    return out


def some_(r): return None if r.random() < 0.2 else r.randrange(5000)


def areas():
    r2, r, out = random.Random(320), random.Random(151), {k: [] for k in ("rows", "turn", "sent", "payers", "order", "changed", "own", "advice")}; full = B.listed(); pl = ["meta", "google", "tiktok", "linkedin", "x"]; now = lambda: [a for a in full if a["platform"] in ("lynkomni", *pl)]  # noqa: E731
    out["listed"] = full; groups = sorted({a["group"] for a in full})
    for _ in range(60):
        live = r.sample(pl, r.randrange(6)); c = {"plan": r.choice(F.R["tiers"]), "live": live, "mine": r.sample(live, r.randrange(len(live) + 1)), "refused": r.sample(["video", "search"], r.randrange(2)), "on": r.random() < 0.8, "lands": r2.sample(["RW", "JP", "US", "KE"], r2.randrange(3)), "locked": r.sample(["meta:threads", "group:screens", "tiktok"], r.randrange(2))}
        c["ask"] = r2.sample(c["mine"], r2.randrange(len(c["mine"]) + 1)); c["booked"] = [k for k in c["mine"] if k not in c["ask"] and r2.random() < 0.5]; c["cannot"] = r2.sample([*pl, "lynkomni"], r2.randrange(3))
        b = {"files": r.choice([[], [{"w": 1080, "h": 1080}], [{"w": 1080, "h": 1920, "ms": 9000}], [{"w": 200, "h": 200}]]), "words": r.choice([{}, {"text": ["Fresh bread"], "headline": ["Bread"], "description": ["At six"]}, {"text": ["x" * 91]}]), "products": r.choice([[], ["p1"]]), **({"post": True} if r2.random() < 0.3 else {})}
        off = r.sample([a["id"] for a in now()], r.randrange(5)) + [f"group:{g}" for g in r.sample(groups, r.randrange(3))]
        x = B.rows(now(), b, c, off); side = r.choice(B.SIDES); ids = B.chosen(x, side); fs = r.sample(list(F.FORMAT), 60); out["rows"].append([b, c, off, x, side, ids]); out["sent"].append([ids, fs, B.sent(now(), ids, fs)])
        what, on = r.choice([a["id"] for a in now()] + [f"group:{g}" for g in groups]), r.random() < 0.5; out["turn"].append([off, what, on, B.turn(now(), off, what, on)])
        a, z = [r.sample(now(), len(now()) - r.randrange(4)) for _ in "ab"]; out["changed"].append([[q["id"] for q in a], [q["id"] for q in z], off, B.changed(a, z, off)])
    for _ in range(80):
        w = {k: r.randrange(0, 5) for k in r.sample(["lynkomni", *pl], r.randrange(1, 6))}; t, paid = r.choice([1, 500, 10_000, 99_999]), r.choice([0, 300, 5_000, 10**6]); out["payers"].append([t, w, paid, B.payers(t, w, paid)])
        ks = list(w); known = {k: [r.randrange(1, 9000), r.choice([0, 3, 9, 27])] for k in ks if r.random() < 0.7}; fit = {k: r.randrange(3) for k in ks if r.random() < 0.8}; o = B.best_first(ks, known, fit); out["order"].append([ks, known, fit, o, t, B.begin(t, o), B.newcomer(t, 100)])
        st = r.sample(list(B.S), r.randrange(1, 6)); ix = [r.choice([30, 55, 100, 120]) for _ in range(r.randrange(3))]; room = r.choice([None, {"places": 900, "screens": 50}]); out["own"].append([t, st, ix, room, B.own_estimate(t, st, ix, room)]); out["advice"].append([known, [k for k in ks if k != "lynkomni"], B.advice(known, [k for k in ks if k != "lynkomni"])])
        ids = r.sample([a["id"] for a in now()], r.randrange(1, 14)); rd = r.sample(list(F.FORMAT), 50); own = list(K.C["own"]); g = r.choice(list(F.R["goals"])); out.setdefault("best", []).append([ids, rd, own, g, B.best(now(), ids, rd, own, g)])
        mu = {k: r.choice(["less", "more"]) for k in ks if r.random() < 0.3}; out.setdefault("share", []).append([t, o, mu, paid, B.share(t, o, mu, paid, 100, 100)])
        cs = B.share(t, o, mu, paid, 100, 100)[0]; tp = {k: r.choice([100, 350, 2_000, t]) for k in cs if r.random() < 0.5}; out.setdefault("capped", []).append([cs, tp, B.capped(cs, tp)])
    nm = {"receipt_footer": "Receipts", "tiktok": "TikTok", "group:screens": "On screens in shops", "group:receipts": "On receipts", "x": "X"}; sd = {"in": "On LynkOmni", "out": "Outside LynkOmni", "all": "Everywhere"}
    out["words"] = [[w, nm, sd, B.by_words(w, nm, sd)] for w in ("Everywhere except on receipts", "only  TikTok", "Outside LynkOmni but not tiktok", "good morning", "on lynkomni", "", "Everywhere except X", "everywhere, next to tiktok videos", "ทุกที่TikTok")]
    x = [e[4] for e in out["own"][:9]]; out["together"] = [x, B.together(x)]
    return out


def lent():
    r, out = random.Random(152), []
    for _ in range(25):
        price = r.choice([200, 330, 700]); q, now, steps = E.Lent(r.choice([5_000, 90_000, 400_000]), price), 1000, []
        for n in range(60):
            now += r.choice([0, 30, 400, 3000]); do = r.choice(["lend", "lend", "seen", "seen", "seen", "untick", "until"]); k, p = f"l{r.randrange(12)}", r.choice(["stop_board", "pos_idle"])
            a = [now, k, f"s{r.randrange(6)}", p, r.choice([None, 5])] if do == "lend" else [now, k, r.randrange(5), r.randrange(80), r.random() < 0.3] if do == "seen" else [p, r.random() < 0.5] if do == "untick" else [p, now]
            res = getattr(q, do)(*a); assert q.paid + q.held() <= q.budget; steps.append([do, a, res, q.paid, q.free, q.held()])
        out.append([q.budget, price, steps])
    return out



def credits():
    r, out = random.Random(15), []
    for _ in range(80): t = [[r.choice(["a.google", "b.meta", "c.x"]), r.randrange(0, 500)] for _ in range(r.randrange(13))]; c, d = r.randrange(1, 20_000_000), r.randrange(300, 520); out.append([t, c, d, {k: CR.credit(t, k, c, d) for k in CR.RULES}])
    return out


def mixes():
    r, out = random.Random(13), []
    for n in (60, 78, 104, 104, 130):
        s = {k: [r.randrange(0, 300_000) for _ in range(n)] for k in ("a", "b", "c")}; s["d"] = [5_000] * n; s["e"] = [2 * v + r.randrange(500) for v in s["a"]] if n == 130 else [r.randrange(0, 90_000) for _ in range(n)]
        y = [int(1_500_000 + 3 * s["a"][t] + s["b"][t] // 2 + (s["b"][t - 1] // 4 if t else 0) + 4 * s["e"][t] + r.gauss(0, 50_000)) for t in range(n)]; out.append([s, y, MX.mix(s, y)])
    return out



def letters():
    """Ten people, sixty days, three offers: who may hear what, and how a request that was never taken is given back."""
    r, p, out = random.Random(36), LE.Post(), []
    for _ in range(600):
        d, w, o = 20_000 + len(out) // 10, r.randrange(10), r.choice("abc"); why = p.why(o, str(w), d); did = ""
        if not why:
            was = p.got(o, str(w), d); did = "got"
            if r.random() < 0.2: p.back(o, str(w), was); did = "back"
        out.append([o, str(w), d, why, did])
    return {"steps": out, "ways": [[y, m, LE.way(y, m)] for y in ([], ["email"], ["text"], ["email", "text"]) for m in (True, False)]}



def phone():
    """Sixty calls from a phone with buttons, any keys at all; the PIN 4719 is right, the third wrong one locks."""
    r, out = random.Random(38), []; names = {"new": "New ad", "mine": "Your ads", "stop": "Stop"}; items = [[f"L{n}", f"Bread {n}"] for n in range(6)]
    for q in range(60):
        ads = [["a1", "Bread"], ["a2", "Beds"]][:q % 3]; tries = [0]
        def pin(t): tries[0] += t != "4719"; return "ok" if t == "4719" else "locked" if tries[0] > 2 else "wrong"
        ctx = {"names": names, "items": items, "ads": ads, "money": lambda c: f"${c // 100}.{c % 100:02d}", "one": lambda i: {"spent": 310, "most": 1_400, "state": "on" if i == "a1" else "off"}, "left": 2, "pin": pin}
        s, steps, keys = PH.start(), [], ["1", "1", "2", "2", "4719"] if q % 4 == 0 else ["2", "1", "1"] if q % 4 == 1 else []
        for n in range(12):
            k = keys[n] if n < len(keys) else r.choice(["0", "1", "2", "3", "4", "9", "00", "4719", "1111", "", "x"]); s, end, act = PH.step(s, k, ctx); steps.append([k, s, end, act, PH.page(s, ctx)])
            if end: break
        out.append([ads, steps])
    return out



def cut_out():
    r, out = random.Random(4), {"place": [], "shorter": []}
    for _ in range(300):
        w, h, s = r.randrange(300, 5_000), r.randrange(300, 5_000), r.choice(sorted(F.R["ratios"])); keep = [[x := r.randrange(w - 20), y := r.randrange(h - 20), r.randrange(1, w - x + 1), r.randrange(1, h - y + 1)] for _ in range(r.randrange(4))]
        p = CT.place(s, w, h, keep); out["place"].append([s, w, h, keep, p, [CT.seen(p, k) for k in keep]])
    for _ in range(120):
        t, lines = 0, []
        for n in range(r.randrange(7)): a = t + r.randrange(0, 1_500); z = a + r.randrange(400, 5_000); lines.append([a, z, f"line {n}"]); t = z
        ms = t + r.randrange(1, 4_000); least, most = r.choice([(5_000, 6_000), (6_000, 15_000), (10_000, 60_000)]); must = r.choice([None, lines[-1][:2] if lines else None]); out["shorter"].append([ms, least, most, lines, must, CT.shorter(ms, least, most, lines, must)])
    return out



def knee_cases():
    r, out = random.Random(212), []
    for q in range(60):
        runs = []
        for c in range(r.randrange(1, 3)):
            days, now = {}, {}
            for d in range(100, 160):
                for k in ("meta", "google"):
                    if r.random() < 0.85: s, n = now.get(k, [0, 0]); x = r.randrange(300, 6_000); full = x if q % 3 else min(x, 1_500); now[k] = [s + x, n + sum(r.random() < 0.25 for _ in range(full // 60))]
                days[d] = copy.deepcopy(now)
            runs.append({"id": f"c{c}", "days": days})
        out.append([runs, 160, L.knees(runs, 160)])
    return out


def ready_cases():
    r = random.Random(94); names = ["Bread", "bread", "  Milk  1 l ", "", None, "FRESH ORANGE JUICE", "x" * 151, "طازج", "Ñandú", "OK"]
    goods = [[{"id": f"p{i}", "name": r.choice(names), "cents": r.choice([None, 0, 250]), "left": r.choice([None, 0, 4]), "photo": r.choice([None, False, True])} for i in range(r.randrange(1, 7))] for _ in range(60)]
    days = [([[r.randrange(80, 260), r.random() < 0.3] for _ in range(r.randrange(0, 9))], r.randrange(90, 160)) for _ in range(60)]
    sites = ["example.com", "https://www.Example.com/page?x=1", "shop.example.co.uk:8080", "news", "", "a..b", "-a.com", "a-.com", "http://", "exa mple.com", "xn--p1ai.xn--p1ai", "1.2.3.4", "WWW.a.b", "a.b"]
    return {"goods": [[g, Y.doctor(g)] for g in goods], "days": [[d, t, Y.seasons(d, t)] for d, t in days], "sites": [[s, Y.site(s)] for s in sites], "avoid": [[c, Y.avoid(c)] for c in ([], ["news", "x"], ["religion", "alcohol", "adult"])]}



def choice_cases():
    r = random.Random(212); ps = [*CH.R["platforms"], "naver"]; goals = ["", *F.R["goals"]]; lands = ["US", "JP", "CM", "DE"]; out = {"ways": [], "offered": [], "who": []}
    for _ in range(400): p, c, g, l = r.choice(ps), r.choice([*CH.CHOICES, "made up"]), r.choice(goals), r.sample(lands, r.randrange(0, 3)); out["ways"].append([p, c, g, l, CH.way(p, c, g, l)])
    for _ in range(30): a = [r.sample(ps, r.randrange(1, 5)), r.choice(goals), r.sample(lands, r.randrange(0, 3)), r.choice(["", "where", "who"])]; out["offered"].append([a, CH.offered(*a)])
    for _ in range(200):
        who = {"countries": r.sample(lands, r.randrange(1, 3))}
        for c in r.sample(CH.R["choices"], 4):
            if c["field"] == "countries": continue
            who[c["field"]] = r.choice([{"place": "Huye", "km": r.choice([1, 12, 81])}, [{"place": "Huye", "km": k} for k in r.sample([1, 12, 81], 2)]]) if c["id"] == "pin" else True if c["id"] == "adults" else [{"kind": k, "cc": "US", "name": "x"} for k in r.sample(["region", "city", "postcode", "pin", "country"], 2)] if c["id"] == "places_out" else ["x"] * r.choice([0, 1, 201, 251])
        for f, v in (("age", [r.choice([18, 21, 25, 35]), r.choice([None, 34, 54, 64])]), ("devices", r.sample(CH.R["people"]["devices"], 2)), ("systems", ["ios"]), ("knows", {"how": ["video"], "days": 30}), ("channels", {"in": ["@a.b"]})):
            if f in who: who[f] = v
        p, g = r.choice(ps), r.choice(goals); out["who"].append([p, who, g, CH.misses(p, who, g), CH.hints(p, who, g)])
    P = CH.R["people"]; out["turn"], out["wrong"] = [], []; out["channel"] = [[t, CH.channel(t)] for t in ("@bakery.tv", "https://www.youtube.com/@bakery.tv/", "youtu.be/dQw4w9WgXcQ?t=3", "https://m.youtube.com/watch?v=dQw4w9WgXcQ&x=1", "bakery", "@a", "https://evil.example/@bakery", "")]
    some = lambda l, n=4: r.sample(l, r.randrange(1, min(n, len(l)) + 1))  # noqa: E731
    for _ in range(500):
        L = some(lands); row = lambda k: {"cc": r.choice(L), "name": f"n{r.randrange(99)}", **({"place": "p", "km": r.choice([1, 5, 20, 80]), "at": None} if k == "pin" else {})}  # noqa: E731
        who = {"countries": L}
        for k, f in (("region", "regions"), ("city", "cities"), ("postcode", "postcodes"), ("pin", "near")):
            if r.random() < 0.3: who[f] = [row(k) for _ in range(r.randrange(1, 4))]
        if r.random() < 0.4: who["places_out"] = [{"kind": (k := r.choice(["region", "city", "postcode", "pin"])), **row(k)} for _ in range(r.randrange(1, 3))]
        for f, v in (("age", [r.randrange(18, 66), r.choice([None, 24, 40, 54, 64])]), ("gender", ["women"]), ("interests", some(P["interests"])), ("jobs", some(P["jobs"])), ("devices", some(P["devices"])), ("systems", some(P["systems"], 1)), ("words", ["bread", "cake"]), ("adults", True), ("hashtags", ["bread"]), ("acts", {"how": ["liked"], "days": 7}), ("alone", True), ("venues", ["beach"]), ("said", ["bread"]), ("words_out", ["free"] if r.random() < 0.7 else [f"w{n}" for n in range(201)]), ("fans", ["@kofare"]), ("events", [{"id": f"e{n}", "name": f"E{n}", "start": 100 + 30 * n, "end": 101 + 30 * n} for n in range(r.randrange(1, 4))])):
            if r.random() < 0.25: who[f] = v
        if r.random() < 0.5: who["run"] = [(a := r.randrange(60, 200)), a + r.randrange(20)]
        if r.random() < 0.2: who.update(about=r.choice(["homes", "loans", "jobs"]), permits=r.choice([[], ["x"]]))
        p, g = r.choice([*ps, "x", "x"]), r.choice(goals); out["turn"].append([p, who, g, *CH.turn(p, who, g)])
        bad = dict(who)
        for f, v in (("age", [r.choice([17, 18, 30, 66]), r.choice([None, 20, 65])]), ("gender", r.choice([["men"], ["women", "men"], []])), ("interests", ["food", r.choice(["food", "health", "travels"])]), ("words", [r.choice(["", "bread", "x" * 81])]), ("knows", r.choice([{"how": ["video"], "days": 30}, {"how": [], "days": 3}, {"how": ["form"], "days": 0}])), ("similar", r.choice([[], ["l1"]])), ("devices", ["fridge"]), ("channels", r.choice([{}, {"in": ["@abc"]}, {"out": ["abc"]}, {"in": ["@abc"], "x": []}])), ("topics", r.choice([["#bread"], [" "]])), ("acts", r.choice([{"how": ["liked"], "days": 7}, {"how": ["liked"], "about": ["food"], "days": 15}, {"how": [], "days": 7}, {"how": ["shared"], "days": 9}, {"how": ["liked"], "about": ["health"], "days": 7}])), ("venues", r.choice([["beach"], ["church"], ["mall", "gym"], []])), ("hashtags", r.choice([["bread"], ["ரொட்டி", "ሰላም"], ["#bread"], ["a b"], ["x" * 81]]))):
            if r.random() < 0.3: bad[f] = v
        out["wrong"].append([bad, CH.people_wrong(bad)])
    for bad in ({"wifi": True}, {"wifi": "yes"}, {"carriers": ["MTN", "Airtel"]}, {"carriers": ["MTN", "MTN"]}, {"carriers": [" "]}, {"carriers": [f"c{n}" for n in range(21)]}, {"phone_price": [200, None]}, {"phone_price": [0, None]}, {"phone_price": [0, 500]}, {"phone_price": [250, 250]}, {"phone_price": [225, 500]}, {"phone_price": [100, 1050]}, {"phone_price": [100]}): out["wrong"].append([bad, CH.people_wrong(bad)])
    for bad in ({"said": ["a"] * 2}, {"said": [f"w{n}" for n in range(201)]}, {"words_out": ["x" * 81]}, {"words_out": ["é" * 80]}, {"fans": ["kofare", "@a_b"]}, {"fans": ["a b"]}, {"events": []}, {"events": [{"id": "a", "name": "A", "start": 2, "end": 1}]}, {"events": [{"id": "a", "name": "A", "start": 1, "end": 1}]}): out["wrong"].append([bad, CH.people_wrong(bad)])
    out["handle"] = [[t, CH.handle(t)] for t in ("@Kofare_1", " kofare ", "https://x.com/Kofare/", "https://twitter.com/@a", "http://x.com/a", "a b", "x" * 16, "", "é")]; out["beside"] = [[p, a, *CH.beside(p, a)] for p in ("x", "google", "tiktok", "reddit") for a in ({}, {"words": ["war"]}, {"accounts": ["@a"], "level": "strict"}, {"level": "usual"})]
    out["open_days"] = [[e, a, b, CH.open_days("x", e, a, b)] for e in ([{"id": "a", "name": "A", "start": 130, "end": 132}], [{"id": "a", "name": "A", "start": 130, "end": 132}, {"id": "b", "name": "B", "start": 150, "end": 150}]) for a, b in ((100, 200), (120, 140), (100, 129))]
    out["money"], out["learning"], out["send_at"], out["changes"] = [], [], [], []
    bid = lambda: r.choice([None, {"how": "most"}, *({"how": h, "n": r.choice([0, 1, 90, 150, 400, 5_000, 200_000])} for h in ("each", "top", "back", "win"))]); often = lambda: r.choice([None, {"times": r.choice([0, 1, 3, 20, 21]), "days": r.choice([1, 7, 30])}])  # noqa: E731
    for _ in range(300): c = {"goal": r.choice(goals), "bid": bid(), "often": often()}; out["money"].append([c, CH.money(c), CH.money_wrong(c, 5_000)])
    for p in [*CH.R["platforms"], "naver"]:
        for n, d_ in ((0, 0), (0, 6), (12, 3), (49, 7), (49, 13), (49, 14), (50, 2), (0, 7)): out["learning"].append([p, n, d_, CH.learning(p, n, d_)])
    for n, last, now in ((0, 1_000, 1_100), (5, 1_000, 1_100), (5, 1_000, 87_399), (5, 1_000, 87_400), (5, 1_000, 200_000)): out["send_at"].append([n, last, now, CH.send_at(n, last, now)])
    for _ in range(300):
        a, b = ({"bid": bid(), "often": often()} for _ in range(2)); u, v = ({"countries": some(lands), **({"lists": some(["l1", "l2"])} if r.random() < 0.3 else {}), **({"places_out": [{"kind": "city", "cc": "US", "name": r.choice("ab")}]} if r.random() < 0.4 else {})} for _ in range(2))
        out["changes"].append([a, b, CH.cheaper(a, b), u, v, CH.leaves(u, v)])
    out["fair"], out["looks"] = [], []; words = [w for k in CH.FAIR["kinds"] for w in CH.FAIR["words"][k]]
    for _ in range(400):
        L = some([*lands, "GB", "GH"]); who = {"countries": L, **({"about": r.choice([*CH.FAIR["kinds"], "none"])} if r.random() < 0.9 else {})}
        for f, v in (("age", [r.choice([18, 20]), r.choice([None, 40])]), ("gender", ["men"]), ("interests", some(["food", "wedding"])), ("postcodes", [{"cc": L[0], "name": "1"}]), ("places_out", [{"kind": "city", "cc": L[0], "name": "x"}]), ("similar", ["l1"]), ("lists", ["l1"]), ("lists_out", ["l2"]), ("near", r.choice([{"place": "p", "km": r.choice([5, 17, 25])}, [{"cc": r.choice(L), "place": "p", "km": r.choice([5, 17, 25])}]]))):
            if r.random() < 0.25: who[f] = v
        p, g = r.choice(ps), r.choice(goals); out["fair"].append([p, who, CH.shuts(who), CH.fair(p, who), g, *CH.turn(p, who, g)])
    for n, w in enumerate(words):
        t = [w, w.upper() if w.isascii() else w, "x" + w, f"Hello {w}."][n % 4]; out["looks"].append([[t], CH.looks([t])])
    out["looks"] += [[["Fresh", "bread"], ""], [["Offre d\u2019emploi"], "jobs"], [[], ""]]
    return out



PLACES = [{"id": "l1", "kind": "city", "cc": "CM", "names": ["Douala", "دوالا", "Duala"], "at": [4_050_000, 9_700_000]}, {"id": "l2", "kind": "pin", "cc": "CM", "names": ["Bépanda Marché", "Bepanda market", "سوق بيباندا"], "at": [4_068_000, 9_726_000]},
          {"id": "l3", "kind": "pin", "cc": "NG", "names": ["Kofare", "Koffaré", "Gofare"], "at": [9_280_000, 12_450_000]}, {"id": "l4", "kind": "pin", "cc": "CM", "names": ["Kofare"], "at": [9_310_000, 13_390_000]}, {"id": "l5", "kind": "region", "cc": "CM", "names": ["Littoral"], "at": [4_200_000, 9_900_000]}]



def towns():
    """LynkMap's own larger towns, four in each country, with the names they had before: what the page finds before the cloud's full search answers."""
    s = open(os.path.join(ROOT, "ts/src/mapsample.generated.ts"), encoding="utf-8").read(); pick = lambda k: json.loads(json.loads(s.split(f"export const {k}", 1)[1].split("= ", 1)[1].split(";\n", 1)[0]))  # noqa: E731
    old = {k: [x[0] for x in v] for k, v in pick("MS_NAMES")["t"]}; out, n = [], {}
    for name, cc, lon, lat, *_ in pick("MS_TOWNS")["t"]:
        n[cc] = n.get(cc, 0) + 1
        if n[cc] <= 4: out.append([cc, lat, lon, name, *[x for x in old.get(f"{name}|{cc}", []) if x != name]])
    return out


def where_cases():
    r = random.Random(161); out = {"index": PLACES, "find": [], "paste": [], "lists": [], "inside": [], "size": []}
    for t in ["douala", "Duala", "دوالا", "bepanda", "Bepnada market", "kofare", "gofare", "Kofrae", "x", "", "litoral", "سوق بيباندا", "marche"]:
        for c in ([], ["CM"]): out["find"].append([t, c, WH.find(PLACES, t, c)])
    lines = ["Douala, 20 km", "Douala", "-Bepanda market", "DE 10115", "10115", "SW1A 1AA", "FR-75001", "Kofare", "Koffaré", "Douala 5 mi", "Douala, 90", "nowhere", "Dualla", "CM", "\u2212Littoral", "دوالا، ٢٠", "Duala, ٢٠ km", "Douala"]
    for _ in range(40): t, c = "\n".join(r.sample(lines, r.randrange(1, 8))), r.sample(["CM", "DE", "NG"], r.randrange(0, 3)); out["paste"].append([t, c, *WH.pasted(t, PLACES, c, ["CM", "DE", "FR", "GB", "NG"])])
    one = lambda: {"kind": (k := r.choice(["country", "region", "city", "postcode", "pin"])), "cc": (c := r.choice(["CM", "DE"])), "name": f"{c}{(n := r.randrange(3))}", "id": f"{k}{c}{n}", "at": [1_000_000, 2_000_000] if k == "pin" else None, "km": r.choice([0, 9, 81]) if k == "pin" else None, "out": r.random() < 0.3}  # noqa: E731
    for _ in range(60):
        l, steps = [], [one() for _ in range(r.randrange(1, 6))]
        for x in steps: l = WH.put(l, x)
        out["lists"].append([steps, l, WH.who(l), WH.wrong(l)])
    for _ in range(12):
        y, x = r.choice([0, 4_050_000, -35_000_000, 60_000_000]), r.choice([9_700_000, 179_950_000, -70_000_000]); d = r.choice([20_000, 120_000, 900_000])
        pts = [[y + r.randrange(d // 2, d), x], [y, x + r.randrange(d // 2, d)], [y - r.randrange(d // 2, d), x], [y, x - r.randrange(d // 2, d)]]; pts = [[a, b - 360_000_000 if b > 180_000_000 else b] for a, b in pts]; out["inside"].append([pts, *WH.inside(pts)])
    for _ in range(60): p = r.choice([None, [r.randrange(900), 999], [k := r.randrange(1000, 90_000), k * 2]]); s = r.choice([None, [k := r.choice([10, 900, 50_000, 4_000_000]), k * 3]]); out["size"].append([p, s, WH.verdict(p, s)])
    return out



def detail_cases():
    r, out = random.Random(222), {k: [] for k in ("parts", "video", "judged", "days", "counted", "margin", "aim", "moves")}; keys = {"age": ["18-24", "25-34", "65+", "x"], "gender": ["women", "men", "unknown", "y"], "device": ["phone", "tv", "z"], "hour": ["0", "9", "10", "23", "24"], "country": ["RW", "DE", "rw", "XYZ"], "town": ["Huye", "Kofare", "", "x" * 101], "shown": ["meta:instagram", "meta:facebook/feed", "meta:facebook/moon", "moon", "tiktok"], "search": ["fresh bread", "call 0788 123 456", "a@b.example", "ዳቦ"]}
    for k, ks in keys.items():
        for _ in range(12): rows = {x: [r.randrange(9_000), r.choice([None, 0, 2, 5, 40, 80])] for x in r.sample(ks, r.randrange(1, len(ks) + 1))}; a = [k, rows, r.randrange(30_000), r.choice([0, 30, 150])]; out["parts"].append([a, D.parts(*a)])
    for _ in range(20): v = sorted((r.randrange(900) for _ in range(5)), reverse=r.random() < 0.8); out["video"].append([v, D.video(v)]); a = [r.choice(["meta", "google", "tiktok"]), {x: r.randrange(5) for x in r.sample(["fit", "pull", "page"], r.randrange(4))}, r.choice([None, 499, 500])]; out["judged"].append([a, D.judged(*a)])
    for p in ("meta", "google", "tiktok", "x"):
        for a in ([7, 1], [1, 0], [28, 7], [90, 30], [14, 1], [91, 1]): out["days"].append([[p, *a], D.days_ok(p, *a)])
    for _ in range(30): d, past = 100, []; [past.append([d := d + r.randrange(4), r.choice([1, 7]), r.randrange(2)]) for _ in range(r.randrange(1, 5))]; a = 96 + r.randrange(16); b = a + r.randrange(6); out["counted"].append([[past, a, b], D.counted(past, a, b)])
    for _ in range(30): o = [{"state": r.choice(["confirmed"] * 5 + ["returned"]), "value": 4_000, "goods": r.choice([1_800, 2_600, 5_000]), "delivery": 300, "fees": 100, "tax": r.choice([200, 200, 200, None])} for _ in range(r.choice([5, 14, 40]))]; m = D.margin(o); out["margin"].append([o, m]); a = [m, r.choice([1, 50, 100]), r.randrange(30), r.randrange(40)]; out["aim"].append([a, D.aim(*a)])
    for _ in range(20): a = [r.choice([None, 100, 105]), r.choice([None, 90, 94, 110, 111, 115, 116])]; out["moves"].append([a, D.moves(*a)])
    return out



def fact_cases():
    r, out = random.Random(200), {"loose": [], "answer": []}; shelf = {"p1": "1,000 RWF", "p2": "$2.50"}
    for t in ("Only 500 RWF", "$5 today", "20% off", "5 \u20ac each", "{price:p1} each", "Open since 1998", "Call 5 days a week", "500 frw", "RWF500", "frw500a", "\u20a65,000", "7 Uhr"): out["loose"].append([t, AF.loose_price(t), AF.priced(t)])
    fs = ["We bake at six every morning.", "A white bread costs {price:p1}.", "Brown bread costs {price:p2}.", "We deliver in Huye on Sundays.", "\u30d1\u30f3\u306f\u6bce\u671d\u516d\u6642\u306b\u713c\u304d\u307e\u3059\u3002", "\u0baa\u0bc1\u0ba4\u0bbf\u0baf \u0bb0\u0bca\u0b9f\u0bcd\u0b9f\u0bbf \u0b95\u0bbe\u0bb2\u0bc8 \u0b86\u0bb1\u0bc1 \u0bae\u0ba3\u0bbf\u0b95\u0bcd\u0b95\u0bc1.", "Cake is {price:p9}.", "\u041c\u044b \u043f\u0435\u0447\u0451\u043c \u0445\u043b\u0435\u0431 \u0432 \u0448\u0435\u0441\u0442\u044c."]
    qs = ["How much is white bread?", "How much is BROWN bread?", "Sunday in huye?", "\u6bce\u671d\u4f55\u6642\u306b\u713c\u304d\u307e\u3059\u304b", "\u0bb0\u0bca\u0b9f\u0bcd\u0b9f\u0bbf \u0b8e\u0baa\u0bcd\u0baa\u0bcb\u0ba4\u0bc1?", "\u0425\u043b\u0435\u0431?", "Is it halal?", "", "cake", "we at a"]
    for _ in range(60): f = r.sample(fs, r.randrange(1, 8)); q = r.choice(qs); out["answer"].append([f, q, shelf, AF.answer(f, q, shelf.get)])
    return out


def shopsum_cases():
    r, out = random.Random(192), []
    for _ in range(80):
        o = [{**{k: r.choice([None if k in SS.COSTS else 0, r.randrange(5_000)]) for k in ("paid", "tax", "help", "back", "coupon", *SS.COSTS)}, "own": r.random() < 0.3} for _ in range(r.randrange(6))]
        if r.random() < 0.6: o = [{**x, **{k: x[k] or 0 for k in SS.COSTS}} for x in o]
        a = [r.randrange(20_000), r.randrange(20_000), r.choice([0, r.randrange(1, 6_000)]), o]; out.append([a, SS.three(*a)])
    return {"three": out}


def better_cases():
    r = random.Random(218); out = {k: [] for k in ("areas", "same", "times", "tired", "worked", "look", "tell")}; hours = lambda: r.choice([[], [[[0, 1], 60, 600]], [[[0, 2, 4], 0, 1440], [[6], 0, 720]], [[[1, 3, 5], 0, 1440], [[6], 720, 1440]]])  # noqa: E731
    def who():
        w = {"countries": r.sample(["RW", "KE", "UG"], r.randrange(1, 3))}
        for f, v in (("age", r.choice([[18, 24], [25, 40], [35, None]])), ("gender", [r.choice(["women", "men"])]), ("interests", r.choice([["food"], ["cars"]])), ("cities", [{"cc": "RW", "name": r.choice(["Huye", "huye ", "Musanze"])}]), ("near", {"place": "Huye", "km": 5}), ("alone", True), ("devices", r.sample(["phone", "tablet"], 1))):
            if r.random() < 0.3: w[f] = v
        return w
    for _ in range(60): a = [{f"p{n}": r.randrange(9) for n in range(r.randrange(12))}, [f"p{r.randrange(9)}"]]; out["areas"].append([a, Z.best_areas(*a)])
    for _ in range(120):
        ads = [{"id": f"a{n}", "start": (s := r.randrange(100, 120)), "end": s + r.randrange(12), "of": r.choice(["", "", "t"]), "groups": [{"who": who(), "hours": hours(), "platforms": [r.choice(["meta", "x", "tiktok"])]} for _ in range(r.randrange(1, 3))]} for n in range(r.randrange(1, 5))]; out["same"].append([ads, Z.same_people(ads)])
        a = {p: [r.randrange(5_000), r.choice([None, 0, r.randrange(1, 900)])] for p in r.sample(["meta", "x", "tiktok", "lynkomni"], r.randrange(5))}; out["times"].append([a, *Z.times(a)])
        a = [{g: [r.randrange(3_000), r.choice([None, r.randrange(12)])] for g in r.sample("abcd", r.randrange(5))} for _ in "xy"]; out["tired"].append([a, Z.tired(*a)])
        a = [{"goal": r.choice(["visits", "sales"]), "who": r.choice([{"countries": ["RW"]}, {"countries": ["RW"], "age": [18, 24]}, {"age": [18, 24], "countries": ["RW"]}, {"countries": ["KE"]}, {}]), "spent": r.randrange(1, 900), "results": r.randrange(7)} for _ in range(r.randrange(9))]; out["worked"].append([a, "visits", Z.worked(a, "visits")])
        a = [r.choice(["tiktok", "meta", "google", "x", "reddit"]), {"shapes": r.sample(["v", "sq", "w"], r.randrange(1, 3)), "ms": r.choice([None, 900, 6_000, 15_000, 15_001, 61_000]), **{k: r.choice([True, False, None]) for k in ("sound", "captions", "first")}}]; out["look"].append([a, Z.look(*a)])
        a = [[{"id": f"b{n}", "cancel_by": 110, "told": r.sample(range(100, 111), r.randrange(4))} for n in range(3)], r.randrange(100, 113)]; out["tell"].append([a, Z.to_tell(*a)])
    out["apart"] = Z.apart(); return out


def extra_cases():
    r, out = random.Random(177), {"offered": [], "wrong": [], "now": [], "host": []}; ids = list(F.FORMAT); ps = [f"p{n}" for n in range(6)]
    for _ in range(40): a = [r.sample(ids, r.randrange(1, 30)), r.choice([*F.R["goals"], ""])]; out["offered"].append([a, XT.offered(*a), {i: XT.fits(i, *a) for i in XT.E}])
    for u in ("https://www.A.example/x?y", "http://a.example", "https://a.example@b.example", "https://a.example", " https://a.example/ ", "https://a_b.example", "https://a.example:80/", "x", "https://a.example/a b"): out["host"].append([u, XT.host(u)])
    def value(k): return r.sample(ps, r.randrange(7)) + (["p1"] if r.random() < 0.2 else []) if k == "products" else {"name": r.choice(["", "Sale", "x" * 61]), "at": r.choice([None, 143_000, 146_000, 151_500, 160_000]), "remind": r.choice(["15min", "1day", "2day"])} if k == "event" else r.choice(["o1", "o2", "o3"]) if k == "offer" else r.choice([["food"], ["cars"], [], ["food", "cars"], ["health"]]) if k == "pick" else r.choice([["b1"], ["b1", "b2"], ["b3"], ["b1", "b1"], [], ["b9"]]) if k == "places" else r.choice([["A.", "B.", "C {price:p1}."], ["A.", "B."], ["A.", "a.", "C.", "D."], ["A.", "B.", "5 RWF"], ["A.", "B.", "C.", "D {price:p9}."], ["A.", "B.", "x" * 301]]) if k == "facts" else {"head": r.choice(["types", "brands", "bread", ""]), "lines": r.choice([["Rye", "White", "Brown"], ["Rye", "rye ", "White"], ["Rye", "White"], [f"Loaf {n}" for n in range(11)], ["面" * 13, "Rye", "White"], ["Rye!", "White", "Brown"], [" ", "Rye", "White", "Brown"]])} if k == "list" else r.choice([["bread", "[Bread]"], ["Bread", " bread "], ["x" * 81], ["[]"], [], ["\u201cfresh bread\u201d"]]) if k == "lines" else r.choice([{"own": True}, {"code": "#kq8Zp2LmV0aTt9sYw3Rb==", "last": r.choice([None, 101, 106, 130])}, {"code": "abc", "last": 120}, {}]) if k == "post" else {**{f: r.choice(["", "Sale", "#sale", "x" * 21, "x" * 60, "面" * 8, "面" * 11, "Yes", "yes "]) for f in ("ask", "one", "two", "head", "gift", "code")}, "offer": r.choice(["o1", "o2", "o3"])} if k == "texts" else [[r.choice(["Bread", "bread", "Cakes!", "Hours", "面" * 12, "面" * 13, "x" * 25]), r.choice(["https://a.example/1", "https://www.a.example", "https://b.example", "http://a.example"])] for _ in range(r.randrange(6))]  # noqa: E704
    for _ in range(400):
        i = r.choice(list(XT.E)); goods = {p: r.random() < 0.85 for p in ps}; offers = {"o1": {"name": "A", "off": [5, "percent"], "first": 95, "last": 103, "goods": []}, "o2": {"name": "B", "off": [5, "percent"], "first": 90, "last": 97, "goods": []}}; have = r.choice([[], ["yt_products"], ["tt_words"]])
        c = {"goods": goods, "offers": offers, "first": 100, "last": 106, "now": 144_100, "link": "https://a.example/shop", "places": {"b1": "US", "b2": "SA", "b3": "RW"}}; v = value(XT.E[i]["kind"]) if not XT.E[i].get("handle") else r.choice([["@kofare"], ["@a", "@b"], [], ["two words"], ["@A", "@a"], ["@" + "a" * 16]]); out["wrong"].append([i, v, c, have, XT.wrong(i, v, c, have)])
        e = {k: value(XT.E[k]["kind"]) for k in r.sample(list(XT.E), r.randrange(1, 5))}
        for k in ("tt_post", "x_post"):
            if k in e: e[k] = r.choice([{"own": True}, {"code": "x", "last": 101}])
        if "ig_reminder" in e: e["ig_reminder"]["at"] = r.choice([143_000, 151_500])
        d = r.randrange(96, 108); out["now"].append([e, goods, offers, d, XT.standing(e, goods, offers, d)])
    return out


def more_cases():
    from core import ad_more as MO
    r = random.Random(13); known = lambda: {p: [r.randrange(500, 90_000), r.randrange(0, 200)] for p in r.sample(["meta", "google", "tiktok", "x", "snapchat"], r.randrange(1, 6))}; out = {k: [] for k in ("mix", "shops", "worth", "odd", "energy", "kept", "foreign")}  # noqa: E731
    for _ in range(40):
        a = known(), r.randrange(500, 200_000), 500; out["mix"].append([a, MO.mix(*a)]); a = [r.randrange(0, 9000), r.randrange(0, 50)], [[r.randrange(1, 9000), r.randrange(0, 50)] for _ in range(r.randrange(3, 14))]; out["shops"].append([a, MO.shops(*a)])
        o = [{"by": r.choice(["a", "b", ""]), "who": f"c{r.randrange(24)}", "day": r.randrange(0, 420), "left": r.randrange(-500, 4000), "first": r.random() < .5} for _ in range(60)]; out["worth"].append([[o, 430], MO.worth(o, 430)])
        c = [{"id": f"k{n:03}", "at": r.randrange(0, 300), "from": r.choice("ab" if n % 3 else "abcdefgh")} for n in range(r.randrange(5, 90))]; out["odd"].append([c, MO.odd(c)]); a = [r.randrange(1, 9_000_000), r.randrange(0, 5_000_000)]; out["energy"].append([a, MO.energy(*a)])
        a = [{p: v for p, v in known().items()}, known()]; out["kept"].append([a, MO.kept(*a)])
    for t in ("Campaign,Campaign Daily Budget,Start Date,End Date,Headline 1,Description Line 1,Final URL\nSpring,20.00,2026-12-01,2026-12-31,,,\nSpring,,,,Fresh bread,Every morning,https://a.example\nNo end,5,,,Beds,,\nEmpty,,,,,,", "Campaign Name\tCampaign Lifetime Budget\tAd Set Time Start\tAd Set Time Stop\tTitle\tBody\nSale\t300\t2027/01/02\t2027/01/09\tHalf price\tNew beds", "Bread; Fresh bread; TikTok; 50; 2026-12-26; 2026-12-30", "", "Campaign,Notes\nA,b"): out["foreign"].append([[t, 20813], MO.foreign(t, 20813)])
    return out


def rest_cases():
    from core import ad_rest as RE
    r = random.Random(77); rows = [[{"name": f"f{n}", "until": r.choice([None, r.randrange(80, 140)])} for n in r.sample(range(30), r.randrange(0, 9))] for _ in range(30)]
    return {"right": [[[u, d], RE.right(u, d)] for u in (None, 99, 100, 101, 113, 114, 115) for d in (100,)], "book": [[a, RE.book(a, 100)] for a in rows]}


def lead_cases():
    from core import ad_lead as LE
    r = random.Random(291); pick = lambda *a: r.choice(a)  # noqa: E731
    def value():
        v = {"page": pick("", "https://a.example/shop", "http://a.example", "https://a.example/x?y=1#z"), "tags": [[pick("utm_source", "utm_medium", "ad", "1x", " utm_term "), pick("spring", "a@b.example", "0788 123 456 7", "", "20261229", "café & té")] for _ in range(r.randrange(4))], "button": pick("", "shop", "buy"), "call": pick("", "+250788123456", "0788123456", "+2507881234567890"),
             "chat": {"hello": pick("", "Hello", "x" * 301), "ready": pick([], ["When do you open?"], ["A", "a"], ["", "b"])}, "counts": pick("", "order", "basket", "moon"), "closed": pick([], ["share", "comments"], ["likes"]), "live": r.random() < .5, "mine": r.random() < .3}
        if r.random() < .6: v["form"] = {"greet": pick("", "Welcome", "x" * 61), "asks": pick([], ["name", "phone"], ["passport"]), "own": pick([], [["Which bread?", []]], [["Which bread?", ["White", "Brown"]], ["which bread? ", []]], [["Q", ["One"]]], [["Q", ["A", "a"]]], [["x" * 81, []]]), "privacy": pick("", "https://a.example/privacy"), "end": pick("", "Thank you", "x" * 101)}
        if r.random() < .5: v["by"] = {"good": pick("", "Una Ltd ", "x" * 101), "pays": pick("Una Ltd", "")}
        return v
    out = {"wrong": [], "sent": [], "needs": [], "misses": [], "link": []}; ps = ["meta", "google", "tiktok", "x", "lynkomni", "microsoft"]
    for _ in range(300):
        v = value(); n = r.sample(["call", "form", "by"], r.randrange(4)); out["wrong"].append([v, n, LE.wrong(v, n)])
        w = {"button": "shop", "call": "+250788123456", "form": {"greet": "", "asks": ["name"], "own": [], "privacy": "https://a.example/p"}, "by": {"good": " Una ", "pays": "Una"}, **{k: x for k, x in v.items() if k in ("chat", "live", "counts", "mine")}, "closed": pick([], ["share", "comments"])}
        a = [w, r.choice(ps), r.sample(["page", "call", "form", "chat"], r.randrange(3)), r.sample(["RW", "FR"], r.randrange(3))]; out["sent"].append([a, LE.sent(*a)])
        a = [r.sample(["page", "call", "form"], r.randrange(4)), r.sample(ps, r.randrange(4)), r.sample(["RW", "FR", "DE"], r.randrange(3))]; out["needs"].append([a, LE.needs(*a)]); a = [v, r.sample(ps, r.randrange(1, 5))]; out["misses"].append([a, LE.misses(*a)])
    for p in ("", "https://a.example", "https://a.example/x?y=1", "https://a.example/x?", "https://a.example/x#top", "https://a.example/x?y=1&"): out["link"].append([[p, t := [["utm_source", "Lynk Ads"], [" utm_term ", "café & té's (1)!*"]], c := "c1.meta"], LE.link(p, t, c)]); out["link"].append([[p, [], ""], LE.link(p, [], "")])
    return out


def change_cases():
    from core import ad_change as G
    r = random.Random(292); out = {k: [] for k in ("swap", "many", "wrong", "last", "busy", "figure", "figures", "looks", "mail")}
    for a, b in (("bread", "cake"), ("Bread", ""), ("", "x"), ("a.b", "c"), ("Fresh ", "New  "), ("ዳቦ", "ኬክ")):
        w = {"text": ["Fresh bread, fresh bread", "Fresh cake, fresh cake", "a.b  axb"], "headline": ["Bread", "ዳቦ today"]}; out["swap"].append([[w, a, b], G.swap_all(w, a, b)])
    for way in ("set", "add", "less", "up", "down"):
        for _ in range(12): rows = {f"c{n}": [n_ := r.randrange(100, 60_000), r.randrange(n_)] for n in range(3)}; n = r.choice([1, 10, 33, 90, 5_000, 20_000]) if way in ("set", "add", "less") else r.choice([1, 10, 33, 90]); out["many"].append([[rows, way, n], G.many(rows, way, n)])
        for n in (0, 1, 90, 91, 500, 501, 2.5): out["wrong"].append([[way, n], G.amount_wrong(way, n)])
    for _ in range(60): a = [r.randrange(95, 103), r.randrange(103, 108), r.choice([99, 100, 104, 105, 110, 460, 461, 470]), 100, r.random() < .3]; out["last"].append([a, G.last_wrong(*a)])
    for x in (100, 104, 107, 120): b = [[101, 103, 2], [105, 109, 3]]; out["busy"].append([[b, x], G.busy_cut(b, x)])
    for _ in range(60): k = r.choice(G.R["figures"]); a = [k, r.randrange(50_000), r.randrange(60), r.choice([None, 0, 3, r.randrange(90_000)]), r.choice([None, 0, r.randrange(900)])]; out["figure"].append([a, G.figure(*a)])
    for v in ([], ["seen", "seen", "moon", "spent"], ["rate"]): out["figures"].append([v, G.figures(v)])
    for _ in range(30):
        runs = []
        for n in range(3):
            so = {k: [0, 0] for k in r.sample(["meta", "meta.2", "tiktok", "lynkomni"], 2)}; days = {}
            for d in range(100, 106): so = {k: [None if k == "tiktok" and n == 1 else x + r.randrange(4 if k == "lynkomni" else 900) for x in v] for k, v in so.items()} if n != 1 or "tiktok" not in so or d == 100 else so; days[str(d)] = so
            runs.append({"id": f"c{n}", "days": days})
        a = [runs, r.choice(["platform", "campaign"]), r.randrange(98, 104), 105]; out["looks"].append([a, G.looks(*a)])
    for a in (["week", ["a"], ["a", "b"]], ["day", [], ["a"]], ["month", ["z"] * 11, ["a"]]): out["mail"].append([a, G.mail_wrong(*a)])
    return out


def own_cases():
    from core import ad_own as O
    shop = [{"id": "a", "name": "Black Shoes 42", "cents": 4_900, "left": 3}, {"id": "b", "name": "Brown shoes", "cents": 6_500, "left": None}, {"id": "c", "name": "Caf\u00e9 cup", "cents": None, "left": 5}, {"id": "d", "name": "Shoes, red", "cents": 2_000, "left": 0}, {"id": "e", "name": "Laces", "cents": 0, "left": 9}]
    out = {k: [] for k in ("pick", "rule", "goods", "sales", "stock", "made", "figure", "bill")}
    for w in ("shoes", "", "black SHOES", "cafe", "hat"):
        for a, b in ((None, None), (None, 5_000), (1, None), (4_900, 6_500), (5_000, 100)): r = {"word": w, "least": a, "most": b}; out["rule"].append([[r], O.rule_wrong(r)]); out["pick"].append([[shop, r, 2], O.pick(shop, r, 2)])
    for g in ([], [["SKU", "Email", "Title", "Price", "Stock"], ["a", "x", "Bread", "2.50", "in stock"], ["b", "", "Cake", "\u0663.5", "\u0661\u0662"], ["a", "", "Bun", "1", ""], ["", "", "", "", ""], ["c", "", "", "1", ""], ["d", "", "Pie", "1.234", ""], ["e", "", "Pie", "1,200", "some"], ["f", "", "Tart", "1,200", "out of stock"]], [["1", "Bread", "2", "4"], ["2", "Cake"]], [["Title", "Price"], ["Bread", "1"]], [["x", "y", "1"]] * 5_001): out["goods"].append([[g], O.goods(g)])
    codes = {"Bread flyer": "c1.print~1", "c1.meta": "c1.meta"}
    for g in ([], [["Order", "Date", "Amount", "Code", "Customer phone"], ["1", "2026-12-01", "25.00", "bread FLYER ", "0788"], ["1", "2026-12-01", "25.00", "Bread flyer", ""], ["2", "01/12/2026", "", "c1.META", ""], ["3", "2026-02-30", "1", "c1.meta", ""], ["4", "2026-08-01", "1", "c1.meta", ""], ["5", "2027-01-01", "1", "c1.meta", ""], ["6", "2026-12-02", "x", "c1.meta", ""], ["7", "2026-12-02", "5", "other", ""], ["9", "2026-12-02", "5", "c1.meta", ""], ["", "2026-12-02", "5", "c1.meta", ""]], [["1", "2.12.2026", "5", "c1.meta"]], [["Order", "Date"], ["1", "2026-12-01"]]):
        for first in (True, False): a = [g, codes, ["9"], 20_800, 2, first]; out["sales"].append([a, O.sales(*a)])
    for t in ("", " In  stock", "out of stock", "7", "\u0667", "-1", "many", "1234567890"): out["stock"].append([[t], O.stock(t)])
    for x in ({"spent": 8_450, "results": 13, "seen": 41_200, "clicks": 610}, {"spent": 0, "results": 0, "seen": None, "clicks": 7}):
        for a in O.G["from"]:
            for b in O.G["from"]:
                for h in O.G["how"]: out["made"].append([[a, h, b, x], O.made(a, h, b, x)])
    for f, o in (({"name": "Clicks for a result", "a": "clicks", "how": "per", "b": "results"}, []), ({"name": " ", "a": "clicks", "how": "per", "b": "results"}, []), ({"name": "X", "a": "clicks", "how": "less", "b": "spent"}, []), ({"name": "x", "a": "clicks", "how": "less", "b": "results"}, ["X"]), ({"name": "x", "a": "seen", "how": "share", "b": "seen"}, []), ({"name": "x", "a": "moon", "how": "share", "b": "seen"}, []), ({"name": "x", "a": "clicks", "how": "share", "b": "seen"}, list("abcde"))): out["figure"].append([[f, o], O.made_wrong(f, o)])
    for v in (("Bakery", "1 Main Street", "RW", ""), ("", " ", "", "abc"), ("B" * 121, "x", "RW", "TIN 100 200"), ("B", "x", "KE", "1" * 41)): b = dict(zip(("name", "address", "country", "tax"), v)); out["bill"].append([[b, ["RW", "KE"]], O.bill_wrong(b, ["RW", "KE"])])
    return out


def files():
    d = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":")) + "\n"  # noqa: E731
    keep = {k: v for k, v in F.R.items() if k not in ("agreed", "rule", "offline", "alone", "never")}; keep["avoid"] = {k: v for k, v in keep["avoid"].items() if k != "rule"}
    keep["plans"] = {k: v for k, v in keep["plans"].items() if k != "note"}; keep["reach"] = {k: v for k, v in keep["reach"].items() if k != "rule"}; keep["areas"] = {k: v for k, v in keep["areas"].items() if k != "rule"}; keep["campaign"] = {k: v for k, v in keep["campaign"].items() if k != "rule"}; keep["plan"] = {k: v for k, v in keep["plan"].items() if k != "rule"}; keep["share"] = {k: v for k, v in keep["share"].items() if k != "rule"}; keep["lift"] = {k: v for k, v in keep["lift"].items() if k != "rule"}; keep["world"] = {k: v for k, v in keep["world"].items() if k != "rule"}; keep["learn"] = {k: v for k, v in keep["learn"].items() if k != "rule"}; keep["inbox"], keep["lists"] = ({k: v for k, v in keep[x].items() if k != "rule"} for x in ("inbox", "lists")); keep["control"] = {k: v for k, v in keep["control"].items() if k != "rule"}
    return {"ts/src/adformats.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-formats.v1.json; never edit by hand. */\nexport const AD_FORMATS = " + d(keep)[:-1] + " as const;\n",
            "ts/src/admore.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-more.v1.json; never edit by hand. */\nexport const AD_MORE = " + d({k: v for k, v in json.load(open(os.path.join(ROOT, "catalog/ad-more.v1.json"), encoding="utf-8")).items() if k not in ("agreed", "rule")})[:-1] + " as const;\n", "contract/vectors/ad-more.v1.json": d(more_cases()),
            "ts/src/adrest.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-rest.v1.json; never edit by hand. */\nexport const AD_REST = " + d({**{k: v for k, v in json.load(open(os.path.join(ROOT, "catalog/ad-rest.v1.json"), encoding="utf-8")).items() if k in ("without", "rights", "languages", "keys")}, "look_hours": json.load(open(os.path.join(ROOT, "catalog/ad-sales.v1.json"), encoding="utf-8"))["look"]["hours"]})[:-1] + " as const;\n", "contract/vectors/ad-rest.v1.json": d(rest_cases()),
            "contract/vectors/ad-own.v1.json": d(own_cases()), "ts/src/adown.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-own.v1.json; never edit by hand. */\nexport const AD_BRING = " + d({k: v for k, v in json.load(open(os.path.join(ROOT, "catalog/ad-own.v1.json"), encoding="utf-8")).items() if k not in ("agreed", "rule", "day")})[:-1] + " as const;\n",
            "contract/vectors/ad-change.v1.json": d(change_cases()), "ts/src/adchange.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-change.v1.json; never edit by hand. */\nexport const AD_CHANGE = " + d({k: v for k, v in json.load(open(os.path.join(ROOT, "catalog/ad-change.v1.json"), encoding="utf-8")).items() if k not in ("agreed", "rule", "sources", "day")})[:-1] + " as const;\n",
            "ts/src/adlead.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-lead.v1.json; never edit by hand. */\nexport const AD_LEAD = " + d({k: v for k, v in json.load(open(os.path.join(ROOT, "catalog/ad-lead.v1.json"), encoding="utf-8")).items() if k not in ("agreed", "rule", "sources", "day")})[:-1] + " as const;\n", "contract/vectors/ad-lead.v1.json": d(lead_cases()),
            "ts/src/adlayouts.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-layouts.v1.json; never edit by hand. */\nexport const AD_LAYOUTS = " + d({k: v for k, v in json.load(open(os.path.join(ROOT, "catalog/ad-layouts.v1.json"), encoding="utf-8")).items() if k not in ("agreed", "rule")})[:-1] + " as const;\n",
            "contract/vectors/ad-formats.v1.json": d(formats()), "ts/src/adchoices.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-choices.v1.json; never edit by hand. */\nexport const AD_CHOICES = " + d({k: CH.R[k] for k in ("stale", "base", "choices", "platforms", "people", "money", "learning", "fair", "report", "beside")})[:-1] + " as const;\n", "ts/src/adtowns.generated.ts": "/** Made by tools/ad_formats_vectors.py from LynkMap's own towns; never edit by hand. [country, latitude, longitude (thousandths of a degree), names] */\nexport const AD_TOWNS: string = " + json.dumps(json.dumps(towns(), ensure_ascii=False, separators=(",", ":")), ensure_ascii=False) + ";\n", "contract/vectors/ad-choices.v1.json": d(choice_cases()), "ts/src/adbetter.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-better.v1.json; never edit by hand. */\nexport const AD_BETTER = " + d({k: Z.R[k] for k in ("areas", "tired", "worked", "cancel", "look", "starts")})[:-1] + " as const;\n", "contract/vectors/ad-better.v1.json": d(better_cases()), "contract/vectors/ad-detail.v1.json": d(detail_cases()), "ts/src/adextras.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-extras.v1.json; never edit by hand. */\nexport const AD_EXTRAS = " + d({k: XT.R[k] for k in ("name", "extras")})[:-1] + " as const;\n", "contract/vectors/ad-shopsum.v1.json": d(shopsum_cases()), "contract/vectors/ad-facts.v1.json": d(fact_cases()), "contract/vectors/ad-extras.v1.json": d(extra_cases()), "contract/vectors/ad-where.v1.json": d(where_cases()), "contract/vectors/ad-knees.v1.json": d(knee_cases()), "contract/vectors/ad-ready.v1.json": d(ready_cases()), "contract/vectors/ad-cut.v1.json": d(cut_out()), "contract/vectors/ad-phone.v1.json": d(phone()), "contract/vectors/ad-letters.v1.json": d(letters()), "contract/vectors/ad-credit.v1.json": d(credits()), "contract/vectors/ad-mix.v1.json": d(mixes()), "contract/vectors/ad-areas.v1.json": d(areas()), "contract/vectors/ad-lent.v1.json": d(lent()), "contract/vectors/ad-campaign.v1.json": d(campaigns()), "contract/vectors/ad-results.v1.json": d(results()), "contract/vectors/ad-learn.v1.json": d(learn()), "contract/vectors/ad-plan.v1.json": d(plans()), "contract/vectors/ad-world.v1.json": d(world()), "contract/vectors/ad-share.v1.json": d(shared()), "contract/vectors/ad-lift.v1.json": d(lifts()), "contract/vectors/ad-inbox.v1.json": d(talks()), "contract/vectors/ad-control.v1.json": d(control()), "contract/vectors/ad-manage.v1.json": d(manage()), "contract/vectors/ad-insight.v1.json": d(insight()), "contract/vectors/ad-reach.v1.json": d({"runs": [reach(s) for s in range(14)], "truth": truths(), "abroad": [[c, x, Q.abroad(c, x)] for c in (1, 999, 1_000_000_01) for x in ([1, 1], [1451, 100], [92, 100], [7, 3])]})}


if __name__ == "__main__":
    bad = []
    for p, t in files().items():
        q = os.path.join(ROOT, p)
        if "--check" in sys.argv:
            if not os.path.exists(q) or open(q, encoding="utf-8").read() != t: bad.append(p)
        else: open(q, "w", encoding="utf-8").write(t)
    if bad: print("out of date, run python3 tools/ad_formats_vectors.py:", *bad); sys.exit(1)
