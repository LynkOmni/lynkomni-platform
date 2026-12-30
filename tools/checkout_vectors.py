"""Write ts/src/checkout.generated.ts (catalog/checkout.v1.json) and contract/vectors/checkout.v1.json (core/checkout.py);
ts/test/checkout.test.ts proves the TypeScript port agrees. Run after any change to catalog/checkout.v1.json."""
import itertools
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import cart as K, checkout as C, checkout_link as N  # noqa: E402

T0 = 1_797_900_000


def tried(fn, *a):
    """The result, or {"error": true} where the reference refuses (the port returns null there)."""
    try: return fn(*a)
    except ValueError: return None


def main():
    kinds = list(C.RULES["kinds"])
    baskets = [[{"price": 1999, "qty": 1500}, {"price": 250, "qty": 3000}], [{"price": 100, "qty": 333}], [{"price": 1, "qty": 500}, {"price": 1, "qty": 499}], [], [{"price": 0, "qty": 1000}],
               [{"price": 99999999, "qty": 123456}], [{"price": 5, "qty": 0}]]
    equal = [(1000, ["a", "b", "c"]), (100, list("abcdefg")), (7, ["a", "b"]), (1, ["a", "b"]), (100, ["a"]), (100, ["a", "a"]), (0, ["a", "b"]), (999999937, [f"m{i}" for i in range(200)]),
             (10, [f"m{i}" for i in range(201)])]
    own = [(900, {"a": 500, "b": 400}), (900, {"a": 500, "b": 300}), (900, {"a": 900}), (900, {"a": 900, "b": 0}), (3, {"a": 1, "b": 1, "c": 1})]
    states = [{"in": [k, tot, paid, T0 + e * C.DAY, st, T0 + n * C.DAY], "out": C.state(k, tot, paid, T0 + e * C.DAY, st, T0 + n * C.DAY)}
              for k in kinds for tot in (None, 1000) for paid in (0, 400, 1000, 1200) for e in (30,) for st in (False, True) for n in (0, 29, 30, 31)]
    states += [{"in": [k, None, 0, T0 + 30 * C.DAY, st, T0 + n * C.DAY, True], "out": C.state(k, None, 0, T0 + 30 * C.DAY, st, T0 + n * C.DAY, True)} for k in ("sale", "donation") for st in (False, True) for n in (0, 31)]
    asks = [{"in": [k, ls, amt, due], "out": C.may_ask(k, ls, amt, due)} for k in kinds for ls in C.RULES["states"] for amt in (None, 0, 1, 300, 1000, 1001, 2.5) for due in (None, 0, 300, 1000)]
    reminders = [{"in": [k, T0, r, yes, T0 + h * C.HOUR], "out": C.reminder_due(k, T0, r, yes, T0 + h * C.HOUR)} for k in kinds for r in (0, 1, 2) for yes in (False, True) for h in (0, 23, 24, 71, 72, 500)]
    reasons = list(C.RULES["fix"]["reasons"]) + ["ERR_51", "", None]
    cart = lambda name, fn, rows: {f"cart_{name}": [{"in": list(r), "out": tried(fn, *r)} for r in rows]}
    l3 = [{"price": 1999, "qty": 1500, "tax_bp": 1800}, {"price": 250, "qty": 3000, "tax_bp": 0}, {"price": 1000, "qty": 1000, "tax_bp": 500}]
    promos = [None, {"off_bp": 1000}, {"off_bp": 3333}, {"off": 100}, {"off": 999999}]
    rate = {"num": 9137, "den": 10000, "at": T0}
    row = lambda key, *n: dict(zip(("key", *K.CART["figures"]["steps"]), (key, *n)))
    carts = {**cart("summary", K.summary, [(ls, inc, p, d) for ls in (l3, l3[:1], [{"price": 1, "qty": 333, "tax_bp": 2000}] * 7, [{"price": 987654321, "qty": 123456, "tax_bp": 1750}], [], [{"price": 5, "qty": 0}], [{"price": 5, "qty": 1000, "tax_bp": 10001}]) for inc in (False, True) for p in promos for d in (0, 350)] + [(l3, False, None, 350, 200)]),
             **cart("spread", K.spread, [(100, [1, 1, 1]), (0, [5]), (7, [3, 0, 4]), (10, [0, 0]), (99999999999, [1, 2, 3])]),
             **cart("code", K.code_text, [(x,) for x in ("save-10", " a b c d ", "abc", "SAVE 10%", None, "A" * 25, "éé12")]),
             **cart("code_problem", K.code_problem, [(p, g, u, m, T0) for p in (None, {"off": 100}, {"off": 1, "least": 500, "each_once": True}, {"off": 1, "ends_at": T0}, {"off": 1, "ends_at": T0 + 1, "most_uses": 2}) for g in (499, 500) for u in (1, 2) for m in (False, True)]),
             **cart("offers", K.offers, [(["a", "b", "c", "d", "e"], ["b"], s) for s in ("basket", "pay")]),
             **cart("split", K.split, [(1000, [{"id": "x", "held": 300}, {"id": "y", "held": -5}, {"id": "z", "held": 900}]), (1000, []), (0, [{"id": "x", "held": 5}]), (10, [{"id": "x", "held": 5}] * 2), (10, [{"id": str(i), "held": 1} for i in range(6)])]),
             **cart("ways", K.ways, [(["visa", "mastercard", "mobile_money", "bank_transfer"], sg, u) for sg in (["visa", "mobile_money"], [], ["mastercard", "visa", "mobile_money", "bank_transfer"]) for u in ([], ["visa", "mobile_money", "visa", "crypto"], ["mobile_money"])]),
             **cart("saved", K.saved_use, [({"most_paid": mp, "last_used": T0}, a, T0 + d * K.DAY) for mp in (0, 1000) for a in (1, 2000, 2001) for d in (0, 89, 90)]),
             **cart("quote", K.quote, [(a, r, T0 + h) for a in (1, 1999, 10 ** 12) for r in (rate, None, {**rate, "num": 1}) for h in (-1, 0, 36 * 3600 - 1, 36 * 3600)]),
             **cart("plan_ok", K.plan_ok, [(e, tr, 1000, m) for e in ("week", "month", "day") for tr in (0, 90, 91, -1) for m in (999, 1000)]),
             **cart("plan_day", K.plan_day, [(20834, tr, e, n) for tr in (0, 14) for e in K.CART["plan"]["every"] for n in (0, 1, 12)]),
             **cart("plan_other", K.plan_other, [(e, 1000, {"every": o, "amount": a, "most": 9000}) for e in ("month", "year", "week") for o in ("month", "year", "week") for a in (9000, 9001)]),
             **cart("plan_compare", K.plan_compare, [("month", 1500, {"every": "year", "amount": a, "most": a}) for a in (15000, 18000, 19000)]),
             **cart("free_due", K.free_due, [(100, d, told) for d in (96, 97, 99, 100, 101) for told in (False, True)]),
             **cart("plan_due", K.plan_due, [(100, d, told, a, 1100) for d in (96, 97, 100, 101) for told in (None, 1000) for a in (1000, 1050, 1200)]),
             **cart("domain", K.domain, [(x,) for x in ("Pay.Shop.example", "shop", "1.2.3.4", "pay.lynkomni.com", "a_b.example", "-a.example", "x.example/path", "xn--caf-dma.example.", "", None, "a" * 64 + ".example")]),
             **cart("funnel", K.funnel, [([row("visa", 200, 150, 140, 133), row("mobile_money", 4, 4, 4, 4), row("bank", 5, 5, 5, 5), row("qr", 9, 6, 3, 0)],), ([],)]),
             **cart("layout", K.layout, [("00000000ff",), ("00000001ff",), ("deadbeef",)]),
             **cart("compare", K.compare, [({"n": a, "paid": b}, {"n": c, "paid": d}) for a, b, c, d in ((99, 50, 500, 1), (1000, 120, 1000, 149), (1000, 120, 1000, 150), (1000, 150, 1000, 120), (100, 0, 100, 0), (100, 100, 100, 100), (10 ** 7, 5 * 10 ** 6, 10 ** 7, 5 * 10 ** 6 + 5000))])}
    link = lambda name, fn, rows: {f"link_{name}": [{"in": list(r), "out": fn(*r)} for r in rows]}
    g = lambda r, p=1000, a=0, b=5: {"ref": r, "name": r, "price": p, "least": a, "most": b}
    q = lambda **k: {"text": "Colour?", "kind": "text", **k}
    w = lambda name, **k: {"name": name, "kind": "delivery", "fee": 0, "first": 0, "last": 1, **k}
    full = {"asks": {"email": "must", "name": "may", "company": "may", "phone": "must", "address": "must"}, "questions": [q(must=True), q(kind="number"), q(kind="choice", choices=["Red", "Blue"], must=True)], "agree": True}
    good = {"email": "ama@example.com", "name": "Ama", "phone": "+15550100", "phone_ok": True, "address": "12 River Road", "country": "FR", "answers": ["Green", "٤٢", "Red"], "agreed": True}
    links = {**link("setup", N.setup_problems, [("sale", {"goods": x}) for x in ([], [g("a")], [g("a"), g("a")], [g("a", 0)], [g("a", 5, 3, 2)], [g("a", 5, 0, 1000)], [g(str(i)) for i in range(21)])]
                    + [("pay_link", {"times": 3}), ("sale", {"goods": [g("a")], "times": 0}), ("donation", {"times": 100000}), ("donation", {"times": 100001}), ("pay_link", {"days": 90}), ("pay_link", {"days": 91}),
                       ("donation", {"least": 500, "most": 400}), ("donation", {"least": 500, "most": 5000, "first": 100}), ("donation", {"least": 500, "first": 500}), ("donation", {"least": 0}), ("pay_link", {"asks": {"email": "must", "age": "must"}}), ("pay_link", {"asks": {"name": "yes"}}),
                       ("pay_link", {"questions": [q()] * 6}), ("pay_link", {"questions": [q(text=" "), q(kind="file"), q(text="x" * 121), q(kind="choice", choices=["A"]), q(kind="choice", choices=["A", "A"]), ][:5]}), ("pay_link", {"questions": [q(kind="choice", choices=["A", " ", "B"])]}),
                       ("pay_link", {"after": "x" * 301, "closed": "y" * 200}), ("pay_link", {"page": "https://shop.example/thanks?x=1"}), ("pay_link", {"page": "http://shop.example"}), ("pay_link", {"page": "https://1.2.3.4/"}), ("pay_link", {"page": "javascript:alert(1)"}), ("pay_link", {"button": "book"}), ("pay_link", {"button": "buy now"})]),
             **link("answers", N.answer_problems, [(full, good, True, ["FR", "DE"]), (full, {}, True, ["FR"]), (full, {}, False, None), (full, {**good, "email": "ama@", "phone_ok": False, "country": "KE"}, True, ["FR"]), (full, {**good, "name": "x" * 121, "company": "Ama Ltd", "tax": "9" * 41}, True, None),
                       (full, {**good, "answers": ["4111 1111 1111 1111", "4x", "Pink"]}, True, None), (full, {**good, "answers": ["٤١١١١١١١١١١١١١١١", "", "Blue"]}, True, None), (full, {**good, "answers": ["4111 1111 1111 1112"]}, True, None), (full, {**good, "agreed": "yes"}, True, None), ({}, {"email": "bad"}, True, None)]),
             **link("kept", N.kept, [(full, {**good, "company": "Ama Ltd", "tax": " 12 ", "age": "40"}), ({"asks": {"email": "off"}}, good), ({}, good), (full, {"tax": "12", "country": "FR"})]),
             **link("sale", N.sale_total, [([g("a", 1999), g("b", 250, 1, 3)], p) for p in ({"a": 2, "b": 1}, {"b": 1}, {"a": 1}, {"a": 6, "b": 1}, {"a": 1, "b": 1, "c": 1}, {"b": 3, "a": 0})] + [([g("a")], {}), ([g("a")], {"a": 0})]),
             **link("prices", N.price_problems, [("pay_link", {"prices": p}) for p in ({}, {"EUR": 900}, {"eur": 900}, {"EUR": 0}, {"EUR": 1, "GBP": 2, "XAF": 3, "KES": 4})] + [("donation", {"prices": {"EUR": 5}}), ("sale", {"goods": [{**g("a"), "prices": {"EUR": 5}}, g("b")]}), ("sale", {"goods": [{**g("a"), "prices": {"EUR": 5}}, {**g("b"), "prices": {"EUR": 6}}]})]),
             **link("hand", N.hand_price, [("pay_link", {"prices": {"EUR": 900}}, c, 1000, paid, a, None, None, None) for c in ("EUR", "GBP") for paid in (0, 100) for a in (1000, 500)]
                    + [("sale", {"goods": [{**g("a", 1999), "prices": {"EUR": 1805}}, {**g("b", 250), "prices": {"EUR": 225}}]}, "EUR", None, 0, None, {"a": 2, "b": 1}, p, r) for p in (None, {"off_bp": 1000}, {"off": 100}) for r in (None, {"fee": 0}, {"fee": 350})]),
             **link("receive", N.receive_problems, [("sale", []), ("pay_link", [w("A")]), ("sale", [w("Post", fee=500, first=2, last=5), w("Shop", kind="pickup")]), ("sale", [w("A"), w("A")]), ("sale", [w(" ")]), ("sale", [w("A", fee=-1), w("B", first=3, last=2), w("C", last=61), w("D", kind="drone")]), ("sale", [w(str(i)) for i in range(6)])]),
             **link("order", N.order_total, [([g("a", 1999)], {"a": 2}, p, r) for p in (None, {"off_bp": 1000}, {"off": 99999}) for r in (None, {"fee": 350})] + [([g("a")], {}, None, None)]),
             **link("asked", N.asked, [({"asks": {"address": "must", "name": "may"}, "receive": [w("Post"), w("Shop", kind="pickup")]}, r) for r in ("Post", "Shop", "")]),
             **link("change", N.change_problems, [("sale", a, b, paid, u, t) for a, b in ((None, None), (100, 100), (100, 200)) for paid in (False, True) for u, t in ((0, None), (3, 2), (3, 3))]),
             **link("restart", N.may_restart, [(x,) for x in C.RULES["states"]]),
             **link("copy", N.copy_problem, [("Flyer", []), (" ", []), ("x" * 41, []), ("flyer ", ["Flyer"]), ("New", [str(i) for i in range(20)])]),
             **link("remind", N.remind_due, [(T0, told, T0 + h * 3600) for told in (False, True) for h in (0, 23, 24)]),
             **link("first", N.first_picked, [([g("a")],), ([g("a", 1, 3, 5)],), ([g("a"), g("b", 1, 2, 3)],)]),
             **link("range", N.range_problem, [(a, lo, hi) for a in (99, 100, 500, 501) for lo in (None, 100) for hi in (None, 500)]),
             **link("full", N.full, [(t, p, w) for t in (None, 1, 3) for p in (0, 2, 3) for w in (0, 1)]),
             **link("share", N.share_free, [(["1", "2", "3"], p, w) for p in ([], ["1"], ["1", "2", "3"]) for w in ([], ["2"])]),
             **link("policies", N.policies_problems, [({"terms": "x" * 4001, "returns": "ok", "reach": "y" * 201},), ({},)]),
             **link("button", N.button, [(k, x) for k in kinds for x in ({}, {"button": "book"})])}
    files = {
        os.path.join("ts", "src", "checkout.generated.ts"): "// GENERATED by tools/checkout_vectors.py from catalog/checkout.v1.json. Do not edit by hand.\n"
        f"export const CHECKOUT = {json.dumps({k: v for k, v in C.RULES.items() if k not in ('version', 'agreed', 'description', 'rule')}, ensure_ascii=False)} as const;\n",
        os.path.join("contract", "vectors", "checkout.v1.json"): json.dumps({
            "register": "catalog/checkout.v1.json",
            "basket": [{"in": [b], "out": tried(C.basket_total, b)} for b in baskets],
            "equal": [{"in": [t, m], "out": tried(C.equal_shares, t, m)} for t, m in equal],
            "own": [{"in": [t, s], "out": tried(C.own_shares, t, s)} for t, s in own],
            "days": [{"in": [d], "out": tried(C.link_days, d)} for d in (None, 1, 30, 90, 91, 0, 2.5)],
            "state": states, "ask": asks, "reminder": reminders,
            "advice": [{"in": [r], "out": C.fix_advice(r)} for r in reasons],
            "fix": [{"in": [T0, tries, r, T0 + h * C.HOUR], "out": C.fix_open(T0, tries, r, T0 + h * C.HOUR)} for tries, r, h in itertools.product((0, 1, 2, 3), ("declined", "stopped_for_safety", "ERR"), (0, 71, 72))],
            **carts, **links,
            "receipt": [{"in": [p], "out": C.receipt_kind(p)} for p in (None, {}, {"checkout": {}}, {"checkout": {"donor_receipts": "unknown"}}, {"checkout": {"donor_receipts": "confirmed"}})],
            "download": [{"in": [T0, u, T0 + d * C.DAY], "out": C.download_state(T0, u, T0 + d * C.DAY)} for u in (0, 4, 5, 6) for d in (0, 6, 7, 8)],
        }, ensure_ascii=False, indent=0) + "\n",
    }
    for p, want in files.items():
        path = os.path.join(ROOT, p)
        if "--check" in sys.argv:
            with open(path, encoding="utf-8") as f:
                if f.read() != want:
                    sys.exit(f"{p} is out of date: run python3 tools/checkout_vectors.py")
        else:
            with open(path, "w", encoding="utf-8") as f:
                f.write(want)
            print("wrote", p)


if __name__ == "__main__":
    main()
