"""Writes contract/vectors/own-help.v1.json from core/own_help.py (the reference), which ts/src/ownhelp.ts must match step by step.

    python3 tools/own_help_vectors.py            after a change to core/own_help.py or catalog/support-plans.v1.json
    python3 tools/own_help_vectors.py --check    fails when the file is stale

A step is [name in the app's engine, its arguments]. Each desk is walked by a fixed sequence of random choices, so the refusals are tried
as often as the successes, and the whole desk is compared at the end by its fingerprint."""
import hashlib
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core.own_help import OwnHelp  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "own-help.v1.json")
MON = 29985660                                    # Tuesday 5 January 2027, 09:00 UTC, in minutes since 1970
NAMES = {"addHours": "add_hours", "setHours": "set_hours", "addTeam": "add_team", "setTeam": "set_team", "removeTeam": "remove_team", "removeHours": "remove_hours", "setTimes": "set_times", "addPerson": "add_person", "setPerson": "set_person",
         "setRole": "set_role", "removePerson": "remove_person", "setOnline": "set_online", "addKind": "add_kind", "setKind": "set_kind", "removeKind": "remove_kind", "addReady": "add_ready", "setReady": "set_ready", "removeReady": "remove_ready",
         "approveReady": "approve_ready", "readyFor": "ready_for", "addArticle": "add_article", "setArticle": "set_article", "removeArticle": "remove_article", "showArticle": "show_article", "addRule": "add_rule", "setRule": "set_rule",
         "removeRule": "remove_rule", "switchRule": "switch_rule", "waitFor": "wait_for", "assistantSolved": "assistant_solved", "pass": "pass_on", "answerAsk": "answer_ask", "answerAll": "answer_all", "toReview": "to_review", "forCustomer": "for_customer",
         "kindOf": "kind_of", "promiseFor": "promise_for", "tryRule": "try_rule", "setReport": "set_report", "removeReport": "remove_report", "dueReports": "due_reports", "useAdvice": "use_advice"}
SAID = ["My delivery is LATE", "remboursement s'il vous plaît, Élodie", "Où est ma commande?", "المنتج خاطئ", "refund", "இது உடைந்துள்ளது", "late late refund", "Do you open on Sunday?", "  ", "ok"]
WORDS = [["late", "delivery"], ["refund", "remboursement"], ["خاطئ"], [], ["உடைந்துள்ளது"], ["open"]]


def walk(seed, tier, steps):
    rnd = random.Random(seed); pick = rnd.choice; at = MON
    d = OwnHelp(tier, {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": pick([0, 60, 330, -300])}, new_ref=lambda: "REF")
    ids = lambda rows, extra="none": pick([x["id"] for x in rows] + [extra]); who = lambda: pick([p["id"] for p in d.people] + ["ama"] * 6 + ["nobody"])
    cust = lambda: pick(["jean", "kofi", "grace", "ama", "p1"]); lang = lambda: pick(["en", "fr", "ar"]); out = []; made = 0
    cal = lambda: {"offset": pick([0, 60]), "days": pick([[1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 7], [2, 2], []]), "open": pick([480, 540, 0]), "close": pick([1080, 1440, 300]), "holidays": pick([[], ["2027-01-06"], ["2027-13-01"]])}
    team = lambda: {"name": pick(["Money", "Repairs", "Help", " "]), "hours": ids(d.hours)}
    kind = lambda: {"name": pick(["Refund", "Late", "Broken", ""]), "team": ids(d.teams), "words": pick(WORDS)}
    rule = lambda: {"when": pick(["opened", "opened", "late", "solved"]), "words": pick(WORDS), "then": (then := pick(["team", "urgent", "ready_answer", "tell_lead"])), "value": ids(d.teams) if then == "team" else ids(d.ready) if then == "ready_answer" else ""}
    ready = lambda: {"title": pick(["Late", "Hours", ""]), "text": pick([{"en": "Hello {name}, {number}"}, {"fr": "Bientôt", "en": "Soon"}, {"en": " "}])}
    art = lambda: {"title": pick([{"en": "Late delivery"}, {"fr": "Commande"}, {"en": ""}]), "text": {"en": pick(["refund within 14 days", "We open on Sunday"])}}
    own = lambda: {"name": pick(["By team", "By helper", "Mondays", " "]), "split": pick(["team", "helper", "weekday", "kind", "lang", "colour"]), "figures": pick([["stars", "tickets"], ["in_time"], ["again"], []]), "every": pick(["", "week", "week", "month", "day"]), "to": pick([["ama"], ["ama"], ["ama"], [ids(d.people)], []])}
    tip = lambda: pick([x["key"] for x in d.advice("ama", at) or []] + ["team:k9:t1"])
    def person(x):
        if rnd.random() < .3: x["brands"] = [pick(["main", "b2"])]
        return x
    for _ in range(steps):
        at += pick([0, 1, 5, 30, 200, 1440]); t = ids(d.tickets); by = who(); made += 1
        op, args = pick([
            lambda: ("addHours", [by, pick(["Night", ""]), cal(), at]), lambda: ("setHours", [by, ids(d.hours), cal(), at, pick(["", "New"])]), lambda: ("removeHours", [by, ids(d.hours), at]),
            lambda: ("addTeam", [by, {**team(), **pick([{}, {"answer": 60, "solve": 600}, {"answer": 60, "solve": 30}])}, at]), lambda: ("setTeam", [by, ids(d.teams), team(), at]), lambda: ("removeTeam", [by, ids(d.teams), at]), lambda: ("setTimes", [by, ids(d.teams), pick([30, 240]), pick([600, 20]), at]),
            lambda: ("addPerson", [by, person({"id": f"p{pick([1, 2, 3, 4])}", "name": pick(["Ben", "Eve", ""]), "role": pick(["helper", "helper", "lead", "owner"]), "teams": pick([[ids(d.teams)], [x["id"] for x in d.teams], []]), "langs": [lang()]}), at, pick([True, False])]),
            lambda: ("setPerson", [by, ids(d.people), person({"name": pick(["Benoit", ""]), "teams": pick([[ids(d.teams)], [x["id"] for x in d.teams]]), "langs": [lang()]}), at]), lambda: ("setRole", [by, ids(d.people), pick(["helper", "lead", "owner"]), at]), lambda: ("removePerson", [by, ids(d.people), at]), lambda: ("setOnline", [ids(d.people), pick([True, True, False]), at]),
            lambda: ("addKind", [by, kind(), at]), lambda: ("setKind", [by, ids(d.kinds), kind(), at]), lambda: ("removeKind", [by, ids(d.kinds), at]),
            lambda: ("addReady", [by, ready(), at]), lambda: ("setReady", [by, ids(d.ready), ready(), at]), lambda: ("removeReady", [by, ids(d.ready), at]), lambda: ("approveReady", [by, ids(d.ready), at]), lambda: ("readyFor", [ids(d.ready), t]),
            lambda: ("addArticle", [by, {**art(), "live": pick([True, False])}, at]), lambda: ("setArticle", [by, ids(d.articles), art(), at]), lambda: ("removeArticle", [by, ids(d.articles), at]), lambda: ("showArticle", [by, ids(d.articles), pick([True, False]), at]), lambda: ("search", [pick(SAID), lang()]),
            lambda: ("addRule", [by, rule(), at]), lambda: ("setRule", [by, ids(d.rules), rule(), at]), lambda: ("removeRule", [by, ids(d.rules), at]), lambda: ("switchRule", [by, ids(d.rules), pick([True, False]), at]), lambda: ("tryRule", [pick(WORDS)]), lambda: ("kindOf", [pick(SAID)]), lambda: ("promiseFor", [ids(d.teams), at]),
            *[lambda: ("open", [{"customer": cust(), "name": "Jean", "way": "chat", "text": pick(SAID), "lang": lang(), "at": at, "brand": pick(["main", "b2"]), "origin": f"o{pick([made, made, made, 3])}"}])] * 5, *[lambda: ("assign", [at])] * 4, *[lambda: ("take", [by, at])] * 2,
            *[lambda: ("say", [by, t, pick(SAID), at, pick([0, 1, 3, 9]), f"s{made}"])] * 4, *[lambda: ("say", [(x := d.find(t)) and x["helper"] or "ama", t, "It is on its way", at, len(x["messages"]) if x else 0, f"s{made}"])] * 5,
            lambda: ("note", [by, t, pick(SAID), at]), lambda: ("waitFor", [(x := d.find(t)) and x["helper"] or by, t, at]), *[lambda: ("write", [(x := d.find(t)) and x["customer"] or "jean", t, pick(SAID), at, f"w{pick([made, 4])}"])] * 3,
            *[lambda: ("solve", [(x := d.find(t)) and x["helper"] or by, t, at])] * 4, lambda: ("assistantSolved", [(x := d.find(t)) and x["customer"] or "jean", t, "See the article", at]), *[lambda: ("pass", [(x := d.find(t)) and x["helper"] or by, t, ids(d.teams), pick(["wrong team", " "]), at])] * 2,
            *[lambda: ("ask", [(x := d.find(t)) and x["helper"] or by, t, ids(d.teams), pick(["Was it paid?", ""]), at])] * 2, lambda: ("answerAsk", [by, t, pick([a["id"] for x in d.tickets for a in x["asks"]] + ["s0"]), pick(["Yes", ""]), at]),
            *[lambda: ("attach", [(x := d.find(t)) and pick([x["customer"], x["helper"] or by]) or by, t, {"id": f"f{pick([made, made, 5])}", "name": pick(["photo.jpg", "bill.pdf", " "]), "size": pick([2000, 2000, 0])}, at])] * 3,
            *[lambda: ("checked", [t, pick([m["file"]["id"] for m in (d.find(t) or {"messages": []})["messages"] if "file" in m] + ["f0"]), pick(["safe", "safe", "warned", "held", "refused"]), at])] * 3,
            lambda: ("tie", [by, t, [ids(d.tickets), ids(d.tickets)], at]), lambda: ("untie", [by, t, at]), lambda: ("answerAll", [by, t, pick([{"en": "Fixed", "fr": "Réparé"}, {"en": ""}]), pick([True, True, False]), at]), lambda: ("close", [at]), lambda: ("tick", [at]),
            lambda: ("clock", [t, at, pick(["answer", "solve"])]), *[lambda: ("rate", [(x := d.find(t)) and x["customer"] or "jean", t, pick([1, 2, 5, 9]), "fine"])] * 2, lambda: ("review", [by, t, pick([True, False]), pick(["Good", ""])]), lambda: ("report", [by, at - pick([10000, 600000]), at + 1]), lambda: ("used", [at, MON]),
            *[lambda: ("setReport", [by, pick(["", "", ids(d.reports)]), own(), at])] * 2, lambda: ("removeReport", [by, ids(d.reports), at]), lambda: ("dueReports", [at]), lambda: ("rows", [by, pick(["kind", "team", "helper", "way", "brand", "lang", "weekday", "hour"]), at - pick([10000, 600000]), at + 1]),
            lambda: ("forecast", [by, at]), lambda: ("advice", [by, at]), lambda: ("useAdvice", [by, tip(), at]), *([lambda: ("hush", [by, tip(), at])] if rnd.random() < .2 else []), lambda: ("forCustomer", [cust(), t])])()
        out.append([op, args, run(d, op, args)])
    return {"tier": tier, "offset": first_offset(seed), "steps": out, "end": print_of(d.state())}


def busy():
    """Ten weeks at a shop on Max: every Monday 4 questions about refunds, every other weekday one. All refunds are passed from Help to Money, which solves
    them; one in five comes in German at night. Worked by hand: each Monday to come 4, the other weekdays 1, never on Sunday."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON + 6 * 1440
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    go("addTeam", "ama", {"name": "Money", "hours": "h1"}, at); money = d.teams[1]["id"]; go("addPerson", "ama", {"id": "ben", "name": "Ben", "role": "helper", "teams": [money], "langs": ["en"]}, at); go("setOnline", "ben", True, at); go("addKind", "ama", {"name": "Refund", "team": "t1", "words": ["refund"]}, at)
    go("setReport", "ama", "", {"name": "Weeks", "split": "kind", "figures": ["tickets", "stars"], "every": "week", "to": ["ama"]}, at); go("setReport", "ama", "", {"name": "Months", "split": "helper", "figures": ["solved"], "every": "month", "to": ["ama"]}, at); go("addReady", "ama", {"title": "Refund rules", "text": {"en": "Within 14 days"}}, at)
    for day in range(70):
        now = at + day * 1440; go("dueReports", now - 61); go("dueReports", now); go("dueReports", now + 1)
        for i in range(0 if day % 7 == 6 else 4 if day % 7 == 0 else 1):
            night = (day + i) % 5 == 0; m = now + 30 + i + (660 if night else 0); t = go("open", {"customer": f"c{day}{i}", "name": "Jean", "way": "chat", "text": "A refund", "lang": "de" if night else "en", "at": m, "brand": "main", "origin": f"o{day}{i}"})["id"]
            go("assign", m); go("pass", "ama", t, money, "a refund", m + 1); go("assign", m + 1); go("say", "ben", t, "Paid back", m + 2, 1, f"s{day}{i}"); go("solve", "ben", t, m + 3); go("rate", f"c{day}{i}", t, 5 if i else 4)
    end = at + 70 * 1440
    for x in ("forecast", "advice"): go(x, "ama", end); go(x, "ben", end)
    for x in ("kind", "team", "helper", "way", "brand", "lang", "weekday", "hour"): go("rows", "ama", x, at, end)
    go("hush", "ama", "lang:de:", end); go("useAdvice", "ama", f"team:{d.kinds[0]['id']}:{money}", end); go("advice", "ama", end); go("setOnline", "ben", False, end); go("advice", "ama", end + 90 * 1440)
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def first_offset(seed):
    """The first choice of the walk."""
    return random.Random(seed).choice([0, 60, 330, -300])


def run(d, op, args):
    if op == "open": x = dict(args[0]); r = d.open(x.pop("customer"), x.pop("name"), x.pop("way"), x.pop("text"), x.pop("lang"), x.pop("at"), **x)
    else: r = getattr(d, NAMES.get(op, op))(*args)
    return [a["id"] for a in r] if op == "search" else r


def print_of(state):
    """The whole desk in one line, the same in both languages: keys in order and no spaces."""
    return hashlib.sha256(json.dumps(state, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def text():
    desks = [walk(seed, tier, 400) for tier in ("free", "plus", "pro", "max") for seed in range(1, 6)] + [busy()]
    return json.dumps({"about": "GENERATED by tools/own_help_vectors.py from core/own_help.py. Do not edit by hand.", "desks": desks}, ensure_ascii=False, separators=(",", ":")) + "\n"


if __name__ == "__main__":
    t = text()
    if "--check" in sys.argv:
        sys.exit(0 if os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == t else print("contract/vectors/own-help.v1.json is stale: run python3 tools/own_help_vectors.py") or 1)
    open(OUT, "w", encoding="utf-8").write(t); d = json.loads(t)["desks"]; ok = sum(isinstance(r, dict) and r.get("ok") is True for x in d for _, _, r in x["steps"]); bad = sum(isinstance(r, dict) and r.get("ok") is False for x in d for _, _, r in x["steps"]); print(len(d), "desks,", ok, "done,", bad, "refused,", len(t) // 1024, "KB")
