"""Write ts/src/essential.generated.ts (catalog/essential.v1.json) and contract/vectors/essential.v1.json (core/essential.py);
ts/test/essential.test.ts proves the port agrees. Run after any change to the register or the rules."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import essential as E  # noqa: E402

T = 1_800_000_000


def main():
    r = random.Random(856); ids = [s["id"] for s in E.RULES["services"]]
    case = lambda f, *a: {"in": list(a), "out": f(*a)}
    prices = [case(E.price, r.randrange(1, 10 ** 9), "USD", m, rate, r.randrange(0, 500), T) for m in ("USD", "RWF", "KWD") for rate in (None, {"num": 13057, "den": 1000, "source": "x", "at": T}, {"num": 1, "den": 3, "source": "x", "at": T - 5}, {"num": 1, "den": 10 ** 9, "source": "x", "at": T}) for _ in range(3)]
    offers = lambda n: [{"id": f"o{i}", "amount": r.randrange(100, 900) * 10, "size": r.choice([None, 500, 1000, 2000, 5000]), "days": r.choice([None, 1, 7, 30]), "currency": r.choice(["USD", "USD", "RWF"])} for i in range(n)]
    best = [case(E.best_value, offers(n), s, d) for n in (0, 1, 2, 5, 9, 14) for s in (None, 1000, 9000) for d in (None, 7)]
    details = [case(E.detail_problem, k, t, rule) for k in ("meter", "none") for t in (None, "", "7992 7398 713", "79927398714", "12-34", "12a4", "١٢٣٤") for rule in (None, {"digits": True}, {"digits": True, "lengths": [11], "check": "luhn"}, {"lengths": [4]})]
    past = lambda n: [{"service": r.choice(ids[:3]), "detail": r.choice("ab"), "total": r.choice([500, 1000, 6000]), "currency": r.choice(["USD", "RWF"]), "at": T - r.choice([10, 599, 600, 4000, 90000]), "state": r.choice(["delivered", "delivered", "refunded", "paid"])} for _ in range(n)]
    signs = [case(E.signs, {"service": s, "detail": r.choice(["a", "b", ""]), "total": r.choice([500, 1000, 6000]), "currency": "USD", "name_known": r.choice([True, False, None]), "moved": r.random() < .2}, past(r.randrange(0, 14)), T) for s in ids[:3] + ["voucher"] for _ in range(12)]
    health = [case(E.health, [r.choice(["delivered"] * k + ["failed"]) for _ in range(n)], said) for n in (0, 9, 10, 25) for k in (1, 3, 5, 30) for said in (None, "down")]
    days = [case(E.next_day, first, every, n) for first in (20848, 20849, 20877, 21700) for every in E.RULES["regular"]["every"] for n in (0, 1, 2, 11, 25)]
    regular = [case(E.regular_due, a, b, c) for a in (99, 100, 101) for b in (None, 100, 200) for c in (100, 150)]
    budget = [case(E.budget, a, b, c) for a in (0, 700, 1000) for b in (0, 1000) for c in (0, 99, 100, 301)]
    row = lambda: {"detail": r.choice(["", "a", "b", "c", "d", "e", "f"]), "amount": r.choice([0, 5, 100, 1.5, None]), "currency": r.choice(["USD"] * 6 + ["EUR"])}
    bulk = [case(E.bulk_check, [row() for _ in range(n)]) for n in (0, 1, 3, 6, 9, 501) for _ in range(4 if n < 500 else 1)]
    habit = [case(E.habit, [{"service": s, "detail": d, "day": 20800 + first + sum(gap + r.choice([0, 0, j]) for _ in range(i))} for s, d, first, gap, j in [(r.choice(ids[:3]), r.choice(["a", "b", ""]), r.randrange(0, 9), r.choice([7, 14, 30, 20]), r.choice([0, 2, 4])) for _ in range(k)] for i in range(r.randrange(1, 5))], [["airtime", "a"]] if k % 2 else []) for k in (0, 1, 1, 2, 2, 3, 3, 4, 5, 6)]
    report = [case(E.may_report, s, w, at, T) for s in ("delivered", "paid", "refunded") for w in ("does_not_work", "other") for at in (None, T - 100, T - 7776000, T - 7776001)]
    age = [case(E.offers_age, T - d, T) for d in (-5, 0, 86399, 86400, 7 * 86400, 8 * 86400)]
    asks = [case(E.ask_again_at, T, n) for n in range(7)]
    pl = [{"id": f"p{i}", "amount": 100, "currency": "USD", "kind": k, "days": d, **({"more": {"bp": 2000, "until": 20850}} if i % 2 else {})} for i, (k, d) in enumerate([("all", 1), ("data", 7), ("calls", 30), (None, None), ("data", None), ("all", 28)])]
    plan = [case(E.plans, pl, k, d) for k in (None, "all", "data", "calls") for d in (None, 1, 7, 28)]; more = [case(E.more_now, o, day) for o in pl[:2] for day in (20849, 20850, 20851)]
    hide = [case(E.hide, x) for x in ("", None, "12345", "123456", "+250 788 123 456", "S-1042-77")]
    link = [case(E.link_problem, k, n, w, d, 20850) for k in ("ask", "gift") for n in ("", " Ama ", "x" * 41) for w in ("", "y" * 120, "y" * 121, "y" * 161) for d in ((None,) if k == "ask" else (None, 20849, 20850, 20910, 20911))]
    lstate = [case(E.link_state, {"stopped": st, "used": u, "day": d, "ends": 20857}, day) for st in (False, True) for u in (None, "p1") for d in (None, 20852) for day in (20850, 20852, 20857, 20858)]
    past2 = [{"id": f"b{i:02d}", "service": ids[i % 3], "detail": "ab"[i % 2], "total": 100 * (i + 1), "currency": "USD" if i % 5 else "RWF", "at": T - i * 9 * 86400, "state": "refunded" if i % 7 == 6 else "delivered", "delivered_at": T - i * 9 * 86400, "days": [None, 7, 30][i % 3]} for i in range(24)]
    look = [case(E.look_back, past2, m, s) for m in (None, "2027-01", "2026-12", "2025-01") for s in (None, ids[0], ids[1])]; cost = [case(E.by_month, past2, s, d, m) for s in ids[:3] for d in "ab" for m in ("2027-01", "2026-03")]
    ends = [case(E.plans_end, past2, T // 86400 + d) for d in range(-4, 32, 2)]; rday = [case(E.remind_day, {"first": 20849, "every": e, "n": n}) for e in ("once", *E.RULES["regular"]["every"]) for n in (0, 1, 13)]
    body = {"look_back": look, "by_month": cost, "plans_end": ends, "remind_day": rday, "plans": plan, "more_now": more, "hide": hide, "link_problem": link, "link_state": lstate, "register": "catalog/essential.v1.json", "price": prices, "best": best, "detail": details, "signs": signs, "health": health, "next_day": days, "regular": regular, "budget": budget, "habit": habit, "bulk": bulk, "report": report, "age": age, "ask_again": asks}
    keep = {k: v for k, v in E.RULES.items() if k not in ("version", "agreed", "rule")}
    files = {os.path.join("ts", "src", "essential.generated.ts"): "// GENERATED by tools/essential_vectors.py from catalog/essential.v1.json. Do not edit by hand.\n"
             f"export const ESSENTIAL = {json.dumps(keep, ensure_ascii=False)} as const;\n",
             os.path.join("contract", "vectors", "essential.v1.json"): json.dumps(body, ensure_ascii=False, separators=(",", ":")) + "\n"}
    for p, want in files.items():
        path = os.path.join(ROOT, p)
        if "--check" in sys.argv:
            with open(path, encoding="utf-8") as f:
                if f.read() != want: sys.exit(f"{p} is out of date: run python3 tools/essential_vectors.py")
        else:
            with open(path, "w", encoding="utf-8") as f: f.write(want)
            print("wrote", p)


if __name__ == "__main__": main()
