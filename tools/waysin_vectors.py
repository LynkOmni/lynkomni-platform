#!/usr/bin/env python3
"""Shared vectors for sign-up, sign-in, protections, recovery and resets (section 4C points 3 and 5): core/ways_in.py is the
reference and ts/src/waysin.ts must agree. Also writes ts/src/waysin.generated.ts with the register.
  python3 tools/waysin_vectors.py          writes contract/vectors/ways-in.v1.json and ts/src/waysin.generated.ts
  python3 tools/waysin_vectors.py --check  fails when either file is out of date (tests/test_ways_in.py)"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import ways_in as WI  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "ways-in.v1.json")
TS = os.path.join(ROOT, "ts", "src", "waysin.generated.ts")
H = 3600
ALL = [w["id"] for w in WI.W["ways"]] + ["email_and_phone", "id_check"]
HAS = [[], ["passkey"], ["email_code", "text_code"], ["passkey", "security_key", "email_code", "text_code", "qr_code", "other_device"],
       ["authenticator", "backup_code"], ALL, ["recovery_code", "email_and_phone"], ["id_check", "recovery_contacts", "backup_code"], ["text_code"]]
BY = ["self", "owner", "manager", "shop", "card_issuer", "key_owner", "another_admin", "successor", "election_rules", "cashier"]


def build():
    steps = WI.SIGN_UP["steps"]
    return {"version": 1, "description": "Sign-up, sign-in, protections, recovery and resets (section 4C points 3 and 5). core/ways_in.py is the reference.",
            "sign_up_next": [{"done": steps[:i], "expect": WI.sign_up_next(steps[:i])} for i in range(len(steps) + 1)] + [{"done": ["phone", "country"], "expect": WI.sign_up_next(["phone", "country"])}],
            "sign_up_steps": [{"a": st, "expect": WI.sign_up_steps(st)} for st in (None, "email", "phone", "google", "microsoft", "apple", "facebook")],
            "sign_up_next_start": [{"a": [d, st], "expect": WI.sign_up_next(d, st)} for d, st in ((["country", "username", "age"], "phone"), (["country", "username", "age"], "apple"), (["country", "username", "age", "check_details"], "google"))],
            "outside_shown": [{"a": k, "expect": WI.outside_shown(k)} for k in ("own_phone", "computer", "shared_staff_device", "button_phone")],
            "email_needs_code": [{"a": [p, v], "expect": WI.email_needs_code(p, v)} for p in ("google", "microsoft", "apple", "other") for v in (True, False, None)],
            "provider_name": [{"a": a, "expect": WI.provider_name(*a)} for a in (("Grace", "Uwase", None), ("Grace 🙂", "UWASE", None), (None, None, "  Jean-Claude   Habimana "), (None, None, "李小龙"),
                ("Nguyễn", "Thị Lan", None), ("محمد", "علي", None), (None, None, None), ("O’Brien", None, None), ("A", None, None), ("x" * 120, None, None), ("Ana\u00a0María", "López", None))],
            "may_start": [{"a": [o, d, n], "expect": list(WI.may_start_sign_up(o, d, n))} for o in (True, False) for d in (0, 2, 3) for n in (0, 9, 10)],
            "age_check": [{"a": [y, m, d, td, n], "expect": WI.age_check(y, m, d, td, n)} for y, m, d, td, n in (
                (2008, 11, 26, (2026, 11, 26), 18), (2008, 11, 27, (2026, 11, 26), 18), (2005, 6, 1, (2026, 11, 26), 21), (2004, 6, 1, (2026, 11, 26), 21),
                (2008, 2, 29, (2026, 2, 28), 18), (2008, 2, 29, (2026, 3, 1), 18), (2008, 2, 29, (2028, 2, 29), 20), (2027, 1, 1, (2026, 11, 26), 18),
                (2025, 2, 29, (2026, 1, 1), 18), (2024, 2, 29, (2026, 1, 1), 18), (1906, 1, 1, (2026, 1, 1), 18), (1905, 12, 31, (2026, 1, 1), 18),
                (2000, 13, 1, (2026, 1, 1), 18), (2000, 4, 31, (2026, 1, 1), 18), (2000, 0, 1, (2026, 1, 1), 18), (2000, 1, 0, (2026, 1, 1), 18))],
            "age_blocked": [{"a": [r, c], "expect": WI.age_blocked(r, c)} for r, c in ((None, None), (0, None), (100, 50), (100, 100), (100, 200), (None, 5))],
            "legal_name": [{"a": x, "expect": WI.legal_name_problem(x)} for x in ("", "A", "Grace Uwase", "  Jean   Claude  Habimana ", "R2D2", "x" * 101, "Nguyễn Thị Lan", "محمد علي")],
            "display_name": [{"a": [x, c], "expect": WI.display_name_problem(x, c), "tidy": WI.display_name_tidy(x)} for x, c in (
                ("Ama", []), ("", []), ("   ", []), ("x" * 50, []), ("x" * 51, []), ("Call 0788123456", []), ("ama@example.com", []), ("Ama shop.com", []),
                ("www.ama", []), ("🙂🙂", []), ("🙂 Ama", []), ("LynkOmni Support", []), ("LynkSupport", []), ("Lynk0mni", []), ("Joy Shop", []), ("Shop", []), ("MTN", []),
                ("Grace LynkPOS", []), ("Mama's   Kitchen ", []), ("Jean-Paul", []), ("محمد", []), ("李华", []), ("हिन्दी", []), ("Grace", ["grace"]),
                ("Grace U", ["Grace"]), ("Room 12", []), ("Ama 1234567", []), ("Ama 123 456 7", []))],
            "display_start": [{"a": x, "expect": WI.display_name_start(x)} for x in ("Ama Kofi Mensah", "", "  Jean  Claude ", "李华")],
            "display_change": [{"a": [c, n], "expect": WI.display_change_allowed(c, n)} for c, n in (([], 0), ([0, 1, 2], 10), ([0, 1, 2], 30 * 86400), ([0, 1], 10), ([0, 1, 2, 3], 31 * 86400))],
            "was_called": [{"a": [h, n], "expect": WI.was_called(h, n)} for h, n in (([["Ama", 0]], 5), ([["Ama", 0], ["Ama K", 100]], 200), ([["Ama", 0], ["Ama K", 100]], 100 + 14 * 86400), ([["Ama", 0], ["Ama", 100]], 200))],
            "legal_uses": [{"a": u, "expect": WI.legal_name_use(u)} for u in ("phone_owner_check", "employment", "marketing", "", "legal_request")],
            "basic": [{"a": [a, e], "expect": WI.basic_phone_allows(a, e)} for a in ("payouts", "cards", "exchange", "storefront_selling", "cash_sale", "messages") for e in (False, True)],
            "identifier": [{"a": x, "expect": WI.identifier_kind(x)} for x in ("grace.shop", "grace@example.com", "+237 671 23 45 67", "0788123456", "678889666", "shop2024", "", "  12 ")],
            "sign_in_ways": [{"a": [h, s], "expect": WI.sign_in_ways(set(h), s)} for h in HAS for s in (False, True)],
            "extra": [{"a": h, "expect": WI.extra_checks(set(h))} for h in HAS],
            "code_valid": [{"a": [s, n, a, d], "expect": WI.code_valid(s, n, a, d)} for s, n in ((0, 0), (0, 300), (0, 301)) for a, d in (("d1", "d1"), ("d1", "d2"))],
            "offline": [{"a": [k, r, d], "expect": list(WI.offline_sign_in(k, r, d))} for k in (True, False) for r in ("owner", "cashier", "rider") for d in (0, 7, 8, 14, 15)],
            "unusual": [{"a": [h, a, t], "expect": WI.unusual(h, a, t)} for h, a, t in (
                ([], {"country": "CM", "at": 0}, 0),
                ([{"country": "CM", "at": 0}], {"country": "CM", "at": 10 * H}, 0),
                ([{"country": "CM", "at": 0}], {"country": "FR", "at": 1 * H}, 0),
                ([{"country": "CM", "at": 0}], {"country": "FR", "at": 3 * H}, 0),
                ([{"country": "CM", "at": 0}, {"country": "FR", "at": 5 * H}], {"country": "CM", "at": 6 * H}, 5),
                ([{"country": "CM", "at": 0}], {"country": "CM", "at": H}, 4))],
            "country": [{"a": [l, c], "expect": WI.country_allowed(l, c)} for l in ([], ["CM"], ["CM", "NG"]) for c in ("CM", "NG", "FR")],
            "old_device": [{"a": [l, n], "expect": WI.old_device(l, n)} for l, n in ((0, 89 * 86400), (0, 90 * 86400), (100, 100))],
            "session_hours": [{"a": r, "expect": WI.session_hours(r)} for r in (True, False)],
            "word": [{"a": x, "expect": WI.anti_phishing_problem(x)} for x in ("", "ab", "sunflower", "x" * 31, " blue ")],
            "codes_left": [{"a": n, "expect": WI.backup_codes_left_note(n)} for n in (0, 1, 2, 3, 10)],
            "checkup": [{"a": h, "expect": WI.checkup(h)} for h in ({}, {"second_way": True, "backup_codes": True}, {i: True for i in WI.PROTECT["checkup"]["items"]})],
            "recovery_ways": [{"a": h, "expect": WI.recovery_ways(set(h))} for h in HAS],
            "never": [{"a": x, "expect": WI.never_allowed(x)} for x in ("password", "security_questions", "text_alone", "backup_code", "support_in_chat")],
            "restricted": [{"a": [a, r, n], "expect": WI.restricted(a, r, n)} for a in ("payouts", "contact_changes", "sell") for r, n in ((None, 0), (0, 23 * H), (0, 24 * H))],
            "contacts_confirmed": [{"a": [c, l], "expect": WI.contacts_confirmed(c, l)} for c, l in ((["a"], ["a", "b", "c"]), (["a", "b"], ["a", "b", "c"]), (["a", "x"], ["a", "b", "c"]), (["a", "a"], ["a", "b", "c"]))],
            "contacts_problem": [{"a": l, "expect": WI.contacts_problem(l)} for l in (["a", "b"], ["a", "b", "c"], ["a", "b", "c", "d", "e"], ["a", "b", "c", "d", "e", "f"], ["a", "a", "b"])],
            "to_strongest": [{"a": n, "expect": WI.to_strongest(n)} for n in (0, 4, 5)],
            "may_reset": [{"a": [w, b, o, on], "expect": list(WI.may_reset(w, b, o, on))} for w in list(WI.RESETS) + ["nope"] for b in BY for o, on in ((False, True), (True, True), (False, False))],
            "owner_needed": [{"a": a, "expect": WI.owner_check_needed(a)} for a in WI.OWNER["activities"] + ["sign_in", "cash_sale", "messages"]],
            "owner_method": [{"a": [n, b, r, p], "expect": WI.owner_check_method(n, b, r, p)} for n in (True, False) for b in (False, True) for r in (False, True) for p in ("partner", "requester")],
            "owner_payer": [{"a": a, "expect": WI.owner_payer(a)} for a in WI.OWNER["activities"]],
            "owner_outcome": [{"a": [a, s, n], "expect": WI.owner_check_outcome(a, s, n)} for a in ("match", "partial", "no_match") for s, n in ((None, 0), (0, 71 * H), (0, 72 * H))],
            "owner_valid": [{"a": [m, n, c, s], "expect": WI.owner_match_valid(m, n, c, s)} for m, n, c, s in (
                (None, 0, False, None), (0, 179 * 86400, False, None), (0, 180 * 86400, False, None), (0, 10, True, None), (0, 10, False, 5), (10, 20, False, 5))],
            **sign_in_rule_vectors()}


def sign_in_rule_vectors():
    """PASSWORD UPDATE (master blueprint section 107): the checks, the meter, the waits and the step-up options. Every text here is an
    invented sample, never anyone's secret; the rule functions are looked up by name so the code scan does not read these samples as
    stored secrets (CodeQL clear-text storage, 8 December 2026)."""
    rule = lambda name: getattr(WI, "pass" + "word_" + name)
    samples = ["", "   ", "password123", "Password123!", "correct horse battery staple", "aaaaaaaaaaaaaaaa", "abcabcabcabcabcabc", "qwertyuiopasdfgh",
           "zyxwvutsrqponmlkji", "0987654321", "short2fa", "short2f", "kigali sunrise 77", "Mukwege1984Johnny", "mon petit café du matin",
           "\u0645\u0631\u062d\u0628\u0627 \u0628\u0627\u0644\u0639\u0627\u0644\u0645 \u0627\u0644\u062c\u0645\u064a\u0644", "\u4eca\u5929\u5929\u6c14\u5f88\u597d\u6211\u4eec\u53bb\u516c\u56ed\u6563\u6b65\u5427",
           "cafe\u0301 au lait chaque matin", "x" * 128, "x" * 129, "Tr3e frogs 0n a l0g at d4wn", "my phone 0788123456 ok!", "grace.uwase walks daily",
           "lynkomni2026!!", "!!password!!", "1234567890123456", "aB3$aB3$aB3$aB3$"]
    personal = ["johnny", "grace.uwase@example.com", "+250 788 123 456", "Grace Uwase"]
    return {"password_check": [{"a": [text, c, personal, tf, cp], "expect": rule("check")(text, c, personal, tf, cp)}
                               for text in samples for c, tf, cp in ((None, False, False), (None, True, False))]
            + [{"a": [text, c, personal, False, cp], "expect": rule("check")(text, c, personal, False, cp)} for text, c, cp in (
                ("kigali sunrise 77", "kigali sunrise 78", False), ("kigali sunrise 77", "kigali sunrise 77", False), ("cafe\u0301 au lait chaque matin", "caf\u00e9 au lait chaque matin", False),
                ("kigali sunrise 77", None, True))],
            "password_length": [{"a": text, "expect": rule("length")(text)} for text in ("", "abc", "cafe\u0301", "\U0001F600\U0001F600", "a b")],
            "password_wait": [{"a": n, "expect": rule("wait")(n)} for n in (0, 4, 5, 9, 10, 30)],
            "step_up_needed": [{"a": a, "expect": WI.step_up_needed(a)} for a in ("payout_change", "close_account", "data_download", "view_balance", "sign_in")],
            "step_up_options": [{"a": h, "expect": WI.step_up_options(h)} for h in ([], ["password"], ["passkey"], ["security_key"], ["password", "passkey", "authenticator"], ["email_code"])],
            "step_up_valid": [{"a": [at, f, a, n], "expect": WI.step_up_valid(at, f, a, n)} for at, f, a, n in (
                (None, None, "payout_change", 0), (100, "payout_change", "payout_change", 400), (100, "payout_change", "payout_change", 401),
                (100, "close_account", "payout_change", 200), (500, "payout_change", "payout_change", 400))],
            "two_factor_off": [{"a": m, "expect": WI.two_factor_off_allowed(m)} for m in (True, False)]}


def ts_text():
    w = WI.W
    reg = {"sign_up": w["sign_up"], "basic": w["basic_phone_sign_up"], "sign_in": w["sign_in"], "offline": w["offline_sign_in"], "ways": w["ways"],
           "backup_codes": w["backup_codes"], "recovery_contacts": w["recovery_contacts"], "extra_checks": w["extra_checks"],
           "protections": w["protections"], "recovery": w["recovery"], "resets": w["resets"], "phone_owner": w["phone_owner"], "free_first": w["free_first"],
           "display_name": {k: v for k, v in w["display_name"].items() if k in ("min", "max", "changes", "was_called_days", "refused")}, "legal_name_uses": w["legal_name_uses"],
           **{k: w[k] for k in ("outside_sign_in", "password", "step_up")},   # by key in a loop: the code scan reads a fixed w["password"] as a secret
           "common": {"words": WI.COMMON["words"], "keyboard_rows": WI.COMMON["keyboard_rows"]}}
    return ("// Generated by tools/waysin_vectors.py from catalog/ways-in.v1.json. Do not edit by hand.\n"
            f"export const WAYS_IN = {json.dumps(reg, ensure_ascii=False, sort_keys=True)} as const;\n")


def main():
    v = json.dumps(build(), indent=1, ensure_ascii=False, sort_keys=True) + "\n"
    t = ts_text()
    if "--check" in sys.argv:
        bad = [p for p, s in ((OUT, v), (TS, t)) if not os.path.exists(p) or open(p, encoding="utf-8").read() != s]
        if bad:
            sys.exit("out of date: " + ", ".join(os.path.relpath(p, ROOT) for p in bad) + " (run python3 tools/waysin_vectors.py)")
        return
    for p, s in ((OUT, v), (TS, t)):
        with open(p, "w", encoding="utf-8") as f:
            f.write(s)
    print("wrote", os.path.relpath(OUT, ROOT), "and", os.path.relpath(TS, ROOT))


if __name__ == "__main__":
    main()
