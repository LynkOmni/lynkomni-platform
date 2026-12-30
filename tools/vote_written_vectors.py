#!/usr/bin/env python3
"""Shared cases for written names and comments: core/vote_written.py and the word locks of core/vote_crypto.py are the reference,
ts/src/votewritten.ts and ts/src/votecrypto.ts must agree.
  python3 tools/vote_written_vectors.py          writes contract/vectors/vote-written.v1.json
  python3 tools/vote_written_vectors.py --check  fails when it is out of date"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import vote_ballot as BL, vote_crypto as V, vote_voter as R, vote_written as W  # noqa: E402
from tools.vote_vectors import hx  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "vote-written.v1.json")
NAMES = ["  Ama   Mensah ", "ama mensah", "AMA MENSAH", "Zoë", "Zoe\u0308", "ﬁona", "", "   ", "12345", "O", "constructor", "__proto__", "أمينة خالد", "नेहा शर्मा", "می\u200cخواهم", "李雷", "a\u202eb",
         "tab\there", "x" * 60, "x" * 61, "🎉", "Ṣadé Àkàndé", "ΝΊΚΟΣ", "Straße", "İpek"]
COMMENTS = ["", "Thank you.", "One\r\nTwo\n\n\n\nThree  \n", "x" * 250, "x" * 251, "क" * 250, "\n\nHi\n", "a\u202eb"]


def build():
    L = ["Ama Mensah", "Bola Oke"]
    q = {"method": "plurality", "candidates": L}
    allow = [[x, W.allowed_problem(x), W.allowed(x)] for x in ({**q, "written": 1}, {**q, "written": 2}, {**q, "method": "approval", "written": 3}, {**q, "method": "approval", "written": 4}, {**q, "method": "yes_no", "written": 1},
             {**q, "written": 1, "weights": True}, q, {**q, "method": "irv", "written": 2})]
    problems = [[a, W.name_problem(*a)] for a in (["Nia", L], ["", L], ["ama  MENSAH", L], ["nia", L, ["Nia"]], ["x" * 61, L], ["李" * 60, L], ["𐐷" * 60, L], ["9", L])]
    reads = [[t, W.read_name(V.text_number(t.encode()))] for t in NAMES if len(t.encode()) <= 254]
    odd = [[format(x, "x"), W.read_name(x), W.read_comment([x, V.text_number(b""), V.text_number(b"")])] for x in (V.G, V.P - V.G, 1, V.P - 1, V.text_number(b"\xff\xfe"), V.text_number("Nia".encode()))]
    R1 = [[[1], ["Nia"]], [[1], ["nia"]], [[1], ["Nia"]], [[0], [""]], [[0], ["Ghost"]], [[1], [""]], [[1], ["ama mensah"]], [[1], ["Neea"]]]
    R2 = [[[1, 1], ["Nia", "NIA"]], [[1, 1], ["Kofi", "Nia"]], [[1, 0], ["Bola Oke", "Kofi"]], [[0, 0], ["", ""]], [[1, 1], ["", "Kofi A"]]]
    R3 = [[[1, 2, 3], ["Nia"]], [[2, 0, 1], ["nia"]], [[1, 0, 2], ["Ama Mensah"]], [[0, 1, 2], [""]], [[1, 1, 0], [""]], [[0, 0, 1], ["Ama Mensah"]], [[0, 0, 0], [""]], [[3, 2, 1], [""]]]
    count = [[a, W.with_names(q, *a)] for a in (["choose", [4, 2], R1, []], ["choose", [4, 2], R1, [["Neea", "Nia"]]], ["choose", [4, 2], R1, [["Neea", "Ama Mensah"], ["Nia", "Neea"]]],
             ["approve", [4, 2], R2, []], ["approve", [4, 2], R2, [["Kofi A", "Kofi"]]], ["rank", [], R3, []], ["rank", [], R3, [["Nia", "Bola Oke"]]], ["rank", [], R3, [["Nia", ""]]], ["choose", [4, 2], R1, [["Neea", "Nia"], ["Nia", ""]]], ["choose", [0, 0], [], []])]
    names = ["Nia", "Neea", "Nya"]
    joins = [[a, W.join_problem(*a)] for a in ([[], "Neea", "Nia", names, L], [[], "Neea", "Ama Mensah", names, L], [[], "Ama Mensah", "Nia", names, L], [[], "Zed", "Nia", names, L], [[], "Nia", "nia", names, L], [[["Neea", "Nia"]], "Neea", "Nya", names, L],
             [[["Neea", "Nia"]], "Nia", "Neea", names, L], [[["Neea", "Nia"]], "Nya", "Neea", names, L], [[], "Nia", "Zed", names, L], [[], "Nia", "", names, L], [[["Nia", ""]], "Neea", "Nia", names, L])]
    shown = [[r, W.for_everybody(r)] for r in ({"winners": ["Ama"], "totals": {"Ama": 9, "Nia": 6, "Ed": 2}, "written": {"Nia": 6, "Ed": 2}, "unnamed": 1, "on_ballot": 0, "joined": [["Edd", "Ed"]]}, {"winner": "Ed", "rounds": [{"Ama": 1, "Ed": 2, "Nia": 1}, ["Ed", "Nia"]], "written": {"Ed": 2, "Nia": 1}, "unnamed": 0, "on_ballot": 1},
             {"winners": ["Ama"], "totals": {"Ama": 9}}, {"questions": [{"winners": [], "written": {"Nia": 1}, "unnamed": 0, "on_ballot": 0, "totals": {"Nia": 1}}], "official": True})]
    rng, vid = V.seeded_rng("lynkvote-written-1"), "LOVOT-0000-0000-0004"; h = pow(V.G, rng(), V.P)
    contests = BL.contests({**q, "written": 1, "blank": True, "comment": True}); texts = {"main": [W.name_block("Zoë  A")], "comment": W.comment_blocks("Thank you.\nMore light, please.")}
    seed = "ab" * 32; b = R.locked_with(seed, h, vid, contests, [[0, 0, 1], []], texts); pub = V.public_ballot(b)
    return {"tidy": [[t, W.tidy(t), W.key(t)] for t in NAMES], "comments": [[t, W.comment_tidy(t), W.comment_problem(t), [x.hex() for x in W.comment_blocks(t)]] for t in COMMENTS], "allowed": allow, "name_problem": problems,
            "read": reads, "odd": odd, "with_names": count, "join_problem": joins, "for_everybody": shown,
            "lock": {"h": hx(h), "vote_id": vid, "contests": contests, "values": [[0, 0, 1], []], "seed": seed, "words": {k: [x.hex() for x in v] for k, v in texts.items()}, "ballot": hx(pub), "code": V.tracking_code("start", vid, b), "parts": R.part_prints(b)}}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if not os.path.exists(OUT) or open(OUT, encoding="utf-8").read() != text: sys.exit("out of date: run python3 tools/vote_written_vectors.py")
    else:
        with open(OUT, "w", encoding="utf-8") as f: f.write(text)
        print("wrote contract/vectors/vote-written.v1.json")
