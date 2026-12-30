"""Writes contract/vectors/own-look.v1.json from core/own_look.py (the reference), which ts/src/ownlook.ts must match step by step.

    python3 tools/own_look_vectors.py            after a change to core/own_look.py or catalog/support-plans.v1.json
    python3 tools/own_look_vectors.py --check    fails when the file is stale

Three lists of single questions (a look and its faults, the first words of a moment, the answers before a chat) and the looks of a few
businesses, walked by a fixed sequence of random choices; the whole state is compared at the end by its fingerprint."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import own_look as O  # noqa: E402
from tools.own_help_vectors import print_of  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "own-look.v1.json")
TIERS = ("free", "plus", "pro", "max")
LINKS = ["https://a.example", "http://a.example", "https://a.example/x?y=1#z", "https://me:pw@a.example", "https://localhost", "a.example", "https://a.example:8443/", "https://a.example:99999", " https://a.example ", "https://a b.example", "javascript:alert(1)", "https://кіно.example/ї", "https://a%2e.example", "https://[::1]/a.b", "https://a.example\\@b"]
PAGES = ["/", "/prices", "/Prices/", "/shop*", "/shop/shoes", "/shop/", "/*", "//evil.example", "prices", "/a b", "/a*b", "/ürün*"]
VISITS = ["/", "/prices", "/PRICES/?x=1", "https://Kivu.example/shop/shoes#top", "/shop", "/shopping", "/shop/hats/", "/ürün/1", "", "/prices/old"]
NAMES = ["Kivu Fresh", "LynkOmni", "Lynk0mni help", "Equity Bank", "EQU1TY BANK", " ", "Élan", "LynkSuport", "متجر كيفو"]


def random_whole(r, loud):
    """loud: how often a part is changed from the first look."""
    pick, some = r.choice, lambda: r.random() < loud
    words = lambda: pick([{}, {"en": "Hello"}, {"fr": "Bonjour", "en": "Hi"}, {"en": " "}, {"ar": "مرحبا"}])
    w = {"look": O.new_look(pick(NAMES) if some() else "Kivu"), "more": O.new_more()}; l, m = w["look"], w["more"]; l["welcome"] = words()
    if some(): l["colour"] = pick(["#0F766E", "#0f766e", "#123456", "red", "", "#FFFFFF"])
    if some(): l["assistant"] = pick(["Zoe", "LynkAssist", "Equity Bank"])
    if some(): l["team"] = pick(["Fresh Care", "LynkSupport", "Equity Bank"])
    if some(): l["powered"] = False
    if some(): l["address"] = "help.kivu.example"
    if some(): l["footer"] = ["a"] * pick([1, 11, 31])
    if some(): m["ready"] = r.randrange(32)
    if some(): m["tone"] = pick(O.P["tones"]["list"])
    for k in ("second", "message", "button"):
        if some(): m[k] = pick(["#1D4ED8", "blue", "#FFEE00"])
    for k in O.P["words"]:
        if some(): m["words"][k] = words()
    for k in O.WHEN:
        if some(): m["welcomes"][k] = words()
    for k in m["dark"]:
        if some(): m["dark"][k] = pick(["#1D4ED8", "blue", "#FFEE00", "#101010"])
    if some(): m["feet"] = [{"page": pick(PAGES), "preset": r.randrange(26)} for _ in range(pick([1, 2, 5]))]
    if some(): m["footer"] = {"preset": r.randrange(26), "contact": pick(["", "+250 788"]), "legal": pick(["", "No 12"]), "links": [pick(LINKS) for _ in range(pick([0, 1, 1, 11]))], "social": [pick(LINKS[:3]) for _ in range(pick([0, 1, 25]))], **pick([{}, {"columns": 2}, {"columns": 1}, {"shows": ["", pick(["A badge", " "])]}])}
    if some(): m["chat"] = {"shape": r.randrange(11), "side": pick(["start", "end"]), "words": words(), "size": pick(["small", "medium", "large"]), **pick([{}, {"hello": words()}]), **pick([{}, {"up": r.randrange(5)}])}
    if some(): m["letters"] = r.randrange(8)
    if some(): m["sounds"] = r.randrange(22)
    if some(): m["layout"] = r.randrange(19)
    if some(): m["order"] = pick([[], ["tickets", "search", "ask"], ["ask", "tickets", "search"]])
    if some(): m["rating"] = {"style": pick(list(O.P["ratings"])), "ask": words(), **pick([{}, {"marks": {"en": pick(["Bad\nGood", "🙁\n🙂\n😀", "One", "a\nb\nc\nd\ne\nf", " "])}}])}
    if some(): m["code"] = pick(list(O.P["codes"]))
    if some():
        for i in range(pick([1, 2, 4])):
            q = {"id": f"q{i + 1}", "ask": words(), "kind": pick(["text", "choice", "choice", "several", "number", "day", "yes"]), "choices": pick([["Yes", "No"], ["One", " "], []]), "must": r.random() < .5}
            if i and r.random() < .6: q["after"] = {"id": f"q{r.randrange(1, i + 2)}", "is": pick(["Yes", "No", "Maybe"])}
            m["questions"].append(q)
        if r.random() < .4:
            m["forms"] = [{"id": f"f{i + 1}", "name": pick([{"en": f"Form {i}"}, {"fr": "Retour"}, {"en": " "}])} for i in range(pick([1, 2, 3]))]
            for q in m["questions"]:
                if r.random() < .5: q["form"] = pick(["f1", "f2", "f9"])
    if some():
        for i in range(pick([1, 3, 6])):
            m["greets"].append({"id": f"g{i + 1}", "page": pick(["", *PAGES]), "who": pick(["", "", "new", "back"]), "lang": pick(["", "", "fr", "ar"]), "open": pick(["", "", "open", "closed"]), "days": sorted(r.sample(range(1, 8), pick([0, 0, 0, 2]))), "words": pick([{"en": f"Welcome {i}"}, {"fr": f"Accueil {i}"}, {}]), "second": pick([{}, {"en": f"Other {i}"}])})
    return w


def two(r, n):
    """Welcomes that are likely to fit."""
    return [{"id": f"g{i + 1}", "page": r.choice(["", "/prices", "/prices", "/shop*", "/shop/shoes", "/*", "/ürün*"]), "who": r.choice(["", "", "", "new", "back"]), "lang": r.choice(["", "", "", "fr"]), "open": r.choice(["", "", "", "closed"]), "days": r.choice([[], [], [], [1, 2, 3, 4]]), "words": {"en": f"Welcome {i}", "fr": f"Accueil {i}"}, "second": r.choice([{}, {"en": f"Other {i}"}])} for i in range(n)]


def checks(r):
    out = []
    for i in range(260):
        w, tier, proven = random_whole(r, r.choice([.05, .2, .6])), TIERS[i % 4], ["Equity Bank"]
        if i % 2: w["more"]["greets"] = two(r, 6)
        now = {"open": r.random() < .7, "back": r.random() < .5, "page": r.choice(VISITS), "day": r.randrange(1, 8), "visitor": f"v{i}"}; lang = r.choice(["en", "fr", "fr-CA", "ar", "de"]); said = {f"q{j}": r.choice(["Yes", "No", " ", "12", "x" * 501, "Yes\nNo", "Yes\nMaybe", "2027-02-28", "2027-02-30", "yes"]) for j in range(1, r.choice([1, 5]))}; said.update({"_form": r.choice(["f1", "f2", "f9"])} if r.random() < .6 else {})
        out.append({"tier": tier, "whole": w, "proven": proven, "bad": O.check(tier, w["more"]), "look": O.look_bad(tier, w["look"], proven), "lower": print_of(O.lower(tier, w)), "now": now, "lang": lang, "greet": O.greet(w["more"], lang, now), "welcome": O.welcome(w["look"], w["more"], lang, now), "said": said, "answers": O.answers(w["more"], said), "foot": O.foot(w["look"]["name"], w["more"], "9 to 6", now["page"]), "colours": O.colours(w["look"], w["more"], ("light", "dark")[i % 2])})
    return out


def walk(seed):
    r = random.Random(seed); pick = r.choice; first = random_whole(random.Random(1), 0); first["more"]["greets"] = two(random.Random(seed), 2) if seed % 4 == 3 else []; s = O.Looks(TIERS[seed % 4], [first]); at, out = 1000, []
    for i in range(160):
        at += pick([0, 5, 1440, 40 * 1440]); b, b2 = pick([*s.now, "b9"]), pick([*s.now])
        def fresh(): w = random_whole(r, pick([.02, .1])); w["look"]["brand"] = b2; w["more"]["greets"] = w["more"]["greets"] or two(r, 2) if r.random() < .5 else []; return w
        g = {"id": pick(["g1", "g2"]), "version": pick("ab")}; who = f"v{r.randrange(40)}"
        op, args = pick([*[lambda: ("save", [fresh()])] * 4, lambda: ("addBrand", [b, pick(["Sea", "Hill", "Lake", " "])]), lambda: ("removeBrand", [b]), *[lambda: ("undo", [b])] * 2, lambda: ("canUndo", [b]), lambda: ("setSecond", [pick([True, True, False])]), *[lambda: ("needsSecond", [fresh()])] * 2, *[lambda: ("askSecond", [fresh(), pick(["ama", "ben"]), pick([0, 0, at + 900])])] * 2, *[lambda: ("agree", [b2, pick(["ama", "ben"]), pick([True, True, False]), at])] * 2, *[lambda: ("keepLook", [fresh(), pick(["Sea", "sea ", "Snow", "Eid", " ", "x" * 41])])] * 2, *[lambda: ("useLook", [pick([*[x["id"] for x in s.own], "o0"]), b])] * 2, lambda: ("dropLook", [pick([*[x["id"] for x in s.own], "o0"])]), *[lambda: ("plan", [fresh(), at + pick([-5, 60, 2000, 900 * 1440]), at])] * 2, lambda: ("unplan", [f"l{r.randrange(1, 9)}"]),
                         *[lambda: ("tick", [at])] * 2, *[lambda: ("copy", [b, b2])] * 2, *[lambda: ("saw", [b2, g, who])] * 3, *[lambda: ("asked", [b2, g, who])] * 3, lambda: ("trial", [b2, g["id"]]), *[lambda: ("keepVersion", [b2, g["id"], g["version"]])] * 2, *[lambda: ("move", [pick(TIERS), at])] * 2])()
        out.append([op, args, run(s, op, args)])
    return {"tier": TIERS[seed % 4], "first": first, "steps": out, "end": print_of(s.state())}


def run(s, op, args): return getattr(s, {"addBrand": "add_brand", "removeBrand": "remove_brand", "canUndo": "can_undo", "keepLook": "keep_look", "setSecond": "set_second", "needsSecond": "needs_second", "askSecond": "ask_second", "useLook": "use_look", "dropLook": "drop_look", "keepVersion": "keep_version"}.get(op, op))(*args)


def text():
    trials = [[a, b, c, d, O.better({"a": {"saw": a, "asked": b}, "b": {"saw": c, "asked": d}})] for a, b, c, d in [(99, 0, 500, 9), (200, 20, 200, 40), (200, 40, 200, 20), (200, 20, 200, 35), (100, 0, 100, 0), (100, 100, 100, 100), (3_000_000, 30_000, 3_000_000, 31_000), (100, 1, 9000, 900)]]
    return json.dumps({"about": "GENERATED by tools/own_look_vectors.py from core/own_look.py. Do not edit by hand.", "links": [[x, O.link(x)] for x in LINKS], "pages": [[x, O.page_part(x)] for x in PAGES], "mails": [[x, O.mail_address(x)] for x in ("Help@Kivu.example", "a@gmail.com", "a@mail.lynkomni.com", "a..b@kivu.example", ".a@kivu.example", "a@kivu", "a b@kivu.example", "a+b@help.kivu.example.", "", "é@kivu.example", "a@-kivu.example")], "names": [[x, O.taken(x, ["Equity Bank"])] for x in NAMES], "trials": trials, "checks": checks(random.Random(7)), "walks": [walk(i) for i in range(1, 9)]}, ensure_ascii=False, separators=(",", ":")) + "\n"


if __name__ == "__main__":
    t = text()
    if "--check" in sys.argv:
        sys.exit(0 if os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == t else print("contract/vectors/own-look.v1.json is stale: run python3 tools/own_look_vectors.py") or 1)
    open(OUT, "w", encoding="utf-8").write(t); print(len(t) // 1024, "KB")
