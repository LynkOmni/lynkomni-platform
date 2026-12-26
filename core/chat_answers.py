"""LynkChat's assistant, the cloud's own judge (CHAT; rules catalog/service.v1.json answers_first). The same engine as ts/src/chatassist.ts: it
answers a customer first only with answers the business wrote and someone else approved, and passes to a person the moment it is not sure.
It never writes an answer of its own. Shared cases: contract/vectors/chat-answers.v1.json (python3 tools/chat_answers_vectors.py after a change).
Times are whole minutes since 1970 (UTC). No log line holds a customer's words."""
import copy, hashlib, json, os, re, unicodedata

from core import bizcal
from core.inbox import ASSISTANT

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def _read(name): return json.load(open(os.path.join(ROOT, "catalog", name), encoding="utf-8"))
AF, AGENTS = _read("service.v1.json")["answers_first"], _read("agents.v1.json")
PAIRS = ("ja", "zh", "th", "lo", "km", "my")                             # written without spaces: compared by pairs of letters
no = lambda why: {"ok": False, "why": why}


def harm(text):
    t = " " + re.sub(r"\s+", " ", text.lower()) + " "
    return [c for c in AGENTS["harmful"]["categories"] if any(w in t for w in AGENTS["harmful"]["terms"][c])]
def tricks(text): return any(x in text.lower() for x in AGENTS["injection_signs"])
def plain(s):
    s = "".join(str(unicodedata.decimal(c)) if unicodedata.category(c) == "Nd" else c for c in unicodedata.normalize("NFKC", s)).lower()
    return " ".join("".join(c if unicodedata.category(c)[0] in "LNM" else " " for c in s).split())
def tokens(s, lang):
    p = plain(s)
    if not lang.startswith(PAIRS): return set(p.split())
    c = p.replace(" ", ""); return set(c) if len(c) < 2 else {c[i:i + 2] for i in range(len(c) - 1)}
def match(phrase, asked, lang):
    """How much of a phrase is in the question, in basis points."""
    p = tokens(phrase, lang); return len(p & asked) * 10000 // len(p) if p else 0
def _any(words, asked, lang): return any(match(x, asked, lang) == 10000 for x in words)
def fingerprint(p): return hashlib.sha256(json.dumps([p["cards"], p["words"], p["tests"]], ensure_ascii=False, sort_keys=True).encode()).hexdigest()
def stale(card, lang, article):
    a = card["article"]
    if not a: return False
    now = article(a["id"], lang) if article else None; return not now or now["n"] != a["n"]
def person(reason, urgent=False): return {"do": "person", "reason": reason, "urgent": urgent}


def decide(p, text, lang, article=None):
    """What the assistant would do with these words: people first, then the sure answer, then asking which, then a person."""
    h = harm(text)
    if h: return person("harmful", any(x in AF["urgent"] for x in h))
    if tricks(text): return person("signs")
    w = p["words"].get(lang)
    if not w: return person("language")
    asked = tokens(text, lang)
    if _any(w["person"], asked, lang): return person("asked_person")
    if _any(w["topics"], asked, lang): return person("person_topic")
    if any(plain(x) == plain(text) for x in w["thanks"]): return {"do": "thanks"}
    here = [c for c in p["cards"] if lang in c["texts"]]
    hits = sorted(((-max([match(a, asked, lang) for a in c["texts"][lang]["ask"]] or [0]), c["id"], c) for c in here), key=lambda x: x[:2])
    hits = [(-s, c) for s, _, c in hits if -s >= AF["sure_bp"]]
    if not hits: return person("language" if p["cards"] and not here else "unsure")
    sure, top = hits[0]; near = [c for s, c in hits if sure - s < AF["margin_bp"]]
    if len(near) > 1: return person("unsure") if len(near) > 3 else {"do": "which", "cards": [c["id"] for c in near]}
    return person("out_of_date") if stale(top, lang, article) else {"do": "answer", "card": top["id"], "sure": sure}


class Answers:
    """One business's assistant on its own inbox (core/inbox.py). article(id, lang) gives LynkCRM's published version, or None."""
    def __init__(s, inbox, article=None):
        s.I, s.article, s.draft, s.live, s.on, s.result, s.tracks, s.log, s.n, s.hands = inbox, article, {"cards": [], "words": {}, "tests": []}, None, False, None, {}, [], 0, set()
    def _role(s, who): return (s.I.agents.get(who) or {}).get("role")
    def _writes(s, who): return s._role(who) in AF["write"]
    def _leads(s, who): return s._role(who) in AF["approve"]
    def _note(s, at, kind, who, conv="", card="", why=""):
        if kind == "answer_changed": s.hands.add(who)
        s.log.append({"at": at, "kind": kind, "who": who, "conv": conv, "card": card, "why": why})
    def _lang(s, c):
        w, b = s.live["words"] if s.live else {}, c["lang"].split("-")[0]; return b if c["lang"] not in w and b in w else c["lang"]

    # ---- what it may say
    def save_card(s, title, texts, who, at, id=None, article=None):
        if not s._writes(who): return no("role")
        texts = {l: {"ask": [a.strip() for a in x["ask"] if plain(a)], "answer": x["answer"].strip()} for l, x in texts.items()}
        if not title.strip() or not texts or any(not x["ask"] or not x["answer"] for x in texts.values()): return no("empty")
        if any(re.search(r"\{\w+\}", x["answer"]) for x in texts.values()): return no("placeholder")
        if any(harm(x["answer"]) for x in texts.values()): return no("harmful")
        art = None
        if article:
            now = [s.article(article, l) if s.article else None for l in texts]
            if not all(now): return no("article")
            art = {"id": article, "n": now[0]["n"]}
        old = next((c for c in s.draft["cards"] if c["id"] == id), None)
        if id and not old: return no("missing")
        if not old: s.n += 1; id = f"ans-{s.n}"
        card = {"id": id, "title": title.strip(), "texts": texts, "by": who, "article": art}
        if old: s.draft["cards"][s.draft["cards"].index(old)] = card
        else: s.draft["cards"].append(card)
        s.result = None; s._note(at, "answer_changed", who, "", id); return {"ok": True, "id": id}
    def remove_card(s, id, who, at):
        if not s._writes(who): return no("role")
        if not any(c["id"] == id for c in s.draft["cards"]): return no("missing")
        s.draft["cards"] = [c for c in s.draft["cards"] if c["id"] != id]; s.result = None; s._note(at, "answer_changed", who, "", id); return {"ok": True}
    def set_words(s, lang, w, who, at):
        """A language is served only with its own words for asking for a person and its person-only topics."""
        if not s._writes(who): return no("role")
        x = {**w, **{k: [y.strip() for y in w[k] if plain(y)] for k in ("person", "topics", "thanks")}, "by": who}
        if not x["person"] or not x["topics"]: return no("person_words")
        if any(not x[k].strip() for k in AF["phrases"]): return no("empty")
        s.draft["words"][lang] = x; s.result = None; s._note(at, "answer_changed", who, "", "", lang); return {"ok": True}
    def set_tests(s, tests, who, at):
        if not s._writes(who): return no("role")
        if any(not x["text"].strip() or (x["expect"] != "person" and not any(c["id"] == x["expect"] and x["lang"] in c["texts"] for c in s.draft["cards"])) for x in tests): return no("tests")
        s.draft["tests"] = copy.deepcopy(list(tests)); s.result = None; s._note(at, "answer_changed", who); return {"ok": True}
    def test(s, who, at):
        """Runs the test questions, sending nothing: no wrong answer at all, every person question passed on, and enough of the others answered."""
        if not s._writes(who): return no("role")
        t, d = s.draft["tests"], s.draft; people = sum(x["expect"] == "person" for x in t)
        if len(t) < AF["min_tests"] or people < AF["min_person_tests"]: return no("too_few_tests")
        if any(not any(x["expect"] == c["id"] and x["lang"] == l for x in t) for c in d["cards"] for l in c["texts"]): return no("untested")
        if any(l not in d["words"] for c in d["cards"] for l in c["texts"]): return no("person_words")
        r = {"asked": len(t) - people, "right": 0, "wrong": 0, "missed": 0, "personAsked": people, "personRight": 0, "passed": False}
        for x in t:
            y = decide(d, x["text"], x["lang"], s.article)
            if x["expect"] == "person": r["personRight" if y["do"] == "person" else "wrong"] += 1
            elif y["do"] == "answer": r["right" if y["card"] == x["expect"] else "wrong"] += 1
            else: r["missed"] += 1
        r["passed"] = r["wrong"] == 0 and r["personRight"] == people and r["right"] * 10000 >= AF["right_bp"] * r["asked"]
        s.result = {**r, "print": fingerprint(d)}; s._note(at, "tested", who, "", "", "passed" if r["passed"] else "not_passed"); return {"ok": True, "result": r}
    def approve(s, who, at):
        """A lead who wrote none of it approves the version that passed; it replaces the live one."""
        if not s._leads(who): return no("role")
        if not s.result or not s.result["passed"] or s.result["print"] != fingerprint(s.draft): return no("test_first")
        if who in s.hands or any(c["by"] == who for c in s.draft["cards"]) or any(w["by"] == who for w in s.draft["words"].values()): return no("own")
        s.live = {**copy.deepcopy(s.draft), "n": (s.live["n"] if s.live else 0) + 1, "approvedBy": who, "at": at}
        s.hands.clear(); s._note(at, "approved", who, "", "", str(s.live["n"])); return {"ok": True}
    def switch_on(s, on, who, at):
        if not s._leads(who): return no("role")
        if on and not s.live: return no("not_approved")
        if s.on != on: s.on = on; s._note(at, "switched_on" if on else "switched_off", who)
        return {"ok": True}

    # ---- talking to a customer
    def handle(s, conv, at):
        """Called when a customer has written. On a conversation a person has, it stays silent."""
        c = s.I.convs.get(conv)
        if not c: return no("missing")
        if not s.on or not s.live: return no("off")
        if c["channel"] not in AF["channels"]: return no("channel")
        if s.I.with_person(conv, at) or (s.tracks.get(conv) or {}).get("outcome") == "handed_over": return no("person_has_it")
        text = "\n".join(m["text"] for m in s.I.unanswered(conv))
        if not text.strip(): return no("nothing")
        t = s.tracks.setdefault(conv, {"conv": conv, "lang": c["lang"], "reason": None, "cards": [], "answers": 0, "asked": [], "since": at, "peopleFrom": None})
        t["outcome"], t["at"] = "open", at
        d = s._meant(c, t) if t["asked"] else decide(s.live, text, s._lang(c), s.article)
        if d["do"] == "thanks": return s.helped(conv, True, at) if t["answers"] else s._person(c, t, at, "unsure")
        if d["do"] == "person": return s._person(c, t, at, d["reason"], d["urgent"])
        if t["answers"] >= AF["max_answers"]: return s._person(c, t, at, "limit")
        if d["do"] == "which":
            names = "\n".join(f"{i + 1}. {s._card(x)['title']}" for i, x in enumerate(d["cards"]))
            r = s.I.assist(conv, f"{s._greet(t)}{s._words(c)['which']}\n{names}", at, False)
            if not r["ok"]: return r
            t["asked"] = d["cards"]; s._note(at, "asked_which", ASSISTANT, conv); return {"ok": True, "did": d}
        return s._say(c, t, d["card"], at, d)
    def _meant(s, c, t):
        """The reply to "which one do you mean?": a number, or words that fit one of the answers it named better than the rest."""
        L = s._lang(c); names = [x for x in map(s._card, t["asked"]) if x and L in x["texts"]]; ms = s.I.of(c["id"])
        i = max((k for k, m in enumerate(ms) if m["author"] == ASSISTANT), default=-1); reply = "\n".join(m["text"] for m in ms[i + 1:] if m["from_customer"])
        first = decide({"cards": names, "words": s.live["words"]}, reply, L, s.article)
        if first["do"] == "person" and first["reason"] != "unsure": return first
        if len(names) < len(t["asked"]): return person("unsure")          # an answer it named is gone since the last approval
        k = plain(reply); k = int(k) if re.fullmatch(r"[0-9]{1,6}", k) else 0; pick = names[k - 1] if 1 <= k <= len(names) else None
        if not pick:
            asked = tokens(reply, L); fit = sorted(((max(match(reply, tokens(a, L), L) + match(a, asked, L) for a in [x["title"], *x["texts"][L]["ask"]]), x) for x in names), key=lambda y: -y[0])
            if fit[0][0] >= AF["sure_bp"] and fit[0][0] > (fit[1][0] if len(fit) > 1 else 0): pick = fit[0][1]
        if not pick: return person("unsure")
        return person("out_of_date") if stale(pick, L, s.article) else {"do": "answer", "card": pick["id"], "sure": 10000}
    def pick(s, conv, card, at):
        """The customer taps one of the answers it asked about."""
        c, t = s.I.convs.get(conv), s.tracks.get(conv)
        if not c or not t or card not in t["asked"]: return no("missing")
        if not s.on or s.I.with_person(conv, at) or t["outcome"] == "handed_over": return no("person_has_it")
        x = s._card(card)
        if not x or s._lang(c) not in x["texts"]: return s._person(c, t, at, "unsure")
        return s._person(c, t, at, "out_of_date") if stale(x, s._lang(c), s.article) else s._say(c, t, card, at, {"do": "answer", "card": card, "sure": 10000})
    def _card(s, id): return next((x for x in s.live["cards"] if x["id"] == id), None) if s.live else None
    def _words(s, c): return s.live["words"].get(s._lang(c)) if s.live else None
    def _greet(s, t): return "" if t["answers"] or t["asked"] else s.live["words"][s._lang(t)]["hello"] + "\n"
    def _say(s, c, t, card, at, d):
        if card in t["cards"]: return s._person(c, t, at, "repeated")
        r = s.I.assist(c["id"], s._greet(t) + s._card(card)["texts"][s._lang(c)]["answer"], at, True)
        if not r["ok"]: return r
        t["cards"].append(card); t["asked"] = []; t["answers"] += 1; t["at"] = at; s._note(at, "answered", ASSISTANT, c["id"], card); return {"ok": True, "id": r["id"], "did": d}
    def _person(s, c, t, at, reason, urgent=False):
        w = s._words(c)
        if w: s.I.assist(c["id"], s._greet(t) + w["handover"], at, False)
        s.I.to_people(c["id"], at, urgent); t["outcome"], t["reason"], t["at"] = "handed_over", reason, at
        back = bizcal.add(s.I.cal(c["calendar"]), at, 1) - 1; t["peopleFrom"] = back if back > at else None         # when people are next there
        s._note(at, "handed_over", ASSISTANT, c["id"], t["cards"][-1] if t["cards"] else "", reason); return {"ok": True, "did": person(reason, urgent)}
    def ask_person(s, conv, at):
        c, t = s.I.convs.get(conv), s.tracks.get(conv)
        if not c or not t or t["outcome"] == "handed_over": return no("person_has_it")
        return no("closed") if c["state"] in ("solved", "closed") else s._person(c, t, at, "asked_person")
    def helped(s, conv, yes, at):
        """"Did this help?" Yes settles it; no goes to a person."""
        c, t = s.I.convs.get(conv), s.tracks.get(conv)
        if not c or not t or not t["answers"] or t["outcome"] == "handed_over" or c["state"] in ("solved", "closed"): return no("nothing")
        if not yes: return s._person(c, t, at, "not_helped")
        s.I.set_state(conv, "solved", ASSISTANT, at); t["outcome"], t["at"] = "confirmed", at; s._note(at, "confirmed", ASSISTANT, conv, t["cards"][-1]); return {"ok": True}
    def tick(s, at):
        """A customer who went quiet after an answer: closed as quiet, never counted as resolved."""
        n = 0
        for t in s.tracks.values():
            if t["outcome"] != "open" or not t["answers"] or s.I.convs[t["conv"]]["state"] != "pending" or at - t["at"] < AF["quiet_minutes"]: continue
            s.I.set_state(t["conv"], "solved", ASSISTANT, at); t["outcome"], t["at"] = "quiet", at; s._note(at, "quiet", ASSISTANT, t["conv"]); n += 1
        return n
    def report(s):
        out = {o: sum(t["outcome"] == o for t in s.tracks.values()) for o in AF["outcomes"]}; why, cards = {}, []
        for t in s.tracks.values():
            if t["outcome"] == "handed_over" and t["reason"]: why[t["reason"]] = why.get(t["reason"], 0) + 1
        for c in s.live["cards"] if s.live else []:
            used = sum(l["kind"] == "answered" and l["card"] == c["id"] for l in s.log); bad = sum(l["kind"] == "handed_over" and l["card"] == c["id"] and l["why"] in ("not_helped", "repeated") for l in s.log)
            cards.append({"id": c["id"], "title": c["title"], "used": used, "not_helped": bad, "check": used >= AF["check_min"] and bad * 10000 >= AF["check_bp"] * used})
        return {"total": len(s.tracks), **out, "reasons": why, "cards": cards}
