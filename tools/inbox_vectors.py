"""Stories of a busy contact centre, run on core/inbox.py and kept with every answer (contract/vectors/inbox.v1.json). ts/test/inbox_same.test.ts runs
the same steps on ts/src/inboxlive.ts, so the cloud and the device never disagree. Run after a change to catalog/service.v1.json or either engine."""
import json, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import chat_desk as D
from core import reword as W
from core.inbox import CC, CHANNELS, Inbox, METRICS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "contract", "vectors", "inbox.v1.json")
WEEK = {"id": "office", "offset": 120, "days": [1, 2, 3, 4, 5], "open": 480, "close": 1020, "holidays": ["2026-12-25"]}
WORDS = ["Where is my order?", "Thank you", "My card is 4111 1111 1111 1111", "My PIN is 4821", "Hello", "It is broken"]

MARKS = ["*Ready* today", "It is *ready now*, come by", "2*3*4", "* not bold *", "*a* and *b*", "**x**", "(*yes*)", "*one\ntwo*", "شكرا *جاهز* الآن", "*", "a*b", "*x"]
PEOPLE = [["ama", "Ama"], ["amad", "Ama Doe"], ["yaa", "Yaa É"], ["shin", "신"]]
NAMED = ["@Ama hi", "@ama doe, look", "@Ama Does", "x@Ama", "@Amara", "@Yaa é and @ama and @Ama", "(@Ama)", "@신 봐요", "@신이", "@", ""]

def picture(b, now):
    """Everything both engines must agree on after a step."""
    return {"convs": [[c["id"], c["state"], c["assignee"], (c["offered"] or {}).get("to"), c["waiting_since"], c["priority"], len(c["history"])] for c in b.convs.values()],
            "waiting": [c["id"] for c in b.waiting(now)], "nobody": b.nobody(now), "work": [[a["id"], a["status"], a.get("on"), bool(a.get("ending")), bool(a.get("wait_on")), a.get("told")] for a in b.agents.values()], "board": b.board(now), "report": b.report(now),
            "words": [[m["id"], m["text"], m["answered_by"], m.get("edited"), m.get("removed"), m["conv"], m.get("hidden"), m.get("reply_to"), len(m.get("files") or [])] for m in b.by_msg.values()][-40:],
            "own": [[c["id"], c["own"], c["calendar"]] for c in b.convs.values()], "ways": [[c, b.ways(c)] for c in list(b.convs)[-6:]], "sent_by": [[m["id"], m["channel"]] for m in list(b.by_msg.values())[-10:]], "named": [[x["to"], x["conv"], x["msg"], x["by"], x["at"]] for x in b.named], "saved": [[x["id"], x["title"], x["owner"]] for x in b.saved],
            "sla": [[c, m, t["elapsed"], t["state"], t["due"]] for c in b.convs for m in METRICS for t in b.sla_all(c, m, now)]}


def story(seed, steps):
    r = random.Random(seed); b = Inbox(); b.calendars = [b.calendars[0], WEEK]; now = 29_600_000 + r.randrange(10_000); out = []
    def do(name, *a): out.append([name, list(a), getattr(b, name)(*a)])
    people = ["ama", "ben", "eva", "ola", "zed"]
    do("add_agent", "lea", "Lea", "lead", ["help", "sales"], ["refunds"], [], None)
    for i, p in enumerate(people): do("add_agent", p, p.title(), "observer" if p == "zed" else "agent", [["help"], ["sales"], ["help", "sales"]][i % 3], ["refunds"] if i % 2 else [], [["en"], ["fr", "en"], []][i % 3], {"chat": 1 + i % 3})
    do("add_queue", "lea", "money", "Money", ["help"], ["email", "chat"], [], ["refund"], [], ["sales"], ["refunds"], [], "round_robin")
    do("add_queue", "lea", "french", "French", ["sales"], [], ["fr"], [], [], [], [], ["refunds"], "spare_capacity")
    do("add_custom", "lea", "Lunch"); do("add_saved", "Thanks", "Thank you, {name}.", None, "solved", ["thanked"], {"fr": "Merci, {name}."})
    for p in ["lea", *people]: do("set_status", p, "online", now, None)
    for _ in range(steps):
        now += r.choice([0, 0, 1, 1, 2, 5, 30, 400 if r.random() < .1 else 3]); cs = list(b.convs) or [None]; c = r.choice(cs[-8:]); p = r.choice(["lea", *people]); k = r.random()
        ms = b.of(c); seen = r.choice([None, r.choice(ms)["id"]]) if ms else None
        if c is None or k < .14: do("open", r.choice(CHANNELS), f"cust{r.randrange(5)}", "org", r.choice(["en", "fr", "sw"]), "Subject", now, r.choice(CC["priorities"]), r.choice([[], ["refund"]]), r.choice([None, "help"]), r.choice(["always", "office"]))
        elif k < .34: do("from_customer", c, r.choice(WORDS), now, None, r.choice([None, f"r{r.randrange(40)}"]), *([[{"id": "g1", "kind": "photo", "name": "door.jpg", "size": 99}] * r.choice([1, 11])] if r.random() < .1 else []))
        elif k < .5: do("write", c, p, r.choice(["public", "public", "note"]), r.choice(WORDS + ["Dear {name}"]), now, r.random() < .5, seen)
        elif k < .54: do("use_saved", c, b.saved[0]["id"] if b.saved else "sr-0", p, r.choice([{"name": "Kofi"}, {}]), now, True, seen)
        elif k < .68: do("tick", now)
        elif k < .76:
            o = next((x for x in b.convs.values() if x["offered"]), None)
            if o: do(r.choice(["accept", "accept", "decline"]), o["id"], o["offered"]["to"], now)
        elif k < .82: do("set_state", c, r.choice(CC["conversation_states"]), p, now)
        elif k < .86: do("transfer", c, r.choice(["help", "sales", "none"]), p, r.choice(["Please help", " "]), now)
        elif k < .87: do("to_lead", c, p, r.choice(["Please take it", "Please take it", " "]), now)
        elif k < .9: do("set_status", p, *r.choice([("away", now, "Lunch"), ("away", now, None), ("online", now, None), ("offline", now, None), ("online", now, "Lunch")]))
        elif k < .94: do("assist", c, "The shop opens at 8.", now, r.random() < .7)
        elif k < .96: do("to_people", c, now, r.random() < .5)
        elif k < .98: do("assign", c, r.choice([None, p]), now)
        elif k < .985: do("remind", r.choice([x["id"] for x in b.convs.values() if x["state"] == "pending"] or [c]), "Do you still need help?", now)
        elif k < .99: do("leave", p, "lea", now)
        else: do("tag", c, ["refund", "refund"])
        if seed % 2 and r.random() < .22:                       # the everyday steps (core/chat_desk.py)
            m = r.choice(b.of(c)[-3:])["id"] if c and b.of(c) else None; own = b.by_msg[m]["author"] if m and r.random() < .8 else p; j = r.random()
            if j < .25: do("give_to", c, r.choice(["lea", *people]), p, now)
            elif j < .4: do("set_priority", c, r.choice([*CC["priorities"], "none"]), p, now)
            elif j < .5: do("add_label", c, r.choice(["Late  parcel", "late parcel", "", "x" * 31]), p)
            elif j < .55: do("drop_label", c, "Late parcel", p)
            elif m and j < .78: do("correct", c, m, own, r.choice(["It leaves today.", "Card 4111 1111 1111 1111", " ", "Dear {name}"]), now)
            elif m: do("take_back", c, m, own, now)
        if seed % 2 and r.random() < .12 and len(b.convs) > 1:   # files, an answer to one message, joining, hiding, lists of one's own
            j = r.random(); m = r.choice(b.of(c))["id"] if c and b.of(c) else None; o = r.choice([x["id"] for x in b.convs.values() if x["customer"] == b.convs[c]["customer"]] + [r.choice(list(b.convs))]) if c else None
            if j < .35: do("write", c, p, "public", r.choice(["", "Here it is"]), now, True, None, {"files": [{"id": "f1", "kind": "photo", "name": "loaf.jpg", "size": 2048}] * r.choice([1, 2, 11]), "reply_to": r.choice([None, m, "m-0"])})
            elif j < .6 and c: do("join", c, o, p, now)
            elif j < .75 and m: do("hide_part", c, m, r.choice(["order", "Hello", " ", "nothing"]), r.choice(["card", "health", "none"]), r.choice(["lea", "lea", p]), now)
            elif j < .92: do("add_list", p, r.choice(["Late", "late", "Parcels", "", "x" * 31]), r.choice([{"words": "parcel"}, {"channel": "chat", "state": "open"}, {}]))
            elif b.lists: do("drop_list", r.choice([p, b.lists[0]["owner"]]), b.lists[0]["id"])
        if seed % 2 and b.waiting(now) and r.random() < .2: do("place", r.choice([x["id"] for x in b.waiting(now)] + [c]), now)   # the place in line, as a visitor reads it
        if seed % 2 and r.random() < .16:                        # working hours, several at once, proposed labels, the big screen
            j = r.random(); by = r.choice(["lea", "lea", p]); h = {"days": [1, 2, 3, 4, 5, 6, 7], "open": 480, "close": 1080, "offset": 60}
            if j < .2: do("work_hours", by, r.choice([*people, "nobody"]), r.choice([h, {**h, "open": 1100}, None]))
            elif j < .35: do("work_shifts", r.choice(people), r.choice([None, [[now + 5, now + 60], [now - 9, now + 2]], [[now, now]], [[now + 100, now + 200]]]))
            elif j < .5: do("here", p, r.random() < .7, now)
            elif j < .65: do("status_many", by, r.sample([*people, "nobody"], 3), r.choice(["away", "online", "gone"]), now, r.choice([None, "Lunch"]))
            elif j < .7: do("told_read", p)
            elif j < .85: do("set_label_words", by, r.choice(["Refund", "Late parcel", ""]), r.choice([["refund"], ["order", "my  parcel"], [], ["x" * 41]]))
            elif c and j < .92: do("not_label", c, r.choice(["Refund", "Late parcel"]), p)
            if c: do("proposed", c)
            do("big", now)
        if seed % 2 and r.random() < .1:                         # a colleague named in a note, saved replies of one's own
            j = r.random(); x = r.choice(b.saved)["id"] if b.saved else "sr-0"
            if j < .4 and c: do("write", c, p, "note", r.choice(["@Ama please look", "Ask @eva, @Ben and @Lea", "@Benno or me@ola.com", "@" + p.title()]), now, True, None)
            elif j < .6: do("add_saved", "Mine", "It leaves today.", p, None, [], {})
            elif j < .85: do("set_saved", r.choice(["lea", p]), x, r.choice(["Thanks", " "]), "Thank you.", r.choice([None, {"sw": "Asante."}]))
            else: do("drop_saved", r.choice(["lea", p]), x)
        if seed % 2 and r.random() < .14:                        # own states, own opening days, the way an answer goes out, writing first
            j = r.random(); cu = r.choice([*{x["customer"] for x in b.convs.values()}, "cust-new"]); by = r.choice(["lea", "lea", p])
            if j < .15: do("add_state", by, r.choice(["At the workshop", "at  the workshop", "Paid", "", "x" * 31]), r.choice(["open", "pending", "on_hold", "solved", "closed"]))
            elif j < .35 and c: do("use_state", c, r.choice(b.states)["id"] if b.states else "st-0", p, now)
            elif j < .42 and b.states: do("drop_state", by, r.choice(b.states)["id"])
            elif j < .55: do("set_hours", by, r.choice([{**WEEK, "days": [1, 2, 3, 4, 5, 6], "holidays": ["2026-12-26", "2026-12-26"]}, {**WEEK, "offset": 60, "changes": [{"from": now + 400, "offset": 120}, {"from": now + 9000, "offset": 60}]}, {**WEEK, "days": []}, {**WEEK, "open": 1020}, {**WEEK, "holidays": ["2026-02-30"]}]))
            elif j < .8 and c: do("write", c, p, "public", r.choice(["*It* is ready", "Hello"]), now, True, None, {"way": r.choice(CHANNELS), "files": r.choice([[], [], [{"id": "f1", "kind": "file", "name": "a.pdf", "size": 9}]])})
            else: do("start", p, r.choice(["chat", "email", "text", "phone"]), cu, "org", "en", r.choice(["Your order is ready", "Your order is ready", " ", "Dear {name}"]), now)
        if _ % 10 == 9: out.append(["picture", [now], picture(b, now)])
    if seed % 2:                                                    # writing first, told step by step
        i = b.open("chat", "cust-late", "org", "en", "", now)["id"]; out.append(["open", ["chat", "cust-late", "org", "en", "", now], {"ok": True, "id": i}])
        do("from_customer", i, "Is it ready?", now, None, None); do("from_customer", i, "Here by email too", now, "email", None); do("start", "lea", "chat", "cust-late", "org", "en", "Yes", now + 1)
        do("write", i, "lea", "public", "*Yes*, come by", now + 1, True, None, {"way": "email"}); do("write", i, "lea", "public", "Yes", now + 1, True, None, {"way": "text"}); do("set_state", i, "solved", "lea", now + 2)
        do("start", "zed", "chat", "cust-late", "org", "en", "News", now + 3); do("start", "lea", "text", "cust-late", "org", "en", "News", now + 3); do("start", "lea", "email", "cust-late", "org", "en", "Your *bread* is ready", now + 3); do("start", "lea", "email", "cust-late", "org", "en", "Again", now + 4)
        do("add_state", "lea", "On the road", "on_hold"); do("use_state", i, b.states[-1]["id"], "lea", now + 5); do("drop_state", "lea", b.states[-1]["id"])
    if seed % 2:                                                    # the place in line: the last chats waited some minutes, three more wait now
        for x in people: do("set_status", x, "offline", now, None)
        for n, w in enumerate([8, 12, 9, 20, 11, 7]):
            i = b.open("chat", f"line{n}", "org", "en", "", now)["id"]; out.append(["open", ["chat", f"line{n}", "org", "en", "", now], {"ok": True, "id": i}]); do("from_customer", i, "Hello", now, None, None); do("write", i, "lea", "public", "Hello", now + w, True, None); do("set_state", i, "solved", "lea", now + w)
        do("set_status", "lea", "offline", now + 20, None); now += 20; ids = []
        for n in range(3): i = b.open("chat", f"next{n}", "org", "en", "", now + n)["id"]; out.append(["open", ["chat", f"next{n}", "org", "en", "", now + n], {"ok": True, "id": i}]); do("from_customer", i, "Hello", now + n, None, None); ids.append(i)
        for m in (3, 5, 9, 40): [do("place", i, now + m) for i in ids]
        do("set_priority", ids[2], "urgent", "lea", now + 40); [do("place", i, now + 41) for i in ids]
    if seed % 2:                                                    # the end of the hours comes softly: what is begun is finished first
        now += 60; do("work_shifts", "ama", [[now - 5, now + 10], [now + 90, now + 200]]); do("set_status", "ama", "online", now, None); do("here", "ama", True, now); do("tick", now); i = b.open("chat", "soft", "org", "en", "", now)["id"]; out.append(["open", ["chat", "soft", "org", "en", "", now], {"ok": True, "id": i}])
        do("from_customer", i, "Hello", now, None, None); do("give_to", i, "ama", "lea", now)
        for m in (9, 10, 25): do("tick", now + m); out.append(["picture", [now + m], picture(b, now + m)])
        do("set_state", i, "solved", "ama", now + 26); do("tick", now + 27); do("tick", now + 90); now += 91
    out.append(["picture", [now], picture(b, now)]); return out


REWORDS = [["It takes 3 working days to come from Accra to you.", "It takes 3 days to come from Accra to you.", "shorter", "en", []]] + [["Hello Kofi, your order A-1042 costs $12.50 and leaves on 3 January.", x, how, "en", ["Kofi"]] for how, x in (
    ("shorter", "Kofi, order A-1042 ($12.50) leaves on 3 January."), ("shorter", "Kofi, order A-1042 (12.50) leaves on 3 January."), ("shorter", "Kofi, order A-1024 ($12.50) leaves on 3 January."), ("shorter", "Order A-1042 ($12.50) leaves on 3 January."),
    ("shorter", "Kofi, order A-1042 ($12.50) leaves on 3 March."), ("shorter", "Kofi, order A-1042 costs $12.50 and leaves 3 January, Accra."), ("friendlier", "Hello Kofi! Thank you for waiting. Your order A-1042 costs $12.50, and I'm glad to say it leaves on 3 January."),
    ("friendlier", "Hello Kofi, " + "thank you so much " * 12 + "A-1042 $12.50 3 January"), ("shorter", ""), ("shorter", "Hello Kofi, your order A-1042 costs $12.50 and leaves on 3 January."))] + [
    ["Please write to help@shop.example or see www.shop.example/open today, {name}.", "Write to help@shop.example or see www.shop.example/open, {name}.", "shorter", "en", []], ["Please write to help@shop.example or see www.shop.example/open today, {name}.", "Write to help@shop.example or see www.shop.example, {name}.", "shorter", "en", []],
    ["Please write to help@shop.example or see www.shop.example/open today, {name}.", "Write to help@shop.example or see www.shop.example/open.", "shorter", "en", []], ["Ihre Lieferung kommt leider erst in 2 Tagen an, wir bitten um Geduld.", "Ihre Lieferung kommt erst in 2 Tagen.", "shorter", "de", []],
    ["Ihre Lieferung kommt leider erst in 2 Tagen an, wir bitten um Geduld.", "Ihre Lieferung kommt erst in 2 Wochen.", "shorter", "de", []], ["سيصل طلبك خلال ٣ أيام من الآن إن شاء الله", "يصل طلبك خلال ٣ أيام", "shorter", "ar", []], ["سيصل طلبك خلال ٣ أيام من الآن إن شاء الله", "يصل طلبك خلال ٤ أيام", "shorter", "ar", []],
    ["您的订单将在3天后送到您的家门口，请您耐心等待。", "您的订单3天后送到。", "shorter", "zh-Hans", []], ["Ваш заказ придёт через 2 дня.", "Здравствуйте! Рады сообщить Вам: ваш заказ придёт через 2 дня.", "friendlier", "ru", []], ["The Lagos shop opens at 9:00 every day of the week.", "The shop opens at 9:00 every day.", "shorter", "en", []],
    ["You pay 20 % less this week, ask Ama or Ben.", "Pay 20 % less this week, ask Ama.", "shorter", "en", []], ["LynkMap shows the way from here to the shop door.", "It shows the way to the shop door.", "shorter", "en", []]]


if __name__ == "__main__":
    data = {"rewords": [[x, W.kept(*x)] for x in REWORDS], "$note": "Written by tools/inbox_vectors.py from core/inbox.py. Never edit by hand.", "calendar": WEEK, "plain": [[x, D.plain(x)] for x in MARKS], "names": [[x, D.named(x, PEOPLE)] for x in NAMED], "people": PEOPLE, "stories": [[s if s[0] != "add_agent" else [s[0], s[1], {"ok": True}] for s in story(i, 150)] for i in range(6)]}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/inbox.v1.json is out of date: run python3 tools/inbox_vectors.py")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT, len(text) // 1024, "KB")
