"""Writes contract/vectors/own-help.v1.json from core/own_help.py (the reference), which ts/src/ownhelp.ts must match step by step.

    python3 tools/own_help_vectors.py            after a change to core/own_help.py or catalog/support-plans.v1.json
    python3 tools/own_help_vectors.py --check    fails when the file is stale

A step is [name in the app's engine, its arguments]. Each desk is walked by a fixed sequence of random choices, so the refusals are tried
as often as the successes, and the whole desk is compared at the end by its fingerprint."""
import copy
import hashlib
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core.own_help import OwnHelp, strict_rules# noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "own-help.v1.json")
MON = 29985660                                    # Tuesday 5 January 2027, 09:00 UTC, in minutes since 1970
NAMES = {"setPage": "set_page", "removePage": "remove_page", "pagesFor": "pages_for", "setShort": "set_short", "mayBin": "may_bin", "binTicket": "bin_ticket", "putTicketBack": "put_ticket_back", "noRating": "no_rating", "setTop": "set_top", "setAlso": "set_also", "setAbout": "set_about", "setOlds": "set_olds", "movedTo": "moved_to", "openedArticle": "opened_article", "moveRule": "move_rule", "setAgain": "set_again", "readNews": "read_news", "readyOf": "ready_of", "setQuick": "set_quick", "removeQuick": "remove_quick", "doQuick": "do_quick", "onlyThanks": "only_thanks", "editNote": "edit_note", "maySend": "may_send", "forWriter": "for_writer", "mailBack": "mail_back", "mailMark": "mail_mark", "sentOn": "sent_on", "setLink": "set_link", "removeLink": "remove_link", "linksFor": "links_for", "setQuiet": "set_quiet", "setReaders": "set_readers", "setCheck": "set_check", "stillRight": "still_right", "toCheck": "to_check", "setBlock": "set_block", "removeBlock": "remove_block", "addArticleFile": "add_article_file", "articleFileChecked": "article_file_checked", "dropArticleFile": "drop_article_file", "setSort": "set_sort", "removeSort": "remove_sort", "setThing": "set_thing", "removeThing": "remove_thing", "sameThing": "same_thing", "takeOffer": "take_offer", "answerOffer": "answer_offer", "stepDone": "step_done", "forKinds": "for_kinds", "setBasic": "set_basic", "fromHere": "from_here", "setKnown": "set_known", "dropKnown": "drop_known", "knownOn": "known_on", "meToo": "me_too", "askIn": "ask_in", "comeIn": "come_in", "askedIn": "asked_in", "takeBreak": "take_break", "setBreak": "set_break", "removeBreak": "remove_break", "setMark": "set_mark", "setStart": "set_start", "removeStart": "remove_start", "setIdle": "set_idle", "goneQuiet": "gone_quiet", "ruleBack": "rule_back", "sendForm": "send_form", "answerForm": "answer_form", "dropForm": "drop_form", "removeMark": "remove_mark", "setWhy": "set_why", "removeWhy": "remove_why", "canName": "can_name", "namedOn": "named", "readNamed": "read_named", "addPicture": "add_picture", "dropPicture": "drop_picture", "approveArticle": "approve_article", "putBack": "put_back", "planArticle": "plan_article", "setNews": "set_news", "newsNow": "news_now", "fileArticle": "file_article", "setSection": "set_section", "removeSection": "remove_section", "articleFrom": "article_from", "setLabel": "set_label", "removeLabel": "remove_label", "setField": "set_field", "removeField": "remove_field", "setMost": "set_most", "setUrgent": "set_urgent", "setAside": "set_aside", "openFor": "open_for", "customerSolved": "customer_solved", "setMacro": "set_macro", "sayReady": "say_ready", "articleFor": "article_for", "addHours": "add_hours", "setHours": "set_hours", "addTeam": "add_team", "setTeam": "set_team", "removeTeam": "remove_team", "removeHours": "remove_hours", "setTimes": "set_times", "addPerson": "add_person", "setPerson": "set_person",
         "setRole": "set_role", "removePerson": "remove_person", "setOnline": "set_online", "addKind": "add_kind", "setKind": "set_kind", "removeKind": "remove_kind", "addReady": "add_ready", "setReady": "set_ready", "removeReady": "remove_ready",
         "approveReady": "approve_ready", "readyFor": "ready_for", "addArticle": "add_article", "setArticle": "set_article", "removeArticle": "remove_article", "showArticle": "show_article", "addRule": "add_rule", "byDay": "by_day", "setRule": "set_rule",
         "removeRule": "remove_rule", "switchRule": "switch_rule", "waitFor": "wait_for", "assistantSolved": "assistant_solved", "pass": "pass_on", "answerAsk": "answer_ask", "answerAll": "answer_all", "toReview": "to_review", "forCustomer": "for_customer",
         "kindOf": "kind_of", "promiseFor": "promise_for", "tryRule": "try_rule", "setReport": "set_report", "removeReport": "remove_report", "dueReports": "due_reports", "useAdvice": "use_advice", "setOwnRole": "set_own_role", "removeOwnRole": "remove_own_role", "setSignIn": "set_sign_in", "removeSignIn": "remove_sign_in", "signInAnswer": "sign_in_answer", "letIn": "let_in", "fromCompany": "from_company",
         "setStrict": "set_strict", "askData": "ask_data", "needsWhy": "needs_why", "takeData": "take_data", "tryStart": "try_start", "tryStep": "try_step", "tryStop": "try_stop", "tryRun": "try_run", "tryChanges": "try_changes", "goLive": "go_live", "giveWord": "give_word", "freeTimes": "free_times", "chooseTime": "choose_time", "giveBackTime": "give_back_time", "setGuide": "set_guide", "switchGuide": "switch_guide", "removeGuide": "remove_guide", "guideAnswer": "guide_answer", "guidePerson": "guide_person", "keepFrom": "keep_from", "setTime": "set_time", "removeTime": "remove_time", "askExpert": "ask_expert", "askYes": "ask_yes", "sayYes": "say_yes", "dropAsk": "drop_ask", "addPartner": "add_partner", "removePartner": "remove_partner", "forPartner": "for_partner", "answerOutside": "answer_outside", "toLearn": "to_learn", "setView": "set_view", "removeView": "remove_view", "viewsOf": "views_of", "takeBack": "take_back"}
SAID = ["My delivery is LATE", "remboursement s'il vous plaît, Élodie", "Où est ma commande?", "المنتج خاطئ", "refund", "இது உடைந்துள்ளது", "late late refund", "Call 0788 123 456 01 on 2027-01-04 or ٠٧٨٨١٢٣٤٥٦", "Do you open on Sunday?", "  ", "ok"]
WORDS = [["late", "delivery"], ["refund", "remboursement"], ["خاطئ"], [], ["உடைந்துள்ளது"], ["open"]]


def walk(seed, tier, steps):
    rnd = random.Random(seed); pick = rnd.choice; at = MON
    d = OwnHelp(tier, {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": pick([0, 60, 330, -300])}, new_ref=lambda: "REF")
    ids = lambda rows, extra="none": pick([x["id"] for x in rows] + [extra]); who = lambda: pick([p["id"] for p in d.people] + ["ama"] * 6 + ["nobody"])
    cust = lambda: pick(["jean", "kofi", "grace", "ama", "p1"]); lang = lambda: pick(["en", "fr", "ar"]); out = []; made = 0
    cal = lambda: {"offset": pick([0, 60]), "days": pick([[1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 7], [2, 2], []]), "open": pick([480, 540, 0]), "close": pick([1080, 1440, 300]), "holidays": pick([[], ["2027-01-06"], ["2027-13-01"]])}
    team = lambda: {"name": pick(["Money", "Repairs", "Help", " "]), "hours": ids(d.hours)}
    kind = lambda: {"name": pick(["Refund", "Late", "Broken", ""]), "team": ids(d.teams), "words": pick(WORDS)}
    rule = lambda: {"when": (when := pick(["opened", "opened", "late", "solved", "written", "quiet", "rated"])), "words": pick([[], *WORDS]), "then": (then := pick(["team", "urgent", "ready_answer", "tell_lead", "helper", "label", "label", "note"])), "value": ids(d.teams) if then == "team" else ids(d.ready) if then == "ready_answer" else ids(d.people) if then == "helper" else ids(d.labels) if then == "label" else pick(["Look at the order first", " "]) if then == "note" else "",
        "only": {**pick([{}, {}, {"kind": ids(d.kinds)}, {"way": "chat"}, {"lang": "fr"}, {"country": "RW"}, {"time": "closed"}, {"time": "open", "way": ""}, {"label": ids(d.labels)}, {"own_time": "yes"}, {"time": "noon"}]), **({"hours": pick([1, 2, 24, 900])} if when == "quiet" else {}), **({"stars": pick([1, 2, 5, 9])} if when == "rated" else {})}}
    ready = lambda: {"title": pick(["Late", "Hours", ""]), "text": pick([{"en": "Hello {name}, {number}"}, {"fr": "Bientôt", "en": "Soon"}, {"en": " "}])}
    art = lambda: {"title": pick([{"en": "Late delivery"}, {"fr": "Commande"}, {"en": ""}]), "text": {"en": pick(["refund within 14 days", "We open on Sunday"])}}
    own = lambda: {"name": pick(["By team", "By helper", "Mondays", " "]), "split": pick(["team", "helper", "weekday", "kind", "lang", "colour"]), "figures": pick([["stars", "tickets"], ["in_time"], ["again"], []]), "every": pick(["", "week", "week", "month", "day"]), "to": pick([["ama"], ["ama"], ["ama"], [ids(d.people)], []])}
    strict = lambda: {"look_reason": rnd.random() < .5, "second_person": rnd.random() < .4, "hide_numbers": rnd.random() < .4, "no_assistant": rnd.random() < .3, "warn": rnd.random() < .5, "keep_days": pick([0, 0, 30, 90, 7])}
    lead = lambda: pick(["ama", "ama", by, who()])
    guide = lambda: {"name": pick(["Late parcel", "Refund steps", " "]), "kind": pick(["", "", ids(d.kinds)]), "words": pick(WORDS), "steps": pick([[{"text": {"en": f"Step {i}", "fr": f"Étape {i}", "ar": f"خطوة {i}"}, "ask": i % 2 == 0} for i in range(pick([1, 2, 3, 7, 13]))], [{"text": {"en": "Look"}, "ask": False}, {"text": {"en": "Is it there?", "fr": " "}, "ask": True}], [{"text": {"en": f"Is {i} fine?", "fr": f"{i} va bien ?", "ar": f"هل {i} جيد؟"}, "ask": True, **pick([{}, {"no": i + pick([1, 2, 3])}]), **pick([{}, {}, {"next": i + pick([1, 2, 2, 0])}])} for i in range(6)], []])}
    done = lambda x: len(x["guide"]["did"]) if x and "guide" in x else 0
    on_way = lambda: pick([x["id"] for x in d.tickets if d._guided(x)] or [t])
    term = lambda: {"what": (w := pick(["customer", "customer", "country", "team"])), "who": pick(["RW", "KE", "rw"]) if w == "country" else pick(["jean", "kofi", "grace", " "]), "name": pick(["Jean", "Kofi", "Kofi", ""]), "answer": pick([30, 60, 120, 0]), "solve": pick([300, 900, 60]),
                    **pick([{}, {}, {"from": "2027-01-06", "to": "2027-02-06"}, {"from": "2027-01-06", "hours": ids(d.hours)}, {"to": pick(["2027-02-30", "2027-01-04"]), "from": "2027-01-05"}])}
    look_for = lambda: {k: v for k, v in {"step": pick(["", "", "open", "waiting", "solved", "gone"]), "team": pick(["", "", ids(d.teams)]), "kind": pick(["", "", "", ids(d.kinds)]), "helper": pick(["", "", "me", ids(d.people)]), "brand": pick(["", "", "b2"]), "lang": pick(["", "", "fr"]), "country": pick(["", "", "RW"]), "urgent": pick([False, False, True]), "late": pick([False, True])}.items() if v}
    tip = lambda: pick([x["key"] for x in d.advice("ama", at) or []] + ["team:k9:t1"])
    def tried():
        """A change on the copy, drawn from what the copy holds."""
        c = d._try_desk() if d.practice else d; T = lambda: {"name": pick(["Money", "Night", "Repairs"]), "hours": ids(c.hours)}; K = lambda: {"name": pick(["Refund", "Late", "Broken"]), "team": ids(c.teams), "words": pick(WORDS)}
        X = lambda: {"when": "opened", "words": pick(WORDS), "then": (then := pick(["team", "urgent", "ready_answer"])), "value": ids(c.teams) if then == "team" else ids(c.ready) if then == "ready_answer" else ""}
        step, a = pick([lambda: ("addHours", ["Night", cal()]), lambda: ("setHours", [ids(c.hours), cal(), pick(["", "New"])]), lambda: ("removeHours", [ids(c.hours)]), lambda: ("addTeam", [T()]), lambda: ("addTeam", [T()]), lambda: ("setTeam", [ids(c.teams), T()]), lambda: ("removeTeam", [ids(c.teams)]), lambda: ("setTimes", [ids(c.teams), 60, 600]),
                        lambda: ("addKind", [K()]), lambda: ("addKind", [K()]), lambda: ("setKind", [ids(c.kinds), K()]), lambda: ("removeKind", [ids(c.kinds)]), lambda: ("addRule", [X()]), lambda: ("setRule", [ids(c.rules), X()]), lambda: ("removeRule", [ids(c.rules)]), lambda: ("switchRule", [ids(c.rules), pick([True, False])]),
                        lambda: ("setPerson", [ids(c.people), {"name": "Ben", "teams": [x["id"] for x in c.teams][-2:], "langs": ["en"]}]), lambda: ("addPerson", [{"id": "p9"}])])()
        return ("tryStep", [lead(), step, a, at])
    def person(x):
        if rnd.random() < .3: x["brands"] = [pick(["main", "b2"])]
        return x
    for _ in range(steps):
        at += pick([0, 1, 5, 30, 200, 1440]); t = ids(d.tickets); by = who(); made += 1
        op, args = pick([
            lambda: ("addHours", [by, pick(["Night", ""]), cal(), at]), lambda: ("setHours", [by, ids(d.hours), cal(), at, pick(["", "New"])]), lambda: ("removeHours", [by, ids(d.hours), at]),
            lambda: ("addTeam", [by, {**team(), **pick([{}, {"answer": 60, "solve": 600}, {"answer": 60, "solve": 30}])}, at]), lambda: ("setTeam", [by, ids(d.teams), team(), at]), lambda: ("removeTeam", [by, ids(d.teams), at]), lambda: ("setTimes", [by, ids(d.teams), pick([30, 240]), pick([600, 20]), at]),
            lambda: ("addPerson", [by, person({"id": f"p{pick([1, 2, 3, 4])}", "name": pick(["Ben", "Eve", ""]), "role": pick(["helper", "helper", "lead", "owner"]), "teams": pick([[ids(d.teams)], [x["id"] for x in d.teams], []]), "langs": [lang()]}), at, pick([True, False])]),
            lambda: ("setPerson", [by, ids(d.people), person({"name": pick(["Benoit", ""]), "teams": pick([[ids(d.teams)], [x["id"] for x in d.teams]]), "langs": [lang()]}), at]), lambda: ("setRole", [by, ids(d.people), pick(["helper", "lead", "owner", ids(d.roles)]), at]), lambda: ("removePerson", [by, ids(d.people), at]), lambda: ("setOnline", [ids(d.people), pick([True, True, False]), at]),
            lambda: ("addKind", [by, kind(), at]), lambda: ("setKind", [by, ids(d.kinds), kind(), at]), lambda: ("removeKind", [by, ids(d.kinds), at]),
            lambda: ("addReady", [by, ready(), at]), lambda: ("setReady", [by, ids(d.ready), ready(), at]), lambda: ("removeReady", [by, ids(d.ready), at]), lambda: ("approveReady", [by, ids(d.ready), at]), lambda: ("readyFor", [ids(d.ready), t]),
            lambda: ("addArticle", [by, {**art(), "live": pick([True, False])}, at]), lambda: ("setArticle", [by, ids(d.articles), art(), at]), lambda: ("removeArticle", [by, ids(d.articles), at]), lambda: ("showArticle", [by, ids(d.articles), pick([True, False]), at]), lambda: ("search", [pick(SAID), lang()]),
            lambda: ("addRule", [by, rule(), at]), lambda: ("setRule", [by, ids(d.rules), rule(), at]), lambda: ("removeRule", [by, ids(d.rules), at]), lambda: ("switchRule", [by, ids(d.rules), pick([True, False]), at]), lambda: ("tryRule", [pick(WORDS), pick([{}, {"way": "chat"}, {"lang": "en", "time": "open"}])]), lambda: ("live", [by, at]), lambda: ("byDay", [by, pick([1, 3, 7]), at]), lambda: ("kindOf", [pick(SAID)]), lambda: ("promiseFor", [ids(d.teams), at]),
            *[lambda: ("open", [{"customer": cust(), "name": "Jean", "way": "chat", "text": pick(SAID), "lang": lang(), "at": at, "brand": pick(["main", "b2"]), "origin": f"o{pick([made, made, made, 3])}", **pick([{}, {"country": "RW"}, {"country": "KE"}])}])] * 5, *[lambda: ("assign", [at])] * 4, *[lambda: ("take", [by, at])] * 2,
            *[lambda: ("say", [by, t, pick(SAID), at, pick([0, 1, 3, 9]), f"s{made}"])] * 4, *[lambda: ("say", [(x := d.find(t)) and x["helper"] or "ama", t, "It is on its way", at, len(x["messages"]) if x else 0, f"s{made}", *pick([[], [], ["fr"], ["en-GB"], [""]])])] * 5,
            lambda: ("note", [by, t, pick(SAID), at]), lambda: ("waitFor", [(x := d.find(t)) and x["helper"] or by, t, at]), *[lambda: ("write", [(x := d.find(t)) and x["customer"] or "jean", t, pick(SAID), at, f"w{pick([made, 4])}"])] * 3,
            *[lambda: ("solve", [(x := d.find(t)) and x["helper"] or by, t, at])] * 4, lambda: ("assistantSolved", [(x := d.find(t)) and x["customer"] or "jean", t, "See the article", at]), *[lambda: ("pass", [(x := d.find(t)) and x["helper"] or by, t, ids(d.teams), pick(["wrong team", " "]), at])] * 2,
            *[lambda: ("ask", [(x := d.find(t)) and x["helper"] or by, t, ids(d.teams), pick(["Was it paid?", ""]), at])] * 2, lambda: ("answerAsk", [by, t, pick([a["id"] for x in d.tickets for a in x["asks"]] + ["s0"]), pick(["Yes", ""]), at]),
            *[lambda: ("attach", [(x := d.find(t)) and pick([x["customer"], x["helper"] or by]) or by, t, {"id": f"f{pick([made, made, 5])}", "name": pick(["photo.jpg", "bill.pdf", " "]), "size": pick([2000, 2000, 0])}, at])] * 3,
            *[lambda: ("checked", [t, pick([m["file"]["id"] for m in (d.find(t) or {"messages": []})["messages"] if "file" in m] + ["f0"]), pick(["safe", "safe", "warned", "held", "refused"]), at])] * 3,
            *[lambda: ("setTime", [pick(["ama", "ama", by]), pick(["", "", ids(d.times)]), term(), at])] * 3, lambda: ("removeTime", [by, ids(d.times), at]), lambda: ("promiseFor", [ids(d.teams), at, cust(), pick(["", "RW", "KE"])]), *[lambda: ("matches", [by, look_for(), at])] * 2,
            *[lambda: ("setView", [pick(["ama", by]), pick(["", "", ids(d.views)]), {"name": pick(["Late", "French", "Mine", " "]), "find": look_for(), "team": pick([True, False]), "show": pick([[], [], ["team", "lang", "colour"]])}, at])] * 2, lambda: ("removeView", [by, ids(d.views), at]), lambda: ("viewsOf", [by]),
            *[lambda: ("askYes", [(x := d.find(t)) and x["helper"] or by, t, ids(d.people), pick(["May I give 20 back?", ""]), at])] * 2,
            *[lambda: ("sayYes", [lead(), (x := pick([*(y for y in d.tickets if any(a.get("yes") for a in y["asks"])), None])) and x["id"] or t, x and pick([a["id"] for a in x["asks"]]) or "s1", pick([True, False]), pick(["", "Too much"]), at])] * 2,
            lambda: ("dropAsk", [lead(), (x := pick([*(y for y in d.tickets if y["asks"]), None])) and x["id"] or t, x and pick([a["id"] for a in x["asks"]]) or "s1", at]),
            *[lambda: ("askExpert", [(x := d.find(t)) and x["helper"] or by, t, ids([*d.people, *d.partners]), pick(["Is this normal, Jean?", ""]), at, *pick([[], [True]])])] * 2, lambda: ("addPartner", [lead(), {"id": pick(["x1", "x2", "p1", "jean"]), "name": pick(["Lea", " "]), "firm": pick(["Fix It Ltd", "Fix It Ltd", ""])}, at]), *([lambda: ("removePartner", [by, ids(d.partners), at])] if rnd.random() < .3 else []), *[lambda: ("forPartner", [ids(d.partners)])] * 2, *[lambda: ("answerOutside", [ids(d.partners), pick([a["id"] for x in d.tickets for a in x["asks"]] + ["s0"]), pick(["Yes", ""]), at])] * 2, lambda: ("experts", [(x := d.find(t)) and x["helper"] or by, t]), lambda: ("toLearn", [by]), lambda: ("learned", [by, t]),
            *[lambda: ("giveWord", [(x := d.find(t)) and x["helper"] or by, t, at + pick([20, 60, 600, 0, 99999]), at])] * 2, lambda: ("away", [lead(), ids(d.people), at]), *[lambda: ("dropped", [ids(d.people), at])] * 2, lambda: ("back", [ids(d.people)]), lambda: ("keepFrom", [lead(), t, pick([[ids(d.people)], [ids(d.people)], []]), at]), lambda: ("tick", [at]),
            *[lambda: ("split", [(x := d.find(t)) and x["helper"] or by, t, pick(["My invoice is wrong", "urgent leak", " "]), pick(["", ids(d.kinds)]), at])] * 2, lambda: ("tie", [by, t, [ids(d.tickets), ids(d.tickets)], at]), lambda: ("untie", [by, t, at]), lambda: ("answerAll", [by, t, pick([{"en": "Fixed", "fr": "Réparé"}, {"en": "Fixed", "fr": "", "fr@CM": "Réparé"}, {"fr": "Réparé"}, {"en": ""}]), pick([True, True, False]), at]), lambda: ("close", [at]), lambda: ("tick", [at]),
            *[lambda: ("setGuide", [lead(), pick(["", "", ids(d.guides)]), guide(), at])] * 2, lambda: ("switchGuide", [by, ids(d.guides), pick([True, True, False]), at]), *([lambda: ("removeGuide", [by, ids(d.guides), at])] if rnd.random() < .3 else []),
            *[lambda: ("guideAnswer", [(x := d.find(on_way())) and x["customer"] or "jean", x["id"] if x else t, pick([True, True, False]), pick([done(x), done(x), done(x), 0]), at])] * 5, lambda: ("guidePerson", [(x := d.find(on_way())) and x["customer"] or "jean", x["id"] if x else t, at]),
            *[lambda: ("setUrgent", [(x := d.find(t)) and x["helper"] or by, t, pick([True, False]), at])] * 2, *[lambda: ("change", [(x := d.find(t)) and x["helper"] or by, t, pick([{"kind": ids(d.kinds)}, {"kind": ""}, {"lang": lang()}, {"brand": pick(["main", "b2", ""])}, {"brand": "b2", "lang": "fr"}]), at])] * 3,
            *[lambda: ("setAside", [(x := d.find(t)) and x["helper"] or by, t, pick([at + 300, at + 3000, 0, at + 999999]), at])] * 3, *[lambda: ("merge", [(x := d.find(t)) and x["helper"] or "ama", t, pick([y["id"] for y in d.tickets if x and y["customer"] == x["customer"] and d._is_open(y)] or ["none"]), at])] * 4,
            *[lambda: ("many", [pick(["ama", by]), [ids(d.tickets), ids(d.tickets), t], (w := pick(["solve", "wait", "urgent", "not_urgent", "kind", "label", "pass", "gone"])), ids(d.kinds) if w == "kind" else ids(d.labels) if w == "label" else ids(d.teams), pick(["not mine", ""]), at])] * 2,
            *[lambda: ("openFor", [by, {"customer": pick([cust(), cust(), ""]), "name": pick(["Jean", "Jean", " "]), "way": "chat", "text": pick(SAID), "lang": lang(), **pick([{}, {"start": ids(d.starts)}])}, at])] * 2, *[lambda: ("customerSolved", [(x := d.find(t)) and x["customer"] or "jean", t, at])] * 2,
            *[lambda: ("setMacro", [lead(), ids(d.ready), {"then": pick(["", "for_customer", "solve", "gone"]), "kind": pick(["", ids(d.kinds)])}, at])] * 2, *[lambda: ("sayReady", [(x := d.find(t)) and x["helper"] or by, t, ids(d.ready), "Soon", at, len(x["messages"]) if x else 0, f"r{made}"])] * 3,
            *[lambda: ("approveArticle", [pick(["lea", lead(), by]), ids(d.articles), at])] * 2, lambda: ("putBack", [lead(), ids(d.articles), pick([0, 0, 1, 9, -1]), at]), lambda: ("planArticle", [lead(), ids(d.articles), pick([at + 300, at + 2000, 0, at, at + 9999999]), at]), *[lambda: ("setNews", [lead(), ids(d.articles), pick([True, True, False]), at]), lambda: ("newsNow", [at])], lambda: ("fileArticle", [lead(), ids(d.articles), pick(["", ids(d.sections)]), at]),
            lambda: ("setSection", [lead(), pick(["", "", ids(d.sections)]), pick([{"en": "Orders", "fr": "Commandes"}, {"en": "Payments"}, {"fr": "commandes"}, {"en": " "}]), at]), *([lambda: ("removeSection", [lead(), ids(d.sections), at])] if rnd.random() < .4 else []), lambda: ("addPicture", [lead(), ids(d.articles), f"i{made}", pick([{"en": "The front door"}, {"en": " "}, {}]), at]), lambda: ("dropPicture", [lead(), ids(d.articles), pick([1, 2, 9]), at]), lambda: ("articleFrom", [pick(["ama", by]), t]), lambda: ("missing", [by, at]),
            *[lambda: ("askIn", [(x := d.find(t)) and x["customer"] or "jean", t, *pick([("mia.k", "mia"), (" @Mia.K", "mia"), ("nobody", ""), ("ama", "ama"), ("jean", "jean"), (" ", "")]), at])] * 5, *[lambda: ("comeIn", [pick(["mia", "mia", "ama"]), next((x["id"] for x in reversed(d.tickets) if x["step"] not in ("solved", "closed") and any(not w["yes"] and w["who"] for w in x.get("with", ()))), t), pick([True, True, False]), pick(["Mia", "Mia", " "]), at])] * 3, *[lambda: ("leave", [pick(["mia", (x := d.find(t)) and x["customer"] or "jean"]), next((x["id"] for x in reversed(d.tickets) if x.get("with")), t), pick(["mia.k", "mia.k", "nobody"]), at])] * 2, lambda: ("askedIn", ["mia"]), *[lambda: ("write", ["mia", next((x["id"] for x in reversed(d.tickets) if x["step"] not in ("solved", "closed") and any(w["yes"] for w in x.get("with", ()))), t), "I saw it too", at, f"m{made}"])] * 2, lambda: ("forCustomer", ["mia", t]),
            *[lambda: ("setStart", [lead(), pick(["", "", ids(d.starts)]), {"name": pick(["Lost card", "Repair", "repair ", ""]), "text": pick(["I lost my card", " "]), "kind": pick(["", ids(d.kinds)]), "urgent": pick([True, False])}, at]), lambda: ("setIdle", [lead(), pick([0, 10, 15, 7]), at]), lambda: ("goneQuiet", [ids(d.people), at])], *([lambda: ("removeStart", [lead(), ids(d.starts), at])] if rnd.random() < .3 else []),
            *[lambda: ("setKind", [lead(), ids(d.kinds), {"name": pick(["Delivery", "Refund", "Boats"]), "team": ids(d.teams), "words": ["late"], "plan": pick([["Look at the photo", " ", "Call  the driver"], []])}, at])] * 2, *[lambda: ("stepDone", [(x := d.find(t)) and x["helper"] or lead(), t, pick([0, 0, 1, 7]), at])] * 3,
            lambda: ("forKinds", [lead(), pick(["field", "ready", "rule"]), ids([*d.fields, *d.ready]), pick([[ids(d.kinds)], [], ["k99"]]), at]), *[lambda: ("setBasic", [lead(), *pick([("open_days", 1), ("open_days", 14), ("open_days", 5), ("signed_in", True), ("signed_in", "yes"), ("words", ["Kivu  Fresh", "Kivu Fresh", "", "Zola"]), ("words", ["x" * 61]), ("nets", ["203.0.113.0/24", "2001:DB8::/32"]), ("nets", ["203.0.113.300"]), ("nets", []), ("colour", 1)]), at])] * 2,
            lambda: ("fromHere", [pick(["203.0.113.9", "203.0.114.9", "2001:db8::7", "nothing"])]), *[lambda: ("setKnown", [lead(), pick(["", "", ids(d.known)]), {"text": pick([{"en": "The boats are late today", "fr": "Les bateaux sont en retard"}, {"fr": "En panne"}, {"en": " "}]), "main": pick(["", t, t, "q99"]), "brand": pick(["", "main", "b2"])}, at])] * 2, lambda: ("dropKnown", [lead(), ids(d.known), at]) if rnd.random() < .3 else ("knownOn", ["main", "de"]), lambda: ("knownOn", ["main", "fr-CA"]),
            *[lambda: ("meToo", [cust(), "Jean", pick(["en", "fr"]), ids(d.known), at, "main"])] * 3, *([lambda: ("forget", [lead(), pick([cust(), cust(), "", "kept:q1"]), at])] if rnd.random() < .3 else []), lambda: ("setTime", [lead(), pick(["", ids(d.times)]), {"what": "customer", "who": cust(), "name": "Jean", "answer": 5, "solve": 50, "from": pick(["", "2027-01-01"]), "to": "", "hours": "", "most": pick([1, 2, 3, -1, 10001])}, at]),
            *[lambda: ("setReaders", [lead(), ids(d.articles), pick(["", "signed", "team", "all"]), at]), lambda: ("setCheck", [lead(), ids(d.articles), pick([0, 3, 12, 5]), at]), lambda: ("stillRight", [lead(), ids(d.articles), at]), lambda: ("toCheck", [at + pick([0, 200000])]), lambda: ("flag", [by, ids(d.articles), pick(["The price is old", " "]), at]), lambda: ("search", [pick(["Your parcel", "late parcel"]), "en", pick(["", "customer", "team"])])],
            *[lambda: ("setBlock", [lead(), pick(["", "", ids(d.blocks)]), pick(["Hours", "Phone", "hours "]), pick([{"en": "Open 8 to 5", "fr": "Ouvert de 8 à 17"}, {"en": " "}, {"fr": "Fermé"}]), at])] * 2, *([lambda: ("removeBlock", [lead(), ids(d.blocks), at])] if rnd.random() < .4 else []), lambda: ("whole", [pick(["We are {{Hours}}.", "{{Phone}} {{No}} {{}}"]), pick(["en", "fr-CA", "de"])]), lambda: ("addArticleFile", [lead(), ids(d.articles), f"f{made}", pick(["guide.pdf", ""]), 900, at]), lambda: ("articleFileChecked", [ids(d.articles), pick([f["id"] for a in d.articles for f in a.get("files", [])] or ["f0"]), pick(["safe", "refused", "good"])]), lambda: ("dropArticleFile", [lead(), ids(d.articles), pick([f["id"] for a in d.articles for f in a.get("files", [])] or ["f0"]), at]),
            *[lambda: ("setSort", [lead(), pick(["", "", ids(d.sorts)]), {"name": pick(["Machines", "Rooms", "rooms "]), "fields": pick([[{"name": "Bought", "kind": "day"}, {"name": "Colour", "kind": "choice", "choices": ["Red", "Blue"]}, {"name": "Maker", "kind": "text"}], [{"name": "colour", "kind": "choice", "choices": ["Red", "Green"]}], [{"name": "A", "kind": "colour"}], []])}, at])] * 2,
            *[lambda: ("setThing", [by, pick(["", "", ids(d.things)]), {"sort": ids(d.sorts), "name": pick(["Card machine 12", "Room 4", "room  4", " "]), "said": {f["id"]: pick(["2027-02-28", "Red", "Kivu"]) for f in (pick(d.sorts)["fields"] if d.sorts else [])}}, at])] * 2, *[lambda: ("about", [(x := d.find(t)) and x["helper"] or lead(), t, pick([ids(d.things), ids(d.things), ""]), at])] * 2, lambda: ("sameThing", [by, t]),
            *([lambda: ("removeSort", [lead(), ids(d.sorts), at]), lambda: ("removeThing", [lead(), ids(d.things), at])] if rnd.random() < .2 else []), *[lambda: ("offer", [(x := d.find(t)) and x["helper"] or lead(), t, pick(["goma", "goma", ""]), "Goma Repairs", at])] * 2, lambda: ("takeOffer", [lead(), t, at]), *[lambda: ("answerOffer", [(x := pick([*(y for y in d.tickets if "goes" in y), None])) and x["customer"] or "jean", x and x["id"] or t, pick([True, False]), at])] * 2,
            *[lambda: ("ruleBack", [lead(), ids(d.rules), pick([0, 0, 1, 9, -1]), at])] * 2, *[lambda: ("sendForm", [(x := d.find(t)) and x["helper"] or lead(), t, {"name": pick(["About the boat", "About the boat", " "]), "asks": pick([[], [{"id": "a", "ask": "Is it broken?", "kind": "yes", "choices": [], "must": True}, {"id": "b", "ask": "Which day?", "kind": "day", "choices": [], "must": False, "after": {"id": "a", "is": "yes"}}, {"id": "c", "ask": "Colours", "kind": "several", "choices": ["Red", "Blue"], "must": False}, {"id": "e", "ask": "How many?", "kind": "number", "choices": [], "must": False}]] )}, at, 99])] * 3,
            *[lambda: ("answerForm", [(x := pick([*(y for y in d.tickets if "form" in y), None])) and x["customer"] or "jean", x and x["id"] or t, {"a": pick(["yes", "yes", "no", ""]), "b": pick(["", "2027-02-28", "2027-02-30"]), "c": pick(["", "Red\nBlue", "Pink"]), "e": pick(["", "12", "x"])}, {"yes": "Yes", "no": "No"}, at])] * 3, lambda: ("dropForm", [lead(), t, at]),
            lambda: ("setMark", [lead(), pick(["", "", ids(d.marks)]), pick(["At the workshop", "at the  workshop", "Ordered", " "]), at]), *([lambda: ("removeMark", [lead(), ids(d.marks), at])] if rnd.random() < .3 else []), *[lambda: ("mark", [(x := d.find(t)) and x["helper"] or lead(), t, pick([ids(d.marks), ids(d.marks), ""]), at])] * 2, lambda: ("matches", [by, {"mark": ids(d.marks)}, at]), lambda: ("setBreak", [lead(), pick(["", "", ids(d.breaks)]), pick(["Lunch", "lunch ", "Training", " "]), at]), lambda: ("removeBreak", [lead(), ids(d.breaks), at]), *[lambda: ("takeBreak", [ids(d.people), ids(d.breaks), at])] * 2, lambda: ("setWhy", [lead(), pick(["", ids(d.whys)]), pick(["Too slow", "Not solved", "Unkind", ""]), at]), lambda: ("removeWhy", [lead(), ids(d.whys), at]),
            *[lambda: ("note", [by, t, "Can you look at this?", at, pick([["ben"], ["ama"], [ids(d.people)], ["ama", "ben", "ama"], ["p9"]])])] * 2, lambda: ("canName", [by, t]), lambda: ("namedOn", [by]), lambda: ("readNamed", [by, t]), *[lambda: ("hide", [by, t, pick([0, 0, 1, 9]), pick(["late", "refund", "", "xyz"]), at])] * 2,
            *[lambda: ("rate", [(x := d.find(t)) and x["customer"] or "jean", t, pick([1, 2, 5]), "", ids(d.whys)])] * 2, lambda: ("matches", [by, {"sort": pick(["new", "old", "name", "promise"])}, at]),
            *[lambda: ("setLabel", [lead(), pick(["", "", ids(d.labels)]), pick(["Late  boat", "late boat", "VIP", "Wait", " "]), at])] * 2, *([lambda: ("removeLabel", [lead(), ids(d.labels), at])] if rnd.random() < .3 else []), *[lambda: ("label", [(x := d.find(t)) and x["helper"] or "ama", t, ids(d.labels), pick([True, True, False]), at])] * 3,
            lambda: ("setField", [lead(), pick(["", "", ids(d.fields)]), {"name": pick(["Boat", "Cost", "Day", "Kind of box"]), "kind": pick(["text", "number", "day", "choice", "yes", "colour"]), "choices": pick([["Red", " Blue", "Red"], ["One"]]), "must": rnd.random() < .2, **pick([{}, {}, {"after": {"id": ids(d.fields), "is": pick(["Red", "Blue", "yes", "no"])}}])}, at]), *([lambda: ("removeField", [lead(), ids(d.fields), at])] if rnd.random() < .4 else []),
            *[lambda: ("fill", [(x := d.find(t)) and x["helper"] or "ama", t, ids(d.fields), pick(["12.50", "2027-02-28", "2027-02-30", "Blue", "yes", "", "Ask 0788 123 456 01"]), at])] * 4, lambda: ("setMost", [lead(), ids(d.people), pick([0, 1, 3, 60]), at]),
            *[lambda: ("matches", [by, {"label": ids(d.labels)}, at])],
            lambda: ("articleFor", [ids(d.articles), t]), *[lambda: ("matches", [by, {"words": pick(["late", "delivery LATE", "jean refund", "elodie", "zzz", "REF"])}, at])] * 2,
            lambda: ("clock", [t, at, pick(["answer", "solve"])]), *[lambda: ("rate", [(x := d.find(t)) and x["customer"] or "jean", t, pick([1, 2, 5, 9]), "fine"])] * 2, lambda: ("review", [by, t, pick([True, False]), pick(["Good", ""])]), lambda: ("report", [by, at - pick([10000, 600000]), at + 1]), lambda: ("used", [at, MON]),
            *[lambda: ("setReport", [by, pick(["", "", ids(d.reports)]), own(), at])] * 2, lambda: ("removeReport", [by, ids(d.reports), at]), lambda: ("dueReports", [at]), lambda: ("rows", [by, pick(["kind", "team", "helper", "way", "brand", "lang", "weekday", "hour"]), at - pick([10000, 600000]), at + 1]),
            lambda: ("setOwnRole", [lead(), pick(["", ids(d.roles)]), {"name": pick(["Reader", "Night", "Money", " "]), "rights": pick([["reports"], ["review", "answer"], ["take_data", "reports", "people"], []])}, at]), lambda: ("removeOwnRole", [lead(), ids(d.roles), at]),
            lambda: ("setSignIn", [lead(), {"domain": pick(["Kivu.example", "kivu", "a.b.example "]), "only": pick([True, False]), "team": ids(d.teams)}, at]), lambda: ("removeSignIn", [by, at]) if rnd.random() < .3 else ("letIn", [by, False]), lambda: ("signInAnswer", [pick([True, True, False]), at]), lambda: ("letIn", [by, pick([True, False])]),
            *[lambda: ("fromCompany", [{"change": pick(["add", "add", "update", "suspend", "remove"]), "user": pick(["p1", "p5", "p6", "ama"]), "name": pick(["Zoe", "Max", ""]), "langs": pick([["fr"], []])}, at])] * 2,
            lambda: ("setStrict", [lead(), strict(), at]), lambda: ("askData", [lead(), at]), *[lambda: ("agree", [by, ids(d.waits), pick([True, True, False]), at])] * 2, lambda: ("needsWhy", [by, t, at]), lambda: ("look", [by, t, pick(["She called about it", ""]), at]), lambda: ("clear", [at]), lambda: ("takeData", [lead(), at]),
            *[lambda: ("chooseTime", [(x := d.find(t)) and x["customer"] or "jean", t, pick((x and d.free_times(x["customer"], t, at)[:40]) or [at + 90]), at])] * 3, lambda: ("giveBackTime", [(x := d.find(t)) and x["customer"] or "jean", t, at]), lambda: ("freeTimes", [(x := d.find(t)) and x["customer"] or "jean", t, at, [{"who": "ama", "from": at, "to": at + 2000}]]),
            *[lambda: ("finding", [t, at + pick([0, 0, 900])])] * 4, lambda: ("forecast", [by, at]), lambda: ("advice", [by, at]), lambda: ("useAdvice", [by, tip(), at]), *([lambda: ("hush", [by, tip(), at])] if rnd.random() < .2 else []), lambda: ("forCustomer", [cust(), t]),
            *([lambda: ("tryStart", [lead(), at])] if not d.practice or rnd.random() < .1 else []), *([tried] * 8 if d.practice else []), lambda: ("tryChanges", []), *[lambda: ("tryRun", [lead(), at])] * (4 if d.practice else 1), *[lambda: ("goLive", ["ama", at])] * (6 if d.practice and d.practice["tried"] else 1), lambda: ("goLive", [by, at]), lambda: ("takeBack", [lead(), at]), lambda: ("tryStop", [by, at]) if rnd.random() < .3 else ("tryChanges", [])])()
        out.append([op, args, run(d, op, args)])
    # at the end, on every desk as it then stands: somebody is let in, writes, goes and is asked again
    at += 1; ask = [{"customer": "jean", "name": "Jean", "way": "chat", "text": "My chair broke", "lang": "en", "at": at, "brand": "main", "origin": "last"}]; new = run(d, "open", ask); t = (new or {}).get("id", "none"); out.append(["open", ask, new])
    for op, args in (("write", ["mia", t, "Too early", at, "l0"]), ("askIn", ["jean", t, "@Mia.K", "mia", at]), ("askIn", ["jean", t, "nobody", "", at]), ("askedIn", ["mia"]), ("forCustomer", ["mia", t]), ("comeIn", ["mia", t, True, "Mia", at]), ("write", ["mia", t, "I saw it too", at, "l1"]), ("rate", ["mia", t, 5, ""]),
                     ("customerSolved", ["mia", t, at]), ("forCustomer", ["mia", t]), ("forCustomer", ["jean", t]), ("leave", ["mia", t, "nobody", at]), ("leave", ["mia", t, "mia.k", at]), ("write", ["mia", t, "Too late", at, "l2"]), ("forCustomer", ["jean", t]), ("askIn", ["jean", t, "mia.k", "mia", at]), ("askedIn", ["mia"]), ("comeIn", ["mia", t, False, "Mia", at]), ("leave", ["jean", t, "nobody", at]), ("forCustomer", ["jean", t])):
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


def for_the_whole_desk():
    """A shop on Max, a Tuesday. Worked by hand: a delivery has two steps for the helper; the first is ticked, and changing the kind's steps later changes nothing on that ticket.
    The field and the ready answer show on deliveries only. The late boat is a known problem with Jean's ticket as its main one: Kofi and Grace press "me too" once each (Kofi
    twice: one ticket), one answer reaches all three and the notice goes by itself. Solved tickets open again for 1 day: Kofi may write after 1440 minutes, not after 1441. Mia's
    contract holds 2 tickets with answers in 5 minutes: the third has the team's 240. Work goes from 203.0.113.* only. Mia asks to be forgotten: refused while a ticket is open,
    then her 3 tickets, her contract and her name are gone."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    ask = lambda who, text, m: go("open", {"customer": who, "name": who.title(), "way": "chat", "text": text, "lang": "en", "at": m, "brand": "main", "origin": f"{who}{m}"})["id"]
    k = go("addKind", "ama", {"name": "Delivery", "team": "t1", "words": ["boat"], "plan": ["Look at the list", " Call  the driver ", ""]}, at)["id"]; f = go("setField", "ama", "", {"name": "Boat", "kind": "text", "choices": [], "must": True}, at)["id"]; r = go("addReady", "ama", {"title": "Late", "text": {"en": "It is late"}}, at)["id"]
    for what, x in (("field", f), ("ready", r), ("rule", f)): go("forKinds", "ama", what, x, [k], at)
    go("forKinds", "ama", "field", f, ["k99"], at); go("setOnline", "ama", True, at); j, c = ask("jean", "The boat is not here", at), ask("eva", "My lamp broke", at + 1); go("assign", at + 1); go("stepDone", "ama", j, 0, at + 2); go("stepDone", "ama", j, 2, at + 2); go("stepDone", "ama", c, 0, at + 2)
    go("setKind", "ama", k, {"name": "Delivery", "team": "t1", "words": ["boat"], "plan": ["Only this"]}, at + 3); go("say", "ama", c, "Send it", at + 4, 9, "s1"); go("solve", "ama", c, at + 5); go("say", "ama", j, "I look", at + 5, 9, "s2"); go("fill", "ama", j, f, "Zola", at + 6)
    n = go("setKnown", "ama", "", {"text": {"en": "The boat is late", "fr": "Le bateau est en retard"}, "main": j, "brand": ""}, at + 7)["id"]; go("knownOn", "main", "fr"); go("setKnown", "ama", n, {"text": {"en": "The boat comes at 3"}, "main": j, "brand": "b2"}, at + 7); go("knownOn", "main", "fr"); go("knownOn", "b2", "fr"); go("setKnown", "ama", n, {"text": {"en": "The boat comes at 3"}, "main": j, "brand": ""}, at + 7)
    kofi = go("meToo", "kofi", "Kofi", "fr", n, at + 8, "main")["id"]; go("meToo", "kofi", "Kofi", "fr", n, at + 9, "main"); go("meToo", "grace", "Grace", "en", n, at + 9, "main"); go("setBasic", "ama", "open_days", 1, at + 9); go("setBasic", "ama", "open_days", 5, at + 9); go("answerAll", "ama", j, {"en": "It is here"}, True, at + 10); go("knownOn", "main", "en"); go("meToo", "zoe", "Zoe", "en", n, at + 11, "main")
    go("setBasic", "ama", "open_days", 30, at + 11); go("write", "kofi", kofi, "Thank you", at + 10 + 1440, "w1"); go("close", at + 10 + 1441); go("write", "grace", d.tickets[3]["id"], "One more thing", at + 10 + 1441, "w2")
    go("setTime", "ama", "", {"what": "customer", "who": "mia", "name": "Mia", "answer": 5, "solve": 50, "from": "", "to": "", "hours": "", "most": 2}, at + 2000); go("setTime", "ama", "", {"what": "country", "who": "CM", "name": "Cameroon", "answer": 5, "solve": 50, "most": 2}, at + 2000); m = [ask("mia", f"Question {i}", at + 2001 + i) for i in range(3)]; [go("forCustomer", "mia", x) for x in m]
    go("setBasic", "ama", "words", ["Kivu  Fresh", "Zola", "Kivu Fresh"], at + 2010); go("setBasic", "ama", "signed_in", True, at + 2010); go("setBasic", "ama", "nets", ["203.0.113.0/24", "2001:DB8::/32", "10.0.0.7"], at + 2010); go("setBasic", "ama", "nets", ["203.0.113.0/33"], at + 2010); go("setBasic", "ama", "nets", ["01.2.3.4"], at + 2010)
    for x in ("203.0.113.9", "203.0.112.9", "2001:db8:ffff::1", "2001:db9::1", "10.0.0.7", "10.0.0.70", "::ffff:1", "", "10.0.0"): go("fromHere", x)
    go("forget", "ama", "mia", at + 2011); [go("customerSolved", "mia", x, at + 2012) for x in m]; go("addPerson", "ama", {"id": "lea", "name": "Lea", "role": "lead", "teams": ["t1"], "langs": ["en"]}, at + 2013); go("setStrict", "ama", strict_rules({"second_person": True}), at + 2013); w = go("forget", "ama", "mia", at + 2014)["id"]; go("agree", "ama", w, True, at + 2016); go("agree", "lea", w, True, at + 2016)
    r = go("setSort", "ama", "", {"name": "Machines", "fields": [{"name": "Bought", "kind": "day"}, {"name": "Colour", "kind": "choice", "choices": ["Red", "Blue"]}, {"name": "Maker", "kind": "text"}]}, at + 2016)["id"]; a, b, c2 = [x["id"] for x in d.sorts[0]["fields"]]; e = go("setThing", "ama", "", {"sort": r, "name": "Card machine 12", "said": {a: "2027-01-31", b: "Red", c2: "Zola"}}, at + 2016)["id"]
    go("setThing", "ama", "", {"sort": r, "name": "card machine  12", "said": {}}, at + 2016); go("setThing", "ama", e, {"sort": "", "name": "Card machine 12", "said": {a: "2027-02-30"}}, at + 2016); q1, q2 = ask("rose", "The machine is off", at + 2016), ask("tom", "The machine is off again", at + 2017); go("about", "ama", q1, e, at + 2017); go("about", "ama", q2, e, at + 2017); go("sameThing", "ama", q2)
    go("setSort", "ama", r, {"name": "Machines", "fields": [{"name": "colour", "kind": "choice", "choices": ["Green", "Blue"]}, {"name": "Maker", "kind": "text"}]}, at + 2017); go("removeSort", "ama", r, at + 2017); go("offer", "ama", q1, "goma", "Goma Repairs", at + 2017); go("offer", "ama", q1, "goma", "Goma Repairs", at + 2017); go("forCustomer", "rose", q1); go("answerOffer", "tom", q1, True, at + 2017); go("answerOffer", "rose", q1, True, at + 2017)
    go("offer", "ama", q2, "goma", "Goma Repairs", at + 2017); go("answerOffer", "tom", q2, False, at + 2017); go("offer", "ama", q2, "goma", "Goma Repairs", at + 2017); go("takeOffer", "ama", q2, at + 2017); go("removeThing", "ama", e, at + 2017); go("removeSort", "ama", r, at + 2017)
    go("forget", "ama", "mia", at + 2017); go("removeKind", "ama", k, at + 2018); go("takeData", "ama", at + 2019)
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def by_hand():
    """A shop on Pro, a Tuesday. Worked by hand: Jean asks at 9:00 and again at 9:20; the second is put together with the first, so one ticket of three messages in
    the order they were written stays, promised for 9:00 + 4 hours, and what he writes to the old number lands in it. Put aside until tomorrow it leaves the helper's
    list, and his next words bring it back at once. The ready answer "It is paid back" solves it and gives it the kind. He rates 3, then 5: one rating, 5."""
    d = OwnHelp("pro", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    k = go("addKind", "ama", {"name": "Refund", "team": "t1", "words": []}, at)["id"]; r = go("addReady", "ama", {"title": "Paid", "text": {"en": "It is paid back, {name}"}}, at)["id"]; go("setMacro", "ama", r, {"then": "solve", "kind": k}, at); p = go("addArticle", "ama", {"title": {"en": "Paid back"}, "text": {"en": "It takes 3 days"}, "live": True}, at)["id"]
    ask = lambda who, text, m: go("open", {"customer": who, "name": who.title(), "way": "chat", "text": text, "lang": "en", "at": m, "brand": "main", "origin": f"{who}{m}"})["id"]
    a = ask("jean", "Where is my parcel", at); go("setOnline", "ama", True, at); go("assign", at); go("say", "ama", a, "I look", at + 10, 1, "s1"); b = ask("jean", "Still nothing here", at + 20); c = ask("kofi", "It is broken", at + 21); go("assign", at + 21)
    go("merge", "ama", a, c, at + 22); go("merge", "ama", a, b, at + 22); go("merge", "ama", a, b, at + 23); go("forCustomer", "jean", b); go("write", "jean", b, "Hello?", at + 25, "w1"); go("forCustomer", "jean", a); go("setAside", "ama", a, at + 1440, at + 26); go("write", "jean", a, "Now it is there", at + 30, "w2")
    go("setAside", "ama", a, at + 1440, at + 31); go("tick", at + 1440); go("setUrgent", "ama", c, True, at + 1441); go("change", "ama", c, {"lang": "fr", "kind": k}, at + 1441); go("say", "ama", c, "Send it back", at + 1442, 1, "s2"); go("articleFor", p, c)
    e = go("openFor", "ama", {"customer": "grace", "name": "Grace", "way": "chat", "text": "Asked at the counter", "lang": "en"}, at + 1443)["id"]; go("matches", "ama", {"words": "parcel jean"}, at + 1443); go("matches", "ama", {"words": "COUNTER"}, at + 1443)
    go("many", "ama", [c, e], "wait", "", "", at + 1444); go("many", "ama", [c, e], "solve", "", "", at + 1445); go("sayReady", "ama", a, r, "It is paid back, Jean", at + 1446, 5, "s3"); go("rate", "jean", a, 3, ""); go("rate", "jean", a, 5, "Thank you"); go("customerSolved", "grace", e, at + 1447); go("customerSolved", "grace", e, at + 1448)
    go("report", "ama", at, at + 2000); go("clear", at + 400 * 1440); return {"tier": "pro", "offset": 0, "steps": out, "end": print_of(d.state())}


def library():
    """A library on Max, worked by hand. Ama writes an article; it waits, cannot be shown, and Lea says yes. New words of the shown one wait too: customers go on
    reading "14 days" until Lea agrees, and then the old words are kept and can come back, again with a yes. A planned one shows by itself on its day. Four people ask about
    cards and no article speaks of them: missing says 4 of 4, and none after one is shown. A ticket with an empty field that must be filled in is not solved. The start of an article
    from Jean's ticket has neither his name nor his number."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    go("addPerson", "ama", {"id": "lea", "name": "Lea", "role": "lead", "teams": ["t1"], "langs": ["en"]}, at); c = go("setSection", "ama", "", {"en": "Loans"}, at)["id"]; go("setSection", "ama", "", {"en": "LOANS"}, at)
    a = go("addArticle", "ama", {"title": {"en": "Bring back books"}, "text": {"en": "Within 14 days"}, "live": True}, at)["id"]; go("showArticle", "ama", a, True, at); go("approveArticle", "ama", a, at); go("approveArticle", "lea", a, at + 1); go("fileArticle", "ama", a, c, at + 1); go("showArticle", "ama", a, True, at + 2)
    go("setArticle", "ama", a, {"title": {"en": "Bring back books"}, "text": {"en": "Within 21 days"}}, at + 3); go("search", "books", "en"); go("approveArticle", "lea", a, at + 4); go("putBack", "ama", a, 0, at + 5); go("approveArticle", "lea", a, at + 6); go("putBack", "ama", a, 7, at + 6)
    for i in range(4): go("open", {"customer": f"c{i}", "name": "Jean Bosco", "way": "chat", "text": "My member card is lost", "lang": "en", "at": at + 10 + i, "brand": "main", "origin": f"o{i}"})
    go("missing", "ama", at + 20); go("setMost", "ama", "ama", 2, at + 20); go("setOnline", "ama", True, at + 20); go("assign", at + 20); go("setMost", "ama", "ama", 0, at + 20); go("assign", at + 21)
    f = go("setField", "ama", "", {"name": "Card kind", "kind": "choice", "choices": ["Child", "Adult"], "must": True}, at + 21)["id"]; go("setField", "ama", "", {"name": "card KIND", "kind": "text", "choices": [], "must": False}, at + 21); l = go("setLabel", "ama", "", "Lost card", at + 21)["id"]; t = d.tickets[0]["id"]
    go("say", "ama", t, "Dear Jean, come with 0788 123 456. We print a new card", at + 22, 9, "s1"); go("solve", "ama", t, at + 23); go("fill", "ama", t, f, "Baby", at + 23); go("fill", "ama", t, f, "Adult", at + 23); go("label", "ama", t, l, True, at + 23); go("matches", "lea", {"label": l}, at + 23); go("forCustomer", "c0", t); go("articleFrom", "ama", t); go("solve", "ama", t, at + 24); go("articleFrom", "ama", t)
    b = go("addArticle", "ama", {"title": {"en": "A lost card"}, "text": {"en": "We print a new member card"}, "live": False}, at + 30)["id"]; go("planArticle", "ama", b, at + 1000, at + 30); go("tick", at + 1000); go("approveArticle", "lea", b, at + 1001); go("tick", at + 1002); go("missing", "ama", at + 1003); go("planArticle", "ama", b, at + 2000, at + 1003)
    go("removeSection", "ama", c, at + 1004); go("removeLabel", "ama", l, at + 1004); go("clear", at + 9000 * 1440); return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def hotel():
    """A hotel group on Max: a country's times, a named customer with a contract and opening hours of its own, an expert, a team view and the months its words are kept.
    Worked by hand: Tuesday 09:00; Rwanda 60 minutes gives 10:00; the contract 30 minutes gives 09:30, and at night, outside the shop's hours, still 30 minutes later."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON; day = 1440
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    go("addPerson", "ama", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"], "knows": ["k9"]}, at); go("setOnline", "ben", True, at); always = go("addHours", "ama", "Always", {"offset": 0, "days": [1, 2, 3, 4, 5, 6, 7], "open": 0, "close": 1440, "holidays": []}, at)["id"]
    go("setTime", "ama", "", {"what": "country", "who": "RW", "name": "Rwanda", "answer": 60, "solve": 600}, at); go("setTime", "ama", "", {"what": "customer", "who": "kofi", "name": "Kofi", "answer": 30, "solve": 300, "from": "2027-01-05", "to": "2027-01-31", "hours": always}, at)
    for who, land, when in (("jean", "", at), ("jean", "RW", at), ("kofi", "RW", at), ("kofi", "RW", at + 14 * 60), ("kofi", "RW", at + 30 * day), ("kofi", "", at + 30 * day)): go("promiseFor", "t1", when, who, land)
    go("removeHours", "ama", always, at); ids = [go("open", {"customer": c, "name": c.title(), "way": "chat", "text": "Hello", "lang": "en", "at": at, "brand": "main", "origin": c, "country": "RW"})["id"] for c in ("jean", "kofi", "grace")]
    go("assign", at); go("clock", ids[1], at + 29, "answer"); go("clock", ids[1], at + 31, "answer"); go("matches", "ama", {"late": True}, at + 31); go("setView", "ama", "", {"name": "Late", "find": {"late": True, "step": "open"}, "team": True, "show": ["lang", "team"]}, at); go("viewsOf", "ben")
    h = {i: d.find(i)["helper"] for i in ids}; mine = next(i for i in ids if h[i] == "ama"); go("experts", "ama", mine); a = go("askExpert", "ama", mine, "ben", "Is this normal?", at + 5)["id"]; go("addPartner", "ama", {"id": "lea", "name": "Lea", "firm": "Fix It Ltd"}, at + 5); go("experts", "ama", mine); go("note", "ama", mine, "A secret", at + 5); go("askExpert", "ama", mine, "lea", "Can you reach 0788 123 456 01?", at + 5, True); b = go("forPartner", "lea")[0]["ask"]; go("answerOutside", "lea", b, "Tomorrow", at + 6); go("forPartner", "lea"); go("askExpert", "ama", mine, "lea", "And later?", at + 6); go("removePartner", "ama", "lea", at + 6); go("forPartner", "lea"); go("say", "ama", mine, "A moment", at + 6, 1, "s1"); go("solve", "ama", mine, at + 7); go("answerAsk", "ben", mine, a, "Yes", at + 8); go("solve", "ama", mine, at + 9)
    his = next(i for i in ids if h[i] == "ben"); go("say", "ben", his, "Done", at + 10, 1, "s2"); go("solve", "ben", his, at + 11); go("rate", d.find(his)["customer"], his, 1, "slow"); go("review", "ama", his, False, "Say when you will know"); go("toLearn", "ben"); go("learned", "ben", his); go("toLearn", "ben")
    go("clear", at + 4000 * day); return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def falling():
    """First-time answers fall in one country, one helper solves printers alone more often than the other, and one message holds two problems.
    Worked by hand: ana solves 14 of 20 the first time (7000), ben 20 of 20; Chad is 14 of 20, 1500 under the goal of 8500; English is 34 of 40, 8500."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    k = go("addKind", "ama", {"name": "Printer", "team": "t1", "words": ["printer"]}, at)["id"]
    for i in ("ana", "ben"): go("addPerson", "ama", {"id": i, "name": i.title(), "role": "helper", "teams": ["t1"], "langs": ["en"]}, at)
    n = 0
    for who, land, bad in (("ana", "TD", 6), ("ben", "GH", 0)):
        go("setOnline", who, True, at + n)
        for i in range(20):
            m = at + n; t = go("open", {"customer": f"c{n}", "name": "Jean", "way": "chat", "text": "The printer", "lang": "en", "at": m, "brand": "main", "origin": f"o{n}", "country": land})["id"]; go("assign", m); go("say", who, t, "Try this", m, 9, f"s{n}"); go("solve", who, t, m)
            if i < bad: go("write", f"c{n}", t, "Not solved", m, f"w{n}"); go("assign", m); go("say", who, t, "Now this", m, 99, f"z{n}"); go("solve", who, t, m)
            n += 1
        go("setOnline", who, False, at + n); go("advice", "ama", at + n)
    late = at + 1440; go("setOnline", "ana", True, late); go("setOnline", "ben", True, late); ids = []
    for i in range(12): ids.append(go("open", {"customer": f"q{i}", "name": "Kofi", "way": "chat", "text": "The printer", "lang": "en", "at": late + i, "brand": "main", "origin": f"q{i}"})["id"]); go("assign", late + i); go("solve", d.find(ids[-1])["helper"], ids[-1], late + i) if i % 2 else go("say", d.find(ids[-1])["helper"], ids[-1], "Yes", late + i, 1, f"y{i}")
    h = d.find(ids[0])["helper"]; go("split", h, ids[0], "The invoice is wrong", "", late + 20); go("split", h, ids[0], "And a second printer", k, late + 21); go("split", h, ids[1], "Solved already", "", late + 21)
    go("advice", "ama", late + 30); go("advice", "ana", late + 30); go("advice", "ama", late + 8 * 1440)
    # Who reads it, by hand: "Holidays" is for helpers only, so neither a visitor nor a customer finds it. It is read again after 3 months of 30 days: not after 129,599 minutes, but after
    # 129,600. A helper says the price is old: it is on the list at once, and "still right" starts the months again. The hours are written once and change in every article.
    now = at + 200000; go("addPerson", "ama", {"id": "liz", "name": "Liz", "role": "lead", "teams": [d.teams[0]["id"]], "langs": ["en"]}, now); h = go("setBlock", "ama", "", "Hours", {"en": "Open 8 to 17", "fr": "Ouvert de 8 à 17"}, now)["id"]; go("setBlock", "ama", "", "hours", {"en": "x"}, now); b = go("addArticle", "ama", {"title": {"en": "Holidays"}, "text": {"en": "Holidays: {{Hours}}"}, "live": True}, now)["id"]; go("approveArticle", "liz", b, now); go("showArticle", "ama", b, True, now)
    go("setReaders", "ama", b, "team", now); go("setReaders", "ama", b, "friends", now); [go("search", "holidays", "en", w) for w in ("", "customer", "team")]; go("setReaders", "ama", b, "signed", now); [go("search", "holidays", "en", w) for w in ("", "customer")]; go("setNews", "ama", b, True, now); go("newsNow", now + 1); go("newsNow", now + 1, "customer"); go("setReaders", "ama", b, "", now)
    go("setCheck", "ama", b, 4, now); go("setCheck", "ama", b, 3, now); go("toCheck", now + 129599); go("toCheck", now + 129600); go("flag", "ama", b, "The price is old", now + 5); go("toCheck", now + 6); go("stillRight", "ama", b, now + 7); go("toCheck", now + 129606); go("toCheck", now + 129607)
    go("whole", d._in(d.articles, b)["text"]["en"], "fr"); go("setBlock", "ama", h, "Opening hours", {"en": "Open 9 to 17"}, now + 8); go("whole", d._in(d.articles, b)["text"]["en"], "en"); go("removeBlock", "ama", h, now + 8); go("whole", "{{Gone}}x", "en")
    go("addArticleFile", "ama", b, "f1", "guide.pdf", 900, now + 9); go("articleFileChecked", b, "f1", "good"); go("articleFileChecked", b, "f1", "safe"); go("articleFileChecked", b, "f1", "refused"); go("addArticleFile", "ama", b, "f2", "film.mp4", 9000, now + 9); go("dropArticleFile", "ama", b, "f2", now + 9)
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def ring():
    """The ring round the business's logo, moment by moment, on a small desk of two helpers and the owner."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    for i in ("ana", "ben"): go("addPerson", "ama", {"id": i, "name": i.title(), "role": "helper", "teams": ["t1"], "langs": ["en"]}, at); go("setOnline", i, True, at)
    go("setOnline", "ama", False, at)
    # the ring round the business's logo, moment by moment: next, looking, reading, online, back, lost, another team, a lead, solved, closed, and nobody there
    now = at + 40; m = go("addTeam", "ama", {"name": "Repairs", "hours": d.hours[0]["id"]}, now)["id"]; one, two = (go("open", {"customer": f"r{i}", "name": "Jean", "way": "chat", "text": "The printer", "lang": "en", "at": now + i, "brand": "main", "origin": f"r{i}"})["id"] for i in (1, 2)); see = lambda t, w: go("finding", t, w)
    see(one, now + 2); see(two, now + 2); go("assign", now + 2); see(one, now + 2); h = d.find(one)["helper"]; go("say", h, one, "Hello", now + 3, 9, "ring1"); see(one, now + 3); go("write", "r1", one, "And now?", now + 4, "ring2"); go("dropped", h, now + 4); see(one, now + 4); go("tick", now + 9); see(one, now + 9); go("assign", now + 9)
    h = d.find(two)["helper"]; go("pass", h, two, m, "a repair", now + 10); see(two, now + 10); go("setPerson", "ama", h, {"name": "Ben", "teams": ["t1", m], "langs": ["en"]}, now + 10); see(two, now + 10); go("assign", now + 10); h = d.find(two)["helper"] or h; go("pass", h, two, "t1", "not ours", now + 11); go("setOnline", "ama", True, now + 11); go("assign", now + 11); see(two, now + 11)
    go("say", "ama", two, "I am the lead", now + 12, 99, "ring3"); see(two, now + 12); go("solve", "ama", two, now + 13); see(two, now + 13); go("setOnline", "ama", False, now + 14); [go("setOnline", x, False, now + 14) for x in ("ana", "ben")]; three = go("open", {"customer": "r3", "name": "Jean", "way": "chat", "text": "Hi", "lang": "en", "at": now + 14, "brand": "main", "origin": "r3"})["id"]; see(three, now + 14); see(three, now + 900); see("none", now)
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def chosen():
    """Times customers choose instead of waiting, on a small desk open 09:00 to 18:00 every day but Sunday. Worked by hand in tests/test_own_help.py."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    ask = lambda c, m, lang="en": go("open", {"customer": c, "name": c.title(), "way": "chat", "text": "The printer", "lang": lang, "at": m, "brand": "main", "origin": f"o{c}"})["id"]
    go("setOnline", "ama", False, at)
    for i, l in (("ana", ["en"]), ("ben", ["en", "fr"])): go("addPerson", "ama", {"id": i, "name": i.title(), "role": "helper", "teams": ["t1"], "langs": l}, at)
    go("setRole", "ama", "ama", "owner", at); a, b, c, f = ask("jean", at), ask("kofi", at + 1), ask("grace", at + 2), ask("luc", at + 3, "fr"); two = at + 120
    go("freeTimes", "jean", a, at + 4); go("freeTimes", "kofi", a, at + 4); go("freeTimes", "luc", f, at + 4); go("freeTimes", "luc", f, at + 4, [{"who": "ben", "from": two, "to": two + 45}])
    go("chooseTime", "jean", a, two + 5, at + 4); go("chooseTime", "kofi", a, two, at + 4); go("chooseTime", "luc", f, two, at + 4); go("chooseTime", "jean", a, two, at + 5); go("chooseTime", "kofi", b, two, at + 5); go("chooseTime", "grace", c, two, at + 5)
    go("clock", a, at + 100, "answer"); go("clock", a, at + 100, "solve"); go("forCustomer", "jean", a); go("finding", a, at + 6); go("setOnline", "ana", True, at + 6); go("assign", at + 6); go("tick", two - 1); go("setOnline", "ben", True, two - 1); go("assign", two - 1); go("assign", two)
    for x in (a, b, c, f): go("clock", x, two, "answer"); go("finding", x, two); go("forCustomer", {a: "jean", b: "kofi", c: "grace", f: "luc"}[x], x)
    go("chooseTime", "jean", a, two + 60, two); g = ask("zoe", two + 1); go("setOnline", "ana", False, two + 1); go("setOnline", "ben", False, two + 1); go("chooseTime", "zoe", g, two + 90, two + 2); go("giveBackTime", "kofi", g, two + 3); go("giveBackTime", "zoe", g, two + 3); go("giveBackTime", "zoe", g, two + 3); go("clock", g, two + 3, "answer")
    go("chooseTime", "zoe", g, two + 90, two + 4); go("tick", two + 90); go("assign", two + 90); go("tick", two + 106); go("setOnline", "ama", True, two + 107); go("assign", two + 107); go("say", "ama", g, "Hello Zoe", two + 108, 9, "z1"); go("clock", g, two + 109, "answer"); go("report", "ama", at - 1, two + 200)
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def guided():
    """SUP-44 on a business's own desk: seven steps, a yes at each, handed to a person at step five without repeating. Worked by hand in ts/test/johnny_sup_guide.test.ts."""
    d = OwnHelp("plus", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    seven = [{"text": {"en": f"Step {i}", "fr": f"Étape {i}"}, "ask": i in (2, 4, 5, 7)} for i in range(1, 8)]; g = go("setGuide", "ama", "", {"name": "The printer", "kind": "", "words": ["printer"], "steps": seven}, at)["id"]
    ask = lambda c, lang="en", text="My printer is silent", way="chat": go("open", {"customer": c, "name": c.title(), "way": way, "text": text, "lang": lang, "at": at, "brand": "main", "origin": f"o{c}"})["id"]
    a, b, c, e, f, h = ask("jean"), ask("luc", "fr"), ask("zoe", "de"), ask("max", way="email"), ask("eva"), ask("tom")
    go("assign", at); go("finding", a, at)
    for i in range(4): go("guideAnswer", "jean", a, True, i, at + 1 + i); go("guideAnswer", "jean", a, True, i, at + 1 + i); go("forCustomer", "jean", a)
    go("guideAnswer", "kofi", a, True, 4, at + 5); go("guideAnswer", "jean", a, False, 4, at + 5); go("guideAnswer", "jean", a, True, 4, at + 6); go("assign", at + 6); go("forCustomer", "jean", a)
    for i in range(8): go("guideAnswer", "luc", b, True, i, at + 7)
    go("write", "eva", f, "It smells of smoke", at + 8, "w1"); go("chooseTime", "tom", h, at + 120, at + 8); go("assign", at + 29); go("assign", at + 30); go("used", at + 31, at); go("switchGuide", "ama", g, False, at + 32); ask("ann"); go("switchGuide", "ama", g, True, at + 33); i = ask("bob"); go("removeGuide", "ama", g, at + 34); go("assign", at + 35)
    return {"tier": "plus", "offset": 0, "steps": out, "end": print_of(d.state())}


def shop():
    """A shop on Max tries its set-up: refunds go straight to Money, and are 40 of its 60 past tickets. Worked by hand in tests/test_own_help.py."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    m = go("addTeam", "ama", {"name": "Money", "hours": "h1"}, at)["id"]; go("addPerson", "ama", {"id": "ben", "name": "Ben", "role": "helper", "teams": [m], "langs": ["en"]}, at); go("setOnline", "ben", True, at)
    for i in range(60):
        t = go("open", {"customer": f"c{i}", "name": "Jean", "way": "chat", "text": "A refund" if i % 3 else "Opening times", "lang": "en", "at": at + i, "brand": "main", "origin": f"o{i}"})["id"]; go("assign", at + i); h = "ama"
        if i % 3: go("pass", "ama", t, m, "a refund", at + i); go("assign", at + i); h = "ben"
        go("say", h, t, "Done", at + i + 90, 1, f"s{i}"); go("solve", h, t, at + i + 91)
    e = at + 1000; go("goLive", "ama", e); go("tryStart", "ben", e); go("tryStart", "ama", e); go("goLive", "ama", e); go("tryStep", "ama", "addPerson", [{"id": "x"}], e); k = go("tryStep", "ama", "addKind", [{"name": "Refund", "team": m, "words": ["refund"]}], e)["id"]; go("goLive", "ama", e); go("tryRun", "ama", e)
    n = go("tryStep", "ama", "addTeam", [{"name": "Nobody", "hours": "h1", "answer": 60, "solve": 600}], e)["id"]; go("tryStep", "ama", "setKind", [k, {"name": "Refund", "team": n, "words": ["refund"]}], e); go("tryRun", "ama", e); go("tryStep", "ama", "setKind", [k, {"name": "Refund", "team": m, "words": ["refund"]}], e); go("goLive", "ama", e); go("tryRun", "ama", e); go("tryChanges")
    go("setTimes", "ama", "t1", 60, 600, e); go("goLive", "ama", e); go("setTimes", "ama", "t1", 240, 1440, e); go("goLive", "ama", e); go("open", {"customer": "z", "name": "Zoe", "way": "chat", "text": "refund please", "lang": "en", "at": e, "brand": "main", "origin": "z"}); go("assign", e)
    go("tryStart", "ama", e); go("tryStep", "ama", "removeKind", [k], e); go("tryStep", "ama", "setPerson", ["ben", {"name": "Ben", "teams": ["t1"], "langs": ["en"]}], e); go("tryStep", "ama", "removeTeam", [m], e); go("tryRun", "ama", e); go("goLive", "ama", e); go("assign", e); go("takeBack", "ama", e + 5); go("assign", e + 5); go("takeBack", "ama", e + 5); go("tryStop", "ama", e)
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def touches():
    """The small things done by hand: pins, notes put right, links, files, solved tickets like this one, an email sent on, articles beside each other."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    go("addPerson", "ama", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]}, at); go("setOnline", "ama", True, at); go("addPerson", "ama", {"id": "liz", "name": "Liz", "role": "lead", "teams": ["t1"], "langs": ["en"]}, at)
    ask = lambda c, text, i, way="chat", lang="en": go("open", {"customer": c, "name": c.title(), "way": way, "text": text, "lang": lang, "at": at + i, "brand": "main", "origin": f"q{i}"})["id"]
    old = [ask(c, x, i) for i, (c, x) in enumerate([("jean", "The card reader stopped after rain"), ("luc", "My reader shows no light"), ("eva", "When do you open")])]; go("assign", at + 5)
    for i, t in enumerate(old): go("say", "ama", t, "Dry it for a day", at + 10 + i, 1, f"s{i}"); go("solve", "ama", t, at + 20 + i)
    t = ask("kofi", "The card reader shows no light after rain", 30, "email"); go("assign", at + 31); go("like", "ama", t, at + 32); go("like", "ben", t, at + 32); go("like", "zoe", t, at + 32)
    go("forWriter", "ama", t, "mail-7", "Paul", at + 32); go("mailMark", t, True); go("mailMark", "z9", True); go("forWriter", "ama", t, "kofi", "Kofi", at + 32); go("forWriter", "ama", t, "mail-7", " Paul  K ", at + 32); go("attach", "mail-7", t, {"id": "f0", "name": "a.png", "size": 5}, at + 32)
    go("note", "ama", t, "Ask about the rain", at + 33); go("editNote", "ama", t, 2, "Ask about rain, twice", at + 34); go("editNote", "ama", t, 2, " ", at + 34); go("editNote", "ben", t, 2, "x", at + 34); go("editNote", "ama", t, 0, "x", at + 34); go("editNote", "ama", t, 9, "x", at + 34)
    go("pin", "ama", t, 0, True, at + 35); go("pin", "ama", t, 1, True, at + 35); go("pin", "ama", t, 1, False, at + 35); go("pin", "ama", t, 7, True, at + 35)
    for i in range(11): go("note", "ama", t, f"n{i}", at + 36 + i)
    for i in range(2, 13): go("pin", "ama", t, i, True, at + 50)
    go("forCustomer", "mail-7", t); go("mailBack", t, at + 50); go("say", "ama", t, "Hello", at + 50, 99, "s9"); go("forWriter", "ama", t, "kofi", "Kofi", at + 50)
    for i, x in enumerate(("Please look\n--- Forwarded ---\nFrom: \"Paul K\" <Paul@Shop.example>\nTo: help@x.example\nIt broke", "*Von:* paul@shop.example", "> De : Zoé Ba <zoe@shop.example>", "Note: this", "Mail: a@b", "From: Paul <paul>\nReply: Pia <pia@shop.example>")):
        e = ask(f"mail-{i}", x, 60 + i, "email"); go("sentOn", "ama", e); go("mailMark", e, True); go("sentOn", "ama", e); go("sentOn", "zoe", e)
    go("setLink", "ama", "", "Orders", "https://shop.example/orders?ticket={number}", at + 51); go("setLink", "ama", "", "orders ", "https://a.example/", at + 51)
    for u in ("http://shop.example", "https://shop", "https://shop.example/{name}", "", "https://x.example/<a>"): go("setLink", "ama", "", "Other", u, at + 51)
    go("setLink", "ben", "", "Mine", "https://a.example/", at + 51); go("linksFor", "ama", t); go("linksFor", "zoe", t); go("setLink", "ama", d.links[0]["id"], "All orders", "https://shop.example/o/{number}", at + 52); go("linksFor", "ben", t); go("removeLink", "ben", d.links[0]["id"], at + 53); go("removeLink", "ama", "l99", at + 53)
    for v in ("signed", "none", "some", "all"): go("setBasic", "ama", "files", v, at + 54); go("maySend", "kofi"); go("maySend", "mail-9"); go("attach", "mail-7", t, {"id": f"f{v}", "name": "a.png", "size": 5}, at + 54)
    for v in (10, 7, 0, True): go("setBasic", "ama", "undo", v, at + 55)
    go("mailBack", old[0], at + 56); a = [go("addArticle", "ama", {"title": {"en": x}, "text": {"en": y}, "live": True}, at + 57)["id"] for x, y in (("Dry your reader", "Leave the reader dry"), ("Reader without light", "Charge the reader"), ("Opening times", "From eight"), ("Clean the reader", "Use a cloth"), ("New reader", "Order one"))]
    [go("approveArticle", "liz", x, at + 57) for x in a]; [go("showArticle", "ama", x, True, at + 57) for x in a]; go("setQuiet", "ama", a[0], True, at + 58); go("setQuiet", "ama", a[0], False, at + 58); go("setQuiet", "ama", a[1], True, at + 58); go("setQuiet", "ben", a[1], True, at + 58)
    for x in a:
        for who in ("", "team"): go("near", x, "en", who)
    go("near", "a99", "en"); go("removeLink", "ama", d.links[0]["id"], at + 59); go("setStrict", "ama", {**{k: False for k in ("look_reason", "second_person", "hide_numbers", "no_assistant", "warn")}, "look_reason": True, "keep_days": 0}, at + 60); go("like", "ben", t, at + 61); go("like", "ama", t, at + 61)
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def by_itself():
    """After the first answer: the next time a customer hears something, thanks that opens nothing, following, one's own ready answers and several steps with one press."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    for who, role in (("ben", "helper"), ("liz", "lead"), ("zed", "helper")): go("addPerson", "ama", {"id": who, "name": who.title(), "role": role, "teams": ["t1"], "langs": ["en"]}, at)
    two = go("addTeam", "ama", {"name": "Money"}, at)["id"]; go("setOnline", "ama", False, at); go("setOnline", "ben", True, at)
    for x in (("ben", "t1", 60, 0), ("ama", "t9", 60, 0), ("ama", "t1", -1, 0), ("ama", "t1", 60, 20000), ("ama", "t1", True, 0), ("ama", "t1", 60, 120), ("ama", two, 30, 0)): go("setAgain", *x, at)
    go("setBasic", "ama", "thanks", ["thank you", " Thanks ", "thank you so much", "merci", "Danke schön", "thanks"], at); go("setBasic", "ama", "thanks", ["x" * 61], at); go("setBasic", "ben", "thanks", [], at)
    for w in ("Thank you!", "thanks, thanks", "Thank you so much 🙏", "Thank you, but it broke", "🙏", "Thanks?", "شكرا؟", "danke SCHON", ""): go("onlyThanks", w)
    ask = lambda c, i, way="chat": go("open", {"customer": c, "name": c.title(), "way": way, "text": f"Question {i}", "lang": "en", "at": at + i, "brand": "main", "origin": f"q{i}"})["id"]
    t, u = ask("jean", 1), ask("luc", 2); go("assign", at + 5); go("follow", "ama", t, True, at + 5); go("follow", "ama", t, True, at + 5); go("follow", "liz", t, True, at + 5); go("follow", "ben", t, True, at + 5); go("follow", "jean", t, True, at + 5); go("news", "ama")
    go("say", "ben", t, "Looking", at + 10, 1, "s1"); go("forCustomer", "jean", t); go("news", "ama"); go("news", "ben"); go("readNews", "ama", t); go("readNews", "ama", t); go("tick", at + 100); go("tick", at + 130); go("tick", at + 131); go("forCustomer", "jean", t); go("matches", "ama", {"step": "open", "late": True}, at + 131)
    go("write", "jean", t, "And now?", at + 140, "w1"); go("say", "ben", t, "Now try", at + 150, 3, "s2"); go("waitFor", "ben", t, at + 151); go("forCustomer", "jean", t); go("write", "jean", t, "It works not", at + 200, "w2"); go("forCustomer", "jean", t); go("write", "jean", t, "Hello", at + 210, "w3"); go("tick", at + 261)
    go("say", "ben", t, "Sorry", at + 262, 6, "s3"); go("solve", "ben", t, at + 263); go("write", "jean", t, "Thanks!", at + 264, "w4"); go("news", "liz"); go("write", "jean", t, "Thanks, it broke", at + 270, "w5"); go("followed", "ama"); go("follow", "ama", t, False, at + 271); go("followed", "ama"); go("news", "ama")
    l = go("setLabel", "ama", "", "Refund", at + 300)["id"]; k = go("addKind", "ama", {"name": "Refunds", "team": "t1", "words": []}, at + 300)["id"]; m = go("setMark", "ama", "", "At the workshop", at + 300)["id"]
    does = lambda *x: [{"then": a, "value": b} for a, b in x]
    q = go("setQuick", "ama", "", {"name": "Refund  to do", "does": does(("wait", ""), ("note", " Pay it back "), ("label", l), ("kind", k), ("urgent", ""), ("mark", m))}, at + 301)["id"]
    for x in ({"name": "refund to do", "does": does(("urgent", ""))}, {"name": "", "does": does(("urgent", ""))}, {"name": "A", "does": []}, {"name": "A", "does": does(("solve", ""))}, {"name": "A", "does": does(("urgent", ""), ("urgent", ""))}, {"name": "A", "does": does(("wait", ""), ("pass", two))}, {"name": "A", "does": does(("label", "l99"))}, {"name": "A", "does": does(("note", " "))}, {"name": "A", "does": does(("note", "n" * 501))}, {"name": "a" * 61, "does": does(("urgent", ""))}): go("setQuick", "ama", "", x, at + 302)
    go("setQuick", "ben", "", {"name": "B", "does": does(("urgent", ""))}, at + 302); go("doQuick", "ben", u, q, at + 303); go("doQuick", "ama", u, "q99", at + 303); go("doQuick", "zed", u, q, at + 303); go("say", "ben", u, "One moment", at + 304, 9, "s4"); go("doQuick", "ben", u, q, at + 305)
    p = go("setQuick", "ama", "", {"name": "To money", "does": does(("pass", two), ("note", "Please pay"))}, at + 306)["id"]; go("write", "luc", u, "When?", at + 307, "w6"); go("doQuick", "ben", u, p, at + 308); go("doQuick", "ben", u, p, at + 309); go("setQuick", "ama", p, {"name": "To the money", "does": does(("pass", two))}, at + 310); go("removeLabel", "ama", l, at + 310); go("removeKind", "ama", k, at + 310); go("removeMark", "ama", m, at + 310); go("removeTeam", "ama", two, at + 310); go("removeQuick", "ben", p, at + 311); go("removeQuick", "ama", p, at + 311); go("removeQuick", "ama", p, at + 311)
    r = go("addReady", "ben", {"title": "Mine", "text": {"en": "Hello {name}"}, "own": True}, at + 320)["id"]; go("addReady", "ben", {"title": "Desk", "text": {"en": "Hello"}}, at + 320); s_ = go("addReady", "ama", {"title": "Desk", "text": {"en": "Hello"}}, at + 320)["id"]
    for who in ("ben", "ama", "zed", "liz"): go("readyOf", who); go("setReady", who, r, {"title": f"By {who}", "text": {"en": "Hi {name}"}}, at + 321)
    go("addRule", "ama", {"when": "opened", "words": [], "then": "ready_answer", "value": r}, at + 322); go("approveReady", "liz", r, at + 322); go("removeReady", "ama", r, at + 323); go("removeReady", "ben", s_, at + 323)
    for g in ("team", "kind", "price"): go("setView", "ama", "", {"name": f"By {g}", "find": {"step": "open", "group": g}, "team": False, "show": []}, at + 324)
    go("setOnline", "ama", True, at + 324); go("setView", "ama", "", {"name": "Empty", "find": {"group": "team"}, "team": False, "show": []}, at + 324); go("write", "jean", t, "Hello again", at + 325, "w7"); v = ask("jean", 330); go("assign", at + 331); go("merge", "ama", v, t, at + 332); go("removePerson", "ama", "ben", at + 340); go("removePerson", "ama", "liz", at + 341)
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def shelves():
    """Sections inside sections, old addresses that lead to an article, how often one was opened, and the order of the rules."""
    d = OwnHelp("pro", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    go("addPerson", "ama", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]}, at); a, b, c, e = (go("setSection", "ama", "", {"en": x}, at)["id"] for x in ("Machines", "Card readers", "Batteries", "Money"))
    for x in (("ama", b, {"en": " Everything about readers "}, a), ("ama", c, {}, b), ("ama", e, {}, c), ("ama", a, {}, e), ("ama", a, {}, c), ("ama", a, {}, a), ("ama", b, {"en": "x" * 201}, a), ("ama", b, {}, "c99"), ("ben", b, {}, a), ("ama", e, {}, b), ("ama", b, {"fr": "Lecteurs", "en": ""}, a)): go("setAbout", *x, at + 1)
    p, q = (go("addArticle", "ama", {"title": {"en": x}, "text": {"en": "Text"}, "live": x == "Dry it"}, at + 2)["id"] for x in ("Dry it", "Charge it"))
    for x in (("ama", p, ["https://help.old.example/hc/EN/articles/12-dry-it/?x=1#top", "/a/b", " ", "/a/b/"]), ("ama", q, ["/A/b"]), ("ama", q, ["no address"]), ("ama", q, ["/"]), ("ama", q, [f"/{i}" for i in range(21)]), ("ben", q, ["/z"]), ("ama", "p99", ["/z"]), ("ama", q, ["/charge"])): go("setOlds", *x, at + 3)
    for x in ("/hc/en/articles/12-dry-it", "https://a.example/A/B", "/charge", "/none", ""): go("movedTo", x)
    go("showArticle", "ama", q, True, at + 4); go("setReaders", "ama", q, "signed", at + 4); go("movedTo", "/charge"); go("movedTo", "/charge", "customer"); go("setOlds", "ama", p, [], at + 5); go("movedTo", "/a/b")
    for x, who in ((p, ""), (p, ""), (q, ""), (q, "customer"), ("p99", "")): go("openedArticle", x, who)
    r = [go("addRule", "ama", {"when": "opened", "words": [w], "then": "urgent", "value": ""}, at + 6)["id"] for w in ("a", "b", "c")]
    for x in (("ama", r[2], True), ("ama", r[2], True), ("ama", r[2], True), ("ama", r[1], False), ("ben", r[1], True), ("ama", "r99", True)): go("moveRule", *x, at + 7)
    go("fileArticle", "ama", p, b, at + 8); go("removeSection", "ama", b, at + 9)
    return {"tier": "pro", "offset": 0, "steps": out, "end": print_of(d.state())}


def figures():
    """The ready report of one team, brand or channel, how fast first answers came, solved with one answer, open at the end of each day, and the usual time shown to customers. Worked by hand:
    eight tickets of the main page answered after 4, 10, 40, 60, 61, 500, 1500 and 0 minutes; three of four are the 6th of the sorted times, 61 minutes, so it says 120."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    two = go("addTeam", "ama", {"name": "Money", "hours": "h1"}, at)["id"]; n = go("setLabel", "ama", "", "Passed", at)["id"]; go("addRule", "ama", {"when": "passed", "words": [], "then": "label", "value": n}, at); go("addRule", "ama", {"when": "passed", "words": [], "then": "urgent", "value": ""}, at); go("setOnline", "ama", True, at)
    ids = []
    for i, m in enumerate((4, 10, 40, 60, 61, 500, 1500, 0)):
        go("usual", "main", at + 1500); t = go("open", {"customer": f"c{i}", "name": "Jean", "way": "chat" if i % 2 else "help_page", "text": "Late", "lang": "en", "at": at + i, "brand": "main"})["id"]; ids.append(t); go("assign", at + i); go("say", "ama", t, "Hello", at + i + m, 99); go("solve", "ama", t, at + i + m + (1440 if i == 2 else 1))
    go("write", "c1", ids[1], "Still late", at + 30); go("say", "ama", ids[3], "More", at + 9000, 99)
    t = go("open", {"customer": "zoe", "name": "Zoe", "way": "chat", "text": "My money", "lang": "en", "at": at + 1600, "brand": "b2"})["id"]; go("assign", at + 1600); go("pass", "ama", t, two, "About money", at + 1601); go("find", t)
    for x in ({}, {"team": two}, {"brand": "b2"}, {"way": "chat"}, {"way": "chat", "brand": "main"}, {"team": "", "way": "email"}): go("report", "ama", at, at + 5000, x); go("byDay", "ama", 3, at + 3000, x)
    for i in (1, 2): go("open", {"customer": f"w{i}", "name": "Jean", "way": "chat", "text": "Late", "lang": "en", "at": at + 1700 + i, "brand": "main"})
    for b, w in (("main", at + 1750), ("main", at + 4500), ("main", at + 1600), ("b2", at + 1600), ("main", at + 7 * 1440 + 3), ("main", at + 7 * 1440 + 4), ("none", at)): go("usual", b, w)
    go("report", "zoe", at, at + 5, {}); go("byDay", "zoe", 3, at, {})
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def found():
    """Pages of the business's own website in the search, an article only with its link, and where a ticket stands in a few words."""
    d = OwnHelp("pro", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    page = lambda n, u="https://shop.example/a", a="", who="ama", i="": go("setPage", who, i, n, u, a, at)
    page("Delivery  prices", a=" zone  city village "); page("delivery prices"); page(""); page("No address", ""); page("Bad", "javascript:1"); page("Braces", "https://a.example/{number}"); page("x" * 81); page("Long", a="y" * 301); page("Mine", who="zoe"); page("Opening hours", "https://shop.example/hours", "sunday holiday"); page("City shop", "https://shop.example/city", "delivery"); page("City map", "https://shop.example/map", "delivery"); page("City old", "https://shop.example/old", "delivery")
    for x in ("City delivery", "sunday", "zzz", "a", "Délivery"): go("pagesFor", x)
    i = d.pages[0]["id"]; page("Delivery", i=i, a="zone"); page("Else", i="w99"); go("removePage", "zoe", i, at); go("removePage", "ama", i, at); go("removePage", "ama", i, at)
    p = [go("addArticle", "ama", {"title": {"en": f"Refund {k}"}, "text": {"en": "How a refund works"}, "live": True}, at)["id"] for k in ("one", "two")]; go("setReaders", "ama", p[0], "link", at); go("setReaders", "ama", p[0], "nobody", at)
    for who in ("", "customer", "team"): go("search", "refund", "en", who); go("near", p[0], "en", who); go("near", p[1], "en", who); go("openedArticle", p[0], who)
    t = go("open", {"customer": "c1", "name": "Jean", "way": "chat", "text": "Refund", "lang": "en", "at": at, "brand": "main"})["id"]; go("articleFor", p[0], t)
    for who, x in (("ama", " Waits for the bank "), ("zoe", "No"), ("ama", "z" * 501), ("ama", ""), ("ama", " ")): go("setShort", who, t, x, at + 1); go("find", t)
    go("forCustomer", "c1", t)
    ask = lambda who, m: go("open", {"customer": who, "name": who, "way": "chat", "text": "Win a prize", "lang": "en", "at": at + m, "brand": "main"})["id"]
    a, b, c = ask("s1", 2), ask("s2", 3), ask("s3", 4); go("mayBin", "ama", a); go("binTicket", "zoe", a, at + 5); go("binTicket", "ama", "t99", at + 5); go("binTicket", "ama", a, at + 5); go("binTicket", "ama", a, at + 5); go("forCustomer", "s1", a); go("putTicketBack", "zoe", a, at + 6); go("putTicketBack", "ama", b, at + 6); go("putTicketBack", "ama", a, at + 6); go("putTicketBack", "ama", a, at + 6)
    go("assign", at + 7); go("setOnline", "ama", True, at + 7); go("take", "ama", at + 7); go("take", "ama", at + 7); go("say", "ama", b, "Hello", at + 8, 1); go("mayBin", "ama", b); go("binTicket", "ama", b, at + 8); go("binTicket", "ama", c, at + 9); go("binTicket", "ama", a, at + 10); go("setShort", "ama", b, "Kofi asks again", at + 10); go("customerSolved", "s2", b, at + 10); go("forget", "ama", "s2", at + 10); go("find", b); go("forget", "ama", "s3", at + 11); go("clear", at + 10 + 30 * 1440); go("clear", at + 11 + 30 * 1440); go("putTicketBack", "ama", a, at + 12 + 30 * 1440)
    return {"tier": "pro", "offset": 0, "steps": out, "end": print_of(d.state())}


def more_rules():
    """One condition is enough; a silent ticket put aside; a question to another team by itself; no rating asked; articles that did not help."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    go("setOnline", "ama", True, at); t2 = go("addTeam", "ama", {"name": "Store", "hours": d.hours[0]["id"]}, at)["id"]; lab = go("setLabel", "ama", "", "Hot", at)["id"]; lab2 = go("setLabel", "ama", "", "Cold", at)["id"]
    rule = lambda when, then, value, words=(), **only: go("addRule", "ama", {"when": when, "words": list(words), "then": then, "value": value, "only": only}, at)
    rule("opened", "label", lab, ("late",), any="1", country="KE", lang="fr", way="email"); rule("opened", "label", lab2, any="1"); rule("opened", "ask_team", f"{t2}\n Is it in the store? ", ("late",)); rule("opened", "ask_team", f"{t2}\n "); rule("opened", "ask_team", "t99\nHello"); rule("solved", "ask_team", f"{t2}\nHello"); rule("opened", "ask_team", f"{t2}\n" + "x" * 501); rule("opened", "ask_team", f"{d.teams[0]['id']}\nNever itself")
    rule("quiet", "aside", "3", hours=24); rule("quiet", "aside", "2", hours=24); rule("written", "aside", "3"); rule("rated", "label", lab, any="1", stars=2, country="CM"); go("removeTeam", "ama", t2, at)
    ids = [go("open", {"customer": f"c{i}", "name": "Jean", "way": way, "text": text, "lang": lang, "country": c, "at": at + i, "brand": "main"})["id"] for i, (way, text, lang, c) in enumerate((("chat", "It is late", "en", "CM"), ("chat", "Broken", "en", "KE"), ("chat", "Broken", "fr", "CM"), ("chat", "Broken", "en", "CM"), ("chat", "Late again", "en", "")))]
    for x in ids: go("find", x)
    go("assign", at + 9)
    for x in ids[:2]: go("say", "ama", x, "Which one?", at + 10, 99); go("waitFor", "ama", x, at + 11)
    go("tick", at + 11 + 1440); go("find", ids[0]); go("write", "c0", ids[0], "This one", at + 1500); go("find", ids[0]); go("tick", at + 11 + 1440 + 3 * 1440 + 1); go("find", ids[1])
    for on in (True, True, False, True): go("noRating", "ama", ids[1], on, at + 6000)
    go("noRating", "ben", ids[1], False, at + 6000); go("write", "c1", ids[1], "Here", at + 6001); go("solve", "ama", ids[1], at + 6002); go("forCustomer", "c1", ids[1]); go("rate", "c1", ids[1], 5); go("noRating", "ama", ids[1], False, at + 6003); go("find", ids[1])
    p = [go("addArticle", "ama", {"title": {"en": f"A{i}"}, "text": {"en": "T"}, "live": True}, at)["id"] for i in range(3)]
    for x, votes in zip(p, ("nnnyn", "nnnn", "yynny")):
        for v in votes: go("helped", x, v == "y")
    go("toCheck", at + 7000); go("helped", p[1], False); go("toCheck", at + 7000); go("stillRight", "ama", p[0], at + 7001); go("toCheck", at + 7002)
    for _ in range(5): go("helped", p[0], False)
    go("toCheck", at + 7003); return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def silence():
    """A ticket solved by itself after days of silence, never while something is open; articles that stand first and in several sections."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    go("addPerson", "ama", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]}, at); solve = lambda when, **x: {"when": when, "words": [], "then": "solve", "value": "", **x}; go("addRule", "ama", solve("written"), at); go("addRule", "ama", solve("quiet"), at); go("addRule", "ama", solve("quiet", only={"hours": 48}), at)
    go("addRule", "ama", {"when": "quiet", "words": [], "then": "note", "value": "Silent", "only": {"hours": 48}}, at); go("setOnline", "ama", True, at); go("setOnline", "ben", True, at)
    for i in range(3): t = go("open", {"customer": f"c{i}", "name": "Jean", "way": "chat", "text": "Late", "lang": "en", "at": at + i, "brand": "main"})["id"]; go("assign", at + i); h = d.find(t)["helper"]; go("say", h, t, "Which one?", at + 5, 99); go("waitFor", h, t, at + 6)
    two = [t["id"] for t in d.tickets]; go("write", "c1", two[1], "This one", at + 60); f = go("setField", "ama", "", {"name": "Order", "kind": "text", "choices": [], "must": True}, at + 61)
    go("tick", at + 6 + 2880); go("find", two[0]); go("fill", d.find(two[0])["helper"], two[0], f.get("id", ""), "12", at + 2900); go("tick", at + 2901); go("tick", at + 2902); go("find", two[0]); go("find", two[2]); go("write", "c0", two[0], "Here I am", at + 3000); go("find", two[0])
    c = [go("setSection", "ama", "", {"en": f"S{i}"}, at)["id"] for i in range(12)]; p = [go("addArticle", "ama", {"title": {"en": f"A{i}"}, "text": {"en": "T"}, "live": True}, at)["id"] for i in range(7)]
    for x in p: go("setTop", "ama", x, True, at)
    go("setTop", "ama", p[0], True, at); go("setTop", "ben", p[0], False, at); go("setTop", "ama", p[0], False, at); go("setTop", "ama", p[6], True, at); go("setTop", "ama", "p99", True, at)
    go("fileArticle", "ama", p[0], c[0], at)
    for x in ([c[0], c[1], c[1], c[2]], c[1:], c, ["c99"], [c[1], c[2]]): go("setAlso", "ama", p[0], x, at)
    go("setAlso", "ben", p[0], [], at); go("removeSection", "ama", c[1], at); go("removeSection", "ama", c[2], at); return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def clinic():
    """A clinic on Max: its own roles, its company's sign-in and every stricter rule, step by step."""
    d = OwnHelp("max", {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": 0}, new_ref=lambda: "REF"); out = []; at = MON; day = 1440
    def go(op, *args): r = run(d, op, list(args)); out.append([op, list(args), r]); return r
    rules = lambda **x: {**{k: False for k in ("look_reason", "second_person", "hide_numbers", "no_assistant", "warn")}, "keep_days": 0, **x}
    go("setStrict", "ama", rules(second_person=True), at); lea = {"id": "lea", "name": "Lea", "role": "lead", "teams": ["t1"], "langs": ["en"]}; go("addPerson", "ama", lea, at)                    # nobody else yet: refused
    go("setStrict", "ama", rules(second_person=True, look_reason=True, hide_numbers=True, no_assistant=True, keep_days=30), at); o = go("setOwnRole", "ama", "", {"name": "Reads figures", "rights": ["reports", "people"]}, at)["id"]
    go("setSignIn", "ama", {"domain": "Clinic.example", "only": True, "team": "t1"}, at); go("fromCompany", {"change": "add", "user": "zoe", "name": "Zoe", "langs": ["fr"]}, at); go("signInAnswer", True, at)
    for who in ("zoe", "max"): go("fromCompany", {"change": "add", "user": who, "name": who.title(), "langs": ["en"]}, at); go("letIn", who, False); go("letIn", who, True)
    go("letIn", "ama", False); go("setOnline", "ama", False, at); go("setOnline", "zoe", True, at); t = go("open", {"customer": "jean", "name": "Jean", "way": "chat", "text": "My number is 0788 123 456 since 2027-01-04", "lang": "en", "at": at, "brand": "main", "origin": "o1"})["id"]
    go("assistantSolved", "jean", t, "See the article", at); go("assign", at); go("attach", "jean", t, {"id": "f1", "name": "photo.jpg", "size": 10}, at); go("needsWhy", "zoe", t, at); go("needsWhy", "lea", t, at); go("look", "lea", t, " ", at); go("look", "lea", t, "She called", at); go("needsWhy", "lea", t, at + day); go("needsWhy", "lea", t, at + day + 1)
    go("fromCompany", {"change": "suspend", "user": "zoe"}, at + 5); go("letIn", "zoe", True); go("setOnline", "zoe", True, at + 5); go("setOnline", "max", True, at + 5); go("assign", at + 5); go("say", "max", t, "Account 1234-5678-9012", at + 6, 9, "s1"); go("solve", "max", t, at + 7)
    go("setRole", "ama", "max", o, at + 8); go("setOnline", "max", True, at + 8); go("report", "max", at - 1, at + 9); go("forCustomer", "jean", t); go("removeOwnRole", "ama", o, at + 8); go("setOwnRole", "ama", o, {"name": "Reads", "rights": ["answer"]}, at + 8)
    go("takeData", "ama", at + 9); w = go("askData", "ama", at + 9)["id"]; go("agree", "ama", w, True, at + 9); go("agree", "max", w, True, at + 9); go("agree", "lea", w, True, at + 10); go("agree", "lea", w, True, at + 10); go("takeData", "ama", at + 11); go("takeData", "ama", at + 11)
    w = go("setStrict", "ama", rules(second_person=True, keep_days=30), at + 12)["id"]; go("agree", "lea", w, False, at + 13); w = go("setStrict", "ama", rules(keep_days=90), at + 14)["id"]; go("fromCompany", {"change": "remove", "user": "lea"}, at + 15)
    go("agree", "ama", w, True, at + 16); go("clear", at + 30 * day); go("clear", at + 30 * day + 8); go("clear", at + 31 * day); go("agree", "ama", w, True, at + 14 + 3 * day); go("rate", "jean", t, 5, "x"); go("fromCompany", {"change": "remove", "user": "ama"}, at + 5 * day); go("removeSignIn", "ama", at + 5 * day); go("letIn", "zoe", False)
    return {"tier": "max", "offset": 0, "steps": out, "end": print_of(d.state())}


def first_offset(seed):
    """The first choice of the walk."""
    return random.Random(seed).choice([0, 60, 330, -300])


def run(d, op, args):
    if op == "open": x = dict(args[0]); r = d.open(x.pop("customer"), x.pop("name"), x.pop("way"), x.pop("text"), x.pop("lang"), x.pop("at"), **x)
    elif op == "tryStep": r = d.try_step(args[0], NAMES.get(args[1], args[1]), *copy.deepcopy(args[2:]))
    else: r = getattr(d, NAMES.get(op, op))(*args)
    return [a["id"] for a in r] if op == "search" else print_of(r) if op == "takeData" and r else copy.deepcopy(r)


def print_of(state):
    """The whole desk in one line, the same in both languages: keys in order and no spaces."""
    return hashlib.sha256(json.dumps(state, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def text():
    desks = [walk(seed, tier, 400) for tier in ("free", "plus", "pro", "max") for seed in range(1, 6)] + [busy(), touches(), by_itself(), shelves(), figures(), silence(), more_rules(), found(), clinic(), shop(), falling(), ring(), chosen(), guided(), by_hand(), for_the_whole_desk(), library(), hotel()]
    return json.dumps({"about": "GENERATED by tools/own_help_vectors.py from core/own_help.py. Do not edit by hand.", "desks": desks}, ensure_ascii=False, separators=(",", ":")) + "\n"


if __name__ == "__main__":
    t = text()
    if "--check" in sys.argv:
        sys.exit(0 if os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == t else print("contract/vectors/own-help.v1.json is stale: run python3 tools/own_help_vectors.py") or 1)
    open(OUT, "w", encoding="utf-8").write(t); d = json.loads(t)["desks"]; ok = sum(isinstance(r, dict) and r.get("ok") is True for x in d for _, _, r in x["steps"]); bad = sum(isinstance(r, dict) and r.get("ok") is False for x in d for _, _, r in x["steps"]); print(len(d), "desks,", ok, "done,", bad, "refused,", len(t) // 1024, "KB")
