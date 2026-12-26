#!/usr/bin/env python3
"""Writes ts/src/checks.generated.ts and contract/vectors/checks.v1.json from catalog/checks.v1.json and core/checks.py,
so the TypeScript port (ts/src/checks.ts) gives the same answers as the Python reference. Run after a change to the register.
With --check it only says whether the files are up to date."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import badges as BA, checkcases as K, checkcodes as CODES, checkrounds as Q, checks as C  # noqa: E402
from services import billing  # noqa: E402


def flow_cases():
    """The flow builder's own rules (core/checkcases.py): what is wrong with a flow, and what practice shows."""
    ok = {"name": "Staff", "steps": ["identity", "reference"], "more": {"medium": ["address", "identity"], "high": ["background"]}, "countries": {"KE": ["background", "identity"]}, "keep_months": 12, "payer": "business"}
    bad = [{}, {"name": " "}, {"steps": []}, {"steps": ["identity", "identity"]}, {"steps": ["face"]}, {"more": {"low": ["address"]}}, {"countries": {"ke": ["identity"]}}, {"keep_months": 0}, {"quiet_days": 6}, {"quiet_days": 181}, {"quiet_days": 7}, {"payer": "nobody"}]
    problems = [{"flow": {**ok, **x}, "expect": K.flow_problem({**ok, **x})} for x in bad]
    tries = [{"country": c, "signs": s, "person": p, "expect": K.practice(ok, c, s, p)} for c in ("RW", "KE") for s in ([], ["many_tries"], ["many_tries", "shared_face"]) for p in K.PRACTICE]
    return {"flow": ok, "problems": problems, "practice": tries}


def insight_cases():
    """Who is in control, connected cases and the figures (core/checkcases.py; ts/src/checkinsight.ts)."""
    trees = [("top", {"top": [("Hill Ltd", 6000), ("Ana", 4000)], "Hill Ltd": [("Ben", 7000), ("Cat", 3000)]}), ("t", {"t": [("u", 5100)], "u": [("v", 5100)], "v": [("p", 5100), ("q", 4900)]}), ("t", {"t": [("u", 9000), ("p", 1000)], "u": [("t", 9000), ("q", 1000)]}),
             ("t", {"t": [("a", 3333), ("b", 3333), ("u", 3334)], "u": [("a", 3333), ("c", 6667)]}), ("t", {"t": [("a", 6000), ("b", 5000)]}), ("none", {"t": [("a", 6000)]})]
    owners = []
    for top, h in trees:
        try: got = K.in_control(top, h)
        except ValueError: got = None
        owners.append({"top": top, "holdings": {c: [list(x) for x in v] for c, v in h.items()}, "expect": got})
    marks = {"1": {"device": "d"}, "2": {"device": "d", "face": "f"}, "3": {"face": "f"}, "4": {"device": "e"}, "5": {"device": "e"}, "6": {}, "7": {"number": "n"}}
    row = lambda flow, state, mins, agreed=True, waiting=(), fee=0: {"flow": flow, "state": state, "at": 1000, "moved": 1000 + mins * 60, "agreed": agreed, "waiting": list(waiting), "fee": fee}
    rows = [row("A", "passed", m, fee=132) for m in (4, 9, 2, 30)] + [row("A", "not_passed", 5), row("B", "passed", 7), row("B", "withdrawn", 3, waiting=["address", "reference"]), row("B", "closed", 9, False, ["identity"]), row("A", "refused", 1, False, ["identity"]), row("B", "review", 2)]
    return {"owners": owners, "together": {"marks": marks, "expect": K.together(marks)}, "figures": [{"rows": r, "expect": K.figures(r)} for r in ([], rows)]}


def helper_cases():
    """What LynkAssist may tell a reviewer, and the flows it drafts (core/checkcases.py explain and draft_flow; ts/src/checkhelper.ts)."""
    tells = [([("identity", "please_check"), ("licence", "passed")], ["shared_number"], False, 0), ([("identity", "passed"), ("child_clearance", "please_check")], ["many_tries", "shared_device"], False, 1), ([("identity", "passed"), ("address", "not_passed")], [], True, 0),
             ([("right_to_work", "not_passed"), ("identity", "passed")], [], True, 1), ([("reference", "waiting"), ("screening", "please_check"), ("email_code", "not_passed")], ["recent_sim_change"], False, 2), ([("identity", "passed")], [], False, 0)]
    drafts = [(t, list(n), lv) for t in C.REGISTER["cases"]["templates"] for n in ((), ("money",), ("homes", "children", "drives", "money")) for lv in (False, True) if not n or t in C.REGISTER["helper"]["needs_for"]]
    return {"explain": [{"steps": [list(x) for x in st], "signs": si, "disputed": d, "have": h, "expect": K.explain(st, si, d, h)} for st, si, d, h in tells], "drafts": [{"template": t, "needs": n, "levels": lv, "expect": K.draft_flow(t, n, lv)} for t, n, lv in drafts]}


def round_cases():
    """Rounds that confirm everyone on a list (core/checkrounds.py; ts/src/checkrounds.ts)."""
    ok = {"people": 33, "areas": [["North", 20], ["South", 10], ["Island", 3]], "ways": ["phone", "agent"], "open_days": 30, "share_bp": 500}
    bad = [{}, {"people": 0}, {"people": 34}, {"areas": [["North", 33], ["North", 0]]}, {"areas": [["", 33]]}, {"areas": [["N", 20], ["N", 13]]}, {"ways": []}, {"ways": ["email"]}, {"ways": ["phone"]}, {"ways": ["phone"], "share_bp": 0}, {"open_days": 13}, {"open_days": 366}, {"share_bp": -1}, {"share_bp": 10001}]
    states = [[0] * 33, [1] * 5 + [2, 5, 0, 4, 3] + [0] * 10 + [6] * 10 + [1, 0, 0], [4] * 33]; many = [[f"A{i}", n] for i, n in enumerate((9, 5, 4, 2, 13))]
    area = [{"areas": a, "state": st, "expect": Q.by_area(bytearray(st), Q.Areas(a))} for st in states for a in (ok["areas"], [["All", 33]], many)]
    v = lambda **k: {"id": "a", "state": "trusted", "person": 7, **k}
    who = [((), v(), 0, 50, 8, []), ((), v(state="asked"), 0, 50, 8, []), (("a",), v(), 1, 50, 8, []), ((), v(), 0, 50, 7, []), ((), v(), 0, 50, 8, [8]), ((), v(), 50, 50, 8, []), ((), v(person=None), 49, 50, 8, [])]
    return {"problems": [{"round": {**ok, **x}, "expect": Q.round_problem({**ok, **x})} for x in bad], "areas": area, "vouch": [{"row": list(r), "voucher": x, "used": u, "limit": l, "own": o, "others": z, "expect": Q.vouch_problem(r, x, u, l, o, set(z))} for r, x, u, l, o, z in who]}


def badge_cases():
    """Is this agent real? (core/badges.py; ts/src/badges.ts)."""
    nums = [BA.number(n) for n in (0, 1, 7, 3_716_402, 8_999_999, 9_000_000)]; typed = [nums[3], f"{nums[3][:4]} {nums[3][4:]}", f"{nums[3][:4]}-{nums[3][4:]}", nums[3][:-1], nums[3][:-1] + str((int(nums[3][-1]) + 1) % 10), "", "abc", "١٢٣٤", "१२ ३"]
    return {"numbers": [[n, BA.number(n)] for n in (0, 1, 7, 3_716_402, 8_999_999, 9_000_000)], "typed": [{"text": x, "tidy": BA.tidy(x), "right": BA.written_right(BA.tidy(x))} for x in typed],
            "answers": [{"works": w, "proof": p, "expect": BA.answer(w, p)} for w in (True, False) for p in (None, True, False)], "copied": [[n, BA.copied(n)] for n in range(5)]}


def build():
    cases = [{"kind": k["id"], "native": n, "expect": C.outcome(k["id"], n)} for k in C.REGISTER["kinds"] for n in k["native"]]
    vectors = {"$id": "lynkomni/vectors/checks.v1",
               "description": "Shared cases for LynkCheck's one check engine (catalog/checks.v1.json): every built kind with each of its own outcomes and the result the Python reference gives. Generated by tools/checks_vectors.py.",
               "results": list(C.RESULTS), "waiting": C.WAITING, "cases": cases, "flows": flow_cases(), "insight": insight_cases(), "helper": helper_cases(), "rounds": round_cases(), "badges": badge_cases(),
               "by_service": {s: C.of_service(s) for s in sorted({k["service"] for k in C.REGISTER["kinds"]})}}
    keep = {k: C.REGISTER[k] for k in ("results", "waiting", "acts_alone", "groups", "always_free", "help")}
    keep["kinds"] = [{f: k[f] for f in ("id", "service", "group", "how", "consent", "record", "offline", "native", "billed")} for k in C.REGISTER["kinds"]]
    c = C.REGISTER["cases"]                                                                    # LynkCheck's cases on a device (ts/src/checklive.ts)
    keep["cases"] = {k: c[k] for k in ("steps", "templates", "states", "roles", "review", "levels", "signs", "fix", "quiet_days", "control", "pattern")}
    keep["figures_least"], keep["fee_currency"] = K.FIGURES_LEAST, billing.PRICE_CURRENCY
    tier, plans = {}, {}
    for name, more in zip(("free", "plus", "pro", "max"), billing.FEATURES["lynkcheck"]): tier = {**tier, **more}; plans[name] = {"flows": tier["flows"], "levels": tier["risk_levels_compare_partners"], "links": tier["sealed_bids_fair_draws"]}
    keep["plans"] = plans                                                                      # how many flows a plan has (ts/src/checkflows.ts)
    keep["helper"] = {k: C.REGISTER["helper"][k] for k in ("look", "needs", "needs_for")}        # what LynkAssist explains and drafts (ts/src/checkhelper.ts)
    keep["confirm"] = {**{k: Q.R[k] for k in ("ways", "states", "most_people", "open_days", "in_person_share_bp", "agent", "vouch", "roles", "smallest_group")}, "inspector_days": Q.R["inspector"]["most_days"]}      # ts/src/checkrounds.ts
    keep["badges"] = {k: BA.R[k] for k in ("change_seconds", "number_digits", "proof_digits", "typed_late_steps", "asks_per_day", "copied_after", "kinds")}      # ts/src/badges.ts
    keep["trust"] = {k: C.REGISTER["trust"][k] for k in ("may_show", "issuers")}               # the trust page and checked issuers (ts/src/trustlive.ts)
    keep["inspections"] = {k: C.REGISTER["inspections"][k] for k in ("kinds", "remind_days")}   # and its inspections (ts/src/inspectlive.ts)
    ts = ("// Generated by tools/checks_vectors.py from catalog/checks.v1.json. Do not edit by hand.\n"
          f"export const CHECKS_REG = {json.dumps(keep, ensure_ascii=False, sort_keys=True)} as const;\n")
    y = C.REGISTER["yes_no"]; small = {"questions": {q: {"step": x, "by_country": q in y["by_country"]} for q, x in y["questions"].items()}, "minutes": y["minutes"], "alphabet": CODES.ALPHABET, "shape": CODES.CODES["shape"]}
    yes = "// Generated by tools/checks_vectors.py from catalog/checks.v1.json yes_no. Do not edit by hand.\n" + f"export const YES_NO = {json.dumps(small, ensure_ascii=False, sort_keys=True)} as const;\n"
    return {os.path.join(ROOT, "ts", "src", "yesno.generated.ts"): yes, os.path.join(ROOT, "contract", "vectors", "checks.v1.json"): json.dumps(vectors, ensure_ascii=False, indent=1, sort_keys=True) + "\n",
            os.path.join(ROOT, "ts", "src", "checks.generated.ts"): ts}


def main(check=False):
    stale = []
    for path, text in build().items():
        old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
        if old != text:
            stale.append(os.path.relpath(path, ROOT))
            if not check:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(text)
    if check and stale:
        print("out of date: " + ", ".join(stale) + " (run python3 tools/checks_vectors.py)"); return 1
    print("check vectors are up to date" if not stale else f"wrote {len(stale)} files"); return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
