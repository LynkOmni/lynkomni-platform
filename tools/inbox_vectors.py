"""Stories of a busy contact centre, run on core/inbox.py and kept with every answer (contract/vectors/inbox.v1.json). ts/test/inbox_same.test.ts runs
the same steps on ts/src/inboxlive.ts, so the cloud and the device never disagree. Run after a change to catalog/service.v1.json or either engine."""
import json, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import chat_desk as D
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
            "waiting": [c["id"] for c in b.waiting(now)], "nobody": b.nobody(now), "board": b.board(now), "report": b.report(now),
            "words": [[m["id"], m["text"], m["answered_by"], m.get("edited"), m.get("removed"), m["conv"], m.get("hidden"), m.get("reply_to"), len(m.get("files") or [])] for m in b.by_msg.values()][-40:],
            "named": [[x["to"], x["conv"], x["msg"], x["by"], x["at"]] for x in b.named], "saved": [[x["id"], x["title"], x["owner"]] for x in b.saved],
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
        elif k < .34: do("from_customer", c, r.choice(WORDS), now, None, r.choice([None, f"r{r.randrange(40)}"]))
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
        if seed % 2 and r.random() < .1:                         # a colleague named in a note, saved replies of one's own
            j = r.random(); x = r.choice(b.saved)["id"] if b.saved else "sr-0"
            if j < .4 and c: do("write", c, p, "note", r.choice(["@Ama please look", "Ask @eva, @Ben and @Lea", "@Benno or me@ola.com", "@" + p.title()]), now, True, None)
            elif j < .6: do("add_saved", "Mine", "It leaves today.", p, None, [], {})
            elif j < .85: do("set_saved", r.choice(["lea", p]), x, r.choice(["Thanks", " "]), "Thank you.", r.choice([None, {"sw": "Asante."}]))
            else: do("drop_saved", r.choice(["lea", p]), x)
        if _ % 10 == 9: out.append(["picture", [now], picture(b, now)])
    out.append(["picture", [now], picture(b, now)]); return out


if __name__ == "__main__":
    data = {"$note": "Written by tools/inbox_vectors.py from core/inbox.py. Never edit by hand.", "calendar": WEEK, "plain": [[x, D.plain(x)] for x in MARKS], "names": [[x, D.named(x, PEOPLE)] for x in NAMED], "people": PEOPLE, "stories": [[s if s[0] != "add_agent" else [s[0], s[1], {"ok": True}] for s in story(i, 150)] for i in range(6)]}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/inbox.v1.json is out of date: run python3 tools/inbox_vectors.py")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT, len(text) // 1024, "KB")
