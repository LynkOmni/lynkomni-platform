#!/usr/bin/env python3
"""Writes ts/src/rianchoice.generated.ts from catalog/rian-choice.v1.json and the shared cases contract/vectors/rian-choice.v1.json.
  python3 tools/rian_choice_vectors.py [--check]"""
import copy, itertools, json, os, sys
from fractions import Fraction

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_choice as C  # noqa: E402

ASK = {"zap": "none", "kind": "chat", "pages": 0, "lang": "en", "country": "RW", "clear": True, "asked_back": False, "unsure": [], "crux": False}
NOW = {"plan": "plus", "off": [], "rules": {}, "person": {"role": "cashier", "branch": "Huye", "today": 0}, "only_here": False, "online": True, "flex": ["en"], "volt": ["en", "sw"], "own": {},
       "server": ["volt", "crux"], "used": {"volt_day": 0, "crux_month": 0}, "pack": 0, "ceiling": {"limit": 1000, "used": 0}}
SOURCES = [{"name": "Invoice 7", "text": "Kivu Paper owes 230,000 RWF.\nIt was due on 12 May. \"Pay within 30 days\" was agreed."}, {"name": "Stock", "text": "Rice: 40 bags at 22.50 USD. It’s dry."}]
TEXTS = ["{{$230,000 - $40}}", "{{230,000 RWF - $40}}", "{{230,000 \u062f.\u0643. - 40 \u062f.\u0643}}", "{{40.000 * 2}}", "${{$230,000 - $40}}", "{{230,000 RWF - 40 RWF}} RWF.", "{{230000 - (40 * 2)}} = {{230000 - 80}} = {{229920}} RWF.", "{{230000 - 40}} = {{230000 - 50}} RWF", "{{230000 - 40}} and {{230000 - 50}}", "{{230,000 RWF}} less {{40 RWF}} is {{230,000 RWF - 40 RWF = 5 RWF}}.", "It is {{2 * 40}} = {{90}}, so 90 and {{90 x 2}}.", "{{230000 × 2 ÷ 4}} {{230000 – 40}}", "{{230000 RWF - 40 days}}", "{{half of 230000}}", "{{40%}}", "{{F1 * 2 RWF}}", "{{up(40 / 2) boxes}}", "Kivu owes 230,000 RWF, so half is {{230000 / 2}} RWF.", "Kivu owes 235,000 RWF.", "Three ideas:\n1. Call\n 2) Write\n3. Wait 5 days", "“Pay  within 30 days”", "“Pay within 20 days.”", "{{230000 * 9}}", "{{F1 * 40}} USD for \"It's dry\"", "Hello.", "", "{{}} {x}", "«Pay within 30 days»: 30", "It is worth {{40 * 22.5}} USD.", "٢٣٠ 40"]

SHOP = [{"name": "you", "text": "How much more did we sell yesterday than the day before, and what do 3 bottles of oil cost? Share 84,000 RWF in 4."},
        {"name": "Today", "text": "Sales yesterday: 186,500 RWF\nSales the day before: 142,000 RWF\nCooking oil: 9 bottles at 12,500 RWF\nSoap 750 RWF, salt 250 RWF, sugar 1,000 RWF"}]
OWN = ["It is 44,500 RWF more.", "They pay 37,500 RWF.", "37,500 RWF and 44,500 RWF.", "Each pays 21,000 RWF.", "It is 44,600 RWF more.", "It is 2,000 RWF.", "Together 328,500 RWF.", "It is {{186500 - 142000}}, so 44,500 RWF.", "It is 112,500 RWF.", "3 × 12,500 = {{37500}} RWF", "It is {{44,501}} RWF.", "It is {{84,000}} RWF."]


def files():
    asks = [dict(ASK, **a) for a in ({}, {"zap": "sure"}, {"zap": "sure", "crux": True}, {"crux": True}, {"kind": "document", "pages": 20}, {"pages": 6}, {"pages": 51}, {"lang": "sw"}, {"lang": "yo"}, {"unsure": ["flex"]}, {"unsure": ["flex", "volt"]}, {"kind": "compare", "clear": False}, {"kind": "compare", "clear": False, "asked_back": True})]
    nows = [dict(NOW, **n) for n in ({}, {"plan": "free"}, {"plan": "free", "ceiling": {"limit": None, "used": 0}}, {"plan": "free", "ceiling": {"limit": 10, "used": 10}}, {"ceiling": {"limit": None, "used": 0}}, {"plan": "max"}, {"plan": "max", "used": {"volt_day": 250, "crux_month": 30}}, {"plan": "max", "used": {"volt_day": 0, "crux_month": 30}, "pack": 2},
            {"only_here": True}, {"online": False}, {"online": False, "own": {"business_computer": ["volt"], "organisation_server": ["volt", "crux"]}}, {"plan": "free", "own": {"business_computer": ["volt"]}}, {"server": []}, {"off": ["all"]}, {"off": ["model:volt"]}, {"off": ["lang:sw", "country:KE"]}, {"off": ["skill:document"]}, {"flex": []},
            {"rules": {"on": False}}, {"plan": "pro", "rules": {"roles_off": ["cashier"]}}, {"rules": {"roles_off": ["cashier"]}}, {"plan": "pro", "rules": {"subjects_off": ["chat"], "person_day": 5}}, {"rules": {"person_day": 0}}, {"rules": {"on": True, "person_day": 0}, "person": {"role": "owner", "branch": "", "today": 9}}, {"plan": "max", "rules": {"branches_off": ["Huye"]}})]
    rules, sets = {}, []
    for a in (("plus", "manager", "on", False), ("plus", "owner", "on", False), ("plus", "owner", "on", 1), ("plus", "owner", "person_day", 10), ("plus", "owner", "person_day", -1), ("plus", "owner", "person_day", True), ("plus", "owner", "person_day", None), ("plus", "owner", "roles_off", ["cashier"]), ("pro", "owner", "roles_off", ["cashier"]), ("pro", "owner", "subjects_off", [1]), ("pro", "owner", "branches_off", []), ("max", "owner", "branches_off", ["Huye"]), ("max", "owner", "x", 1)):
        sets.append([list(a), C.control_set(rules, *a)])
    m, counts = dict(C.new_meter(), pack=2), []
    for a in (("max", "q1", "volt", True, "2026-12-30"), ("max", "q1", "volt", True, "2026-12-30"), ("max", "q2", "volt", False, "2026-12-30"), ("max", "q3", "zap", True, "2026-12-30"), ("max", "q4", "crux", True, "2026-12-31"), ("max", "q1", "volt", True, "2026-12-31"), ("max", "q5", "volt", True, "2026-12-29"), ("pro", "q6", "crux", True, "2027-01-01"), ("pro", "q7", "crux", True, "2027-01-01"), ("pro", "q8", "crux", True, "2027-01-01")):
        counts.append([list(a), C.count(m, *a), copy.deepcopy(m), C.meter(copy.deepcopy(m), a[0], a[4])])
    cases = {"choices": [[a, n, C.choose(a, n)] for a, n in itertools.product(asks, nows)], "controls": {"sets": sets, "rules": rules}, "counts": counts,
             "meters": [[p, u, C.meter(dict(C.new_meter(), day="2026-12-30", month="2026-12", volt_day=u, crux_month=u), p, "2026-12-30")] for p in C.P for u in (0, 2, 3, 24)],
             "written": [[f"{v.numerator}/{v.denominator}", t, d, C.written(v, [{"text": x} for x in t], d)] for v, t, d in ((Fraction(1176000), ["28,000 each"], "."), (Fraction(1176000), ["28 000", "5,000"], "."), (Fraction(-2353, 2), ["1.500,75"], ","), (Fraction(999), ["1,000"], "."), (Fraction(5000), ["500"], "."), (Fraction(5000), ["12,34,567 and 1,000"], "."), (Fraction(4000), ["3 200 boxes"], "."), (Fraction(4000), ["1.250"], "."))],
             "checks": [[t, s, C.check(t, SOURCES, s, {"F1": Fraction(45, 2)})] for t in TEXTS for s in ("money", "ideas")], "sources": SOURCES,
             "told": SHOP, "own_sums": [[t, C.check(t, SHOP, "records")] for t in OWN]}
    return {os.path.join("ts", "src", "rianchoice.generated.ts"): "// GENERATED by tools/rian_choice_vectors.py from catalog/rian-choice.v1.json. Do not edit by hand.\nexport const RIAN_CHOICE = " + json.dumps(C.CHOICE, ensure_ascii=False) + " as const;\n",
            os.path.join("contract", "vectors", "rian-choice.v1.json"): json.dumps(cases, ensure_ascii=False, separators=(",", ":")) + "\n"}


if __name__ == "__main__":
    for path, body in files().items():
        full = os.path.join(ROOT, path)
        if "--check" in sys.argv:
            if not os.path.exists(full) or open(full, encoding="utf-8").read() != body: print(path, "is out of date: run python3 tools/rian_choice_vectors.py"); sys.exit(1)
        else:
            with open(full, "w", encoding="utf-8") as f: f.write(body)
