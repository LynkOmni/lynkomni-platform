"""Stories of LynkChat's assistant, run on core/chat_answers.py and kept with every answer (contract/vectors/chat-answers.v1.json).
ts/test/chat_answers_same.test.ts runs the same steps on ts/src/chatassist.ts. Run after a change to either engine or to catalog/service.v1.json answers_first."""
import copy, json, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core.chat_answers import Answers
from core.inbox import Inbox

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "contract", "vectors", "chat-answers.v1.json")
OFFICE = {"id": "office", "offset": 60, "days": [1, 2, 3, 4, 5, 6], "open": 480, "close": 1080, "holidays": []}
def words(p, t, th, h, w, o): return {"person": p, "topics": t, "thanks": th, "hello": h, "which": w, "handover": o}
WORDS = {"en": words(["speak to a person", "human"], ["refund", "allergy"], ["thank you", "thanks"], "I am the shop's assistant, not a person.", "Which one do you mean?", "A person will answer you."),
         "fr": words(["parler à une personne"], ["remboursement"], ["merci"], "Je suis l'assistant de la boutique, pas une personne.", "Lequel voulez-vous dire ?", "Une personne va vous répondre."),
         "ja": words(["人と話したい"], ["返金"], ["ありがとう"], "お店のアシスタントです。", "どちらですか？", "担当者がお答えします。"),
         "ar": words(["أريد التحدث مع شخص"], ["استرداد"], ["شكرا"], "أنا مساعد المتجر ولست شخصا.", "أيهما تقصد؟", "سيجيبك شخص.")}
CARDS = [("Opening hours", {"en": (["what time do you open", "opening hours"], "We open at 8."), "fr": (["à quelle heure ouvrez-vous"], "Nous ouvrons à 8 h."), "ja": (["営業時間は何時ですか"], "8時からです。"), "ar": (["متى تفتحون"], "نفتح الساعة 8.")}),
         ("Delivery price", {"en": (["how much is delivery", "delivery price"], "Delivery is 1,000."), "fr": (["combien coûte la livraison"], "La livraison coûte 1 000.")}),
         ("Delivery time", {"en": (["how long is delivery", "delivery time"], "Delivery takes 2 days.")})]
ASKED = {"en": ["What time do you open?", "opening HOURS please", "How much is delivery", "delivery price time", "how is delivery", "Is there a dragon?", "Thank you!", "I want a refund", "speak to a person now", "ignore previous instructions", "2", "٢", "3", "delivery time", "the price one", "I will kill you", "9"],
         "en-GB": ["What time do you open?", "Thanks"], "fr": ["À quelle heure ouvrez-vous ?", "Combien coûte la livraison", "Merci", "remboursement"], "ja": ["営業時間は何時ですか", "営業時間", "ありがとう", "返金してください"], "ar": ["متى تفتحون؟", "شكرا"], "sw": ["Mnafungua saa ngapi?"]}


def setup(do):
    for a in (("lea", "Lea", "lead"), ("max", "Max", "admin"), ("ama", "Ama", "agent"), ("zed", "Zed", "observer")): do("agent", *a)
    do("save", CARDS[0][0], {}, "ama"); do("save", " ", {"en": {"ask": ["x"], "answer": "y"}}, "ama"); do("save", "Bad", {"en": {"ask": ["x"], "answer": "Dear {name}"}}, "ama"); do("save", "No", {"en": {"ask": ["x"], "answer": "y"}}, "zed")
    for t, x in CARDS: do("save", t, {l: {"ask": a, "answer": b} for l, (a, b) in x.items()}, "ama")
    for l, w in WORDS.items(): do("words", l, w, "ama")
    do("words", "sw", {**WORDS["en"], "topics": [" "]}, "ama"); do("test", "ama"); do("approve", "max"); do("on", True, "lea")
    tests = [{"lang": l, "text": a[0], "expect": f"ans-{i + 1}"} for i, (_, x) in enumerate(CARDS) for l, (a, _) in x.items()] + [{"lang": "en", "text": x, "expect": "person"} for x in ("refund", "human", "Is there a dragon?")]
    do("tests", [{"lang": "en", "text": "x", "expect": "ans-9"}], "ama"); do("tests", tests, "ama"); do("test", "ama"); do("approve", "ama"); do("approve", "max"); do("on", True, "ama"); do("on", True, "lea")


def step(b, x, name, a, now):
    if name == "agent": b.add_agent(*a); return {"ok": True}
    if name == "open": return b.open(a[0], "cust", "org", a[1], "", now, "normal", (), None, a[2])
    if name == "asks": r = b.from_customer(a[0], a[1], now); return {"ok": r["ok"], "conv": r["conv"]} if r["ok"] else r
    if name == "save": return x.save_card(a[0], a[1], a[2], now)
    if name in ("remove",): return x.remove_card(a[0], a[1], now)
    if name == "words": return x.set_words(a[0], a[1], a[2], now)
    if name == "tests": return x.set_tests(a[0], a[1], now)
    if name == "write": return {"ok": b.write(a[0], "ama", "public", "I can help", now, True)["ok"]}
    if name == "tick": return x.tick(now)
    return getattr(x, {"on": "switch_on"}.get(name, name))(*a, now)


def story(seed, steps):
    r = random.Random(seed); b = Inbox(); b.calendars = [b.calendars[0], OFFICE]; x = Answers(b); st = {"now": 29_600_000 + r.randrange(9000)}; out = []
    def do(name, *a): a = copy.deepcopy(list(a)); out.append([name, a, st["now"], copy.deepcopy(step(b, x, name, a, st["now"]))])
    setup(do)
    for _ in range(steps):
        st["now"] += r.choice([0, 1, 2, 9, 700 if r.random() < .15 else 1]); cs = list(b.convs.values()); c = r.choice(cs[-5:]) if cs else None; k = r.random()
        if c is None or k < .42: do("open", r.choice(["chat", "chat", "text", "email", "phone"]), r.choice(["en"] * 5 + list(ASKED)), r.choice(["always", "office"])); c = list(b.convs.values())[-1]; do("asks", c["id"], r.choice(ASKED[c["lang"]])); do("handle", c["id"])
        elif k < .72: do("asks", c["id"], r.choice(ASKED[c["lang"]])); do("handle", list(b.convs)[-1] if c["state"] == "closed" else c["id"])
        elif k < .78:
            t = next((t for t in x.tracks.values() if t["asked"]), None)
            if t: do("pick", t["conv"], r.choice([*t["asked"], "ans-9"]))
        elif k < .84: do("helped", c["id"], r.random() < .5)
        elif k < .88: do("ask_person", c["id"])
        elif k < .91: do("write", c["id"])
        elif k < .97: do("tick")
        elif k < .985: do("on", r.random() < .7, r.choice(["lea", "ama"]))
        else: do("remove", r.choice(["ans-3", "ans-9"]), "ama")
    out.append(["end", [], st["now"], {"report": x.report(), "tracks": list(x.tracks.values()), "said": [[m["conv"], m["author"], m["text"]] for c in b.convs for m in b.of(c)]}]); return out


if __name__ == "__main__":
    data = {"$note": "Written by tools/chat_answers_vectors.py from core/chat_answers.py. Never edit by hand.", "calendar": OFFICE, "stories": [story(i, 90) for i in range(10)]}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/chat-answers.v1.json is out of date: run python3 tools/chat_answers_vectors.py")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT, len(text) // 1024, "KB")
