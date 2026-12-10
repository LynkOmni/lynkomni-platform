#!/usr/bin/env python3
"""Shared vectors for LynkAcc's rules (OFFICE UPDATE, master blueprint 66.2): core/books.py is the reference and ts/src/books.ts
must agree on every case. Also writes the register and the chart of accounts (version 3) into ts/src/books.generated.ts.
  python3 tools/books_vectors.py          writes contract/vectors/books.v1.json and ts/src/books.generated.ts
  python3 tools/books_vectors.py --check  fails when either file is out of date (tests/test_books.py)"""
import itertools, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import accounts as AC  # noqa: E402
from core import books as B  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "books.v1.json")
TS = os.path.join(ROOT, "ts", "src", "books.generated.ts")


def entries():
    """A small year of books: owner puts money in, sales, a bill, an asset bought and losing value, a loan and its first
    payment, a payout and a transfer between cash accounts."""
    js = [
        [["1020", 1000000, 0], ["3000", 0, 1000000]],
        [["1000", 250000, 0], ["4000", 0, 250000]],
        [["5000", 90000, 0], ["1200", 0, 90000]],
        [["6000", 40000, 0], ["2000", 0, 40000]],
        [["2000", 40000, 0], ["1020", 0, 40000]],
        [["1500", 600000, 0], ["1020", 0, 600000]],
        [["6500", 120000, 0], ["1510", 0, 120000]],
        [["1020", 500000, 0], ["2600", 0, 500000]],
        B.loan_lines(B.loan_schedule(500000, 1200, 12)[0]),
        [["1020", 100000, 0], ["1000", 0, 100000]],
        [["1200", 150000, 0], ["2000", 0, 150000]],
    ]
    return [{"lines": [list(l) for l in j]} for j in js]


def build():
    taxes = [[], [{"kind": "sales", "rate_bp": 1800}], [{"kind": "sales", "rate_bp": 1600}, {"kind": "import", "rate_bp": 250}],
             [{"kind": "sales", "rate_bp": 1800}, {"kind": "withholding", "rate_bp": 300}], [{"kind": "reverse_charge", "rate_bp": 1800}],
             [{"kind": "sales", "rate_bp": 750}, {"kind": "sales", "rate_bp": 500}, {"kind": "withholding", "rate_bp": 1500}]]
    tax = [{"amount": a, "taxes": t, "included": inc, "expect": B.tax_line(a, t, inc)}
           for a in (0, 1, 999, 10000, 118000, 123457, 99999999) for t in taxes for inc in (False, True)]
    moves = [{"state": s, "action": a, "expect": B.bill_move(s, a)} for s in B.BOOKS["bills"]["states"]
             for a in ("submit", "approve", "reject", "schedule", "pay_part", "pay_all", "dispute", "resolve", "void", "unschedule", "made_up")]
    po = [{"sku": "A", "qty": 10000, "price_minor": 500}, {"sku": "B", "qty": 2000, "price_minor": 1200}, {"sku": "C", "qty": 1000, "price_minor": 100}]
    rec = [{"sku": "A", "qty": 6000}, {"sku": "A", "qty": 4000}, {"sku": "B", "qty": 1500}]
    bills = [[{"sku": "A", "qty": 10000, "price_minor": 500}], [{"sku": "A", "qty": 10000, "price_minor": 510}], [{"sku": "B", "qty": 2000, "price_minor": 1200}],
             [{"sku": "C", "qty": 1000, "price_minor": 100}], [{"sku": "D", "qty": 1, "price_minor": 1}], [{"sku": "A", "qty": 11000, "price_minor": 600}, {"sku": "B", "qty": 1000, "price_minor": 1200}]]
    match = [{"bill": bl, "tol": t, "expect": B.match3(po, rec, bl, t)} for bl in bills for t in (0, 200)]
    spends = [{"id": "s1", "amount": 4500, "day": 10}, {"id": "s2", "amount": 4500, "day": 11}, {"id": "s3", "amount": 900, "day": 20}, {"id": "s4", "amount": 77, "day": 1}]
    receipts = [{"id": "r1", "amount": 4500, "day": 12}, {"id": "r2", "amount": 900, "day": 24}, {"id": "r3", "amount": 4500, "day": 11}]
    loans = [{"p": p, "bp": bp, "n": n, "expect": B.loan_schedule(p, bp, n)} for p, bp, n in ((500000, 1200, 12), (100000, 0, 7), (99999, 2450, 36), (1, 500, 3), (250000000, 1875, 60))]
    deps = [{"c": c, "r": r, "y": y, "m": m, "bp": bp, "expect": B.depreciation(c, r, y, m, bp)}
            for c, r, y in ((600000, 0, 5), (100001, 1000, 3), (50000, 50000, 2), (10, 0, 4), (1000, 2000, 3)) for m, bp in (("straight_line", 0), ("reducing_balance", 4000))]
    dates = [{"start": s, "every": e, "count": 6, "expect": B.repeat_dates(s, e, 6)}
             for s in ("2026-01-31", "2026-01-15", "2024-02-29", "2026-11-30", "2026-12-31") for e in ("week", "month", "quarter", "year")]
    lines = [{"id": "l1", "amount": 25000, "day": 5, "ref": "PAY LOINV-7KX2 thanks"}, {"id": "l2", "amount": 25000, "day": 6, "ref": ""},
             {"id": "l3", "amount": 1000, "day": 30, "ref": "fee"}, {"id": "l4", "amount": 25000, "day": 40, "ref": ""}]
    items = [{"id": "i1", "amount": 25000, "day": 6, "ref": ""}, {"id": "i2", "amount": 25000, "day": 3, "ref": "LOINV-7KX2"}, {"id": "i3", "amount": 1000, "day": 34, "ref": ""}]
    bank_cases = [   # a cheque cleared 15 days later, a reference linked once, a deposit of three receipts, one payment shown as two lines
        ([{"id": "c1", "amount": -680000, "day": 20, "ref": "CHQ 301", "kind": "cheque"}, {"id": "c2", "amount": -50000, "day": 20, "ref": "", "kind": "cheque"},
          {"id": "c3", "amount": -50000, "day": 40, "ref": "", "kind": "transfer"}, {"id": "c4", "amount": 900000, "day": 10, "ref": "B002", "kind": "transfer"},
          {"id": "c5", "amount": 450000, "day": 12, "ref": "DEP 7", "kind": "transfer"}, {"id": "c6", "amount": -100000, "day": 14, "ref": "", "kind": "transfer"},
          {"id": "c7", "amount": -60000, "day": 15, "ref": "", "kind": "transfer"}],
         [{"id": "e1", "amount": -680000, "day": 5, "ref": "CHQ-301"}, {"id": "e2", "amount": -50000, "day": 5, "ref": ""}, {"id": "e3", "amount": -50000, "day": 30, "ref": ""},
          {"id": "e4", "amount": 900000, "day": 9, "ref": "RC101"}, {"id": "e5", "amount": 200000, "day": 11, "ref": "RC102"}, {"id": "e6", "amount": 150000, "day": 11, "ref": "RC103"},
          {"id": "e7", "amount": 100000, "day": 12, "ref": "RC104"}, {"id": "e8", "amount": -160000, "day": 14, "ref": "PY9"}],
         None, [{"bank": "B002", "book": "RC101"}]),
        ([{"id": "d1", "amount": 1000, "day": 1, "ref": "", "kind": "cheque"}], [{"id": "f1", "amount": 1000, "day": 20, "ref": ""}], {"cheque": 10, "other": 3}, []),
    ]
    ents = entries()
    tb = AC.trial_balance([{"lines": [tuple(l) for l in e["lines"]]} for e in ents])
    open_items = [{"id": "a", "foreign_minor": 10000, "booked_minor": 1300000, "side": "owed_to_us"}, {"id": "b", "foreign_minor": 5000, "booked_minor": 640000, "side": "we_owe"},
                  {"id": "c", "foreign_minor": 333, "booked_minor": 43000, "side": "owed_to_us"}]
    smoves = [{"kind": "in", "qty": 10000, "unit_cost_minor": 300, "extra_minor": 500}, {"kind": "in", "qty": 5000, "unit_cost_minor": 420},
              {"kind": "out", "qty": 4000}, {"kind": "out", "qty": 7000}, {"kind": "in", "qty": 3000, "unit_cost_minor": 399, "extra_minor": 1}, {"kind": "out", "qty": 9000}]
    group = [{"id": "hold", "tb": {"1020": 500000, "1600": 120000, "3000": 400000, "4000": 300000, "5000": 80000}, "num": 1, "den": 1},
             {"id": "sub", "tb": {"1020": 900, "2700": 1000, "3000": 500, "4000": 900, "6000": 1500}, "num": 120, "den": 1, "share_bp": 7500}]
    return {"version": 1, "description": "LynkAcc's rules (OFFICE UPDATE 66.2). core/books.py is the reference; ts/src/books.ts must agree.",
            "round_div": [{"n": n, "d": d, "expect": B.round_div(n, d)} for n, d in itertools.product((0, 1, 5, 15, 25, -5, -15, 99999999999, -7), (1, 2, 3, 10, 7))],
            "split": [{"t": t, "p": p, "expect": B.split(t, p)} for t in (0, 10, 101, -101, 7) for p in (0, 1, 3, 4)],
            "rate_bp": {r: B.rate_bp(r) for r in ("0.18", "0", "18%", "0.075", "7.5%", "0.16", "1", "12.25%", "0.0005", " 0.2 ")},
            "allocate": [{"t": t, "w": w, "expect": B.allocate(t, w)} for t in (100, 1001, -55) for w in ([], [1], [1, 1, 1], [1800, 250], [0, 0])],
            "tax": tax, "moves": moves,
            "approvers": [{"amount": a, "expect": B.approvers(a)} for a in (0, 50000, 50001, 9999999)],
            "may_approve": [{"p": p, "a": a, "expect": B.may_approve(p, a)} for p, a in (("u1", "u1"), ("u1", "u2"), ("u1", None))],
            "po": po, "received": rec, "match": match,
            "early": [{"a": a, "bp": bp, "w": w, "after": d, "expect": B.early_discount(a, bp, w, d)} for a, bp, w, d in ((100000, 200, 10, 5), (100000, 200, 10, 11), (333, 150, 0, 0))],
            "mileage": [{"km": k, "rate": r, "expect": B.mileage(k, r)} for k, r in ((12500, 300), (1, 300), (999999, 47), (0, 300))],
            "card": {"spends": spends, "receipts": receipts, "expect": B.card_match(spends, receipts)},
            "depreciation": deps, "loans": loans,
            "loan_lines": [{"row": r, "m": m, "expect": B.loan_lines(r, m)} for r in B.loan_schedule(500000, 1200, 2) + B.loan_schedule(9, 0, 2) for m in ("bank", "mobile_money")],
            "disposal": [{"c": c, "s": s, "p": p, "m": m, "expect": B.disposal(c, s, p, m)} for c, s, p, m in ((600000, 240000, 400000, "bank"), (600000, 240000, 300000, "cash"), (600000, 600000, 0, "bank"), (1000, 0, 1000, "mobile_money"))],
            "dates": dates, "reversal": {d: B.reversal_date(d) for d in ("2026-01-31", "2026-12-31", "2024-02-28", "2026-02-28")},
            "may_post": [{"d": d, "lock": l, "expect": B.may_post(d, l)} for d in ("2026-03-31", "2026-04-01") for l in (None, "2026-03-31")],
            "two_person": [{"k": k, "p": p, "a": a, "expect": B.two_person(k, p, a)} for k in ("manual_journal", "write_off", "bill") for p, a in (("u1", "u1"), ("u1", "u2"), ("u1", None))],
            "close": [{"done": d, "expect": B.close_missing(d)} for d in ([], ["bank_matched", "tax_reviewed"], list(B.BOOKS["closing"]["checklist"]))],
            "bank": {"lines": lines, "items": items, "expect": B.bank_match(lines, items)},
            "bank_more": [{"lines": bl, "items": bi, "windows": w, "links": lk, "expect": B.bank_match(bl, bi, None, w, lk), "groups": B.bank_groups(bl, bi, w)} for bl, bi, w, lk in bank_cases],
            "match_lines": [{"po": po_, "rec": rc_, "bill": bl_, "tol": t_, "expect": B.match_lines(po_, rc_, bl_, t_)} for po_, rc_, bl_, t_ in (
                ([{"sku": "S", "qty": 200000, "price_minor": 1800}, {"sku": "B", "qty": 50000, "price_minor": 12000}], [{"sku": "S", "qty": 180000}, {"sku": "B", "qty": 50000}],
                 [{"sku": "S", "qty": 200000, "price_minor": 1800}, {"sku": "B", "qty": 50000, "price_minor": 12600}, {"sku": "X", "qty": 1000, "price_minor": 5}], 200),
                ([{"sku": "B", "qty": 50000, "price_minor": 12000}], [], [{"sku": "B", "qty": 50000, "price_minor": 12200}], 200),
                ([{"sku": "B", "qty": 3, "price_minor": 333}], [{"sku": "B", "qty": 3}], [{"sku": "B", "qty": 3, "price_minor": 333}], 0))],
            "bill_duplicate": [{"bill": b_, "existing": e_, "expect": B.bill_duplicate(b_, e_)} for b_, e_ in (
                ({"supplier": "Acme", "number": "inv-778", "total": 200000, "date": "2026-12-31"}, [{"supplier": "ACME ", "number": "INV-778", "total": 1, "date": "2026-12-01"}]),
                ({"supplier": "Acme", "number": "INV-779", "total": 200000, "date": "2026-12-31"}, [{"supplier": "Acme", "number": "INV-778", "total": 200000, "date": "2026-12-31"}]),
                ({"supplier": "Acme", "number": "INV-780", "total": 5, "date": "2026-12-31"}, [{"supplier": "Other", "number": "INV-780", "total": 5, "date": "2026-12-31"}]))],
            "due_date": {f"{d}|{n}": B.due_date(d, n) for d, n in (("2026-12-31", 30), ("2026-12-31", 60), ("2024-02-01", 28), ("2026-01-31", 0))},
            "expected_loss": [{"b": b_, "r": r_, "expect": B.expected_loss(b_, r_)} for b_, r_ in (([2500000, 4650000, 0, 0, 0], None), ([3333, 1, 999, 50, 7], [150, 250, 500, 1000, 5000]))],
            "refs": [{"a": a, "b": b, "links": lk, "expect": B.refs_match(a, b, lk)} for a, b, lk in (("CHQ 301", "CHQ-301", []), ("CHQ 302", "CHQ-301", []), ("B002", "RC101", []), ("b002", "RC101", [{"bank": "B002", "book": "rc101"}]),
                     ("TRF FROM GLOBALTECH", "RC104", []), ("", "X1", []), ("DEP ٣٠١", "٣٠١", []), ("Invoice 12", "invoice-12", []))],
            "reconcile": [{"o": o, "c": c, "l": l, "b": b, "open": op, "nib": n, "expect": B.reconcile(o, c, l, b, op, n)} for o, c, l, b, op, n in (
                (12000000, 13421000, [1500000, -2500, 31000, -150000, -120000, -15000, 3400000, -1200000], 13991000, [1250000, -680000], []),
                (11065000, 13421000, [2356000], 13991000, [-365000], []), (0, 100, [100], 50, [], [50]), (500, 400, [-50], 450, [], []))],
            "duplicates": [{"line": ln, "existing": ex, "expect": B.is_duplicate_line(ln, ex)} for ln, ex in (
                ({"date": "2026-12-03", "amount": 1500000, "ref": "B001"}, [{"date": "2026-12-03", "amount": 1500000, "ref": " b001 "}]),
                ({"date": "2026-12-03", "amount": 1500000, "ref": "B001"}, [{"date": "2026-12-04", "amount": 1500000, "ref": "B001"}]),
                ({"date": "2026-12-03", "amount": -15000, "ref": ""}, [{"date": "2026-12-03", "amount": -15000}]))],
            "entries": ents, "tb": tb, "statements": B.statements(tb), "year_end": B.year_end_lines(tb),
            "cash_flow": B.cash_flow(ents), "equity": B.equity_changes(0, [{"lines": [tuple(l) for l in e["lines"]]} for e in ents]),
            "revalue": [{"items": open_items, "num": n, "den": d, "expect": B.revalue(open_items, n, d)} for n, d in ((130, 1), (1281, 10), (127, 1))],
            "stock": [{"moves": smoves, "method": m, "expect": B.stock_cost(smoves, m)} for m in ("fifo", "average")],
            "group": [{"entities": group, "ic": ic, "expect": B.consolidate(group, ic)} for ic in (0, 50000)],
            "mirror": {"invoice": {"from": "hold", "to": "sub", "number": "A-17", "lines": [{"sku": "A", "qty": 1000}], "total_minor": 5000, "currency": "USD"}},
            "budget": [{"b": b, "a": a, "expect": B.budget_vs_actual(b, a)} for b, a in (({"sales": 100000, "travel": 0}, {"sales": 87500, "rent": 3000}), ({}, {}))],
            "funds": [{"f": f, "p": p, "expect": B.fund_spend_ok(f, p)} for f in ({"restricted": True, "purpose": "school_meals"}, {"restricted": False}) for p in ("school_meals", "rent")],
            "dims": [{"d": d, "expect": B.dims_ok(d)} for d in ({}, {"project": "p1", "fund": "f1"}, {"colour": "red"})],
            "dep_months": [{"f": f, "u": u, "day": d, "expect": B.dep_months(f, u, d)} for f, u in (("2026-12-15", "2026-12-31"), ("2026-12-16", "2026-12-31"), ("2024-03-10", "2026-11-30"), ("2026-12-01", "2026-11-30")) for d in (15, 1)],
            "add_months": {f"{d}|{n}": B.add_months(d, n) for d, n in (("2026-01-31", 1), ("2024-02-29", 12), ("2026-12-15", 60), ("2026-03-31", -1))},
            "depreciation_to": [{"a": a_, "u": u_, "conv": cv, "expect": B.depreciation_to(a_, u_, cv)} for a_ in (
                {"from": "2026-12-15", "base": 60000, "residual": 0, "months": 60, "method": "straight_line", "rate_bp": 0},
                {"from": "2024-03-10", "base": 6000000, "residual": 0, "months": 60, "method": "straight_line", "rate_bp": 0},
                {"from": "2026-01-01", "base": 1000001, "residual": 1000, "months": 36, "method": "reducing_balance", "rate_bp": 4000},
                {"from": "2026-12-20", "base": 50000, "residual": 50000, "months": 24, "method": "straight_line", "rate_bp": 0})
                for u_ in ("2026-11-30", "2026-12-31", "2028-06-30", "2040-01-01") for cv in (None, {"kind": "days"})],
            "tb_sides": [B.tb_sides(t_) for t_ in ({"1020": 100000, "3000": 100000}, {"1020": 1000000, "3000": 1100000}, {"1510": 5000, "1500": 9000, "3000": 4000}, {"1020": -500, "2000": -500})],
            "consolidate_group": [{"in": cg, "expect": B.consolidate_group(**cg)} for cg in (
                {"entities": [{"id": "H", "parent": True, "tb": {"1550": 400000, "1600": 12000, "1020": 100000, "3000": 500000, "4000": 12000}},
                              {"id": "S", "own_bp": 8000, "tb": {"1020": 300000, "2700": 10000, "3000": 200000, "3100": 50000, "4000": 100000, "5000": 60000},
                               "acq": {"cost": 400000, "equity": {"3000": 200000, "3100": 30000}, "fva": 20000, "nci_method": "proportionate"}}],
                 "trade": [{"seller": "H", "buyer": "S", "amount": 12000, "income": "4000", "cost": "5000"}], "balances": [{"owed_by": "S", "owed_to": "H", "amount": 10000}],
                 "in_transit": [{"from": "S", "to": "H", "amount": 2000, "verified": False}], "unrealised": [{"seller": "S", "holder": "H", "amount": 3000}]},
                {"entities": [{"id": "P", "parent": True, "tb": {"1020": 1000000, "3000": 1100000}}, {"id": "M", "own_bp": 8000, "tb": {"1020": 590000, "2000": 190000, "3000": 200000, "3100": 50000, "4000": 250000}},
                              {"id": "D", "own_bp": 10000, "tb": {"1020": 1, "3000": 1}, "acq": {"cost": 0, "equity": {"3000": 1}, "nci_method": "fair_value", "nci_fair": 0}}],
                 "trade": [], "balances": [], "in_transit": [{"from": "P", "to": "M", "amount": 500, "verified": True}], "unrealised": []})],
            "tools": {k: B.entity_tools(k) for k in ("household", "nonprofit", "school", "public_body", "cooperative", "spaceship")}}


def ts_source():
    reg = json.dumps(B.BOOKS, ensure_ascii=False, separators=(",", ":"))
    chart = json.dumps(AC.ACCOUNTS, ensure_ascii=False, separators=(",", ":"))
    return ("// GENERATED by tools/books_vectors.py from catalog/books.v1.json and contract/chart-of-accounts.v10.json. Do not edit by hand.\n"
            "import type { BooksRegister, Account } from \"./books.js\";\n"
            f"export const BOOKS = {reg} as unknown as BooksRegister;\n"
            f"export const CHART = {chart} as Record<string, Account>;\n")


def main():
    vec = json.dumps(build(), ensure_ascii=False, indent=None, separators=(",", ":")) + "\n"
    ts = ts_source()
    if "--check" in sys.argv:
        stale = [p for p, want in ((OUT, vec), (TS, ts)) if not os.path.exists(p) or open(p, encoding="utf-8").read() != want]
        if stale:
            print("out of date:", ", ".join(os.path.relpath(p, ROOT) for p in stale), "- run python3 tools/books_vectors.py")
            sys.exit(1)
        return
    for p, text in ((OUT, vec), (TS, ts)):
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)
    print("wrote", os.path.relpath(OUT, ROOT), "and", os.path.relpath(TS, ROOT))


if __name__ == "__main__":
    main()
