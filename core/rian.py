"""LynkRian Crux (owner, 25 December 2026; catalog/rian.v1.json): hard questions about a person's own documents, answered slowly and
carefully by an open model on the business's or organisation's own computer, or on LynkOmni's server against a question the subscriber has paid for.

The model only points and proposes: which figures and words in the documents matter, and which sum answers the question. This module checks
that every figure and quote really stands in the passage it names, works every sum out exactly (whole numbers and fractions, never a
float), and wants several separate tries to agree. What fails is dropped; what does not agree is said to be unsure. A passage that tries to
give orders is left out and reported. A job is plain data, saved after every step, so it goes on after a stop.

The Python reference; ts/src/rian.ts must agree on every case of contract/vectors/rian.v1.json (python3 tools/rian_vectors.py)."""
import datetime, functools, hashlib, json, os, re, time, unicodedata
from fractions import Fraction

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian.v1.json"), encoding="utf-8") as _f:
    RIAN = json.load(_f)
D = RIAN["crux"]
_NUM = re.compile(r"[0-9](?:[0-9.,'’\u00a0\u202f ]*[0-9])?")
_SPACES = re.compile(r"\s+")


# ---- where it may run ----
def may_run(member, place, testing=False, pack=None):
    """(True, None), or (False, why). On LynkOmni's server Crux needs a paid question left; a free test machine never serves people."""
    p = RIAN["places"].get(place)
    if p is None or member not in RIAN["members"]:
        return False, "unknown"
    if not p["users"]:
        return (True, None) if testing else (False, "tests_only")
    if place not in RIAN["members"][member]["runs_on"]:
        return False, "too_weak"
    if member == "crux" and p["paid_by"] == "lynkomni" and left(pack) < 1:
        return False, "pack_needed"
    return True, None


# ---- who pays ----
def new_pack(pack_id):
    """A subscriber's month: how many questions it holds, used and running. Refused for a pack that would lose money."""
    p = next((p for p in RIAN["selling"]["packs"] if p["id"] == pack_id), None)
    if p is None or not earns(p)["ok"]:
        raise ValueError("this pack is not sold")
    return {"id": p["id"], "questions": p["questions"], "used": 0, "running": 0}


def left(pack):
    return 0 if pack is None else pack["questions"] - pack["used"] - pack["running"]


def preview(question, docs, place, pack=None):
    """See before you use: what Crux would do, before anything starts or counts. uses is how many paid questions it takes, left_after what
    stays; flex says the everyday chat can be asked instead, which never counts."""
    trial = None if pack is None else dict(pack)
    job = start(question, docs, place, pack=trial)
    ok = job["ok"]
    paid = place == "lynkomni_server"
    return {"ok": ok, "why": None if ok else job["why"], "uses": 1 if ok and paid else 0, "left_after": left(trial) if paid else None,
            "documents": len(docs), "passages": len(job["passages"]) if ok else 0, "left_out": job["left_out"] if ok else [], "flex": True}


def settle_pack(pack, job):
    """After a question on LynkOmni's server: it counts when something was answered, is certainly not in the documents, or
    the person stopped it."""
    if pack["running"] < 1 or job["state"] not in ("done", "stopped") or job.get("settled"):
        raise ValueError("nothing to settle")
    job["settled"] = True
    pack["running"] -= 1
    counts = job["state"] == "stopped" or any(a["outcome"] in ("answered", "not_in_documents") for a in job["asks"] or [])
    pack["used"] += 1 if counts else 0
    return counts


def earns(pack):
    """What a fully used pack leaves, in hundredths of a cent (rounded against LynkOmni): {"price", "server", "payment", "profit", "margin_bp", "ok"}."""
    s, c = RIAN["selling"], RIAN["selling"]["costs"]
    price = pack["cents"] * 100
    server = -(-pack["questions"] * (100 + c["given_back_per_100"]) * s["server_seconds_max"] * c["server_cents_per_hour"] * 100 // (100 * 3600))
    payment = -(-price * c["payment_bp"] // 10000) + c["payment_fixed_cents"] * 100
    profit = price - server - payment
    bp = profit * 10000 // price
    return {"price": price, "server": server, "payment": payment, "profit": profit, "margin_bp": bp, "ok": bp >= s["margin_min_bp"]}


# ---- text and numbers ----
_MARKS = {"\u066b": ".", "\u066c": ","}


def digits(text):
    """Digits of every script as 0 to 9, and the Arabic marks of a number (٫ before the decimals, ٬ between the thousands) as . and ,; 90$25 (Cape Verde) is 90.25."""
    t = "".join(str(unicodedata.digit(c)) if ord(c) > 127 and unicodedata.category(c) == "Nd" else _MARKS.get(c, c) for c in text)
    return re.sub(r"(?<=[0-9])\$(?=[0-9]{2}(?![0-9]))", ".", t)


def passages(docs):
    """[{"n", "doc", "text"}] numbered from 1: whole lines joined up to passage_chars; a longer line is cut at a space."""
    out = []
    for doc in docs:
        held = ""
        for line in doc["text"].replace("\r", "").split("\n"):
            line = _SPACES.sub(" ", line).strip()
            while line:
                room = D["passage_chars"] - (len(held) + 1 if held else 0)
                if len(line) <= room:
                    held, line = (held + "\n" + line if held else line), ""
                elif held:
                    out.append((doc["name"], held)); held = ""
                else:
                    cut = line.rfind(" ", 1, room)
                    cut = cut if cut > 0 else room
                    out.append((doc["name"], line[:cut])); line = line[cut:].strip()
        if held:
            out.append((doc["name"], held))
    return [{"n": i + 1, "doc": d, "text": t} for i, (d, t) in enumerate(out)]


def orders_in(text):
    t = _SPACES.sub(" ", text.lower())
    return any(s in t for s in D["hidden_order_signs"])


_UNITS = "|".join(map(re.escape, sorted(D["thousandths"]["units"], key=lambda x: (-len(x), x))))
_MILLS = re.compile(rf"(?:(?<![^\W\d_])(?:{_UNITS})\.?\s?(?<![0-9.,])[0-9]{{1,3}}[.,][0-9]{{3}}|(?<![0-9.,])[0-9]{{1,3}}[.,][0-9]{{3}}\s?(?:{_UNITS})(?![^\W\d_]))(?![.,]?[0-9])")


def in_mills(text):
    """An amount like KWD 90.000 stands in the text: ninety with three decimals to most, ninety thousand to some."""
    return _MILLS.search(digits(text)) is not None


def own_decimal(texts, default="."):
    """The decimal sign a text uses itself: 1.250.000, 90.000 and 12,5 show a comma; 1,250,000 and 12.5 a full stop. The default when it shows neither or both."""
    t = _MILLS.sub(" ", "\n".join(digits(x) for x in texts))
    comma = re.search(r"(?<![0-9.,])(?:[0-9]{1,3}(?:\.[0-9]{3}){2,}|[1-9][0-9]{0,2}\.000|[0-9]+(?:\.[0-9]{3})*,[0-9]{1,2})(?![.,]?[0-9])", t)
    stop = re.search(r"(?<![0-9.,])(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+(?:,[0-9]{3})*\.[0-9]{1,2})(?![.,]?[0-9])", t)
    return default if bool(comma) == bool(stop) else "," if comma else "."


def home_decimal(lang, country=""):
    """The decimal sign people write in this language and country: what counts when a text shows none itself."""
    h = D["home_decimal"]
    return "," if lang in h["comma"] and country not in h["stop_in"].get(lang, ()) or country in h["comma_in"].get(lang, ()) else "."


def unclear(text, decimal="."):
    """90.000 is 90 thousand to some and 90 to others: never guessed."""
    return re.fullmatch(r"[-−]?\s*[1-9][0-9]{0,2}" + re.escape(decimal) + "000", digits(text).strip()) is not None


def unsure(text, decimal="."):
    """The figures of a text nobody can read for sure, as they are written."""
    return [m.group() for m in _NUM.finditer(digits(text)) if unclear(m.group(), decimal)]


def strange(text, stands, decimal="."):
    """Whether a text holds a figure nobody can read for sure (90.000) that does not stand in the other text written the same way."""
    there = {m.group() for m in _NUM.finditer(digits(stands))}
    return any(x not in there for x in unsure(text, decimal))


def number(text, decimal="."):
    """A written number as an exact fraction, or None when it is not one clear number. decimal: the document's own decimal sign; a number that can only
    be read with the other one (300,00 or 1.250,00 in a text of full stops) is read so."""
    if unclear(text, decimal):
        return None
    v = _number(text, decimal)
    return v if v is not None else _number(text, "." if decimal == "," else ",")


def _number(text, decimal):
    t = digits(text).strip()
    neg = t[:1] in "-−"
    t = t[1:].strip() if neg else t
    if not re.fullmatch(_NUM, t):
        return None
    group = "." if decimal == "," else ","
    whole, sep, part = t.partition(decimal)
    if sep and not re.fullmatch(r"[0-9]+", part):
        return None
    marks = set(re.sub(r"[0-9]", "", whole))
    if marks:
        if len(marks) > 1 or not marks <= {group, "'", "’", "\u00a0", "\u202f", " "}:
            return None
        bits = whole.split(marks.pop())
        if not (1 <= len(bits[0]) <= 3 and len(bits[-1]) == 3 and all(len(b) in (2, 3) for b in bits[1:-1])):
            return None
        whole = "".join(bits)
    v = Fraction(int(whole + part), 10 ** len(part))
    return -v if neg else v


def numbers_in(text, decimal="."):
    """Every clear number standing in a text, as fractions. A run that reads as several numbers beside each other is split at its spaces."""
    out = []
    for m in _NUM.finditer(digits(text)):
        v = number(m.group(), decimal)
        for bit in ([m.group()] if v is not None else re.split(r"[ \u00a0\u202f]+", m.group())):
            w = number(bit.strip(".,'’"), decimal)
            if w is not None:
                out.append(w)
    return out


# ---- the exact sum ----
def work_out(sum_text, known, allowed=()):
    """The exact value of a sum with + - * / ( ), up( ) and down( ) to a whole number, names from known, and only numbers that are register constants or in allowed. None when it is
    not such a sum, divides by nothing or names something unknown."""
    if not isinstance(sum_text, str) or len(sum_text) > D["sum_chars"]:
        return None
    parts = re.findall(r"\s*([A-Z][0-9]+|up|down|[0-9]+(?:\.[0-9]+)?|[-+*/()])", sum_text)
    if "".join(parts) != re.sub(r"\s+", "", sum_text) or not parts:
        return None
    ok = {Fraction(c) for c in D["constants"] + D["halves"]} | set(allowed)
    at = [0]

    def peek():
        return parts[at[0]] if at[0] < len(parts) else None

    def take():
        at[0] += 1
        return parts[at[0] - 1]

    def atom():
        t = peek()
        if t is None:
            raise ValueError
        take()
        if t == "-":
            return -atom()
        if t == "(":
            v = plus()
            if peek() != ")":
                raise ValueError
            take()
            return v
        if t in ("up", "down"):
            if peek() != "(":
                raise ValueError
            v = atom()
            return Fraction(-((-v.numerator) // v.denominator) if t == "up" else v.numerator // v.denominator)
        if t in known:
            return known[t]
        if t[0].isdigit() and Fraction(t) in ok:
            return Fraction(t)
        raise ValueError

    def times():
        v = atom()
        while peek() in ("*", "/"):
            op, w = take(), atom()
            v = v * w if op == "*" else v / w
        return v

    def plus():
        v = times()
        while peek() in ("+", "-"):
            op, w = take(), times()
            v = v + w if op == "+" else v - w
        return v
    try:
        v = plus()
    except (ValueError, ZeroDivisionError):
        return None
    return v if at[0] == len(parts) else None


def shown(value, places=None):
    """A value for the screen, rounded once, half away from zero: ("1234.50", False), the second part true when it was rounded."""
    p = D["places_shown"] if places is None else places
    n, d = abs(value.numerator) * 10 ** p, value.denominator
    q = (2 * n + d) // (2 * d)
    whole, part = divmod(q, 10 ** p)
    text = str(whole) if value.denominator == 1 else f"{whole}.{part:0{p}d}" if p else str(whole)
    return ("-" if value < 0 and q else "") + text, Fraction(q, 10 ** p) != abs(value)


# ---- the job ----
def start(question, docs, place, member="crux", decimal=None, testing=False, pack=None, kept=None, home="."):
    """decimal: the documents' decimal sign, or None to see it from the text itself; home (home_decimal) counts when the text shows none. A new job as plain data (kept: what keep() gave for the same documents, so they are not read again), or {"ok": False, "why"}."""
    ok, why = may_run(member, place, testing, pack)
    if not ok:
        return {"ok": False, "why": why}
    if not question.strip():
        return {"ok": False, "why": "question_needed"}
    ps = passages(docs)
    if not ps:
        return {"ok": False, "why": "documents_needed"}
    if len(ps) > D["passages_max"]:
        return {"ok": False, "why": "too_long"}
    decimal = decimal or own_decimal([question] + [p["text"] for p in ps], home)
    if place == "lynkomni_server" and member == "crux":
        pack["running"] += 1
    left_out = [p["n"] for p in ps if orders_in(p["text"])]
    job = {"ok": True, "state": "reading", "question": question.strip(), "decimal": decimal, "passages": ps, "left_out": left_out,
            "place": place, "kept": bool(kept and kept["facts"] and kept["print"] == _print(ps, decimal)), "read_to": 0, "calls": 0, "ms": 0, "facts": [], "asks": None}
    if job["kept"]:
        job["facts"] = [dict(f) for f in kept["facts"]]
    return job


def _print(ps, decimal):
    """The fingerprint of documents: one changed letter gives another."""
    return hashlib.sha256("\x00".join([decimal] + [p["doc"] + "\n" + p["text"] for p in ps]).encode("utf-8")).hexdigest()


def keep(job, kept=None):
    """Read once: the checked figures of these documents, to hand to start() for the next question about them. Kept with the document,
    encrypted like it and deleted with it."""
    mark = _print(job["passages"], job["decimal"])
    facts = list(kept["facts"]) if kept and kept["print"] == mark else []
    facts += [f for f in job["facts"] if f not in facts]
    return {"print": mark, "facts": facts[:D["facts_max"]]}


def _json(text):
    """The last whole JSON object in a model's reply (notes may stand before it), or {}."""
    j = text.rfind("}")
    i = text.rfind("{", 0, j + 1)
    while i >= 0:
        try:
            v = json.loads(text[i:j + 1])
            return v if isinstance(v, dict) else {}
        except ValueError:
            i = text.rfind("{", 0, i)
    return {}


def _open(job):
    return [p for p in job["passages"] if p["n"] not in job["left_out"]]


def _show(ps):
    return "\n".join(f"[{p['n']}] {p['text']}" for p in ps)


def _say(kind, n, job, **v):
    v = {"question": job["question"], **{k: str(x) for k, x in v.items()}}
    slow = kind in ("sum", "words") and n >= D["quick"]
    return {"kind": kind, "try": n, "careful": slow, "system": RIAN["prompts"]["system"], "user": re.sub(r"\{\{(\w+)\}\}", lambda m: v[m.group(1)], RIAN["prompts"][kind]) + (RIAN["prompts"]["careful"] if slow else "")}


def _near(job, a):
    """All the passages, or in a long text the ones sharing most words with what is asked."""
    ps = _open(job)
    if len(ps) > D["chunk_passages"]:
        want = set(re.findall(r"\w{4,}", (a["ask"] + " " + job["question"]).lower()))
        ps = sorted(sorted(ps, key=lambda p: (-len(want & set(re.findall(r"\w{4,}", p["text"].lower()))), p["n"]))[:D["chunk_passages"]], key=lambda p: p["n"])
    return ps


def _named(ps, n, holds):
    """The passage a reply names. A wrong number (a model often writes an article's or an invoice's own number) is put right only when exactly
    one of the passages holds what was given; otherwise None."""
    n = int(n) if isinstance(n, str) and re.fullmatch(r"[0-9]{1,6}", n) else n
    p = next((p for p in ps if p["n"] == n), None)
    if p is not None and holds(p):
        return p
    found = [p for p in ps if holds(p)]
    return found[0] if len(found) == 1 else None


_UNSPACED = re.compile("[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]")


def _start(w):
    """A word starts there; in writing without spaces it may stand anywhere."""
    return ("" if _UNSPACED.search(w) else r"(?<!\w)") + re.escape(w)


def _two_prices(job, a):
    """The passages shown with a thing asked that hold both a buying and a selling price."""
    def has(p, words):
        t = p["text"].lower()
        return any(re.search(_start(w), t) for w in words)
    return [p for p in _near(job, a) if has(p, D["buy_words"]) and has(p, D["sell_words"]) and len(set(numbers_in(p["text"], job["decimal"]))) > 1]


def _plain_marks(t):
    return t.translate({0x2018: "'", 0x2019: "'", 0x201C: '"', 0x201D: '"'})


_AMOUNT = re.compile("|".join(_start(_plain_marks(w)) + ("" if _UNSPACED.search(w) else r"(?!\w)") for w in D["amount_words"]))   # "how many": a number is asked for


def asks_amount(text):
    """Whether a text asks "how many" or "how much", in any finished language."""
    return bool(_AMOUNT.search(_plain_marks(text.lower())))
_PARTS = {int(n): re.compile("|".join(_start(_plain_marks(w.lower())) + ("" if _UNSPACED.search(w) else r"(?!\w)") for w in ws)) for n, ws in D["part_words"].items()}


def ask_model(job):
    """The next prompt as {"kind", "system", "user", "try"}, or None when the job is finished."""
    if job["state"] in ("done", "stopped"):
        return None
    if job["asks"] is None:
        return _say("plan", 0, job, asks_max=D["asks_max"])
    if job["state"] == "reading":
        return _say("read", 0, job, passages=_show(_open(job)[job["read_to"]:job["read_to"] + D["chunk_passages"]]))
    a = next(a for a in job["asks"] if a["outcome"] is None)
    two = a["kind"] == "number" and bool(_two_prices(job, a))
    n = len(a.get("sides", []))
    if two and (n < D["sides"] or n == D["sides"] and a["sides"][0] != a["sides"][1]):   # two that differ: a third one, asked from the other side of the counter
        return dict(_say("side" if n < D["sides"] else "side_shop", n, job, ask=a["ask"], passages=_show(_near(job, a))), careful=n > 0)
    if "rest" in a and "back" not in a:
        t = _best_tries(a)[0]
        return dict(_say("rest", len(a["rest"]), job, ask=a["ask"], passages=_show(_near(job, a)), facts="\n".join(f"F{i + 1} = {f['value']} ({f['name']})" for i, f in enumerate(job["facts"])), sum=t["sum"], rest="; ".join(f"{v} ({line})" for v, line in _rest(job, a))), careful=not a["rest"])
    if "back" in a:
        best = _best_tries(a)
        ways = "\n".join(f"{'ABCD'[i]}: " + " ".join(x for x in (shown(Fraction(k))[0], _agreed_unit(best)) if x) for i, k in enumerate(_turned(job, a)))
        return dict(_say("back", len(a["back"]), job, ask=a["ask"], passages=_show(_near(job, a)), ways=ways), careful=True)
    if "choose" in a:
        one, two_ = _two_sums(a) if not a["choose"] else _two_sums(a)[::-1]  # the second model sees them the other way round
        apart = sorted(_used(job, [one]) ^ _used(job, [two_]), key=lambda v: (Fraction(v), v))
        named = [next((f"{v} ({f['name']})" for f in job["facts"] if f["value"] == v), v) for v in apart if v not in ("1", "100")]
        p = dict(_say("choose", len(a["choose"]) + (2 if "again" in a else 0), job, ask=a["ask"], passages=_show(_near(job, a)), facts="\n".join(f"F{i + 1} = {f['value']} ({f['name']})" for i, f in enumerate(job["facts"])), a=one["sum"], b=two_["sum"], differ="; ".join(named) or "nothing: they put the same figures together in another way"), careful=bool(a["choose"]))
        p["user"] += _months_note(job, a)
        return p
    if a["kind"] == "number":
        facts = "\n".join(f"F{i + 1} = {f['value']} ({f['name']}, passage {f['passage']})" for i, f in enumerate(job["facts"]) if not _other_price(job, a, f)) or "(none)"
        p = _say("sum", len(a["tries"]), job, ask=a["ask"], facts=facts, passages=_show(_near(job, a)))
        if two:
            known = _agreed_prices(a)
            p["user"] += RIAN["prompts"]["counts"].replace("{{prices}}", " and ".join(known)) if known else RIAN["prompts"]["two_prices"]
        p["user"] += _months_note(job, a)
        if a.get("step"):
            p["user"] += RIAN["prompts"]["step"].replace("{{step}}", a["step"])
        if a.get("spell"):
            p["user"] += RIAN["prompts"]["spell"].replace("{{loose}}", a["spell"])
        return p
    return _say("words", len(a["tries"]), job, ask=a["ask"], passages=_show(_near(job, a)))


def take(job, reply, ms=0):
    """Puts the model's reply to ask_model() into the job, after checking it (ms: how long the model worked). Changes the job and returns it."""
    want = ask_model(job)
    if want is None:
        return job
    job["calls"] += 1
    job["ms"] += ms
    r = _json(reply)
    if want["kind"] == "plan":
        asks = [x for x in r.get("asks", []) if isinstance(x, dict) and isinstance(x.get("ask"), str) and x["ask"].strip()] if isinstance(r.get("asks"), list) else []
        asks = asks[:D["asks_max"]] or [{"ask": job["question"], "kind": "words"}]
        job["asks"] = [{"ask": x["ask"].strip(), "kind": "number" if x.get("kind") == "number" or _AMOUNT.search(_plain_marks(x["ask"].lower())) else "words", "tries": [], "outcome": None} for x in asks]
        if job["kept"] or not any(a["kind"] == "number" for a in job["asks"]) or not _open(job):
            job["state"] = "working"
    elif want["kind"] == "read":
        chunk = _open(job)[job["read_to"]:job["read_to"] + D["chunk_passages"]]
        for f in r.get("facts", []) if isinstance(r.get("facts"), list) else []:
            if len(job["facts"]) >= D["facts_max"] or not isinstance(f, dict) or not isinstance(f.get("name"), str):
                continue
            v = _one_number(str(f.get("value", "")), job["decimal"])
            p = _named(chunk, f.get("passage"), lambda p: v in numbers_in(p["text"], job["decimal"]) or _said_in_words(v, p["text"])) if v is not None else None
            if p is None:
                continue                                                     # not in the document: never kept
            fact = {"name": _SPACES.sub(" ", f["name"]).strip()[:120], "value": _plain(v), "passage": p["n"]}
            if fact not in job["facts"]:
                job["facts"].append(fact)
        job["read_to"] += D["chunk_passages"]
        if job["read_to"] >= len(_open(job)):
            job["state"] = "working"
            if not job["facts"]:
                job["facts"] = _own_reading(job)
    else:
        a = next(a for a in job["asks"] if a["outcome"] is None)
        if want["kind"] in ("side", "side_shop"):
            _side(job, a, r)
        elif want["kind"] == "choose":
            _choose(job, a, _one_sum(job, r))
        elif want["kind"] == "back":
            said = str(r.get("right", "")).strip().upper()
            read = re.match(r"[^A-Z]*([ABCD])(?![A-Z])", said)
            a["back"].append(read is not None and _turned(job, a)["ABCD".index(read[1]):][:1] == [_best(a)])
            if read is not None or len(a["back"]) > 1:                       # a reply that names no letter says nothing: it is asked for once more
                a.update(outcome="answered" if a["back"][-1] else "unsure", why=None if a["back"][-1] else "tries_differ")
        elif want["kind"] == "rest":
            key = _rounded_like(_best_tries(a), _one_sum(job, r))
            if key == _best_tries(a)[0]["key"] and not _weighed(job, a, r):
                key = "bad"                                                  # "nothing is missing" without a word about each number says nothing
            a["rest"].append(key)
            if key == _best_tries(a)[0]["key"]:
                a.update(outcome="answered", why=None)
            elif key != "bad" or len(a["rest"]) > 1:
                a.update(outcome="unsure", why="left_out")
        else:
            t = _try_sum(job, r) if a["kind"] == "number" else _try_words(job, r)
            if "sum" in t and not set(_agreed_prices(a)) <= _used(job, [t]):
                t = {"key": "side", "sum": t["sum"], "unit": ""}              # not the price that counts here: said to be so and left out of the vote
            step = _only_a_step(a, t)
            loose = _loose(job, r) if a["kind"] == "number" and t["key"] == "bad" and a.get("spelled", 0) < D["spell_max"] else []
            a.pop("step", None)
            a.pop("spell", None)
            if loose:
                a.update(spell=" and ".join(loose), spelled=a.get("spelled", 0) + 1)   # a result from the head is no sum: that model writes it out once more
            elif step:
                a.update(step=t["sum"], stepped=True)                        # asked once more, with nothing counted for or against
            else:
                a["tries"].append(t)
                _same_but_rounded(a)
                _settle(a)
            _look_again(job, a)
            if a["outcome"] == "unsure" and a["why"] == "tries_differ" and not job["kept"] and _two_sums(a):
                a.update(outcome=None, why=None, choose=[])
        _put_back(job, a)
        _rule_first(job, a)
        _words_back(job, a)
        _twice(job, a)
        if job["kept"] and a["kind"] == "number" and a["outcome"] in ("unsure", "not_in_documents"):
            job.update(kept=False, state="reading", read_to=0)              # the kept figures were not enough: read again for this question
            a.update(outcome=None, why=None, tries=[])
            a.pop("rest", None)
    if job["calls"] >= D["calls_max"] or job["place"] == "lynkomni_server" and job["ms"] >= RIAN["selling"]["server_seconds_max"] * 1000:
        job["asks"] = job["asks"] or [{"ask": job["question"], "kind": "words", "tries": [], "outcome": None}]
        for a in job["asks"]:
            if a["outcome"] is None:
                a.update(outcome="unsure", why="budget")
                _words_back(job, a)
    if job["asks"] is not None and all(a["outcome"] for a in job["asks"]):
        job["state"] = "done"
    return job


def _said_in_words(v, text):
    """Whether a passage says this whole number from two to twelve as a word of any finished language ("four stones")."""
    low = _plain_marks(text.lower())
    return v.denominator == 1 and 2 <= v <= 12 and any(re.search(_start(_plain_marks(w)) + ("" if _UNSPACED.search(w) else r"(?!\w)"), low) for w in D["number_words"][int(v) - 2])


def _one_number(text, decimal):
    """The number in "230,000 RWF" or "25 %"; None when a text holds none or several."""
    v = number(text, decimal)
    if v is None:
        found = numbers_in(text, decimal)
        v = found[0] if len(found) == 1 else None
    return v


def _percent_here(t, a, b):
    """Whether the number standing at a to b is a percent: "10%", "10 percent", and "%10" or "asilimia 10" as some languages write it."""
    if t[b:].lstrip(" \u00a0\u202f\u200e\u200f\u061c").startswith(tuple(D["percent_words"])):
        return True
    before = t[:a].rstrip(" \u00a0\u202f\u200e\u200f\u061c")
    word = next((w for w in D["percent_first"] if before.endswith(w)), "")
    return bool(word) and not re.search(r"[0-9][ \u00a0\u202f]*$", before[:len(before) - len(word)])   # in "10% 20 bags" the sign belongs to the 10


def percents_in(text, decimal=".", most=100):
    """The percents standing in a text, each once and in their order."""
    t = digits(text).lower()
    other = "," if decimal == "." else "."                                   # "2,5 %" is never anything but two and a half
    vs = [v if (v := number(m.group(), decimal)) is not None else number(m.group(), other) for m in _NUM.finditer(t) if _percent_here(t, *m.span())]
    return list(dict.fromkeys(v for v in vs if v is not None and v <= most))


def _percents(text, decimal):
    """What a percent standing in a text may be written as in a sum: 5 percent as 0.05, 1.05 and 0.95."""
    out = [x for v in percents_in(text, decimal) for x in (v / 100, 1 + v / 100, 1 - v / 100)]
    low = _plain_marks(text.lower())                                         # "a quarter more" may be written as 1.25 or 25%
    for n, vs in ((2, (50,)), (4, (25, 75, Fraction(1, 4), Fraction(3, 4), Fraction(5, 4)))):
        out += [Fraction(v) for v in vs] if _PARTS[n].search(low) else []
    return out


def _percent_off_a_price(job, s):
    """900 minus 15 percent written as 900 - 15/100: a share taken from a price as if it were money. Cents beside euros (5 + 50/100) stay."""
    facts = job["facts"]

    def share(n):
        f = facts[n - 1]
        t = digits(next(p["text"] for p in job["passages"] if p["n"] == f["passage"])).lower()
        ends = [_percent_here(t, *m.span()) for m in _NUM.finditer(t) if (v := number(m.group().rstrip(".,'\u2019"), job["decimal"])) is not None and _plain(v) == f["value"]]
        return bool(ends) and all(ends)
    return any(share(int(m[2])) and not share(int(m[1])) for m in re.finditer(r"(?<!/)F([0-9]+)[-+]\(?F([0-9]+)/100(?![0-9.]|\)*\*)", re.sub(r"\s", "", s)))


_MONTHS = {w: i for i, words in enumerate(D["month_words"]) for w in words}
_MONTH = re.compile("|".join(_start(w) + ("" if _UNSPACED.search(w) else r"(?![0-9])" if len(w) > 5 else r"(?!\w)") for w in sorted(_MONTHS, key=lambda w: (-len(w), w))))


def _months_in(text):
    """[(the match, number of the month)] for every month a text names, letter for letter in its own places."""
    low = "".join(c.lower() if len(c.lower()) == 1 else c for c in text)
    return [(m, _MONTHS[m.group()]) for m in _MONTH.finditer(low) if not (m.group() in D["month_capital"] and text[m.start()].islower())]


def months_between(text):
    """[(first name, last name, numbers of the months)] for each two months named one after the other in a sentence, both included ("février à juillet").
    Not when days or two different years stand beside them: then whole months are not what is meant."""
    out = []
    for line in re.split(r"[.!?;\n\u3002\u061f\u0964\u1362]", text):
        t = line
        low = "".join(c.lower() if len(c.lower()) == 1 else c for c in t)    # letter for letter, so a place in one is the same place in the other
        found = [m for m in _MONTH.finditer(low) if not (m.group() in D["month_capital"] and t[m.start()].islower())]
        for a, b in zip(found, found[1:]):
            i, j = _MONTHS[a.group()], _MONTHS[b.group()]
            beside = re.findall(r"[0-9]+", digits(t[max(0, a.start() - 4):a.start()] + " " + t[a.end():b.start()] + " " + t[b.end():b.end() + 6]))
            if i != j and all(len(x) == 4 for x in beside) and len(set(beside)) <= 1:
                out.append((t[a.start():a.end()], t[b.start():b.end()], [(i + k) % 12 for k in range((j - i) % 12 + 1)]))
    return out


_HALVES = {w: k for k, ws in D["day_halves"].items() for w in ws}
_HALF = "|".join(re.escape(w) for w in sorted(_HALVES, key=lambda w: (-len(w), w)))        # before or after noon, in every language, before the time (오후 7:00) or after it (7:00 μ.μ.)
_BIDI = "\u200e\u200f\u061c"
_CLOCK = rf"(?:({_HALF})\s?)?([0-9]{{1,2}})(?:([:h])([0-9]{{2}}))?[\s{_BIDI}]?({_HALF}|uhr|h)?(?![\w%])"
_SPAN = re.compile(r"(?<![0-9:.,\w])" + _CLOCK + r"([^0-9.;!?,\n]{1,12}?)(?<![\w])" + _CLOCK)


_SHORTS = {w: i + 1 for i, words in enumerate(D["month_short"]) for w in words}
_SHORT = "(" + "|".join(re.escape(w) for w in sorted(_SHORTS, key=lambda w: (-len(w), w))) + r")(?![^\W\d_])[.\u0970\u05f3]?"
_GAP = r"[\s,\u060c\u200e\u200f\u061c]"                                            # what may stand between the parts of a day, with the marks of writing from the right
_SHORT_DAY = [(re.compile(r"(?<![0-9.,/-])([0-9]{1,2})[.\s-]+(?:de\s+|\u05d1)?" + _SHORT + r"(?:-|" + _GAP + r"*)(?:de\s+)?([0-9]{4})(?![0-9])"), (3, 2, 1)),
              (re.compile(r"(?<![^\W\d_])" + _SHORT + r"\s+([0-9]{1,2})" + _GAP + r"+([0-9]{4})(?![0-9])"), (3, 1, 2)),
              (re.compile(r"(?<![0-9])([0-9]{4})[.\s]+" + _SHORT + r"\s+([0-9]{1,2})(?![0-9])"), (1, 2, 3))]


def _day(y, m, d):
    if 2400 < y < 2700:
        y -= 543                                                              # the years of Thailand: 2569 is 2026
    if not 1800 <= y < 2400:
        return None                                                           # another calendar, or no year at all
    try:
        return datetime.date(y, m, d).isoformat()
    except ValueError:
        return None


def _nearest(month, day, today):
    """A day written without its year is the one nearest to today."""
    here = datetime.date.fromisoformat(today)
    days = [d for d in (_day(here.year + k, month, day) for k in (1, 0, -1)) if d]
    return min(days, key=lambda d: abs((datetime.date.fromisoformat(d) - here).days), default=None)


def days_in(text, today=None):
    """Every calendar day written in a text: 1 March 2027, March 1, 2027, 2027-03-01, 1.3.2027 or 2027年3月1日. 03/04/2027 can be two days, so it is none.
    With today, also days without a year: 3 January is then the one nearest to today."""
    t = digits(text)
    low = "".join(c.lower() if len(c.lower()) == 1 else c for c in t)
    out = []
    for m in re.finditer(r"(?<![0-9])([0-9]{4})\s*[-/.\u5e74\ub144]\s*([0-9]{1,2})\s*[-/.\u6708\uc6d4]\s*([0-9]{1,2})(?![0-9])", t):
        out.append(_day(int(m[1]), int(m[2]), int(m[3])))
    for m in re.finditer(r"(?<![0-9.,/-])([0-9]{1,2})[\s\u200e\u200f\u061c]*([-/.])\s*([0-9]{1,2})[\s\u200e\u200f\u061c]*\2\s*([0-9]{4})(?![0-9])", t):
        a, b, y = int(m[1]), int(m[3]), int(m[4])
        out.append(_day(y, b, a) if a > 12 or a == b or m[2] == "." else _day(y, a, b) if b > 12 else None)
    for m in _MONTH.finditer(low):
        if low[m.start()].isdigit():
            continue                                                          # 3月 stands in the first form
        month = _MONTHS[m.group()] + 1
        before, after = re.search(r"(?<![0-9])([0-9]{1,2})(?:er|re|st|nd|rd|th|\u00ba|\u00aa|\u06cc)?[.\s,-]*(?:[^\W\d_]{1,3}\s+)?$", low[max(0, m.start() - 12):m.start()]), low[m.end():m.end() + 24]
        first, x = re.search(r"(?<![0-9])([0-9]{4})" + (r"\.?" if t[m.start()].islower() else "") + r"\s+$", low[max(0, m.start() - 12):m.start()]), re.match(r"\s+([0-9]{1,2})(?![0-9]|[.,][0-9])", after)
        if first and x:                                                       # "2026 Ukuboza 28", as Kinyarwanda, Pashto and Sindhi write it
            out.append(_day(int(first[1]), month, int(x[1])))
            continue
        y = re.match(r"(?:-|\w{0,6}[.,\u060c\s]*)(?:\w{1,3}\s+)?([0-9]{4})(?![0-9])", after)
        if before and y:
            out.append(_day(int(y[1]), month, int(before[1])))
            continue
        x = re.match(r"\w{0,6}[.\s]*([0-9]{1,2})(?:st|nd|rd|th)?[.,\s]+([0-9]{4})(?![0-9])", after)
        if x:
            out.append(_day(int(x[2]), month, int(x[1])))
            continue
        x = today and (before or re.match(r"\w{0,6}[.\s]*([0-9]{1,2})(?:st|nd|rd|th)?\s*(?=$|[.,;:!?)\u2013-]|(?:to|until|till|through)\b)", after))
        if x:
            out.append(_nearest(month, int(x[1]), today))
    for shape, (y, k, d) in _SHORT_DAY:
        out += [_day(int(m[y]), _SHORTS[m[k]], int(m[d])) for m in shape.finditer(low)]
    for m in re.finditer(r"(?<![0-9\u5e74\ub144])(?<![\u5e74\ub144]\s)([0-9]{1,2})\s*[\u6708\uc6d4]\s*([0-9]{1,2})\s*[\u65e5\uc77c]", t) if today else ():
        out.append(_nearest(int(m[1]), int(m[2]), today))
    return list(dict.fromkeys(d for d in out if d))


_TO = r"(?:\s*[-\u2013\u2014]\s*|\s+(?:" + "|".join(sorted(map(re.escape, D["to_words"]), key=lambda w: (-len(w), w))) + r")\s+)"
_SPREAD = [re.compile(r"(?<![0-9.,:/-])([0-9]{1,2})(\.|er|st|nd|rd|th)?(" + _TO + r")([0-9]{1,2})(?:\.|er|st|nd|rd|th)?\s+(?:[^\W\d_]{1,3}\s+)?(" + _MONTH.pattern + ")", re.I),
           re.compile("(" + _MONTH.pattern + r")\s+([0-9]{1,2})(" + _TO + r")([0-9]{1,2})(?![0-9:.,]?[0-9])", re.I)]


def _spread(text):
    """"3 to 12 March" as "3 March to 12 March", and "March 3-12" as "March 3 - March 12": then both days can be read."""
    t = digits(text)
    t = _SPREAD[0].sub(lambda m: m.group()[:m.end(1) - m.start()] + " " + m[5] + m.group()[m.start(3) - m.start():] if int(m[1]) < int(m[4]) else m.group(), t)
    return _SPREAD[1].sub(lambda m: m.group()[:m.start(4) - m.start()] + m[1] + " " + m[4] if int(m[2]) < int(m[4]) else m.group(), t)


@functools.lru_cache(maxsize=64)
def day_gaps(question, texts):
    """[(earlier day, later day, days between them)] a sum may need: from a day of the question to the days of the passages, and between two days of
    one sentence. A day is (year or None, month, day). Without any year the count must be the same in every year, or it is left out."""
    question, texts = _spread(question), [_spread(t) for t in texts]
    sentences = [x for t in (question, *texts) for x in re.split(r"[!?;\n\u3002\u061f\u0964\u1362]|(?<!\s[0-9])(?<!\s[0-9]{2})\.(?=\s+[^\W\d_a-z])", t)]
    full = [d for t in (question, *texts) for d in days_in(t)]
    counted = []
    for anchor in full[:1] or ("2027-07-01", "2028-07-01"):
        base = anchor if full else next(iter(d for t in (question, *texts) for d in days_in(t, anchor)), anchor)
        asked = days_in(question, base)
        pairs = [(a, b) for a in asked for t in texts for b in days_in(t, base)]
        for x in sentences:
            ds = days_in(x, base)
            pairs += [(ds[0], ds[1])] if len(ds) == 2 else []
        rows = []
        for a, b in pairs:
            one, two = sorted((a, b))
            n = (datetime.date.fromisoformat(two) - datetime.date.fromisoformat(one)).days
            say = lambda d: (int(d[:4]) if full else None, int(d[5:7]), int(d[8:]))  # noqa: E731
            if n and (say(one), say(two), n) not in rows:
                rows.append((say(one), say(two), n))
        counted.append(rows)
    return [r for r in counted[0] if all(r in x for x in counted)][:D["days_max"]]


def clock_spans(text):
    """[(as it stands there, first, second, hours)] for two clock times named one after the other ("7 pm to 6 am", "19:00-06:00", "de 19 h à 6 h", "von 19 bis 6 Uhr"):
    how many hours lie between them, over midnight when the second is earlier. Only times that show they are times; one bare number beside a price is none."""
    out, t = [], digits(text)
    low = "".join(c.lower() if len(c.lower()) == 1 else c for c in t)
    def minute(half, h, sign, m, mark):
        h, m, half = int(h), int(m or 0), _HALVES.get(half or mark, "")
        if h > 24 or m > 59 or h == 24 and m or half in ("am", "pm") and not 1 <= h <= 12:
            return None
        return ((h % 12 + 12 * (half == "pm")) if half in ("am", "pm") else h) * 60 + m
    for g in _SPAN.finditer(low):
        a, b = g.groups()[:5], g.groups()[6:11]
        if not ((a[0] or a[2] or a[4]) and (b[0] or b[2] or b[4]) or b[4] == "uhr"):
            continue
        one, two = minute(*a), minute(*b)
        if one is None or two is None or (one - two) % 1440 == 0:
            continue
        out.append((text[g.start():g.end()], text[g.start():g.start(6)].strip(), text[g.end(6):g.end()].strip(), Fraction((two - one) % 1440, 60)))
    return out


def _day_gaps(job, a):
    return day_gaps(job["question"], tuple(p["text"] for p in _near(job, a)))


def _months_note(job, a):
    seen = {}
    for t in [job["question"]] + [p["text"] for p in _near(job, a)]:
        for one, two, m in months_between(t):
            seen.setdefault((m[0], m[-1]), (one, two, m))
    out = ""
    for x, y, m in list(seen.values())[:2]:
        v = {"from": x, "to": y, "n": str(len(m)), "list": ", ".join(D["months"][k] for k in m)}
        out += re.sub(r"\{\{(\w+)\}\}", lambda g: v[g.group(1)], RIAN["prompts"]["months"])  # noqa: B023
        change = {k: t[at.start():at.end()] for t in [p["text"] for p in _near(job, a)] for at, k in _months_in(t) if k in m[1:-1]}
        if len(change) == 1:                                                  # "from May it rises": how many months lie on each side of it
            k, name = next(iter(change.items()))
            n = m.index(k)
            v = {"from": x, "change": name, "before": str(n), "after": str(len(m) - n), "first": ", ".join(D["months"][q] for q in m[:n]), "then": ", ".join(D["months"][q] for q in m[n:])}
            out += re.sub(r"\{\{(\w+)\}\}", lambda g: v[g.group(1)], RIAN["prompts"]["months_split"])  # noqa: B023
    for x, y, n in list(dict.fromkeys((x, y, _plain(h)) for t in [job["question"]] + [p["text"] for p in _near(job, a)] for _, x, y, h in clock_spans(t) if h.denominator in (1, 2, 4)))[:2]:
        v = {"from": x, "to": y, "n": n}
        out += re.sub(r"\{\{(\w+)\}\}", lambda g: v[g.group(1)], RIAN["prompts"]["hours"])  # noqa: B023
    for one, two, n in _day_gaps(job, a):
        name = lambda d: f"{d[2]} {D['months'][d[1] - 1]}" + (f" {d[0]}" if d[0] else "")  # noqa: E731
        v = {"from": name(one), "to": name(two), "n": str(n), "both": str(n + 1)}
        out += re.sub(r"\{\{(\w+)\}\}", lambda g: v[g.group(1)], RIAN["prompts"]["days"])  # noqa: B023
    for word, n, _ in _parts(job, a)[:2]:
        out += RIAN["prompts"]["parts"].replace("{{word}}", word).replace("{{how}}", "/ 2" if n == 2 else f"/ {n}, times how many of these parts are meant")
    return out


def _parts(job, a):
    """Half, a third, a quarter said as words in the passages nearest to what is asked: [(the word as it stands there, 2, 3 or 4, its line)]."""
    out = []
    for p in _near(job, a):
        for line in p["text"].split("\n"):
            low = _plain_marks(line.lower())
            for n in (2, 3, 4):
                m = _PARTS[n].search(low)
                if m and all(k != n for _, k, _ in out):
                    out.append((line[m.start():m.end()] if len(low) == len(line) else m.group(), n, line.strip()[:120]))
    return out


def _takes_part(job, s, n):
    """Whether a sum takes a half, a third or a quarter of something, whatever way it is written."""
    s = re.sub(r"\s", "", s)
    s = re.sub(r"F([0-9]+)", lambda m: job["facts"][int(m[1]) - 1]["value"] if 0 < int(m[1]) <= len(job["facts"]) else m.group(), s)
    ways = {2: r"/2(?![0-9.])|(?<![0-9.])0?\.50?(?![0-9])|(?<![0-9.])50(?:\.0+)?/100", 3: r"/3(?![0-9.])|\.33|\.66|\.67|(?<![0-9.])(?:33|66|67)", 4: r"/4(?![0-9.])|\.25|\.75|(?<![0-9.])(?:25|75)/100"}
    return re.search(ways[n], s) is not None


def _is_sum(s):
    """A text that is nothing but a sum with figures."""
    return re.fullmatch(r"[F0-9+*/().,%\s\u00d7\u00f7\u2212\u2013-]+(?:(?:up|down)[F0-9+*/().,%\s\u00d7\u00f7\u2212\u2013-]*)*", s) is not None and "F" in s


def _tidy(s):
    """A sum as models often write it: thousands marked with commas, a percent sign, printed signs, and its own result after an equals sign."""
    s = digits(s).translate({0xD7: "*", 0xF7: "/", 0x2212: "-", 0x2013: "-"}).split("=")[0].strip()
    s = re.sub(r"(?<![0-9.,A-Z])[0-9]{1,3}(?:,[0-9]{3})+(?![0-9,])", lambda m: m.group().replace(",", ""), s)
    return re.sub(r"(F[0-9]+|(?<![0-9.A-Z])[0-9]+(?:\.[0-9]+)?)\s*%", r"(\1/100)", s)


def _own_reading(job):
    """When the model read no figure at all: every number of the passages, named by the line it stands in."""
    out = []
    for p in _near(job, {"ask": ""}):
        for line in p["text"].split("\n"):
            for v in numbers_in(line, job["decimal"]):
                f = {"name": line[:120], "value": _plain(v), "passage": p["n"]}
                if f not in out and len(out) < D["facts_max"]:
                    out.append(f)
    return out


def _plain(v):
    """A fraction read from a document, written with a full stop as its decimal sign."""
    k = 0
    while v.denominator != 1 and (v * 10 ** k).denominator != 1:
        k += 1
    n = abs(int(v * 10 ** k))
    t = str(n) if not k else f"{n // 10 ** k}.{n % 10 ** k:0{k}d}"
    return "-" + t if v < 0 else t


def _standing(job):
    """The numbers a sum may write out: those of the question and of the passages shown with it, and how many months lie between two names."""
    a = next(a for a in job["asks"] if a["outcome"] is None)
    return [Fraction(n) for n in D["counts"]] + [v for t in [job["question"]] + [p["text"] for p in _near(job, a)] for v in numbers_in(t, job["decimal"]) + _percents(t, job["decimal"]) + [s[3] for s in clock_spans(t)]] + [Fraction(x) for _, _, n in _day_gaps(job, a) for x in (n, n + 1)]


def _unit(job, r):
    """The unit a try names, only when it stands as a whole word in the question or the passages shown with it; otherwise ""."""
    u = _SPACES.sub(" ", r["unit"]).strip() if isinstance(r.get("unit"), str) else ""
    if not u or len(u) > D["unit_chars"] or re.search(r"[0-9]", digits(u)):
        return ""
    a = next(a for a in job["asks"] if a["outcome"] is None)
    for t in [job["question"]] + [p["text"] for p in _near(job, a)]:
        t = _SPACES.sub(" ", t)
        at = t.find(u)
        while at >= 0:
            before, after = t[at - 1:at] if at else "", t[at + len(u):at + len(u) + 1]
            if not (before.isalpha() and u[0].isalpha()) and not ((after.isalpha() or after in tuple("0123456789²³")) and u[-1].isalpha()):
                return u
            at = t.find(u, at + 1)
    return ""


def _agreed_unit(tries):
    """The unit beside an answer: at least unit_tries of the agreeing tries name it and none names another; a doubt shows no unit."""
    named = [t["unit"] for t in tries if t["unit"]]
    return named[0] if len(named) >= D["unit_tries"] and len(set(named)) == 1 else ""


def _bare_percent(job, s):
    """A sum that multiplies by a figure read as a percent and has no 100 anywhere: 18 percent taken as 18 times."""
    used = {int(x) for x in re.findall(r"F([0-9]+)", s)}
    names = [job["facts"][i - 1]["name"].lower() for i in used if 0 < i <= len(job["facts"])]
    return "*" in s and not re.search(r"(?<![A-Z0-9.])100(?![0-9.])", s) and any(w in n for n in names for w in D["percent_words"])


_CLOCK = [re.compile(x, re.S) for x in (
    r"(?<![0-9.,])([0-9]{1,3})\s*(?:%s)(?![^\W\d_])\.?\s*(?:[^\W\d_]{1,6}\s*|[,\u060c]\s*)?([0-9]{1,2})\s*(?:%s)(?![^\W\d_])",
    r"(?<![0-9.,])([0-9]{1,3})\s*(?:%s)([0-9]{1,2})\s*(?:%s)",
    r"(?<![^\W\d_])(?:%s)\s*([0-9]{1,3})\s*(?:[^\W\d_]{1,6}['\u2019\s]\s*|[,\u060c]\s*)?(?:%s)\s*([0-9]{1,2})(?![0-9])")]
_CLOCK = [re.compile(x.pattern % tuple("|".join(map(re.escape, D[k])) for k in ("hour_words", "minute_words")), re.S) for x in _CLOCK]


def _minutes_beside(text):
    """{hours: minutes} for each time written as hours and minutes ("7 hours and 20 minutes", "7小时20分钟", "saa 7 na dakika 20"), when that number of
    hours stands only once in the text."""
    t = digits(text).lower()
    out = {}
    for c in _CLOCK:
        for m in c.finditer(t):
            hours, minutes = int(m[1]), int(m[2])
            if 0 < minutes < 60 and len(re.findall(r"(?<![0-9.,])0*%d(?![0-9]|[.,][0-9])" % hours, t)) == 1:
                out[str(hours)] = minutes
    return out


def _with_minutes(job, s):
    """The sum with the minutes beside its hours: a time of 7 hours and 20 minutes is never counted as 7 hours. A sum that uses the minutes stays."""
    used = _used(job, [{"sum": s}])

    def put(m):
        f = job["facts"][int(m[1]) - 1] if 0 < int(m[1]) <= len(job["facts"]) else None
        minutes = _minutes_beside(next(p["text"] for p in job["passages"] if p["n"] == f["passage"])).get(f["value"]) if f else None
        return m.group() if minutes is None or str(minutes) in used else f"({m.group()} + {minutes}/60)"
    return re.sub(r"F([0-9]+)", put, s)


def _loose(job, r):
    """The numbers of a sum that stand nowhere, because the model worked them out in its head ("880", or "172.8 + 7.5"). Empty when it is no sum at all."""
    s = _tidy(r["sum"]) if isinstance(r.get("sum"), str) else ""
    if re.sub(r"up|down|F[0-9]+|[0-9.\s+*/()-]", "", s) or work_out(s, {f"F{i + 1}": Fraction(f["value"]) for i, f in enumerate(job["facts"])}, _standing(job)) is not None:
        return []
    return [n for n in dict.fromkeys(re.findall(r"(?<![F0-9.])[0-9]+(?:\.[0-9]+)?(?![0-9.])", s)) if work_out(n, {}, _standing(job)) is None]


def _only_a_step(a, t):
    """Whether a careful sum is nothing but one step of a sum another try wrote ("the crates left" of "the crates left times the price, less the cost").
    That model is asked once more for the whole sum, once for each thing asked; what it then writes counts, whatever it is."""
    if a.get("stepped") or len(a["tries"]) < D["quick"] or "sum" not in t or t["key"] in ("bad", "side", "missing"):
        return False
    part = _bare(t["sum"])
    if not re.search(r"[+*/-]", part):
        return False
    near = re.escape(part)
    for u in a["tries"]:
        whole = _bare(u["sum"]) if u["key"] not in ("side", t["key"]) and "sum" in u else ""
        if whole and (f"({part})" in whole or re.match(near + r"[+-]", whole) or not re.search(r"[+-]", re.sub(r"\([^()]*\)", "", part)) and re.search(r"(?:^|[+(-])" + near + r"(?:[+)-]|$)", whole)):
            return True
    return False


def _bare(s):
    """A sum without spaces and without a pair of brackets around the whole of it."""
    s = re.sub(r"\s", "", s)
    while s[:1] == "(" and s[-1:] == ")":
        deep = 0
        for i, c in enumerate(s):
            deep += (c == "(") - (c == ")")
            if not deep:
                break
        if i < len(s) - 1:
            break
        s = s[1:-1]
    return s


def _same_but_rounded(a):
    """7.9 days and 7 full days are one answer: a try that forgot to round joins the rounded result, once a quick and a careful try both rounded it
    and none rounded the other way."""
    parts = a["tries"][:D["quick"]], a["tries"][D["quick"]:]
    for t in a["tries"]:
        if "sum" not in t or t["key"] == "side":
            continue
        v = Fraction(t["key"]) if "/" in t["key"] else None
        if v is None or v.denominator == 1:
            continue
        whole = [f"{x}/1" for x in (v.__floor__(), v.__ceil__())]
        found = [k for k in whole if all(any(u["key"] == k and re.search(r"up\(|down\(|ceil\(|floor\(", u["sum"]) for u in part if "sum" in u) for part in parts)]
        if len(found) == 1 and not any(u["key"] in whole and u["key"] != found[0] for u in a["tries"]):
            t.update(next({"key": u["key"], "sum": u["sum"]} for u in a["tries"] if u["key"] == found[0]))


def _try_sum(job, r):
    known = {f"F{i + 1}": Fraction(f["value"]) for i, f in enumerate(job["facts"])}
    s = _tidy(r["sum"]) if isinstance(r.get("sum"), str) else ""
    if not s:
        return {"key": "missing" if str(r.get("missing", "")).strip() else "bad"}
    if re.fullmatch(r"[^F]*(?:F[0-9]+[^F]*)*", s) and all(0 < int(x) <= len(job["facts"]) for x in re.findall(r"F([0-9]+)", s)) and work_out(s, known, _standing(job)) is not None:
        s = _with_minutes(job, s)
    v = None if _bare_percent(job, s) or _percent_off_a_price(job, s) else work_out(s, known, _standing(job))
    return {"key": f"{v.numerator}/{v.denominator}", "sum": s.strip(), "unit": _unit(job, r)} if v is not None and v >= 0 else {"key": "bad"}


def _try_words(job, r):
    q = _SPACES.sub(" ", r["quote"]).strip(" .,;:…\"'“”‘’") if isinstance(r.get("quote"), str) else ""
    if not q:
        return {"key": "missing" if "quote" in r else "bad"}
    p = _named(_near(job, next(a for a in job["asks"] if a["outcome"] is None)), r.get("passage"), lambda p: _plain_marks(q) in _plain_marks(_SPACES.sub(" ", p["text"])))
    if p is None:
        return {"key": "bad"}
    whole = _SPACES.sub(" ", p["text"])
    at = _plain_marks(whole).index(_plain_marks(q))
    q = whole[at:at + len(q)]                                                # the document's own marks, not the model's
    say = _SPACES.sub(" ", r["say"]).strip() if isinstance(r.get("say"), str) else ""
    stands = set(numbers_in(p["text"], job["decimal"]))
    if any(v not in stands for v in numbers_in(say, job["decimal"])):       # a figure the passage does not hold: the quote stays, the sentence goes
        say = ""
    return {"key": f"p{p['n']}", "quote": q, "say": say}


def _score(a):
    """Every result's weight, and the weight of all tries: a careful try counts double."""
    count, every = {}, 0
    for i, t in enumerate(a["tries"]):
        w = 1 if i < D["quick"] else D["careful_counts"]
        every += w if t["key"] not in ("bad", "side") else 0                 # a reply that cannot be read says nothing for or against a result
        if t["key"] not in ("bad", "side"):
            count[t["key"]] = count.get(t["key"], 0) + w
    return count, every


def _best(a):
    """The result that counts most, or the one both models chose when two sums stood against each other."""
    count = _score(a)[0]
    return a.get("chosen") or max(count, key=lambda k: count[k])


def _two_sums(a):
    """The two results that count most when the tries differ, the stronger one first: [try, try], or None when no result was reached at least
    choose_min times. Then neither has enough behind it to ask about."""
    count = {k: v for k, v in _score(a)[0].items() if k != "missing"}
    if a["kind"] != "number" or len(count) < 2 or max(sum(t["key"] == k for t in a["tries"]) for k in count) < D["choose_min"]:
        return None
    return [next(t for t in a["tries"] if t["key"] == k) for k in sorted(count, key=lambda k: -count[k])[:2]]


def _rounded_like(tries, key):
    """12.5 crates and 13 full crates are one answer: a check that forgot to round means the rounded result, when the sum it looks at rounds that way."""
    v = Fraction(key) if "/" in key else None
    if v is None or v.denominator == 1:
        return key
    for t in tries:
        for way, n in ((r"up\(|ceil\(", v.__ceil__()), (r"down\(|floor\(", v.__floor__())):
            if t["key"] == f"{n}/1" and re.search(way, t.get("sum", "")):
                return t["key"]
    return key


def _choose(job, a, key):
    """Two sums stood against each other and both models were asked what sets them apart: only when both now write the same one of the two, and it was
    reached at least choose_min times before, is it the answer."""
    if key == "bad" and "again" not in a:                                    # a reply that cannot be read says nothing: that model is asked once more
        a["again"] = True
        return
    key = _rounded_like(_two_sums(a), key)
    a["choose"].append(key)
    if len(a["choose"]) < 2 and any(t["key"] == key for t in _two_sums(a)):
        return
    if len(a["choose"]) == 2 and a["choose"][0] == key and sum(t["key"] == key for t in a["tries"]) >= D["choose_min"]:
        a.update(outcome="answered", why=None, chosen=key)
        _look_again(job, a)
    else:
        a.update(outcome="unsure", why="tries_differ")


def _one_sum(job, r):
    """The result of a reply that may give its sum under a name of its own; two different ones say nothing."""
    r = r["sum"] if isinstance(r.get("sum"), dict) else r
    keys = {_try_sum(job, x)["key"] for x in ([r] if isinstance(r.get("sum"), str) else [{"sum": v} for v in r.values() if isinstance(v, str) and _is_sum(v)])}
    return keys.pop() if len(keys) == 1 else "bad"


def _turned(job, a):
    """The agreed result and what it would be with one of its divisions a multiplication instead, the smallest first, so that its place tells nothing; at most four.
    Only the result itself when nothing divides (by 100 and by 60 count as no division: per cent and minutes)."""
    own = _best(a)
    for t in _best_tries(a):
        s = re.sub(r"\s", "", t["sum"])
        others = {_try_sum(job, {"sum": s[:m.start()] + "*" + s[m.end():]})["key"] for m in re.finditer(r"/(?!(?:100|60)(?![0-9.]))", s)} - {own, "bad", "missing"}
        if others:
            others = sorted(others, key=lambda k: (abs(Fraction(k) - Fraction(own)), Fraction(k)))[:3]
            return sorted([own, *others], key=Fraction)
    return [own]


def agreed_letter(job):
    """The letter behind which the agreed result stands in the second look at a division (tests and replays)."""
    a = next(a for a in job["asks"] if a["outcome"] is None)
    return "ABCD"[_turned(job, a).index(_best(a))]


def _put_back(job, a):
    """Every model may turn a relation round in the same way ("four stones cover one square metre" divided by four). When the sum of an agreed answer divides,
    the second model is therefore shown both ways round and says which one the text gives; when it does not choose the agreed one, nobody shows it."""
    if a["kind"] == "number" and a["outcome"] == "answered" and "back" not in a and _best(a) != "missing":
        a["outcome"] = None                                                  # open again while both ways are worked out
        a.update({"back": [], "why": None} if len(_turned(job, a)) > 1 else {"outcome": "answered"})


def _look_again(job, a):
    """What an agreed result still has to pass before it is shown."""
    if a["outcome"] == "answered" and a.get("sides") and not _right_prices(job, a):
        a.update(outcome="unsure", why="rate_side")
    elif a["outcome"] == "answered" and a["kind"] == "number" and _rest(job, a):
        a.update(outcome=None, why=None, rest=[])                            # agreed, but some numbers were left out: looked at once more before it is shown


def _settle(a):
    """Answered once one result outweighs all the others by lead and both a quick and a careful try are behind it; unsure once that can no longer happen. Quick
    tries alone never decide: on a real model they misread a question in the same way and then agree on the mistake; nor does the second model alone. The first model
    also takes one careful turn, but never decides without the second."""
    count, every = _score(a)
    n = len(a["tries"])
    best = max(count, key=lambda k: count[k]) if count else None
    top = count[best] if best is not None else 0
    both = all(any(t["key"] == best for t in part) for part in (a["tries"][:D["quick"]], [t for t, who in zip(a["tries"][D["quick"]:], D["careful_by"].split(", ")) if who == "second"]))
    hopeless = n >= D["quick"] and all(t["key"] in ("bad", "side") for t in a["tries"][:D["quick"]])
    agree = sum(t["key"] == best for t in a["tries"])                        # never fewer than three separate tries behind an answer
    left_weight = sum(1 if i < D["quick"] else D["careful_counts"] for i in range(n, D["quick"] + D["careful"]))
    if both and 2 * top - every >= D["lead"] and agree >= D["agree_min"]:
        if best == "missing":
            a.update(outcome="not_in_documents", why="missing")
        else:
            a.update(outcome="answered", why=None)
    elif hopeless or not left_weight or 2 * top - every + left_weight < D["lead"] and left_weight * 2 - (every + left_weight) < D["lead"]:
        a.update(outcome="unsure", why="rate_side" if any(t["key"] == "side" for t in a["tries"]) else "tries_differ")


def _things(text):
    """The words that name a thing, without endings: "240 euros" and "Euro:" share euro."""
    return {w.lower() for w in re.findall(r"[^\W\d_]{3,}|[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]{2}", text)} - set(D["plain_words"])


def _short_name(text):
    """The one thing a price line is about when its name has only two letters: "Or : achat 52 000" is about "or"."""
    names = re.findall(r"[^\W\d_]{2,}", text.split(":")[0]) if ":" in text else []
    return {names[0].lower()} if len(names) == 1 and len(names[0]) == 2 else set()


def _shares(one, other):
    return any(a == b or len(min(a, b, key=len)) >= 4 and abs(len(a) - len(b)) <= 2 and (a.startswith(b) or b.startswith(a)) for a in one for b in other)


def _price_lines(job, a):
    """Each line that holds a buying and a selling price: (its words without the prices' units, buying price, selling price). A price is the
    first number after its word."""
    out = []
    for p in _two_prices(job, a):
        for line in re.split(r"\n|(?<=[.;])\s", p["text"]):
            t, found, units = line.lower(), [], set()
            for words in (D["buy_words"], D["sell_words"]):
                at = min((m.end() for w in words for m in re.finditer(_start(w), t)), default=None)
                m = _NUM.search(digits(line), at) if at is not None else None
                v = number(m.group().rstrip(".,'’"), job["decimal"]) if m else None
                found.append(v)
                if m:
                    units |= _things(" ".join(line[m.end():].split()[:1]))
            if None not in found and found[0] != found[1]:
                out.append((_short_name(line) | {w for w in _things(line) if w not in units and not any(w.startswith(x) for x in D["buy_words"] + D["sell_words"])}, *found))
    return out


def _side(job, a, r):
    """One reply on what the customer gives and gets. Whoever wrote the list buys what the customer gives and sells what the customer gets,
    so LynkOmni itself knows which prices belong in the sum: [] when nothing changes hands, None when the reply names nothing of the list."""
    a.setdefault("sides", [])
    gives, gets = (_things(r[k]) if isinstance(r.get(k), str) else None for k in ("gives", "gets"))
    if gives is None or gets is None:
        a["sides"].append(None)
    elif not gives and not gets:
        a["sides"].append([])
    else:
        lines = _price_lines(job, a)
        gives, gets = (one | {w.lower() for w in re.findall(r"(?<![^\W\d_])[^\W\d_]{2}(?![^\W\d_])", r[k]) if any(w.lower() in x for x, _, _ in lines)} for one, k in ((gives, "gives"), (gets, "gets")))
        a["sides"].append([_plain(v) for v in dict.fromkeys([b for w, b, _ in lines if _shares(gives, w)] + [s for w, _, s in lines if _shares(gets, w)])] or None)


def _agreed_prices(a):
    """The prices that two replies lead to while none leads to others, or []. Only these are told to the sum: when two replies contradict each other,
    the sums must find the price by themselves."""
    s = [x for x in a.get("sides", []) if x]
    return s[0] if len(s) >= D["sides"] and all(x == s[0] for x in s) else []


def _other_price(job, a, fact):
    """A price that does not count in this case, once every reply on what changes hands leads to the other one of its line: not shown for the sum."""
    known = _agreed_prices(a)
    if not known or fact["value"] in known or not any(p["n"] == fact["passage"] for p in _two_prices(job, a)):
        return False
    return any((_plain(b) in known) != (_plain(s) in known) and fact["value"] in (_plain(b), _plain(s)) for _, b, s in _price_lines(job, a))


def _used(job, tries):
    """The figures the sums of these tries use."""
    used = set()
    for s in (t["sum"] for t in tries):
        used |= {job["facts"][int(x) - 1]["value"] for x in re.findall(r"F([0-9]+)", s)} | {_plain(Fraction(x)) for x in re.findall(r"(?<![A-Z0-9.])[0-9]+(?:\.[0-9]+)?", s)}
    return used


def _gain(job, a, tries):
    """Whether every sum takes a buying price from the selling price of the same line: a question about the gain needs both."""
    pairs = {(_plain(s), _plain(b)) for _, b, s in _price_lines(job, a)}
    value = lambda x: job["facts"][int(x[1:]) - 1]["value"] if x[0] == "F" else _plain(Fraction(x))  # noqa: E731
    return all(any((value(x), value(y)) in pairs for x, y in re.findall(r"(F[0-9]+|[0-9]+(?:\.[0-9]+)?)-\(?(F[0-9]+|[0-9]+(?:\.[0-9]+)?)", re.sub(r"\s", "", t["sum"]))) for t in tries)


def _best_tries(a):
    """The tries behind the result that counts most."""
    best = _best(a)
    return [t for t in a["tries"] if t["key"] == best]


def _told_twice(v, held):
    """200 bought, 25 withered, 175 sold: a sum that uses 200 and 175 has the 25 in it already. held: the numbers of the passage every sum uses."""
    whole = [int(x) for x in held if x.isdigit()]
    return v.isdigit() and int(v) > 1 and any(a > b and a >= D["told_twice_from"] and int(v) in (a - b, a + b) for a in whole for b in whole)


def _rest(job, a):
    """The numbers of the passages that an agreed sum leaves out, each with its line: [(number, line)]. A price known not to count is not one of them,
    nor a count the used ones tell already."""
    tries = _best_tries(a)
    if tries[0]["key"] == "missing":
        return []
    used = set.intersection(*(_used(job, [t]) for t in tries))
    dated = {str(x) for one, two, n in _day_gaps(job, a) if used & {str(n), str(n + 1)} for d in (one, two) for x in (d[0], d[2]) if x}   # 12 to 18 June, used as 6 days
    out, seen = [], set()
    for p in _near(job, a):
        held = used & set(map(_plain, numbers_in(p["text"], job["decimal"])))
        for line in p["text"].split("\n"):
            clock = {_plain(v) for s, _, _, h in clock_spans(line) if _plain(h) in used for v in numbers_in(s, job["decimal"])}   # 7 pm to 6 am, used as 11 hours
            for v in map(_plain, numbers_in(line, job["decimal"])):
                if v not in used and v not in clock and not (v in dated and days_in(line, "2027-07-01")) and v not in seen and not _told_twice(v, held) and not _other_price(job, a, {"value": v, "passage": p["n"]}):
                    seen.add(v)
                    out.append((v, line.strip()[:120]))
    out += [(word, line) for word, n, line in _parts(job, a) if not all(_takes_part(job, t["sum"], n) for t in tries)]
    return out[:D["rest_max"]]


def _weighed(job, a, r):
    """Whether a reply that keeps the agreed sum says something about every number that sum leaves out, and says of none that it changes the answer."""
    if r.get("changes") != []:
        return False                                                         # it names one that counts and still keeps the sum, or does not say
    why = r.get("why")
    text = _plain_marks(json.dumps(why, ensure_ascii=False).lower()) if why else ""
    said = set(map(_plain, numbers_in(text, job["decimal"]))) | (_used(job, [{"sum": r["sum"]}]) if isinstance(r.get("sum"), str) else set())
    return all(v in said or _plain_marks(v.lower()) in text or v[:1].isdigit() and _said_in_words(Fraction(v), text) for v, _ in _rest(job, a))


def _right_prices(job, a):
    """Whether the agreed sum uses every price that each reply leads to, or works out what is gained between buying and selling."""
    best = _best(a)
    tries = [t for t in a["tries"] if t["key"] == best]
    used, gain = _used(job, tries), _gain(job, a, tries)
    s = a["sides"]
    if len(s) > D["sides"]:                                                   # two differed: what the third one says too, when it sides with one of them
        s = [s[2]] if s[2] in s[:2] and len(a["tries"]) == sum(t["key"] == best for t in a["tries"]) else s
    named = [x for x in s if x]                                              # a reply that names nothing of the list says nothing against the others
    return all(set(x) <= used for x in named) if named else gain or None not in s


def _twice(job, a):
    """Two things asked that end on the same value from the same figures: the model answered one of them twice, and nobody can tell which."""
    if a["kind"] != "number" or a["outcome"] != "answered":
        return
    def end(x):
        best = _best(x)
        return best, {f for t in x["tries"] if t["key"] == best for f in re.findall(r"F[0-9]+", t["sum"])}
    for other in job["asks"]:
        if other is not a and "first" in a and other["kind"] == "number" and other["outcome"] == "answered" and end(other) == end(a):
            a["outcome"] = "unsure"                                          # the other question already holds this sum: this one keeps its words
            _words_back(job, a)
            return
        if other is not a and other["kind"] == "number" and other["outcome"] == "answered" and end(other) == end(a):
            other.update(outcome="unsure", why="same_answer")
            a.update(outcome="unsure", why="same_answer")
            return


def _rule_first(job, a):
    """A question taken for one about words, answered with a passage that holds a rule of several numbers ("the first 2 hours cost 1,000, each further
    one 700"): it is tried once as a sum. The words are kept and come back when no sum is agreed."""
    if a["kind"] == "words" and a["outcome"] == "unsure" and "first" not in a and all(t["key"] == "bad" for t in a["tries"]) and len({v for p in _near(job, a) for v in numbers_in(p["text"], job["decimal"])}) >= D["rule_numbers"]:
        a.update(kind="number", tries=[], outcome=None, why=None)            # no words could be found for it, and the passages hold numbers: perhaps a sum after all
        if not job["facts"]:
            job.update(state="reading", read_to=0)
        return
    apart = a["outcome"] == "unsure" and a["why"] == "tries_differ" and [int(t["key"][1:]) for t in a["tries"] if t["key"][0] == "p"]
    if a["kind"] != "words" or a["outcome"] != "answered" and not apart or "first" in a:
        return
    if not any(len(set(numbers_in(p["text"], job["decimal"]))) >= D["rule_numbers"] for p in job["passages"] if p["n"] in (apart or [int(_best(a)[1:])])):
        return
    if apart:
        a["apart"] = True                                                    # the passages found differ: without an agreed sum it stays unsure
    a["first"] = a["tries"]
    a.update(kind="number", tries=[], outcome=None, why=None)
    if not job["facts"]:
        job.update(state="reading", read_to=0)


def _words_back(job, a):
    """The words again, when the sum was not agreed or works nothing out."""
    if "first" not in a or a["kind"] != "number" or a["outcome"] is None:
        return
    if a["outcome"] == "answered" and all(re.search(r"[-+*/]", s) and len(_used(job, [{"sum": s}])) >= 2 for s in (re.sub(r"\((F[0-9]+) \+ [0-9]+/60\)", r"\1", t["sum"]) for t in _best_tries(a))):
        return
    a.update(kind="words", tries=a["first"], outcome="unsure" if "apart" in a else "answered", why="tries_differ" if "apart" in a else None)
    a.pop("rest", None)
    a.pop("sides", None)


def stop(job):
    """The person's Stop: what is answered stays, the rest is said to be stopped."""
    if job["state"] != "done":
        for a in job["asks"] or []:
            if a["outcome"] is None:
                a.update(outcome="unsure", why="stopped")
                _words_back(job, a)
        job["state"] = "stopped"
    return job


def _written_out(job, s):
    """The passages that hold a number the sum wrote out itself; plain constants such as 100 need none."""
    out = set()
    for t in re.findall(r"(?<![A-Z0-9.])[0-9]+(?:\.[0-9]+)?", s):
        v = Fraction(t)
        if v not in D["constants"]:
            out |= {p["n"] for p in _open(job) if v in numbers_in(p["text"], job["decimal"])}
    return out


def answer(job):
    """What the person sees: each thing asked with its result, its working and the passages it stands on. Never a figure that was not checked."""
    out = []
    for a in job["asks"] or []:
        row = {"ask": a["ask"], "outcome": a["outcome"] or "unsure", "why": a.get("why"), "agreed": 0, "tries": len(a["tries"])}
        if a["outcome"] == "answered":
            keys = [t["key"] for t in a["tries"] if t["key"] != "bad"]
            best = _best(a)
            t = next(t for t in a["tries"] if t["key"] == best and (a["kind"] == "number" or t["say"] or all(not u.get("say") for u in a["tries"] if u["key"] == best)))
            row["agreed"] = keys.count(best) + (len(a["choose"]) if a.get("chosen") else 0)
            if a["kind"] == "number":
                text, rounded = shown(Fraction(best))
                used = sorted({int(x) for x in re.findall(r"F([0-9]+)", t["sum"])})
                row.update(value=text, unit=_agreed_unit([u for u in a["tries"] if u["key"] == best]), rounded=rounded, sum=t["sum"], facts=[dict(job["facts"][i - 1], id=f"F{i}") for i in used], passages=sorted({job["facts"][i - 1]["passage"] for i in used} | _written_out(job, t["sum"])))
            else:
                row.update(quote=t["quote"], say=t["say"], passages=[int(best[1:])])
        out.append(row)
    return {"state": job["state"], "asks": out, "left_out": job["left_out"], "calls": job["calls"]}


def run(job, model, save=None):
    """Works a job to its end with model(prompt) -> text; save(job) is called after every step."""
    while (p := ask_model(job)) is not None:
        t = time.monotonic()
        text = model(p)
        take(job, text, int((time.monotonic() - t) * 1000))
        if save:
            save(job)
    return job
