"""LynkRian Zap (owner, 25 December 2026; catalog/rian-zap.v1.json): ready answers on every device, offline and with no AI.

It finds the ready answer a question means, in any script, and is honest about how sure it is: sure (the answer), close (at most three to
choose from) or none, and never without a next step. The answers come from the signed pack, the business's own records at that moment and
the answers its owner approved. Whole numbers only, so every device decides the same.

The Python reference; ts/src/rianzap.ts must agree on every case of contract/vectors/rian-zap.v1.json (python3 tools/rian_zap_vectors.py)."""
import json, os, re, unicodedata

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-zap.v1.json"), encoding="utf-8") as _f:
    ZAP = json.load(_f)
Z = ZAP["match"]
_UNSPACED = ((0x0E00, 0x0EFF), (0x1000, 0x109F), (0x1780, 0x17FF), (0x3040, 0x30FF), (0x3400, 0x9FFF))


_MIXED = re.compile(r"(?<=[A-Za-z0-9])(?=[\u0370-\u0482\u048a-\u058f\u05d0-\u05ea\u0620-\u064a\u0671-\u06d3\u0900-\u1cff\uac00-\ud7af])|(?<=[\u0370-\u0482\u048a-\u058f\u05d0-\u05ea\u0620-\u064a\u0671-\u06d3\u0900-\u1cff\uac00-\ud7af])(?=[A-Za-z])")   # LynkPOS에서, በLynkPOS: a name with an ending or a small word of another script glued to it


# ---- finding the answer ----
def words(text):
    """The words of a text in any script, in small letters; a run written without spaces gives its pairs of letters. A name or a number
    glued to such a run (LynkStat多少钱) is a word of its own."""
    out, held, glued = [], "", False
    for c in list(_MIXED.sub(" ", text)) + [" "]:
        kind = unicodedata.category(c)[0]
        here = any(a <= ord(c) <= b for a, b in _UNSPACED)
        if held and (kind not in "LMN" or kind != "M" and here != glued):
            out += ([held[i:i + 2] for i in range(len(held) - 1)] or [held]) if glued else [held]
            held = ""
        if kind in "LMN":
            glued = glued if held and kind == "M" else here
            held += c.lower()
    return out


def _syllable(c):
    """A letter of Korean or Ethiopic (Amharic) writing: it holds a consonant and its vowel."""
    return "\uac00" <= c <= "\ud7a3" or "\u1200" <= c <= "\u135f"


def _marks(text):
    """Every word, and its pieces of three letters so that another ending of the word still counts: {mark: how much}."""
    out = {}
    for w in words(text):
        out["=" + w] = Z["word_counts"]
        edge = "^" + w + "$"
        for i in range(len(edge) - 2):
            out.setdefault(edge[i:i + 3], 1)
        if any(_syllable(c) for c in w):                                     # a letter that is a whole syllable: pieces of two, whatever its vowel in Amharic
            bare = "".join(chr(ord(c) & ~7) if 0x1200 <= ord(c) <= 0x135f else c for c in edge)
            for i in range(len(bare) - 1):
                out.setdefault("~" + bare[i:i + 2], 1)
    return out


def index(entries, read=False):
    """Makes entries ready to search: [{"id", "qs": [ways to ask], "a", "source"}]. a is None for a question whose answer needs signing in:
    Zap knows it, never answers it with the nearest open one, and says where it stands. read: the words of the answers help to find the choices too."""
    rows, seen = [], {}
    for n, e in enumerate(entries):
        for q in e["qs"]:
            m = _marks(q)
            rows.append((n, m, _names(q), q))
            for k in m:
                seen[k] = seen.get(k, 0) + 1
    told, known = [_marks(e["a"] or "") for e in entries] if read else None, {}
    for m in told or ():
        for k in m:
            known[k] = known.get(k, 0) + 1
    return {"entries": entries, "rows": rows, "seen": seen, "size": len(rows), "told": told, "known": known}


def _names(text):
    return {w for w in words(text) if w.startswith("lynk") and len(w) > 4 and w != "lynkomni"}


def common(ix):
    """The words so many ready questions share that they tell nothing apart (how, much, is)."""
    return {k[1:] for k, n in ix["seen"].items() if k[0] == "=" and n >= Z["common_rows"] and not k.startswith("=lynk") and not _number(k)}


def _number(w):
    return any(unicodedata.category(c)[0] == "N" for c in w)


def _same(a, b):
    if a == b:
        return True
    a, b = (a, b) if len(a) <= len(b) else (b, a)
    return not _number(b) and len(a) >= Z["same_word_min"] and len(b) - len(a) <= Z["same_word_ending"] and b.startswith(a)


def _telling(question, ready, plain):
    """Whether every telling word on either side stands on the other. plain: the common words, or None to compare numbers only."""
    a, b = set(words(question)), set(words(ready))
    for one, other in ((a, b), (b, a)):
        for w in one:
            if (_number(w) or plain is not None and w not in plain) and not any(_same(w, x) for x in other):
                return False
    return True


def _missing(question, ready, usual):
    """Whether a telling word of the question stands nowhere in the ready one."""
    has = words(ready)
    return any((len(w) > 1 or _number(w)) and w not in usual and not any(_same(w, x) for x in has) for w in words(question))


def match(ix, question, plain=None):
    """{"kind": "sure" | "close" | "none", "ids", "score"}: the best entries for a question, best first. plain: common() of the pack, for a
    business's own answers and records, where every telling word must match."""
    asked = _marks(question[:Z["question_chars"]])
    none = {"kind": "none", "ids": [], "score": 0}
    if not asked or not ix["size"]:
        return none

    def weight(k, count):
        return count * (ix["size"] // ix["seen"].get(k, 1)).bit_length()
    whole = sum(weight(k, c) for k, c in asked.items())
    names = _names(question)
    usual = common(ix)
    brand = ix["told"] is not None and not any(w.startswith("lynk") for w in words(question))
    best = {}
    for n, marks, own, ready in ix["rows"]:
        both = sum(weight(k, c) for k, c in asked.items() if k in marks)
        its = sum(weight(k, c) for k, c in marks.items())
        score = (2 * (10000 * both // whole) + 10000 * both // its) // 3
        if own != names or score >= Z["sure"] and not _telling(question, ready, plain) or Z["sure"] <= score < Z["sure_missing"] and _missing(question, ready, usual):
            score = min(score, Z["sure"] - 1)                               # another product's name, another number, or a telling word that does not match: never sure
        if brand and score < Z["sure"] and "lynkomni" in words(ready) and len(set(words(ready))) <= Z["brand_words"] and _missing(question, ready, usual):
            continue                                                         # "Tell me a joke" is no "Tell me about LynkOmni"
        if score > best.get(n, 0):
            best[n] = score
    order = sorted(best, key=lambda n: (-best[n], n))
    said = ix["entries"]
    if order and best[order[0]] >= Z["sure"]:
        top = best[order[0]]
        rival = next((best[n] for n in order[1:] if said[n]["a"] != said[order[0]]["a"]), 0)
        if top - rival >= Z["lead"] or top == 10000 > rival:                 # the very same question is sure
            return {"kind": "sure", "ids": [said[order[0]]["id"]], "score": top}
    offer, least = best, Z["close"]
    if ix["told"] is not None:                                               # which answers speak of what was asked
        tells = {k: c * (len(said) // ix["known"].get(k, 1)).bit_length() for k, c in asked.items()}
        every, least = sum(tells.values()), Z["close_read_syllables" if any(_syllable(c) or "\u3040" <= c <= "\u30ff" or "\u3400" <= c <= "\u9fff" for c in question) else "close_read"]
        offer = {n: v + (10000 * sum(t for k, t in tells.items() if k in ix["told"][n]) // every) * Z["answer_share"] // 100 for n, v in best.items()}
        order = sorted(offer, key=lambda n: (-offer[n], n))
    if not order or offer[order[0]] < least:
        return none
    ids, answers = [], []
    for n in order:
        if offer[n] >= least and said[n]["a"] not in answers and len(ids) < Z["options_max"]:
            ids.append(said[n]["id"])
            answers.append(said[n]["a"])
    return {"kind": "close", "ids": ids, "score": best[order[0]]}


def meant(ix, question, near):
    """The ready questions nearest in meaning, for a question Zap itself found nothing for. near: [(id, which way of asking, how near in hundredths
    of a percent)] from the small free model on the shop's own computer (services/rian_meaning.py). Only ever a choice to pick from, never an answer."""
    names, best = _names(question), {}
    entries = {e["id"]: (n, e) for n, e in enumerate(ix["entries"])}
    for who, way, score in near:
        if who not in entries or type(score) is not int or type(way) is not int or not 0 <= way < len(entries[who][1]["qs"]):
            continue
        n, e = entries[who]
        if score >= Z["meaning"] and _names(e["qs"][way]) == names:          # another product's name is never the same question
            best[n] = max(best.get(n, 0), score)
    ids, answers = [], []
    for n in sorted(best, key=lambda n: (-best[n], n)):
        e = ix["entries"][n]
        if e["a"] not in answers and len(ids) < Z["options_max"]:
            ids.append(e["id"])
            answers.append(e["a"])
    return ids


def ask(question, own, business, pack, now, near=()):
    """The whole of Zap for one question. own, business and pack are index()ed lists; now: {"ai", "online", "tasks"} say what works at this
    moment. {"kind", "from", "q", "a", "source", "options", "next"}: q is the ready question it answered, always shown above the answer; next is
    never empty."""
    found, plain = None, common(pack)
    for where, ix in (("own", own), ("business", business), ("pack", pack)):
        m = match(ix, question, None if where == "pack" else plain)
        if m["kind"] == "sure":
            e = next(e for e in ix["entries"] if e["id"] == m["ids"][0])
            return {"kind": "sure" if e["a"] is not None else "sign_in", "from": where, "id": e["id"], "q": e["qs"][0], "a": e["a"], "source": e["source"], "options": [], "next": steps(False, now)}
        if m["kind"] == "close" and m["score"] >= Z["close_with_ai" if now.get("ai") else "close"] and (found is None or m["score"] > found[2]["score"]):
            found = (where, ix, m)
    if found is None:                                                        # the meaning finder only fills the place Zap leaves empty
        found = ("pack", pack, {"ids": meant(pack, question, near)})
    options = [{"id": e["id"], "q": e["qs"][0], "from": found[0]} for i in found[2]["ids"] for e in found[1]["entries"] if e["id"] == i]
    return {"kind": "close" if options else "none", "from": None, "id": None, "q": None, "a": None, "source": None, "options": options, "next": steps(bool(options), now)}


def steps(options, now):
    """What the person can do next. Keeping the question for later always works, so there is never a dead end."""
    can = {"options": options, "ai": now.get("ai", False), "tasks": now.get("tasks", False), "keep": True, "person": now.get("online", False)}
    return [s for s in ZAP["next"]["steps"] if can[s]]


# ---- questions without an answer, and answers used again ----
def _known(ix, question):
    return [w for w in words(question) if "=" + w in ix["seen"]]


def missed(ix, question):
    """What may leave the device about a question Zap could not answer: only words the public pack already holds, never the rest."""
    kept = [w for w in _known(ix, question) if not any(unicodedata.category(c)[0] == "N" for c in w)][:ZAP["missed"]["words_max"]]
    return " ".join(kept)


def missed_list(notes):
    """notes: [(language, words, the person's one-way code)] -> what enough different people asked, most asked first."""
    people = {}
    for lang, said, who in notes:
        if said:
            people.setdefault((lang, said), set()).add(who)
    rows = [{"lang": k[0], "words": k[1], "people": len(v)} for k, v in people.items() if len(v) >= ZAP["missed"]["people_min"]]
    return sorted(rows, key=lambda r: (-r["people"], r["lang"], r["words"]))


def _private(text):
    return any(unicodedata.category(c)[0] == "N" for c in text) or "@" in text


def reuse_key(lang, question):
    """The same public question in the same words, or None when it must never be kept."""
    w = words(question)
    return None if not w or _private(question) else lang + "|" + " ".join(w)


def reuse_put(store, lang, question, answer, sources, public):
    """Keeps an answer for everyone. public: it stands on open sources only. sources: {name: version} it was made from."""
    k = reuse_key(lang, question)
    if k is None or public is not True or not sources:
        return False
    store.pop(k, None)
    store[k] = {"a": answer, "sources": dict(sources)}
    while len(store) > ZAP["reuse"]["keep_max"]:
        del store[next(iter(store))]
    return True


def reuse_get(store, lang, question, versions):
    """The kept answer while every source is still the same version; a changed source throws it away."""
    k = reuse_key(lang, question)
    held = store.get(k) if k else None
    if held is None:
        return None
    if any(versions.get(n) != v for n, v in held["sources"].items()):
        del store[k]
        return None
    return held["a"]


# ---- a business's own answers ----
def own_propose(book, who, question, answer, day, after=None):
    """after: the id of the answer that was wrong. Nothing changes until someone who may approve says yes."""
    q, a, r = question.strip(), answer.strip(), ZAP["own"]
    if not words(q) or not a:
        return {"ok": False, "why": "empty"}
    if len(q) > r["question_chars"] or len(a) > r["answer_chars"]:
        return {"ok": False, "why": "too_long"}
    row = {"id": f"own-{len(book) + 1}", "q": q, "a": a, "by": who, "day": day, "after": after, "state": "waiting", "decided_by": None}
    book.append(row)
    return {"ok": True, "id": row["id"]}


def own_decide(book, who, role, row_id, yes):
    row = next((r for r in book if r["id"] == row_id), None)
    if role not in ZAP["own"]["approve"]:
        return {"ok": False, "why": "role"}
    if row is None or row["state"] != "waiting":
        return {"ok": False, "why": "not_waiting"}
    row.update(state="live" if yes else "refused", decided_by=who)
    if yes:
        for r in book:
            if r is not row and r["state"] == "live" and words(r["q"]) == words(row["q"]):
                r["state"] = "replaced"
    return {"ok": True, "id": row_id}


def own_entries(book):
    return [{"id": r["id"], "qs": [r["q"]], "a": r["a"], "source": "own"} for r in book if r["state"] == "live"]


# ---- fixed forms ----
def _stands(kind, value, text):
    v = value.strip()
    if not v:
        return False
    if kind == "number":
        # "28,000", "28.000" and "28 000" all say 28000
        said = text + "".join(" " + re.sub(r"[^0-9]", "", m[0]) + " " for m in re.finditer(r"(?<![0-9.,])[1-9][0-9]{0,2}([,.'\u2019\u00a0\u202f])[0-9]{3}(?:\1[0-9]{3})*(?![0-9]|[.,][0-9])", text))
        return re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", v) is not None and re.search(r"(?<![0-9.,])" + re.escape(v) + r"(?![0-9]|[.,][0-9])", said) is not None
    if kind == "day":
        return re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", v) is not None and v in text
    if kind == "time":
        return re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", v) is not None and v in text
    have, want = words(text), words(v)
    return bool(want) and any(have[i:i + len(want)] == want for i in range(len(have) - len(want) + 1))


def form(kind, offered, said, record):
    """Fills a form. offered: {field: value} a model or a rule suggests; it counts only when it stands in what the person said. record:
    {field: value} from the business's own records. {"fields": {name: {"value", "from"}}, "missing": [...], "ask": the next field or None}."""
    fields, missing = {}, []
    for name, of in ZAP["forms"]["kinds"][kind].items():
        v = offered.get(name)
        if isinstance(v, str) and _stands(of, v, said):
            fields[name] = {"value": v.strip(), "from": "said"}
        elif record.get(name):
            fields[name] = {"value": str(record[name]), "from": "record"}
        else:
            missing.append(name)
    return {"fields": fields, "missing": missing, "ask": missing[0] if missing else None}


# ---- ready-made tasks ----
def tasks_for(trade, role, can_read):
    """The ready-made tasks of a trade that this person may use and whose records are there."""
    return [t["id"] for t in ZAP["tasks"]["ready"] if ("all" in t["trades"] or trade in t["trades"]) and role in t["roles"] and all(r in can_read for r in t["reads"])]


def task_save(saved, plan, who, title, ask_text, shared):
    most = ZAP["tasks"]["saved"][plan]
    if not title.strip() or not ask_text.strip():
        return {"ok": False, "why": "empty"}
    if most is not None and len(saved) >= most:
        return {"ok": False, "why": "plan_full"}
    if any(words(t["title"]) == words(title) and t["by"] == who for t in saved):
        return {"ok": False, "why": "same_title"}
    saved.append({"title": title.strip(), "ask": ask_text.strip(), "by": who, "shared": shared is True})
    return {"ok": True}


def tasks_seen(saved, who):
    return [t["title"] for t in saved if t["shared"] or t["by"] == who]
