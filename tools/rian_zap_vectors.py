#!/usr/bin/env python3
"""Writes ts/src/rianzap.generated.ts from catalog/rian-zap.v1.json and the shared cases contract/vectors/rian-zap.v1.json from core/rian_zap.py.
  python3 tools/rian_zap_vectors.py [--check]"""
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_zap as Z  # noqa: E402
from tools.assist import knowledge_pack as K  # noqa: E402

TEXTS = ["LynkStat多少钱？", "3個ください", "ราคาLynkPOSเท่าไร", "กี่", "é́a 5kg", "How much is LynkPOS?", "  ", "ΟΔΟΣ Straße İzmir", "ร้านเปิดกี่โมง", "今日は何時に開きますか", "店", "किताब कितने की है?", "كم سعر LynkPOS؟", "don't stop 12.5 kg", "e\u0301te\u0301", "LYNK LynkOmni 😀 ok"]
LANGS = ("en", "ar", "th", "sw", "ta", "zh-Hans", "fr", "tr", "am", "ko")
ASKED = {"ko": ["내일 날씨 알려줘", "내 돈은 누가 가지고 있나요"], "am": ["ገንዘቤን የት ታስቀምጣላችሁ", "ዓሣ እንዴት ይጠበሳል"], "zh-Hans": ["明天天气怎么样", "我的钱放在哪里"], "en": ["how much does LynkPOS cost", "LynkPOS price", "does lynkomni keep my money", "what is the weather in Paris tomorrow", "how much is LynkFoo", "", "?!", "who gets my legal name"],
         "fr": ["combien coûte LynkPOS", "où est mon argent", "quel temps fait-il à Paris"], "sw": ["LynkPOS ni bei gani", "hali ya hewa ikoje kesho"]}


def pack(lang):
    """The signed pack's answers, and the questions whose answers need signing in, ready for Zap."""
    e = [{"id": x["id"], "qs": [x["q"]] + x.get("also", []), "a": x["a"], "source": x["source"]} for x in K.build("vectors", lang)["entries"]]
    reg = K._words_json("catalog", "help.v1.json")
    w = K._words(reg["articles_from"][len("web/"):], lang)
    return e + [{"id": f"help-{a['id']}", "qs": [w[f"hp_a_{a['id']}_t"]] + K.also(w, f"hp_a_{a['id']}_"), "a": None, "source": "catalog/help.v1.json"} for a in reg["articles"] if a["audience"] != "everyone"]


def files():
    packs, matches = {}, []
    for lang in LANGS:
        e = pack(lang)
        packs[lang] = [x for x in e if x["id"].split("-")[0] in ("help", "state") or x["id"].endswith(("pos", "-crm", "stat"))]
        ix = Z.index(packs[lang], True)
        matches += [[lang, q, Z.match(ix, q)] for q in ASKED.get(lang, []) + [x["qs"][0] for x in packs[lang]]]
    en, empty = Z.index(packs["en"], True), Z.index([])
    shop = Z.index([{"id": "biz-hours", "qs": ["When are you open?", "What are your opening hours?"], "a": "08:00 to 18:00", "source": "the shop's page"}, {"id": "biz-rice", "qs": ["How much is rice?"], "a": "1,200 RWF a kg", "source": "the shop's prices"}])
    book = []
    steps = [Z.own_propose(book, "ama", "Do you deliver on Sunday?", " No, Monday to Saturday. ", "2026-12-25"), Z.own_propose(book, "ama", " ", "x", "2026-12-25"), Z.own_propose(book, "ama", "q" * 201, "x", "2026-12-25"),
             Z.own_decide(book, "ama", "cashier", "own-1", True), Z.own_decide(book, "eve", "owner", "own-1", True), Z.own_decide(book, "eve", "owner", "own-1", True), Z.own_decide(book, "eve", "owner", "own-9", True),
             Z.own_propose(book, "joe", "do you DELIVER on sunday", "Yes, until noon.", "2026-12-26", "own-1"), Z.own_decide(book, "eve", "manager", "own-2", True), Z.own_propose(book, "joe", "Is parking free?", "Yes", "2026-12-26"), Z.own_decide(book, "eve", "owner", "own-3", False)]
    own = Z.index(Z.own_entries(book))
    now = {"ai": True, "online": True, "tasks": True}
    asks = [[q, n, Z.ask(q, own, shop, en, n)] for q in ("do you deliver on sunday?", "how much is rice", "what are your opening hours", "How much is LynkPOS?", "Who gets my legal name?", "LynkPOS price", "tell me a joke about elephants", "tell me a story", "LynkPOS cost price", "how much is beans", "do you deliver on Monday?", "when are you closed?", "are you open now", "how much is the rice?", "do you deliver on sundays") for n in (now, {})]
    two, other = [e["id"] for e in packs["en"] if e["a"] is not None and not Z._names(" ".join(e["qs"]))][:5], next(e["id"] for e in packs["en"] if Z._names(e["qs"][0]))
    nears = [[], [[two[0], 0, 7000], [two[1], 0, 6000]], [[two[0], 0, 4999]], [[two[0], 0, 5000], [two[0], 1, 8000], [two[1], 0, 6000]], [[i, 0, 9000] for i in two], [[other, 0, 9900], [two[2], 0, 5100]],
             [["nobody", 0, 9000], [two[0], 99, 9000], [two[0], -1, 9000]]]
    meant = [[q, n, Z.meant(en, q, n), Z.ask(q, own, shop, en, now, n)] for q in ("elephants whistle quietly", "how much is rice", "LynkPOS elephants whistle") for n in nears]
    form = [[k, o, s, r, Z.form(k, o, s, r)] for k, o, s, r in (
        ("invoice", {"customer": "Kivu Paper", "item": "desks", "quantity": "20", "price": "95.5", "due": "2027-01-31"}, "Invoice Kivu Paper for 20 desks at 95.5 each, due 2027-01-31", {}),
        ("invoice", {"item": "rice", "quantity": "3", "price": "28000", "customer": "8000"}, "Invoice for Alice: 3 bags of rice at 28,000", {}),
        ("order", {"quantity": "1250000", "item": "bricks"}, "1.250.000 bricks", {}), ("order", {"quantity": "250000"}, "1.250.000 bricks", {}),
        ("invoice", {"customer": "Kivu", "item": "chairs", "quantity": "2", "price": "95", "due": "soon"}, "Invoice Kivu Paper for 20 desks at 95.5 each", {"price": "95.5"}),
        ("booking", {"time": "25:00", "day": 7, "service": ""}, "at 25:00", {"customer": "Ama"}), ("booking", {"time": "09:30"}, "book me at 09:30", {}), ("order", {}, "", {}))]
    saved = []
    task = [Z.task_save(saved, *a) for a in (("free", "ama", "Close up", "Check the fridge", True), ("free", "ama", "close UP", "x", True), ("free", "joe", "Mine", "y", False), ("free", "joe", "", "y", False), ("free", "joe", "Third", "z", False), ("free", "joe", "Fourth", "z", False), ("max", "joe", "Fourth", "z", True))]
    cases = {"words": [[t, Z.words(t)] for t in TEXTS], "packs": packs, "matches": matches, "shop": shop["entries"], "own": {"steps": steps, "book": copy.deepcopy(book)}, "asks": asks, "meant": meant,
             "missed": [[q, Z.missed(en, q)] for q in ("Can Jean Habimana, 0788123456, sell offline at Kimironko 12?", "xyz", "")],
             "missed_list": [n := [["en", "sell offline", f"p{i}"] for i in range(5)] + [["en", "sell offline", "p1"], ["fr", "vendre", "p1"], ["en", "", "p1"]] + [["ar", "x", f"p{i}"] for i in range(6)], Z.missed_list(n)],
             "keys": [[q, Z.reuse_key("en", q)] for q in ("What is VAT?", "what is vat", "Is order 77 late?", "mail a@b.c", "٣ things", "")], "forms": form,
             "tasks": [[t, r, c, Z.tasks_for(t, r, c)] for t, r, c in (("shop", "owner", ["invoices", "stock", "sales", "message", "costs", "customers"]), ("clinic", "cashier", ["bookings"]), ("school", "rider", ["school"]))],
             "saved": {"steps": task, "rows": saved, "ama": Z.tasks_seen(saved, "ama"), "joe": Z.tasks_seen(saved, "joe")}}
    find = {k: v for k, v in Z.ZAP["match"].items() if k != "note"}
    zap = {k: v for k, v in Z.ZAP.items() if k != "finder"}
    return {os.path.join("ts", "src", "riannear.generated.ts"): "// GENERATED by tools/rian_zap_vectors.py from catalog/rian-zap.v1.json. Do not edit by hand.\nexport const RIAN_NEAR = " + json.dumps({k: Z.ZAP["finder"][k] for k in ("id", "megabytes")}) + " as const;\n",
            os.path.join("ts", "src", "rianfind.generated.ts"): "// GENERATED by tools/rian_zap_vectors.py from catalog/rian-zap.v1.json. Do not edit by hand.\nexport const RIAN_FIND = " + json.dumps(find) + " as const;\n",
            os.path.join("ts", "src", "rianzap.generated.ts"): "// GENERATED by tools/rian_zap_vectors.py from catalog/rian-zap.v1.json. Do not edit by hand.\nexport const RIAN_ZAP = " + json.dumps(zap, ensure_ascii=False) + " as const;\n",
            os.path.join("contract", "vectors", "rian-zap.v1.json"): json.dumps(cases, ensure_ascii=False, separators=(",", ":")) + "\n"}


if __name__ == "__main__":
    for path, body in files().items():
        full = os.path.join(ROOT, path)
        if "--check" in sys.argv:
            if not os.path.exists(full) or open(full, encoding="utf-8").read() != body: print(path, "is out of date: run python3 tools/rian_zap_vectors.py"); sys.exit(1)
        else:
            with open(full, "w", encoding="utf-8") as f: f.write(body)
