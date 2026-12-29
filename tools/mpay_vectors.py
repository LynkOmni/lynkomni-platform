"""Write ts/src/mpay.generated.ts (catalog/mpay.v1.json) and contract/vectors/mpay.v1.json (core/mpay.py, services/mpay.py);
ts/test/mpaylive.test.ts proves the port agrees. Run after a change to the register or the rules; --check fails when a copy is stale."""
import json, os, random, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import mpay as M  # noqa: E402
from services.mpay import MPay  # noqa: E402

HOUR, DAY, T0 = 3600, 86400, 1_803_902_400                                                     # 1 March 2027, noon UTC
PV = [{"id": "alpha", "ways": ["card"], "currencies": ["USD"], "fee": {"bp": 290, "fixed": 30}, "hold_days": 7, "over_bp": 1500, "can_raise": True, "most_charges": 3, "dispute_fee": 1500},
      {"id": "beta", "ways": ["card", "momo"], "currencies": ["USD"], "fee": {"bp": 250, "fixed": 25, "least": 40, "most": 900}, "dispute_fee": 1000, "most_amount": 80_000}]


class _Quiet:
    """Stands in for the platform: nothing is written, and the step-up card always passed."""
    cloud = account = ways = None
    def step_up_valid(s, *a, **k): return True
    def signal(s, *a, **k): pass


def _tried(fn):
    try: return True, fn()
    except (ValueError, PermissionError): return False, None


def story(seed, steps):
    r = random.Random(seed); q = _Quiet(); q.cloud = q.account = q.ways = q; e = MPay(q); e.set_limits("m", "owner", second_person_from=20_000, confirm_from=70_000); t, out, n = T0, [], 0
    for p in PV: k = dict(p); e.connect("m", "owner", k.pop("id"), k.pop("ways"), k.pop("currencies"), k.pop("fee"), **k)
    P, B, D, L = (lambda: list(e.pays)), (lambda: list(e.backs)), (lambda: list(e.disputes)), (lambda: list(e.lists))
    pick = lambda ids: max(0, len(ids) - 1 - int(r.expovariate(.35)))
    for _ in range(steps):
        t += r.choice((0, 30, 120, HOUR, 9 * HOUR, DAY)); do = r.choice(("pay",) * 5 + ("answer",) * 8 + ("again", "charge", "charge", "release", "raise", "raised", "back", "back", "approve", "backed", "backed", "dispute", "proof", "reply", "give_in", "ended", "tick", "tick", "fault", "list", "sign", "line", "line", "resend")); a, ok, got = [], True, None
        if do == "pay":
            old = r.random() < .3 and n; n += 0 if old else 1; a = [f"s{r.randint(1, n) if old else n}", r.choice((99, 5_000, 24_000, 79_999, 90_000)), r.choice(("card", "card", "momo", "cash")), r.random() < .3, r.choice(("ann", "bob", None)), r.choice(("d1", "d1", None)), r.choice((None, "KE"))]
            if old: p = e.pays[e.by_ref[("m", a[0])]]; a[1] = p["amount"]
            ok, i = _tried(lambda: e.pay("m", a[0], a[1], "USD", a[2], now=t, hold=a[3], customer=a[4], device=a[5], country=a[6], home="FR")); got = P().index(i) if ok else None
        elif do == "answer":
            if not P(): continue
            a = [pick(P()), r.choice(("confirmed",) * 5 + ("failed", "failed", "not_reached", "unknown")), r.choice((None, "declined")), f"o{r.randint(1, 60)}"]; got = e.answer(P()[a[0]], a[1], now=t, reason=a[2], outside_ref=a[3])
        elif do == "again": got = [P().index(x["payment"]) for x in e.to_ask_again("m", now=t)]
        elif do in ("charge", "release", "raise", "raised"):
            if not P(): continue
            hs = [k for k, p in enumerate(e.pays.values()) if p["state"] == "held"] or [pick(P())]; k = r.choice(hs); i = P()[k]; a = [k, r.choice((99, 4_000, 24_000, 27_600)), r.random() < .3]
            if do == "charge": ok, _x = _tried(lambda: e.charge(i, a[1], final=a[2], now=t))
            elif do == "release": ok, got = _tried(lambda: e.release(i, now=t))
            elif do == "raise": ok, _x = _tried(lambda: e.raise_hold(i, a[1], now=t))
            else: got = e.raise_answer(i, a[2])
        elif do == "back":
            if not P(): continue
            a = [pick(P()), r.choice((50, 5_000, 24_000)), r.choice(("damaged", "damaged", "why")), "ben", r.choice(("cashier", "manager", "rider"))]; ok, _x = _tried(lambda: e.give_back(P()[a[0]], a[1], a[2], a[3], a[4], now=t))
        elif do in ("approve", "backed"):
            if not B(): continue
            a = [pick(B()), r.choice(("ben", "olga")), r.choice(("owner", "cashier", "owner")), r.random() < .8]
            if do == "approve": ok, _x = _tried(lambda: e.approve_back(B()[a[0]], a[1], a[2], now=t))
            else: got = e.back_answer(B()[a[0]], a[3], now=t)
        elif do == "dispute":
            can = [k for k, p in enumerate(e.pays.values()) if p["charged"] - p["given_back"] > 0 and p["way"] != "cash"]
            if not can: continue
            a = [r.choice(can), f"cb{r.randint(1, 30)}", r.choice((500, 24_000, 99_999)), r.choice(("not_received", "not_mine", "odd")), t + r.choice((DAY, 9 * DAY))]; i = e.dispute(P()[a[0]], a[1], a[2], a[3], a[4], now=t); got = D().index(i)
        elif do in ("proof", "reply", "give_in", "ended"):
            if not D(): continue
            a = [pick(D()), r.choice(("delivery", "receipt", "messages", "who_paid")), r.random() < .5, r.choice(("owner", "owner", "cashier"))]; d = D()[a[0]]
            if do == "proof": ok, _x = _tried(lambda: e.evidence(d, a[1], "here"))
            elif do == "reply": ok, _x = _tried(lambda: e.answer_dispute(d, "ben", a[3], why_missing="so" if a[2] else None, now=t))
            elif do == "give_in": ok, _x = _tried(lambda: e.give_in(d, "ben", a[3], now=t))
            else: got = e.dispute_answer(d, a[2], now=t)
        elif do == "tick": got = [[x["what"], (P() if x["what"] != "dispute_ends_soon" else D()).index(x["id"])] for x in e.tick("m", now=t)]
        elif do == "fault": a = [r.choice(("alpha", "beta")), t + HOUR]; e.fault("m", *a)
        elif do == "list": a = [[{"to": r.choice(("", "x1", "x2", "x3", "x4", "x5", "x6")), "amount": r.choice((0, 100, 200, 300))} for _ in range(r.choice((0, 1, 2, 2, 3)))]]; e.prepare_list("m", "ben", a[0], "USD"); got = [list(x) for x in e.lists[L()[-1]]["problems"]]
        else:
            if not L(): continue
            good = [k for k, x in enumerate(e.lists.values()) if not x["problems"]] or [0]; a = [r.choice(good), r.choice(("ben", "olga", "olga")), r.choice(("owner", "owner", "cashier")), r.randint(1, 3), r.random() < .6]; i = L()[a[0]]
            if do == "sign": ok, _x = _tried(lambda: e.approve_list(i, a[1], a[2], now=t))
            elif do == "line":
                if a[3] > len(e.lists[i]["lines"]): continue
                got = e.line_answer(i, a[3], a[4])
            else: ok, x = _tried(lambda: e.send_failed_again(i, a[2])); got = len(x) if ok else None
        out.append({"t": t, "do": do, "in": a, "ok": ok, "got": got, "pays": [[p["state"], p["provider"], p["charged"], p["held"], p["given_back"], p["waiting_back"], p["disputed"], p["cost"], p["look"], len(p["tried"])] for p in e.pays.values()], "backs": [b["state"] for b in e.backs.values()], "desk": [[D().index(x["id"]), x["hours_left"], x["missing"], x["give_in_costs_less"]] for x in e.desk("m", "owner", now=t)], "lists": [e.list_sums(x) for x in e.lists]})
    return {"steps": out, "figures": e.figures("m", "owner")}


def files():
    r = random.Random(3); h = [[T0 - k * 3 * HOUR, r.choice(("alpha", "beta")), "card", r.random() < .8] for k in range(200)]; L = lambda x, f: [{"in": i, "out": f(i)} for i in x]; full = [{**p, "live": True} for p in PV]; u = lambda x, a: {"ref": x, "amount": a, "currency": "USD"}
    ours, theirs = [u(f"r{k}", k * 10) for k in range(12)], [u(f"r{k}", k * 10 + (k % 5 == 0)) for k in range(3, 15)] + [u("r4", 40)]; rules = {k: v for k, v in M.R.items() if k not in ("version", "agreed", "rule")}
    return {os.path.join("ts", "src", "mpay.generated.ts"): "// GENERATED by tools/mpay_vectors.py from catalog/mpay.v1.json. Do not edit by hand.\n" + f"export const MPAY = {json.dumps(rules, ensure_ascii=False)} as const;\n",
            os.path.join("contract", "vectors", "mpay.v1.json"): json.dumps({"register": "catalog/mpay.v1.json", "providers": full, "heard": h,
                "fee": L([[{"bp": 290, "fixed": 30}, 99], [{"bp": 250, "fixed": 25, "least": 40, "most": 900}, 10], [{"bp": 250, "least": 40, "most": 900}, 9_000_000], [{"bp": 1}, 5_000], [{"bp": 1}, 4_999], [{"bp": 9_999}, 9_007_199_254_740]], lambda i: M.fee(i[0], i[1])),
                "rate": L([[p, n] for p in ("alpha", "beta") for n in (40, 200)], lambda i: M.rate([tuple(x) for x in h[:i[1]]], i[0], "card", T0)), "route": L([[w, a, n] for w in ("card", "momo", "qr") for a in (99, 80_000, 80_001) for n in (0, 80, 200)], lambda i: M.route(full, i[0], i[1], "USD", [tuple(x) for x in h[:i[2]]], T0)),
                "again": L(list(range(8)), lambda i: M.ask_again_at(T0, i)), "extra": L([[20_000, 610, x, w] for w in ("card", "cash") for x in (None, {"confirmed": True, "allowed": True}, {"confirmed": True, "allowed": True, "most_bp": 133}, {"confirmed": False, "allowed": True}, {"confirmed": True})], lambda i: M.extra_charge(*i)),
                "compare": {"ours": ours, "theirs": theirs, "out": M.compare(ours, theirs)}, "stories": [story(s, 130) for s in range(1, 13)]}, ensure_ascii=False, separators=(",", ":")) + "\n"}


def main():
    for p, want in files().items():
        path = os.path.join(ROOT, p)
        if "--check" in sys.argv:
            with open(path, encoding="utf-8") as f:
                if f.read() != want: sys.exit(f"{p} is stale: run python3 tools/mpay_vectors.py")
        else:
            with open(path, "w", encoding="utf-8") as f: f.write(want)
    print("LynkMPay: rules and vectors agree")


if __name__ == "__main__": main()
