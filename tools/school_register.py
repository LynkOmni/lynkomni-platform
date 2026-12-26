#!/usr/bin/env python3
"""LynkSchool's register (sections 4 and 9B): checks catalog/school.v1.json and writes it into ts/src/school.generated.ts.

    python3 tools/school_register.py            writes the TypeScript copy
    python3 tools/school_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "school.v1.json")
TS = os.path.join(ROOT, "ts", "src", "school.generated.ts")


def problems(r):
    out, c = [], r["record"]
    roles = set(c["roles"])
    if not set(c["enrol"]) | set(c["lead"]) | set(c["report_card"]["approve"]) <= roles or "teacher" in c["report_card"]["approve"]:
        out.append("who enrols, leads and approves are roles of this register, and a teacher never approves a report card")
    a = c["attendance"]
    if not set(a["here"]) < set(a["marks"]) or "excused" in a["here"]:
        out.append("present and late are here; excused is neither here nor absent")
    for part, words in (("attendance", ("never a punishment", "keeps the old one", "limited")),
                        ("marks", ("never counted as nothing", "rounded once", "only once the teacher confirms")),
                        ("report_card", ("never held back because of money", "did not write it", "never changes")),
                        ("guardians", ("only their own learners", "nothing at all", "never shown to the other household", "Every look is written down"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in c[part]["rule"]]
    for part, words in (("admissions", ("LynkAssist never does", "with a reason", "never more places than there are", "by someone else")),
                        ("fees", ("because of money", "only when the provider confirms", "did not ask for it", "adds up exactly"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in r[part]["rule"]]
    out += [f"telling guardians: {w}" for w in ("told once", "put right", "held in quiet hours") if w not in a["tell"]["rule"]]
    g = c["report_card"]["comment"]
    out += [f"the comment rule says: {w}" for w in ("never grades", "never names a health note", "only when the class teacher asks") if w not in g["rule"]]
    if not 0 < g["grow_bp"] < g["strong_bp"] <= 10000 or g["most"] < 1:
        out.append("a subject to grow in is below one done well")
    k = r["care"]
    for part, words in (("health", ("only what to do, never why", "guardian's agreement")), ("incidents", ("never by LynkAssist", "none is ever looked for")),
                        ("gate", ("only yes or no", "never followed")), ("roll_call", ("never as safe", "without internet")),
                        ("bus", ("never kept or shown", "says it is empty", "guardian's agreement")), ("meals", ("never shown at the counter",)), ("loans", ("never keep a learner",))):
        out += [f"the {part} rule says: {w}" for w in words if w not in k[part]["rule"]]
    if "teacher" in k["health"]["read"] or "driver" in k["health"]["read"] or not set(k["incidents"]["private"]) <= set(k["incidents"]["kinds"]):
        out.append("health notes in full are for the nurse and the head, and private kinds are kinds of incident")
    for part, words in (("timetable", ("says which lesson did not fit", "a head confirms each one", "A head approves it")), ("exams", ("never says why", "two exams at once")),
                        ("bank", ("somebody else checks it", "never changes", "only a proposed mark until", "nobody loses a mark", "only after the teacher closed")),
                        ("links", ("works in full without any of them", "who helped is never on them", "never marked absent by itself", "comes back as a proposed mark"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in r[part]["rule"]]
    for part, words in (("year_end", ("a head decides", "proposes nothing")), ("transcript", ("never a mark or a name", "only as a fingerprint")), ("transfer", ("never fees owed", "agrees")),
                        ("returns", ("to none outside", "never changes")), ("early", ("decides nothing", "never among the reasons")), ("keeper", ("joins once", "never overwritten"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in r["years"][part]["rule"]]
    if not set(r["admissions"]["decide"]) <= set(c["lead"]) or not set(r["fees"]["approve"]) <= set(c["lead"]):
        out.append("only an owner or a head admits a learner or approves help with fees")
    b = r["bank"]
    if "teacher" in b["check"] or not 0 < b["minutes"][0] < b["minutes"][1] or b["look_least"] < 5 or not 0 < b["look_bp"] < 10000:
        out.append("the question bank: a head checks for any subject, minutes are a range, and a question is looked at only from 5 learners up")
    h = r["teaching"]
    for part, words in (("curriculum", ("never makes one up",)), ("lessons", ("not taught teaches nothing",)), ("homework", ("never a name", "takes no marks away")), ("catch_up", ("never on it",)),
                        ("from_home", ("never marked absent",)), ("plans", ("only what to do, never why", "did not write it approved", "never writes")), ("head_report", ("names no learner", "compares no teacher"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in h[part]["rule"]]
    if "teacher" in h["plans"]["approve"] + h["curriculum"]["write"] + h["head_report"]["read"] or not set(h["homework"]["night_set"]) <= set(c["lead"]):
        out.append("a head approves a learning plan, keeps the curriculum and sets how much homework an evening holds")
    y = r["families"]
    for part, words in (("notices", ("did not write it", "gets nothing", "never shown as safe")), ("forms", ("No answer is never a yes", "answer is no until", "do not count for it")), ("card", ("never a name", "only as fingerprints")),
                        ("merit", ("never taken as a punishment", "never listed or ranked")), ("portfolio", ("said yes to photos",)), ("group", ("none about a class or a learner", "is hidden"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in y[part]["rule"]]
    if not set(y["notices"]["urgent"]) <= set(c["lead"]) or "office" in y["notices"]["approve"] or y["group"]["least"] < 5:
        out.append("a head sends urgent words and approves the others, and a group never sees fewer than five learners")
    out += [f"the rota rule says: {w}" for w in ("never left out in silence", "did not make it", "both say yes") if w not in r["rota"]["rule"]]
    if not set(r["rota"]["approve"]) <= set(c["lead"]) or not set(r["rota"]["roles"]) <= roles:
        out.append("a head approves the rota, and duties are for roles of this register")
    for part, words in (("log", ("never a charge by itself", "only by somebody who may")), ("away", ("never over a mark",)), ("boarding", ("a head allowed", "never shown as safe")), ("wallet", ("only yes or no", "never refused because of money", "once the provider confirms"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in r["life"][part]["rule"]]
    if not set(r["life"]["boarding"]["allow"]) <= set(c["lead"]) or "office" in r["life"]["wallet"]["undo"]:
        out.append("a head allows a leave pass, and whoever stands at the counter never takes a sale back")
    for part, words in (("skills", ("does not teach that subject", "once a teacher said yes")), ("courses", ("in the order they asked",)), ("papers", ("looks and decides", "never called copying by itself")), ("appeals", ("does not teach that work",)),
                        ("finish", ("did not make it approves",)), ("recite", ("compared with another",)), ("therapy", ("LynkAssist see nothing",)), ("packs", ("never loses them unsaid",))):
        out += [f"the {part} rule says: {w}" for w in words if w not in r["paths"][part]["rule"]]
    if "teacher" in r["paths"]["therapy"]["write"]:
        out.append("a teacher never reads the notes of a therapy session")
    for part, words in (("grants", ("never moves afterwards", "did not write it closes it")), ("sponsors", ("before the family said yes", "never marks, health or family")), ("plan", ("never guessed", "about one teacher or one learner")), ("compare", ("never with a named school", "is not shown"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in r["better"][part]["rule"]]
    if r["better"]["compare"]["least"] < 5:
        out.append("averages never come from fewer than five schools")
    w9 = r["wide"]
    for part, words in (("shifts", ("never moved by itself",)), ("houses", ("never who brought or missed",)), ("leaders", ("a guardian says yes", "never sees marks, health, family or money")),
                        ("after", ("never ranks a learner or a place", "did not write it")), ("entries", ("number is never kept", "never changes", "never made up")),
                        ("letters", ("only what the record holds", "never a name", "never refused because of money")), ("teachers", ("never a teacher's name", "moves nobody"))):
        out += [f"the {part} rule says: {w}" for w in words if w not in w9[part]["rule"]]
    if w9["houses"]["least"] < 5 or "teacher" in w9["entries"]["write"] + w9["letters"]["write"]:
        out.append("a house with fewer than five learners shows no points, and a teacher writes no exam list and no official letter")
    p11, groups = r["menu"], r["kinds"]
    known = set(groups) | {k for l in groups.values() for k in l}
    out += [f"the menu rule says: {w}" for w in ("Nothing is deleted", "one tap away", "always in the menu", "never change by kind") if w not in p11["rule"]]
    if not {"sch_health", "sch_gate", "sch_register", "sch_records"} <= set(p11["always"]) or set(p11["always"]) & set(p11["needed_by"]) or any(not v or not set(v) <= known for v in p11["needed_by"].values()) or not set(p11["change"]) <= roles:
        out.append("each page is always there or needed by known kinds of school, and health, the gate, the register and the records are always there")
    p10 = r["asking"]
    out += [f"the questions rule says: {w}" for w in ("only with figures counted", "never guesses", "never says why", "never touches a health note", "only their own classes", "at least five learners") if w not in p10["rule"]]
    if p10["least"] < 5 or any(not set(q["roles"]) <= roles for q in p10["asks"].values()) or any("teacher" in p10["asks"][q]["roles"] or "office" in p10["asks"][q]["roles"] for q in ("fees_late", "fees_soon")):
        out.append("an average needs five learners, only roles of this register ask, and a teacher or the office never asks about the school's money")
    p9 = r["public"]
    out += [f"the public page rule says: {w}" for w in ("never shows a learner", "did not write the page approves it", "never from the school or from money", "never told who reported", "after five wrong codes") if w not in p9["rule"]]
    if "teacher" in p9["write"] or not 0 < p9["badge_days"] <= 366 or p9["wrong_codes"] != 5:
        out.append("the office or a head writes the public page, the badge lasts a year at most and five wrong codes make it wait")
    if r["children"]["no_learner_account_under"] != 18:
        out.append("a learner under 18 has no account of their own")
    return out


def main(argv):
    with open(SRC, encoding="utf-8") as f:
        r = json.load(f)
    text = ("// GENERATED by tools/school_register.py from catalog/school.v1.json. Do not edit by hand.\n"
            "export const SCHOOL = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n")
    bad = problems(r)
    if "--check" in argv:
        now = ""
        if os.path.exists(TS):
            with open(TS, encoding="utf-8") as f:
                now = f.read()
        if now != text:
            bad.append("ts/src/school.generated.ts is stale: run python3 tools/school_register.py")
    elif not bad:
        with open(TS, "w", encoding="utf-8") as f:
            f.write(text)
    print("\n".join(bad) if bad else "school: register and TypeScript copy agree")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
