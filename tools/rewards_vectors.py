"""Write ts/src/rewards.generated.ts (catalog/rewards.v1.json) and contract/vectors/rewards.v1.json (core/rewards.py and services/rewards.py);
ts/test/rewards.test.ts proves the port on devices agrees. Run after any change to catalog/rewards.v1.json; --check fails when a copy is stale."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rewards as W  # noqa: E402
from services import billing  # noqa: E402
from services.rewards import Rewards  # noqa: E402

DAY, T0 = 86400, 1_799_582_400                                                              # 10 January 2027, noon UTC
PROG = {"points": {"every": 100, "give": 2, "months": 12}, "levels": [{"name": "Silver", "from": 100, "bonus_bp": 1000}, {"name": "Gold", "from": 500, "bonus_bp": 5000}],
        "stamps": [{"id": "coffee", "need": 3, "least": 300, "reward": "Free coffee"}], "rewards": [{"id": "mug", "name": "Mug", "cost": 150}], "cashback_bp": 100, "birthday_reward": "Cake", "club": {"month": 500, "year": 5000}}
WHO = ("ann", "ben", "cat")


class _Quiet:
    """The parts of the platform the engine calls, without a store: the vectors prove sums, not events."""
    cloud = billing = c = None
    def signal(s, *a, **k): pass
    def event(s, *a, **k): pass
    def entitlement(s, *a): return {}
    def profile(s, m): return {"currency": "USD"}


def _engine(p):
    q = _Quiet(); q.cloud = q.billing = q.c = q; w = Rewards(q); w.set_programme("m", "owner", p); return w


def _tried(fn):
    try: return True, fn()
    except (ValueError, PermissionError, KeyError): return False, None


def story(seed, steps):
    """One random year of three members. Each step says what was done and how everybody stands afterwards."""
    r, w, out, pays = random.Random(seed), _engine(PROG), [], []
    ids = {p: w.join(p, "m", True, now=T0) for p in WHO}; t, n, asked = T0, 0, None
    for _ in range(steps):
        t += r.choice((0, 0, 0, 1, 1, 5, 20)) * DAY; who = r.choice(WHO); to = r.choice(WHO)
        do = r.choice(("sale",) * 6 + ("refund", "refund", "redeem", "redeem", "use", "give", "family", "ask", "yes", "leave", "birthday", "birthdays", "club", "answer"))
        if asked and r.random() < .7: do, who = "yes", asked
        asked = None; a, got = [], None
        if do == "sale": n += 1; a = [f"s{n if r.random() > .1 else max(1, n - 1)}", who, r.choice((99, 299, 300, 4999, 20000)), r.choice((None, who, None))]; ok, x = _tried(lambda: w.sale("m", *a, now=t)); got = [x["points"], len(x["vouchers"]), x["store_credit"]]
        elif do == "refund": a = [f"s{r.randint(1, max(1, n))}", r.choice((0, 100, 2500, 99999))]; ok, got = _tried(lambda: w.refund("m", *a, now=t))
        elif do == "redeem": a = [who, "mug"]; ok, _ = _tried(lambda: w.redeem(who, "m", "mug", now=t))
        elif do == "use": a = [r.randint(0, max(0, len(w.vouchers) - 1)), r.choice(("till-1", "till-2"))]; v = list(w.vouchers); ok, got = _tried(lambda: w.use("m", v[a[0]] if v else "none", a[1], now=t))
        elif do == "give": a = [who, to, r.choice((1, 30, 500))]; ok, _ = _tried(lambda: w.give(who, "m", ids[to], a[2], now=t))
        elif do == "family": a = [who]; ok, _ = _tried(lambda: w.start_family(who, "m"))
        elif do == "ask": a = [who, to]; ok, _ = _tried(lambda: w.ask_family(who, "m", ids[to])); asked = to if ok else None
        elif do == "yes": a = [who]; ok, x = _tried(lambda: w.join_family(who, "m", True)); ok = bool(ok and x)
        elif do == "leave": a = [who]; ok, x = _tried(lambda: w.leave_family(who, "m")); ok = bool(ok and x)
        elif do == "birthday": a = [who, r.choice(("02-29", "06-15", "13-01")), r.random() > .2]; ok, _ = _tried(lambda: w.set_birthday(who, "m", a[1], a[2], now=t))
        elif do == "birthdays": ok, x = _tried(lambda: w.birthdays("m", now=t)); got = len(x)
        elif do == "club": a = [who, r.choice(("month", "year", "week"))]; ok, x = _tried(lambda: w.ask_club(who, "m", a[1])); pays += [x["payment"]] if ok else []
        else:
            if not pays: continue
            a = [r.randint(0, len(pays) - 1), r.random() > .3]; ok, got = _tried(lambda: w.provider_answer(pays[a[0]], a[1], now=t))
        day = W.add_days("2027-01-10", (t - T0) // DAY)
        out.append({"day": day, "do": do, "in": a, "ok": ok, "got": got, "stand": [[w.balance(p, "m", t), w._of(p, "m")["debt"], w._of(p, "m")["level"], w._of(p, "m")["stamps"].get("coffee", 0), bool(w._of(p, "m")["family"]), w.in_club(p, "m", t)] for p in WHO], "vouchers": len(w.vouchers), "checks": len(w.checks)})
    return {"who": list(WHO), "steps": out}


def files():
    bad = [None, {"points": {"every": 0, "give": 1}}, {"points": {"every": 100, "give": 1001}}, {"points": {"every": 100, "give": 1, "months": 3}}, {"levels": [{"name": "A", "from": 5, "bonus_bp": 0}, {"name": "B", "from": 5, "bonus_bp": 1}]},
           {"levels": [{"name": "", "from": 5, "bonus_bp": 0}]}, {"levels": [{"name": "A", "from": 5, "bonus_bp": 20001}]}, {"stamps": [{"id": "a", "need": 2, "least": 0, "reward": "x"}]}, {"stamps": [{"id": "a", "need": 3, "least": 0, "reward": "x"}] * 2},
           {"rewards": [{"id": "a", "name": "x", "cost": 0}]}, {"cashback_bp": 2001}, {"cashback_bp": 1.5}, {}, PROG]
    days = ("2027-02-27", "2027-02-28", "2027-03-01", "2028-02-28", "2028-02-29", "2027-06-15")
    rules = {k: v for k, v in W.R.items() if k not in ("version", "agreed", "rule")}
    return {
        os.path.join("ts", "src", "rewards.generated.ts"): "// GENERATED by tools/rewards_vectors.py from catalog/rewards.v1.json. Do not edit by hand.\n"
        f"export const REWARDS_RULES = {json.dumps(rules, ensure_ascii=False)} as const;\n"
        "/** Members a plan holds (services/billing.py FEATURES); null is no limit. */\n"
        f"export const REWARDS_MOST: Record<string, number | null> = {json.dumps({t: f['members'] for t, f in zip(billing.MT, billing.FEATURES['lynkrewards'])})};\n",
        os.path.join("contract", "vectors", "rewards.v1.json"): json.dumps({
            "register": "catalog/rewards.v1.json", "programme": PROG, "problem": [{"in": p or {}, "out": W.programme_problem(p or {})} for p in bad],
            "months": [{"in": [d, n], "out": W.add_months(d, n)} for d in ("2027-01-31", "2027-11-30", "2028-02-29") for n in (1, 6, 12, 18)],
            "birthday_ok": [{"in": x, "out": W.birthday_ok(x)} for x in ("02-29", "02-30", "13-01", "6-15", "06-15", "")],
            "is_birthday": [{"in": [m, d], "out": W.is_birthday(m, d)} for m in ("02-29", "02-28", "06-15") for d in days],
            "stories": [story(s, 120) for s in range(1, 9)]}, ensure_ascii=False, separators=(",", ":")) + "\n"}


def main():
    for p, want in files().items():
        path = os.path.join(ROOT, p)
        if "--check" in sys.argv:
            with open(path, encoding="utf-8") as f:
                if f.read() != want: sys.exit(f"{p} is stale: run python3 tools/rewards_vectors.py")
        else:
            with open(path, "w", encoding="utf-8") as f: f.write(want)
    print("LynkRewards: rules and vectors agree")


if __name__ == "__main__": main()
