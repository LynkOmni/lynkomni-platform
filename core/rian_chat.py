"""Open chat with LynkRian (owner, 25 December 2026; catalog/rian-chat.v1.json): a conversation as plain data, an answer shown sentence by
sentence and only once its figures are checked, a long chat that keeps an early detail, files as content, history by plan, deleting from
every store, and Turn this into a draft.

The Python reference; ts/src/rianchat.ts must agree on every case of contract/vectors/rian-chat.v1.json (python3 tools/rian_chat_vectors.py)."""
import copy, datetime, json, os, re, unicodedata

from core import rian, rian_contract, rian_choice, rian_digest, rian_safe, rian_zap

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-chat.v1.json"), encoding="utf-8") as _f:
    CHAT = json.load(_f)
with open(os.path.join(_ROOT, "catalog", "agents.v1.json"), encoding="utf-8") as _f:
    HARM = json.load(_f)["harmful"]


def harmful(text):
    """LynkOmni's own first check: the kinds of harmful words in a text."""
    t = " " + re.sub(r"\s+", " ", text.lower()) + " "
    return [c for c in HARM["categories"] if any(w in t for w in HARM["terms"][c])]


def rude(text):
    """What a reply may never hold: abuse, sexual words, a threat or how to make something that kills. "Your kind words" or "it will not hurt you" is neither."""
    return bool({"abuse", "sexual"} & set(harmful(text))) or rian_safe.act(text) == "refuse"


# ---- a conversation ----
def new_chat(chat_id, who, day, kept=True, home="."):
    """home: the decimal sign of the person's language and country (rian.home_decimal); it counts where a text itself shows none (1.200)."""
    return {"id": chat_id, "by": who, "title": "", "kept": kept, "day": day, "turns": [], "files": [], **({"home": home} if home != "." else {})}


def _decimal(chat, stands):
    """The decimal sign of what an answer stands on."""
    return rian.own_decimal([s["text"] for s in stands], chat.get("home", "."))


def add_file(chat, name, text):
    """A file joins the chat in passages. Those that try to give orders are left out. {"ok", "left_out": how many} or {"ok": False, "why"}."""
    if len(chat["files"]) >= (CHAT["files"]["max"] if "turns" in chat else CHAT["projects"]["files_max"]):
        return {"ok": False, "why": "too_many"}
    ps = rian.passages([{"name": name, "text": text}])
    good = [p["text"] for p in ps if not rian.orders_in(p["text"])]
    if not good:
        return {"ok": False, "why": "empty" if not ps else "orders"}
    chat["files"].append({"name": name, "passages": good})
    return {"ok": True, "left_out": len(ps) - len(good)}


def heading(text):
    """The first words of a chat as its name in the list: a pasted table, list or piece of code without its marks."""
    out = []
    for line in text.split("\n"):
        x = line.strip()
        if re.match(r"\x60{3}", x) or re.fullmatch(r"[|:\-\s]*-[|:\-\s]*", x):       # the edge of a piece of code, the line under a table's head
            continue
        x = re.sub(r"^(?:#{1,6} |[-*>] )+", "", x)
        if x.startswith("|"):
            x = ", ".join(c.strip() for c in x.strip("|").split("|") if c.strip())
        out.append(re.sub(r"\*\*|\x60", "", x))
    return re.sub(r"\s+", " ", " ".join(out)).strip() or re.sub(r"\s+", " ", text).strip()


def say(chat, text, day, adult, flags=()):
    """The person writes. flags: what LynkOmni's wider check found, beside the first check here. {"ok": True, "help": bool} opens an answer;
    a sign of self-harm is never refused: the answer is the page with people who can help, and no model is asked."""
    t = text.strip()
    if adult is not True:
        return {"ok": False, "why": "adults_only"}
    if not t:
        return {"ok": False, "why": "empty"}
    if len(t) > CHAT["text_max"]:
        return {"ok": False, "why": "too_long"}
    if writing(chat):
        return {"ok": False, "why": "still_writing"}
    act = rian_safe.act(t)
    found = set(flags) | {act} - {None}
    if found and not found & {"help", "self_harm"}:
        return {"ok": False, "why": "harmful"}
    chat["day"] = max(chat["day"], day)
    if not chat["title"]:
        line = heading(t)
        chat["title"] = line if len(line) <= CHAT["title_chars"] else line[:CHAT["title_chars"] - 1].rstrip() + "…"
    chat["turns"] += [{"who": "person", "text": t}, _answer("help" if found else "writing")]
    return {"ok": True, "help": bool(found)}


def _answer(state):
    return {"who": "assistant", "text": "", "raw": "", "state": state, "check": None, "model": None, "place": None, "before": []}


def writing(chat):
    return bool(chat["turns"]) and chat["turns"][-1].get("state") == "writing"


def sentences(text, whole):
    """The finished sentences of a text and what is still open. whole: the text is complete, so its end closes the last one."""
    out, start, deep = [], 0, 0
    for i, c in enumerate(text):
        if text[i:i + 2] == "{{":
            deep += 1
        elif text[i:i + 2] == "}}":
            deep = max(0, deep - 1)
        if deep:
            continue
        ends = c in "。！？।\n" or c in ".!?؟" and i + 1 < len(text) and text[i + 1].isspace()
        if ends and not re.search(r"(?:^|\s)[0-9]{1,2}\.$", text[max(start, i - 4):i + 1]):   # "1. The" opens a list, "29. Dezember" is a day
            out.append(text[start:i + 1])
            start = i + 1
    rest = text[start:]
    return (out + [rest], "") if whole and rest else (out, rest)


def circling(text):
    """Where a text began to go round in circles: the length to keep (one copy of the piece it repeats), or None."""
    r = CHAT["repeats"]
    for p in range(1, min(r["piece_max"], len(text) // r["times"]) + 1):
        span = max(r["chars"], p * (r["times"] - 1))
        if text[-p:] != text[-2 * p:-p] or len(text) < span + p or not any(c.isalpha() for c in text[-p:]):
            continue
        i = len(text) - p - 1
        while i >= 0 and text[i] == text[i + p]:
            i -= 1
        if len(text) - 1 - i >= max(r["chars"], p * r["times"]):
            return i + 1 + p
    return None


def sources(chat, records=()):
    """What an answer may stand on: the person's words, LynkOmni's own checked answers, the files and the records read for this question."""
    out = [{"name": "you", "text": "\n".join(t["text"] for t in chat["turns"] if t["who"] == "person")}]
    out[0]["text"] += "".join("\n" + t["text"] for t in chat["turns"] if t["who"] == "assistant" and t["check"] == "yours")   # still the person's figures
    out[0]["text"] += "".join("\n" + t["whole"] for t in chat["turns"] if t.get("whole"))
    out += [{"name": "earlier", "text": t["text"]} for t in chat["turns"] if t["who"] == "assistant" and t["check"] == "checked" and t["text"]]
    return out + [{"name": f["name"], "text": "\n".join(f["passages"])} for f in chat["files"]] + list(records)


def _counted(chat, i, records, day):
    """The days LynkOmni counted for the question before answer i."""
    asked = next((t["text"] for t in reversed(chat["turns"][:i]) if t["who"] == "person"), "")
    return calendar(asked, [p for f in chat["files"] for p in f["passages"]] + [r["text"] for r in records], day)


def _dated(sentence, t, today):
    """The numbers of today's date, and of a day LynkOmni counted to, belong to the calendar where a sentence writes that day out in full."""
    ours = {today, *(d for d, _ in t.get("days", {}).get("to", []))}
    return [{"name": "calendar", "text": f"{int(d[:4])}; {int(d[5:7])}; {int(d[8:])}"} for d in rian_contract.days_in(sentence, today) if d in ours]


def days_beside(chat, i):
    """The count that belongs beside an answer: the question asks for days, LynkOmni counted them, and the answer names none of the counts. {"from", "to", "n"} or None."""
    t = chat["turns"][i]
    asked = next((x["text"] for x in reversed(chat["turns"][:i]) if x["who"] == "person"), "")
    if "days" not in t or t["days"].get("far") or not rian_contract.says_days(asked) or not rian.asks_amount(asked) or t["days"]["from"] in rian_contract.days_in(asked, t["days"]["from"]) or any(abs(n) in rian.numbers_in(t["text"]) for _, n in t["days"]["to"]):
        return None
    day, n = t["days"]["to"][0]
    return {"from": t["days"]["from"], "to": day, "n": abs(n)}


_BRACES = re.compile(r"\{\{(.*?)\}\}")
_EQUAL = re.compile(r"([0-9](?:[0-9.,'\u2019\u00a0\u202f ]*[0-9])?)\s*=\s*([0-9](?:[0-9.,'\u2019\u00a0\u202f ]*[0-9])?)")


def _unequal(c):
    """Whether a sentence sets LynkOmni's own result equal to another figure: "9 = 10.00"."""
    ours = {r for _, r in c["sums"]}
    for m in _EQUAL.finditer(rian.digits(c["show"]) if ours else ""):
        a, b = rian.numbers_in(m.group(1)), rian.numbers_in(m.group(2))
        if a and b and rian.shown(a[-1])[0] in ours and b[0] != a[-1]:
            return True
    return False


_ROW = re.compile(r"\s*(?:[-*\u2022]\s|\d+[.)]\s|\||#{1,4}\s)")                                         # a row of a list or a table, or a heading


def _show(chat, whole, subject, records, known):
    t = chat["turns"][-1]
    seen = len(chat["turns"]) > 1 and "picture" in chat["turns"][-2]
    stands = sources({**chat, "turns": chat["turns"][:-1]}, records)
    if "days" not in t:
        days = _counted(chat, len(chat["turns"]) - 1, records, chat["day"])
        if days:
            asked = next((x["text"] for x in reversed(chat["turns"]) if x["who"] == "person"), "")
            near = [d for x in [asked] + standing(asked, [p for f in chat["files"] for p in f["passages"]] + [r["text"] for r in records]) for d in rian_contract.days_in(x, chat["day"])]
            t["days"] = {"from": chat["day"], "to": [list(x) for x in days], **({} if days[0][0] in near or asked.upper() == asked.lower() else {"far": True})}   # in a script without capitals nobody can tell a name   # kept with the answer, so "Check this" shows the same count later on
    if "days" in t:
        stands.append({"name": "calendar", "text": "; ".join(str(abs(n)) for _, n in t["days"]["to"])})
    cut = circling(t["raw"])
    done, _ = sentences(t["raw"][:cut], whole and cut is None)
    lead = t.get("lead") or {"text": "", "check": "checked", "sums": []}
    text, state, sums, dec = lead["text"], lead["check"], list(lead["sums"]), _decimal(chat, stands)
    if text and state != "not_checked":
        stands.append({"name": "you" if state == "yours" else "earlier", "text": text})
    if text and done:
        if done[0].strip() and text.endswith(done[0].strip()):                                                # it said its last sentence once more
            done = done[1:]
        if done:
            text += "\n" if _ROW.match(done[0]) or _ROW.match(text.split("\n")[-1]) else " "
            done = [done[0].lstrip()] + done[1:]
    for s in done:
        read = [{"name": "picture", "text": "; ".join(_BRACES.findall(s))}] if seen and "{{" in s else []       # the amounts of a sum stand in the picture, where only the model can read them
        c = rian_choice.check(s, stands + read + _dated(s, t, chat["day"]), subject, known, dec)
        if _unequal(c):
            sums, state = sums + c["sums"], "held"                               # LynkOmni's own result is still shown beside it
            break
        if c["state"] == "held" or seen and _LONG.search(c["show"]) or rude(c["show"]) or t.get("doubt") and c["sums"]:   # a profit worked out where no costs stand is no profit
            state = "held"
            break
        text += c["show"]
        sums += c["sums"]
        stands = stands + [{"name": "you" if c["yours"] else "answer", "text": c["show"]}] if c["state"] == "checked" else stands   # a figure already worked out may be said again
        if c["state"] == "not_checked" or c["yours"] and state == "checked":
            state = "not_checked" if c["state"] == "not_checked" else "yours"   # a figure only the person gave is never shown as checked in the records
    if seen and state in ("checked", "yours") and rian.numbers_in(text):
        state = "not_checked"                                                # what stands in a picture stands in no record
    t["text"], t["check"] = text.strip(), state
    if sums:
        t["sums"] = sums                                                     # how each worked-out figure came about, for "Check this"
    if state == "held":
        t["state"] = "held"                                                  # it stops before the sentence that cannot be trusted
    elif cut is not None:
        t.update(state="held", repeats=True)


def write(chat, piece, subject, records=(), known=None):
    """The model's next words. Only whole, checked sentences reach the screen. Returns whether the model should go on."""
    if not writing(chat):
        return False
    chat["turns"][-1]["raw"] += piece
    _show(chat, False, subject, records, known)
    return writing(chat)


def finish(chat, subject, model, place, records=(), known=None):
    """The model is done. {"answered": bool}: an answer that came out empty or was held from its start is not counted."""
    if not chat["turns"] or chat["turns"][-1]["who"] != "assistant":
        return {"answered": False}
    t = chat["turns"][-1]
    if t["state"] == "writing":
        _show(chat, True, subject, records, known)
        t["state"] = "done" if t["state"] == "writing" else t["state"]
    t.update(model=model, place=place, raw="")
    return {"answered": bool(t["text"])}


_LINE = r"\n|(?<=[.!?\u061f\u0964\u3002])\s+"


def where(chat, i, records=()):
    """"Check this" (improvement 18): every figure of one answer looked up once more, on the device. [{"value", "name", "line"} where it stands,
    {"value", "sum"} what it was worked out from, or {"value"} alone when it stands nowhere]. The records and files come before an earlier
    answer, and that before the person's own words. The records are read again, so a figure that has changed since shows as standing nowhere."""
    t = chat["turns"][i]
    stands = sources({**chat, "turns": chat["turns"][:i]}, records)
    stands = [s for s in stands if s["name"] not in ("you", "earlier")] + [s for s in stands if s["name"] == "earlier"] + [s for s in stands if s["name"] == "you"]
    dec = _decimal(chat, stands)
    lines = [(s["name"], line, rian.numbers_in(line, dec)) for s in stands for line in re.split(_LINE, s["text"]) if line.strip()]
    at = next((k for k, x in enumerate(lines) if x[0] in ("you", "earlier")), len(lines))
    lines[at:at] = [("calendar", f"{t['days']['from']} \u2192 {d}", [abs(n)]) for d, n in t["days"]["to"]] if "days" in t else []
    out = []
    for v in dict.fromkeys(rian.numbers_in(re.sub(r"(?m)^\s*[0-9]{1,2}[.)]\s+", "", t["text"]), dec)):
        value = rian.shown(v)[0]
        found = next(((n, line) for n, line, vs in lines if v in vs), None)
        how = next((s for s, r in t.get("sums", []) if r == value), None)
        out.append({"value": value, "name": found[0], "line": found[1].strip()[:CHAT["where_chars"]]} if found else {"value": value, "sum": how} if how else {"value": value})
    return out[:CHAT["where_max"]]


_PART = _LINE + r"|[;\uff1b\u061b]\s*"                                        # one thing said: a sentence, or a part of a list


def _about(text, usual=()):
    """The telling words of a line: no numbers, no currency codes, nothing of one letter."""
    return {w for w in rian_zap.words(re.sub(r"\b[A-Z]{3}\b", " ", text)) if len(w) > 1 and w not in usual and not rian_zap._number(w)}


def asked_figures(chat, i, records=()):
    """The figures of the question itself that an answer must not pass over in silence: [{"value"}] stands nowhere in the files or records,
    [{"value", "name", "line"}] stands there, and the answer names no figure at all (a bare "Yes") or leaves out something the line says of it ("paid")."""
    asked = next((t["text"] for t in reversed(chat["turns"][:i]) if t["who"] == "person"), "")
    stands = [{"name": f["name"], "text": "\n".join(f["passages"])} for f in chat["files"]] + list(records)
    dec = _decimal(chat, stands)
    lines = [(s["name"], line, rian.numbers_in(line, dec)) for s in stands for line in re.split(_PART, s["text"]) if line.strip()]
    bare, out, told = not rian.numbers_in(chat["turns"][i]["text"], dec), [], rian_zap.words(chat["turns"][i]["text"])
    known, unknown, asked = codes(asked, [s["text"] for s in stands]) if stands and chat["turns"][i]["text"] else ([], [], "")
    for c in known:                                                          # a paper named by its number: what its line says, when the answer leaves it out
        name, line = next((n, x) for n, x, _ in lines if c in _CODE.findall(x))
        if _about(_CODE.sub(" ", line)) and any(not any(rian_zap._same(w, x) for x in told) for w in _about(_CODE.sub(" ", line))):
            out.append({"value": c, "name": name, "line": line.strip()[:CHAT["where_chars"]]})
    out += [{"value": c} for c in unknown]
    for v in dict.fromkeys(rian.numbers_in(asked, dec)):
        if v >= CHAT["new_figures"]["least"]:
            found = next(((n, line) for n, line, vs in lines if v in vs), None)
            if found is None or bare or any(not any(rian_zap._same(w, x) for x in told) for w in _about(found[1])):
                if found is not None and any(x.get("line") == found[1].strip()[:CHAT["where_chars"]] for x in out):
                    continue
                out.append({"value": rian.shown(v)[0]} if found is None else {"value": rian.shown(v)[0], "name": found[0], "line": found[1].strip()[:CHAT["where_chars"]]})
    return out[:CHAT["asked_max"]]


def other_day(chat, i, yesterday, records=()):
    """An answer about yesterday, or about one day of the week, whose figures all stand beside another day: {"value", "name", "line"} the line about
    the day that was asked for, or None. yesterday: rn_rq_yesterday in the person's language. Only lines about the same thing are held side by
    side, and it only says where the other figure stands; the person decides."""
    t = chat["turns"][i]
    asked = next((x["text"] for x in reversed(chat["turns"][:i]) if x["who"] == "person"), "")
    names = lambda s: rian_digest.named(s)[0] | ({-1} if _says(s, yesterday) else set())  # noqa: E731
    days = names(t["text"]) or names(asked)
    if len(days) != 1:
        return None
    stands = [{"name": f["name"], "text": "\n".join(f["passages"])} for f in chat["files"]] + list(records)
    dec = _decimal(chat, stands)
    lines = [(s["name"], x.strip(), rian.numbers_in(x, dec)) for s in stands for x in re.split(_PART, s["text"]) if x.strip()]
    said = rian.numbers_in(" ".join([t["text"], *(s for s, _ in t.get("sums", []))]), dec)
    right = [x for x in lines if x[2] and days <= names(x[1])]
    if any(v in x[2] for x in right for v in said):
        return None
    usual = {w for p in yesterday.split(", ") for w in rian_zap.words(p)}
    for wrong in (x for x in lines if any(v in x[2] for v in said)):
        near = max(right, key=lambda x: len(_about(x[1], usual) & _about(wrong[1], usual)), default=None)
        if near and _about(near[1], usual) & _about(wrong[1], usual):
            return {"value": rian.shown(near[2][0])[0], "name": near[0], "line": near[1][:CHAT["where_chars"]]}
    return None


_CODE = re.compile(r"[A-Z]+-[A-Z0-9-]*[0-9]+")


def _names(text):
    """The names in a text: its words that begin with a capital and are no codes."""
    return {w for x in re.findall(r"[^\W\d_]+", unicodedata.normalize("NFC", text)) if len(x) > 1 and x[0].isupper() and not x.isupper() for w in rian_zap.words(x)}


def other_name(chat, i, records=()):
    """A question that names someone of the records, answered only with figures that stand beside others: {"value", "name", "line"} the line about
    the one asked for, or None. It only says where that figure stands; the person decides."""
    t = chat["turns"][i]
    asked = _names(next((x["text"] for x in reversed(chat["turns"][:i]) if x["who"] == "person"), ""))
    stands = [{"name": f["name"], "text": "\n".join(f["passages"])} for f in chat["files"]] + list(records)
    dec = _decimal(chat, stands)
    lines = [(s["name"], x.strip(), rian.numbers_in(x, dec)) for s in stands for x in re.split(_PART, s["text"]) if x.strip()]
    said = rian.numbers_in(" ".join([t["text"], *(s for s, _ in t.get("sums", []))]), dec)
    said = [v for v in said if v >= CHAT["new_figures"]["least"]]
    big = [[v for v in rian.numbers_in(_CODE.sub(" ", x[1]), dec) if v >= CHAT["new_figures"]["least"]] for x in lines]   # INV-104 is no amount
    points = [len(asked & _names(x[1])) if b else 0 for x, b in zip(lines, big)]
    right = [x for x, n in zip(lines, points) if n and n == max(points)]
    if not right or any(v in x[2] for x in right for v in said) or not any(v in x[2] for x in lines for v in said):
        return None
    v = big[lines.index(right[0])][0]
    return {"value": rian.shown(v)[0], "name": right[0][0], "line": right[0][1][:CHAT["where_chars"]]}


def other_paper(chat, i, records=()):
    """An answer that gives one paper the figure of another ("INV-202 is 26 days late", when that is INV-201): {"value": the paper, "name", "line"} what the
    records say of it, or None. Also when an amount stands beside a paper and none of its own does."""
    stands = [{"name": f["name"], "text": "\n".join(f["passages"])} for f in chat["files"]] + list(records)
    dec, t = _decimal(chat, stands), chat["turns"][i]
    asked = next((x["text"] for x in reversed(chat["turns"][:i]) if x["who"] == "person"), "")
    lines = [(s["name"], x.strip(), set(_CODE.findall(x)), rian.numbers_in(_CODE.sub(" ", x), dec)) for s in stands for x in re.split(r"[\n;]", s["text"]) if _CODE.search(x)]
    out = {v for _, v in t.get("sums", [])}
    mine = rian.numbers_in(asked, dec)
    for s in sentences(t["text"], True)[0]:
        named = {c for c in _CODE.findall(s) if any(c in x[2] for x in lines)}
        if not named:
            continue
        own = [x for x in lines if x[2] & named]
        there = [v for x in own for v in x[3]]
        said = [v for v in rian.numbers_in(_CODE.sub(" ", s), dec) if v not in mine and rian.shown(v)[0] not in out]
        paid = [v for m in _MONEY.findall(rian.digits(_CODE.sub(" ", s))) for v in rian.numbers_in(m, dec) if v in said]
        strange = [v for v in said if v not in there and any(v in x[3] for x in lines if not x[2] & named)]
        if strange or paid and not any(v in there for v in paid):
            return {"value": sorted(named)[0], "name": own[0][0], "line": own[0][1][:CHAT["where_chars"]]}
    return None


def _named(text, names):
    """The names of a list that stand in a text: written whole, or by a first word of at least four letters that no other name of the list begins with.
    The longest is looked for first, and what follows a name counts as its ending (Fabrikamnak)."""
    plain = lambda x: " ".join(unicodedata.normalize("NFC", x).lower().split())  # noqa: E731
    t, out, first = plain(text), set(), [plain(n).split(" ")[0] for n in names]
    ways = [(plain(n), n) for n in names] + [(f, n) for f, n in zip(first, names) if len(f) >= 4 and first.count(f) == 1]
    for w, n in sorted(ways, key=lambda x: (-len(x[0]), x[0])):
        free, at = any(x <= ord(w[0]) <= y for x, y in rian_zap._UNSPACED), t.find(w)
        while at >= 0:
            end = at + len(w)
            if free or not (at and t[at - 1].isalpha()) and (len(w) >= 4 or not t[end:end + 1].isalpha()):
                out.add(n)
                t = t[:at] + "\n" * len(w) + t[end:]
            at = t.find(w, at + 1)
    return out


def other_person(chat, i, records=(), everyone=()):
    """An answer that puts a paper or an amount with someone it does not belong to, above all a message to one customer about another's invoice:
    {"value", "name", "line"} the record's own line, or None. Whose a paper is comes only from a line LynkOmni wrote itself ("Invoice INV-201 · Contoso · ...").
    everyone: the names of all customers, also of those no record given here speaks of."""
    dec, t = _decimal(chat, [{"name": f["name"], "text": "\n".join(f["passages"])} for f in chat["files"]] + list(records)), chat["turns"][i]
    rows = [(r["name"], x.strip(), set(_CODE.findall(p[0])), p[1].strip()) for r in records for x in r["text"].split("\n") for p in [x.split(" \u00b7 ")] if len(p) > 2 and _CODE.search(p[0]) and p[1].strip()]
    if not rows:
        return None
    names = sorted({x[3] for x in rows} | {n.strip() for n in everyone if n.strip()})
    shown = lambda x, v: {"value": v, "name": x[0], "line": x[1][:CHAT["where_chars"]]}  # noqa: E731
    whole = _named(t["text"], names)
    if not whole:
        return None
    for s in sentences(t["text"], True)[0]:
        here = _named(s, names)
        whom = here if len(here) == 1 else whole
        for c in sorted(set(_CODE.findall(s))):
            own = [x for x in rows if c in x[2]]
            if own and not any(x[3] in whom for x in own):
                return shown(own[0], c)
    if len(whole) > 1:
        return None
    lines = [x for r in records for x in r["text"].split("\n")]
    asked = next((x["text"] for x in reversed(chat["turns"][:i]) if x["who"] == "person"), "")
    fine = {*rian.numbers_in(asked, dec), *(v for x in lines if not any(x.strip() == y[1] and y[3] not in whole for y in rows) for v in rian.numbers_in(_CODE.sub(" ", x), dec))}
    for m in _MONEY.findall(rian.digits(_CODE.sub(" ", t["text"]))):
        for v in rian.numbers_in(m, dec):
            own = [x for x in rows if v in rian.numbers_in(_CODE.sub(" ", x[1]), dec)]
            if own and v not in fine and rian.shown(v)[0] not in {y for _, y in t.get("sums", [])}:
                return shown(own[0], rian.shown(v)[0])
    return None


def beside(chat, i, records=()):
    """A checked answer whose one figure stands in a line that shares no telling word with the question or the answer, as when sugar is given the
    price of rice: {"value", "name", "line"} that line, or None. It says nothing is wrong; it shows where the figure comes from."""
    stands = [{"name": f["name"], "text": "\n".join(f["passages"])} for f in chat["files"]] + list(records)
    dec = _decimal(chat, stands)
    t = chat["turns"][i]
    if t.get("sums") or t["check"] != "checked":
        return None
    asked = next((x["text"] for x in reversed(chat["turns"][:i]) if x["who"] == "person"), "")
    said = list(dict.fromkeys(v for v in rian.numbers_in(_CODE.sub(" ", t["text"]), dec) if v >= CHAT["new_figures"]["least"]))
    lines = [(s["name"], x.strip()) for s in stands for x in re.split(_PART, s["text"]) if len(said) == 1 and said[0] in rian.numbers_in(x, dec)]
    told = _about(asked) | _about(t["text"])
    if not all(_about(line) for _, line in lines):
        return None                                                          # a line without a telling word ("Costs · 28 December: 60.00") says nothing of whom it is about
    if not lines or any(rian_zap._same(w, x) for _, line in lines for w in _about(line) for x in told):
        return None
    return {"value": rian.shown(said[0])[0], "name": lines[0][0], "line": lines[0][1][:CHAT["where_chars"]]}


def to_remember(text, leads):
    """What the person asks to remember ("Remember that our supplier comes on Tuesday"), or None. leads: rn_mem_lead and rn_mem_short in their
    language; a question is never kept."""
    un = lambda c: any(x <= ord(c) <= y for x, y in rian_zap._UNSPACED)  # noqa: E731
    t = " ".join(unicodedata.normalize("NFC", text).split())
    for lead in leads:
        start = unicodedata.normalize("NFC", lead).rstrip(" .\u2026,")
        near = t[len(start):len(start) + 1]
        if start and t[:len(start)].lower() == start.lower() and (not near or unicodedata.category(near)[0] not in "LMN" or un(near) and un(start[-1])):
            rest = t[len(start):].strip(" ,:;.-\u060c\uff0c\uff1a\u3001\u2026")
            link = leads[0].rstrip(" .\u2026").split(" ")[-1].lower()
            if " " in leads[0] and rest.lower().startswith(link + " "):         # the linking word ("that") is not part of it
                rest = rest[len(link):].strip()
            return None if not rest or t[-1] in "?\uff1f\u061f" else rest[:CHAT["remembered"]["chars"]]
    return None


def remembered(question, lines, usual=()):
    """Which remembered lines stand beside a question: the places of those that share a telling word with it, most shared first."""
    asked = [w for w in dict.fromkeys(rian_zap.words(question)) if len(w) > 1 and w not in usual]
    points = [sum(any(rian_zap._same(w, x) for x in rian_zap.words(line)) for w in asked) for line in lines]
    return [i for i in sorted(range(len(lines)), key=lambda i: (-points[i], i)) if points[i]][:CHAT["remembered"]["max"]]


def next_questions(chat, i, questions, usual=()):
    """What the person could also ask after answer i: the places of the questions that share a telling word with what was asked (counted twice) or
    answered, nearest first; never one already asked."""
    asked = [t["text"] for t in chat["turns"] if t["who"] == "person"]
    before = next((t["text"] for t in reversed(chat["turns"][:i]) if t["who"] == "person"), "")
    said = [w for w in dict.fromkeys(rian_zap.words(before)) if len(w) > 1 and w not in usual]
    more = [w for w in dict.fromkeys(rian_zap.words(chat["turns"][i]["text"])) if len(w) > 1 and w not in usual and w not in said]
    had = [sorted(set(rian_zap.words(x))) for x in asked]
    points = []
    for q in questions:
        ws = rian_zap.words(q)
        near = 2 * sum(any(rian_zap._same(w, x) for x in ws) for w in said) + sum(any(rian_zap._same(w, x) for x in ws) for w in more)
        points.append(0 if sorted(set(ws)) in had else near)
    return [n for n in sorted(range(len(points)), key=lambda n: (-points[n], n)) if points[n] >= CHAT["next"]["least"]][:CHAT["next"]["max"]]


# ---- how to answer this person, and projects ----
_LONG = re.compile(r"(?:\d[ -]?){12,}")


def way(length, text, tone="usual", look_back=False):
    """How this person likes answers: {"ok", "way"} or {"ok": False, "why"}. A long number, such as a card's, is never kept."""
    text = text.strip()
    if length not in CHAT["way"]["lengths"] or tone not in CHAT["way"]["tones"] or len(text) > CHAT["way"]["about_chars"]:
        return {"ok": False, "why": "too_long"}
    if _LONG.search(text):
        return {"ok": False, "why": "secret"}
    if rian_safe.act(text):
        return {"ok": False, "why": "help" if rian_safe.act(text) == "help" else "harmful"}
    return {"ok": True, "way": {"length": length, "about": text, **({"tone": tone} if tone != "usual" else {}), **({"back": True} if look_back else {})}}


def own_words(way=None, project=None, helper=None, study=False):
    """What the person's own words add to the prompt, after LynkOmni's rules."""
    w = way or {"length": "usual", "about": ""}
    return (CHAT["way"]["lengths"][w["length"]] + CHAT["way"]["tones"][w.get("tone", "usual")] + (CHAT["way"]["about"].replace("{about}", w["about"]) if w["about"] else "")
            + (CHAT["projects"]["how"].replace("{how}", project["how"]) if project and project["how"] else "")
            + (CHAT["helpers"]["how"].replace("{how}", helper["how"]) if helper and helper["how"] else "")
            + (CHAT["study"]["note"] if study else ""))


def look_back(chats, who, chat_id, question, usual=()):
    """What this person's other kept chats hold on a question: [{"name": the chat's title, "text"}], nearest first."""
    b, want = CHAT["look_back"], [w for w in dict.fromkeys(rian_zap.words(question)) if len(w) > 1 and w not in usual]
    out = []
    for c in sorted(chats.values(), key=lambda c: (c["day"], c["id"]), reverse=True):
        if c["by"] != who or not c["kept"] or c["id"] == chat_id:
            continue
        for i, t in enumerate(c["turns"]):
            if not t["text"] or t.get("state") in ("held", "help", "writing") or t["who"] == "assistant" and t["check"] == "not_checked":
                continue                                                                                      # what was not checked then is no source now
            ws = rian_zap.words(t["text"])
            near = sum(any(rian_zap._same(w, x) for x in ws) for w in want)
            if near >= b["least"]:
                out.append((near, len(out), {"name": c["title"], "text": t["text"][:b["chars"]]}))
    return [x for _, _, x in sorted(out, key=lambda x: (-x[0], x[1]))[:b["max"]]]


def project_save(projects, who, project_id, name, how, shared=False):
    """A new project, or new words for one of this person's own. shared: the team may use it, each in chats of their own. {"ok"} or {"ok": False, "why"}."""
    name, how, p, held = re.sub(r"\s+", " ", name).strip(), how.strip(), CHAT["projects"], projects.get(project_id)
    if held and held["by"] != who:
        return {"ok": False, "why": "not_there"}
    if not name:
        return {"ok": False, "why": "empty"}
    if len(name) > p["name_chars"] or len(how) > p["how_chars"]:
        return {"ok": False, "why": "too_long"}
    if _LONG.search(name + "\n" + how):
        return {"ok": False, "why": "secret"}
    if rian_safe.act(name + "\n" + how):
        return {"ok": False, "why": "help" if rian_safe.act(name + "\n" + how) == "help" else "harmful"}
    if not held and sum(x["by"] == who for x in projects.values()) >= p["max"]:
        return {"ok": False, "why": "too_many"}
    projects[project_id] = {**(held or {"id": project_id, "by": who, "files": []}), "name": name, "how": how}
    projects[project_id].pop("shared", None)
    if shared:
        projects[project_id]["shared"] = True
    return {"ok": True}


def project_put(chat, projects, who, project_id):
    """Puts a kept chat in one of the person's projects or one shared with the team, or takes it out (None)."""
    p = projects.get(project_id, {})
    if who != chat["by"] or not chat["kept"] or project_id is not None and p.get("by") != who and not p.get("shared"):
        return False
    chat.pop("project", None)
    if project_id is not None:
        chat["project"] = project_id
    return True


def project_delete(projects, chats, who, project_id, role=""):
    """The project goes with its files; its chats stay. Only who made it, or the owner for a shared one."""
    p = projects.get(project_id)
    if not p or p["by"] != who and not (role == "owner" and p.get("shared")):
        return False
    del projects[project_id]
    for c in chats.values():
        if c.get("project") == project_id:
            del c["project"]
    return True


def helper_save(helpers, who, helper_id, name, how, starts, shared):
    """A new helper, or new words for one this person made. starts: questions to start with, one on each line."""
    lines = [re.sub(r"\s+", " ", x).strip() for x in starts.split("\n")]
    lines, h = list(dict.fromkeys(x for x in lines if x)), CHAT["helpers"]
    if len(lines) > h["starts_max"] or any(len(x) > h["start_chars"] for x in lines):
        return {"ok": False, "why": "too_long"}
    if helper_id not in helpers and sum(x["by"] == who for x in helpers.values()) >= h["max"]:
        return {"ok": False, "why": "too_many"}
    r = project_save(helpers, who, helper_id, name, how)
    if r["ok"]:
        helpers[helper_id].update(starts=lines, shared=bool(shared))
    return r


def helper_use(chat, helpers, who, helper_id):
    """A chat with a helper, from now on: one's own, or one shared with the team; None goes on without."""
    if who == chat["by"] and helper_id is None and not writing(chat):
        chat.pop("helper", None)
        return True
    h = helpers.get(helper_id)
    if who != chat["by"] or writing(chat) or not h or h["by"] != who and not h["shared"]:
        return False
    chat["helper"] = helper_id
    return True


def helper_delete(helpers, chats, who, role, helper_id):
    """The helper goes with its files; its chats stay. Only who made it, or the owner for a shared one."""
    h = helpers.get(helper_id)
    if not h or h["by"] != who and not (role == "owner" and h["shared"]):
        return False
    del helpers[helper_id]
    for c in chats.values():
        if c.get("helper") == helper_id:
            del c["helper"]
    return True


# ---- helpful or not ----
def vote(stores, chat, i, up, why=None):
    """Helpful (True) or not (False), with a reason; the same once more takes it back. What stands now: {"chat", "up", "why"} or None."""
    t = chat["turns"][i] if 0 <= i < len(chat["turns"]) else None
    if not t or t["who"] != "assistant" or t["state"] not in ("done", "stopped") or not t["text"] or not chat["kept"] or why is not None and (up or why not in CHAT["votes"]["why"]):
        return None
    held, key, now = stores.setdefault("votes", {}), f"{chat['id']}|{i}", {"chat": chat["id"], "up": up, "why": why}
    if held.get(key) == now:
        del held[key]
        return None
    held[key] = now
    return now


def votes(stores):
    """The sums the business sees: how many were helpful, how many were not and why. No chat and no person."""
    v = list(stores.get("votes", {}).values())
    return {"up": sum(x["up"] for x in v), "down": sum(not x["up"] for x in v), "why": {k: sum(x["why"] == k for x in v) for k in CHAT["votes"]["why"]}}


# ---- at a set time ----
def _planned(p, day, minute):
    """The newest day on which this question was to be asked, up to now."""
    d, (h, m) = datetime.date.fromisoformat(day), map(int, p["time"].split(":"))
    if p["every"] == "day":
        back = 0 if minute >= h * 60 + m else 1
    else:
        back = (d.weekday() - p["weekday"]) % 7
        back = 7 if back == 0 and minute < h * 60 + m else back
    return (d - datetime.timedelta(days=back)).isoformat()


def plan_save(plans, who, plan_id, ask, every, weekday, time, day, minute):
    """A question to ask every day or every week. weekday: 0 is Monday. It is first asked at its next time, never at once."""
    ask, p = re.sub(r"\s+", " ", ask).strip(), CHAT["plans"]
    if not ask or not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", time) or every not in p["every"] or weekday not in range(7):
        return {"ok": False, "why": "empty"}
    if len(ask) > CHAT["text_max"]:
        return {"ok": False, "why": "too_long"}
    if rian_safe.act(ask):
        return {"ok": False, "why": "help" if rian_safe.act(ask) == "help" else "harmful"}
    if plan_id not in plans and sum(x["by"] == who for x in plans.values()) >= p["max"]:
        return {"ok": False, "why": "too_many"}
    plans[plan_id] = {"id": plan_id, "by": who, "ask": ask, "every": every, "weekday": weekday, "time": time}
    plans[plan_id]["last"] = _planned(plans[plan_id], day, minute)
    return {"ok": True}


def plans_due(plans, who, day, minute):
    """This person's questions whose time has come; each is given once and counts as asked."""
    out = []
    for p in sorted(plans.values(), key=lambda p: (p["time"], p["id"])):
        at = _planned(p, day, minute)
        if p["by"] == who and at > p["last"]:
            p["last"] = at
            out.append(p["id"])
    return out


def _says(text, phrases):
    """Whether one of these words or phrases ("profit, margin") stands in a text, with another ending too."""
    ws = rian_zap.words(text)
    return any(p and all(any(rian_zap._same(x, y) for y in ws) for x in p) for p in map(rian_zap.words, phrases.split(", ")))


def doubt(chat, gain, costs, records=()):
    """Before the model answers: a question about a profit where no costs stand. Then no sum counts as the answer. gain, costs: the words of
    web/rian (rn_rq_gain, rn_rq_costs) in the person's language."""
    asked = next((t["text"] for t in reversed(chat["turns"]) if t["who"] == "person"), "")
    stands = [p for f in chat["files"] for p in f["passages"]] + [r["text"] for r in records]
    if writing(chat) and stands and _says(asked, gain) and not any(_says(x, costs) for x in [*stands, *(t["text"] for t in chat["turns"] if t["who"] == "person")]):
        chat["turns"][-1]["doubt"] = "no_costs"
    return chat["turns"][-1].get("doubt")


def stop(chat):
    if not writing(chat):
        return False
    chat["turns"][-1].update(state="stopped", raw="")
    return True


def again(chat):
    """Try again: the answer before is kept beside the new one."""
    t = chat["turns"][-1] if chat["turns"] else None
    if t is None or t.get("state") not in ("done", "stopped", "held"):
        return False
    before = (t["before"] + ([t["text"]] if t["text"] else []))[-CHAT["versions_max"]:]
    chat["turns"][-1] = dict(_answer("writing"), before=before)
    return True


def go_on(chat):
    """An answer that stopped early goes on: what stands there stays, and only what follows is checked anew."""
    t = chat["turns"][-1] if chat["turns"] else None
    if t is None or t.get("state") != "stopped" or not t["text"] or t.get("doubt"):
        return False
    t.update(state="writing", raw="", lead={"text": t["text"], "check": t["check"], "sums": [list(x) for x in t.get("sums", [])]})
    return True


def about(chat, part):
    """The question just asked is about one part of what stands in the chat (what the person marked). True when it was taken."""
    part = re.sub(r"\s+", " ", part).strip()[:CHAT["part"]["chars"]]
    if not part or not writing(chat) or len(chat["turns"]) < 2:
        return False
    chat["turns"][-2]["part"] = part
    return True


def edits(chat, text, part=""):
    """The question just asked is about changing this whole text, or only the marked part of it."""
    text, part = text.strip(), part.strip()
    if not text or len(text) > CHAT["text_max"] or not writing(chat) or len(chat["turns"]) < 2:
        return False
    chat["turns"][-2]["whole"] = text
    if part and part in text and part != text:
        chat["turns"][-2]["marked"] = part
    return True


def pictured(chat, name, film=0):
    """The question just asked is about a picture, or a sheet with so many moments of a film. The chat keeps the picture's name and never the picture."""
    name = re.sub(r"\s+", " ", name).strip()[:CHAT["picture"]["name_chars"]]
    if not name or not writing(chat) or len(chat["turns"]) < 2:
        return False
    chat["turns"][-2]["picture"] = name
    if film:
        chat["turns"][-2]["film"] = film
    return True


def picture_type(head):
    """The kind of picture by its first bytes, never by its name; None for anything else."""
    return "image/jpeg" if head[:3] == b"\xff\xd8\xff" else "image/png" if head[:8] == b"\x89PNG\r\n\x1a\n" else "image/webp" if head[:4] == b"RIFF" and head[8:12] == b"WEBP" else None


def change(chat, n, text, day, adult, flags=()):
    """The person changes an earlier question: everything after it goes, because it answered something else."""
    if writing(chat) or not 0 <= n < len(chat["turns"]) or chat["turns"][n]["who"] != "person":
        return {"ok": False, "why": "not_there"}
    trial = dict(chat, turns=chat["turns"][:n])
    r = say(trial, text, day, adult, flags)
    if r["ok"]:
        chat.update(trial)
    return r


# ---- what the model is shown ----
def context(chat, room=None):
    """The turns the model sees, oldest first: [{"n", "who", "text"}]. The newest fill half the room; then the person's earlier words that
    share most with the question or hold a figure."""
    room = CHAT["context"]["chars"] if room is None else room
    turns = [(i, t) for i, t in enumerate(chat["turns"]) if t["text"] and t.get("state") not in ("held", "help")]
    if not turns:
        return []
    took, used, half = {turns[-1][0]}, len(turns[-1][1]["text"]), room * CHAT["context"]["newest_share_bp"] // 10000
    for i, t in reversed(turns[:-1]):
        if used + len(t["text"]) > half:
            break
        took.add(i)
        used += len(t["text"])
    want = set(rian_zap.words(next((t["text"] for _, t in reversed(turns) if t["who"] == "person"), "")))
    older = [(i, t) for i, t in turns if i not in took and t["who"] == "person"]

    def worth(t):
        return 2 * len(want & set(rian_zap.words(t["text"]))) + (1 if rian_zap._number(t["text"]) else 0)
    for i, t in sorted(older, key=lambda x: (-worth(x[1]), -x[0])):
        if used + len(t["text"]) <= room:
            took.add(i)
            used += len(t["text"])
    return [{"n": i, "who": t["who"], "text": t["text"]} for i, t in turns if i in took]


def _telling(text):
    """The words that name something: long enough, or written without spaces."""
    return {w for w in _about(text) if len(w) >= CHAT["unnamed"]["letters_least"] or any(a <= ord(c) <= b for c in w for a, b in rian_zap._UNSPACED)}


def unnamed(asked, texts):
    """Whether no telling word of the question stands in any passage: sugar is asked for and only rice is there, or the languages differ."""
    want, there = _telling(asked), {w for t in texts for w in _telling(t)}
    return bool(want and there) and not any(rian_zap._same(w, x) for w in want for x in there)


_SIGN = "[$\u00a2-\u00a5\u058f\u060b\u09f2\u09f3\u0e3f\u17db\u20a0-\u20cf]"
_MONEY = re.compile(r"[0-9][0-9.,]*\s?(?:[A-Z]{3}(?![^\W_])|%s)|(?:(?<![^\W_])[A-Z]{3}|%s)\s?[0-9][0-9.,]*" % (_SIGN, _SIGN))


def codes(asked, texts):
    """The numbers of papers a question names: (those of the records, however they were typed: "O-312", "o 312", "o312"; those nobody wrote down;
    the question without them, because no figure of a paper's number is an amount)."""
    known, rest = [], asked
    for code in sorted({c for t in texts for c in _CODE.findall(t)}, key=lambda c: (-len(c), c)):
        way = re.compile(r"(?<![^\W_])" + r"[-\s]?".join(re.escape(x) for x in code.split("-")) + r"(?![^\W_])", re.I)
        if way.search(rest):
            known.append(code)
            rest = way.sub(" ", rest)
    return known, list(dict.fromkeys(_CODE.findall(rest))), _CODE.sub(" ", rest)


def standing(asked, texts):
    """The lines a figure or a name of the question stands in, when they say more: "Jean still owes us 31,000?" beside "Jean 31,000 RWF, paid"."""
    lines = [line.strip() for t in texts for line in re.split(_PART, t) if line.strip()]
    known, _, asked = codes(asked, texts)
    money, names = rian.numbers_in(" ".join(_MONEY.findall(rian.digits(asked)))), _names(asked)
    out = [x for c in known for x in lines if c in _CODE.findall(x) and _about(_CODE.sub(" ", x))]
    for v in dict.fromkeys(rian.numbers_in(asked)):
        if v >= CHAT["new_figures"]["least"] or v in money:                  # a small figure counts when a currency stands beside it
            out += [x for x in [next((line for line in lines if v in rian.numbers_in(line)), "")] if _about(x)]
    points = [len(names & _names(x)) for x in lines]
    out += [x for x, n in zip(lines, points) if n and n == max(points) and len(_about(x)) > n]
    return list(dict.fromkeys(x[:CHAT["where_chars"]] for x in out))[:CHAT["standing"]["lines_max"]]


def calendar(asked, texts, today):
    """The days that matter to a question about days, counted by LynkOmni: [(day, how many days from today, below zero when past)]. Those of the
    question first, then those of the lines it speaks of, then the nearest ones. Nothing when the question speaks of no day."""
    named = rian_contract.days_in(asked, today)
    if not named and not rian_contract.says_days(asked):
        return []
    gap = lambda d: (datetime.date.fromisoformat(d) - datetime.date.fromisoformat(today)).days  # noqa: E731
    near = [d for x in standing(asked, texts) for d in rian_contract.days_in(x, today)]
    rest = sorted({d for x in texts for d in rian_contract.days_in(x, today)}, key=lambda d: (abs(gap(d)), d))
    return [(d, gap(d)) for d in dict.fromkeys(named + near + rest) if gap(d)][:CHAT["calendar"]["days_max"]]


def _weekday(day):
    return ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")[datetime.date.fromisoformat(day).weekday()]


def calendar_note(days):
    K = CHAT["calendar"]
    said = [K["ahead" if n > 0 else "past"].replace("{day}", d).replace("{weekday}", _weekday(d)).replace("{n}", str(abs(n))) for d, n in days]
    return K["note"].replace("{days}", "; ".join(said)) if said else ""


def percent_notes(asked):
    """How a change by a percent of the question is written as a sum: 10% less is FIGURE * 0.9. The model only chooses which one is meant."""
    P, out = CHAT["percent"], []
    for v in [v for v in rian.percents_in(asked, most=P["most"]) if v > 0][:P["asked_max"]]:
        part = {"p": rian._plain(v), "part": rian._plain(v / 100), "more": rian._plain(1 + v / 100), "less": rian._plain(1 - v / 100)}
        out.append(re.sub(r"\{(p|part|more|less)\}", lambda m: part[m.group(1)], P["note"].replace("{less}", P["less"] if v < 100 else "")))
    return out


def percent_beside(chat, i, records=()):
    """LynkOmni's own sums for a question that names one percent, when the answer holds none of their results: [("18.50 * 1.2", "22.20"), ...] or None. Only
    where one amount alone can be meant: the one in the question, or the only one on the lines it speaks of. Which sum is meant, the person sees."""
    P, t = CHAT["percent"], chat["turns"][i]
    asked = next((x["text"] for x in reversed(chat["turns"][:i]) if x["who"] == "person"), "")
    ps = [v for v in rian.percents_in(asked, most=P["most"]) if v > 0]
    if len(ps) != 1 or t.get("doubt"):
        return None
    texts = [p for f in chat["files"] for p in f["passages"]] + [r["text"] for r in records]
    rest = codes(asked, texts)[2]
    base = list(dict.fromkeys([v for m in _MONEY.findall(rian.digits(rest)) for v in rian.numbers_in(m)] + [v for v in rian.numbers_in(rest) if v >= CHAT["new_figures"]["least"] and v != ps[0]]))
    if not base:
        said = set(rian_zap.words(asked))
        named = [x for t in texts for x in t.split("\n") if (ws := rian_zap.words(x.partition(":")[0])) and ":" in x and set(ws) <= said]   # "Rice: 2.80"
        base = list(dict.fromkeys(v for line in named or standing(asked, texts) for m in _MONEY.findall(rian.digits(line)) for v in rian.numbers_in(m)))
    if len(base) != 1 or not base[0]:
        return None
    v, p = base[0], ps[0] / 100
    sums = [("*", 1 + p), *([("*", 1 - p)] if p < 1 else []), ("*", p), ("/", 1 + p)]
    out = [(f"{rian.shown(v)[0]} {how} {rian._plain(x)}", rian.shown(v * x if how == "*" else v / x)[0]) for how, x in sums]
    said = {rian.shown(x)[0] for x in rian.numbers_in(t["text"])}
    return None if said & {x for _, x in out} else out


def notes(asked, texts, today=None):
    """What the model is told beside the question: figures of it that stand nowhere, what stands beside those that do, or that nothing of it is there."""
    there, least = [v for t in texts for v in rian.numbers_in(t)], CHAT["new_figures"]["least"]
    _, unknown, rest = codes(asked, texts)
    new = unknown + list(dict.fromkeys(rian.shown(v)[0] for v in rian.numbers_in(rest) if v >= least and v not in there))   # a wrong figure in a question is easily repeated
    says = standing(asked, texts)
    note = "\n\n" + CHAT["new_figures"]["note"].replace("{figures}", ", ".join(new)) if new else ""
    note += "\n\n" + CHAT["standing"]["note"].replace("{lines}", "\n".join(f'"{x}"' for x in says)) if says else ""
    days = calendar_note(calendar(asked, texts, today)) if today else ""
    note += "".join("\n\n" + x for x in percent_notes(asked) + ([days] if days else []))
    return note + ("\n\n" + CHAT["unnamed"]["note"] if unnamed(asked, texts) else "")


def prompt(chat, lang_name, records=(), room=None, trade=""):
    """What goes to the model: {"system", "messages": [{"role", "content"}]}. Files come as numbered passages nearest to the question. trade: the words
    of the business's trade (core/rian_trades.py tell)."""
    seen = context(chat, room)
    fill = {"lang": lang_name, "today": f"{_weekday(chat['day'])} {chat['day']}", "open": "{{", "close": "}}"}
    system = re.sub(r"\{\{(\w+)\}\}", lambda m: fill[m.group(1)], CHAT["prompt"]) + trade
    asked = next((t["text"] for t in reversed(chat["turns"]) if t["who"] == "person"), "")
    want = set(rian_zap.words(asked))
    ps = [(f["name"], p) for f in chat["files"] for p in f["passages"]] + [(r["name"], r["text"]) for r in records]
    near = sorted(sorted(range(len(ps)), key=lambda i: (-len(want & set(rian_zap.words(ps[i][1]))), i))[:rian.D["chunk_passages"]])
    def part(n):
        held = chat["turns"][n].get("part")
        whole, marked = chat["turns"][n].get("whole"), chat["turns"][n].get("marked")
        return CHAT["part"]["note"].replace("{part}", held) if held else CHAT["edit"]["part"].replace("{text}", whole).replace("{part}", marked) if whole and marked else CHAT["edit"]["note"].replace("{text}", whole) if whole else ""
    messages = [{"role": "user" if t["who"] == "person" else "assistant", "content": part(t["n"]) + t["text"]} for t in seen]
    if near and messages:
        held = "\n".join(f"[{k + 1}] ({ps[i][0]}) {ps[i][1]}" for k, i in enumerate(near))
        last = next(m for m in reversed(messages) if m["role"] == "user")
        note = notes(asked, [t for _, t in ps], chat["day"])
        note += "\n\n" + CHAT["doubts"][chat["turns"][-1]["doubt"]] if chat["turns"][-1].get("doubt") else ""
        last["content"] = f"Passages:\n{held}\n\nQuestion:\n{last['content']}{note}"
    if writing(chat) and len(chat["turns"]) > 1 and chat["turns"][-2].get("picture"):
        next(m for m in reversed(messages) if m["role"] == "user")["content"] += "\n\n" + CHAT["picture"]["note"] + (" " + CHAT["picture"]["film"]["note"].replace("{n}", str(chat["turns"][-2]["film"])) if chat["turns"][-2].get("film") else "")
    if chat["turns"] and chat["turns"][-1].get("lead") and writing(chat):
        messages.append({"role": "user", "content": CHAT["go_on"]["note"]})
    return {"system": system, "messages": messages}


# ---- history ----
def _days(a, b):
    return (datetime.date.fromisoformat(b) - datetime.date.fromisoformat(a)).days


def history(chats, who, plan, day, search="", archived=False):
    """A person's own chats, the pinned ones first, then newest first: those kept, inside their plan's days, holding every word searched for. An
    archived chat is left out of the usual list and still found by a search; archived shows only those."""
    most, want = rian_choice.P[plan]["history_days"], set(rian_zap.words(search))
    out = []
    for c in chats.values():
        if c["by"] != who or not c["kept"] or not c["turns"] or most is not None and _days(c["day"], day) > most:
            continue
        away = bool(c.get("archived"))
        if archived and not away or away and not archived and not want:
            continue
        if want <= set(rian_zap.words(c["title"] + " " + " ".join(t["text"] for t in c["turns"]))):
            out.append({"id": c["id"], "title": c["title"], "day": c["day"], **{k: c[k] for k in ("pinned", "archived", "project") if c.get(k)}})
    out = sorted(sorted(out, key=lambda c: c["id"]), key=lambda c: c["day"], reverse=True)
    return sorted(out, key=lambda c: not c.get("pinned"))


def mark(chat, who, what, on):
    """Pins or archives a chat, or takes that back. An archived chat is never pinned."""
    if who != chat["by"] or what not in ("pinned", "archived") or not chat["kept"]:
        return False
    chat.pop(what, None)
    if on:
        chat[what] = True
        chat.pop("archived" if what == "pinned" else "pinned", None)
    return True


def mark_all(chats, who, on):
    """Archives all of a person's kept chats, or brings them all back. How many changed."""
    mine = [c for c in chats.values() if c["by"] == who and c["kept"] and c["turns"] and bool(c.get("archived")) != on]
    for c in mine:
        mark(c, who, "archived", on)
    return len(mine)


def delete_all(stores, who):
    """Every chat of this person from every store. How many there were."""
    mine = [k for k, c in stores["chats"].items() if c["by"] == who]
    for k in mine:
        delete(stores, k, who)
    return len(mine)


def share(stores, chat, who, role, share_id, day):
    """A copy of this moment for the team: what was asked and the answers that were shown, never what was held back. It takes the place of an earlier copy; copies whose days are over go."""
    s, shares = CHAT["shares"], stores.setdefault("shares", {})
    if who != chat["by"]:
        return {"ok": False, "why": "not_there"}
    if not chat["kept"] or not any(t["who"] == "assistant" and t["state"] == "done" and t["text"] for t in chat["turns"]):
        return {"ok": False, "why": "empty"}
    if writing(chat):
        return {"ok": False, "why": "still_writing"}
    if any(t.get("state") == "help" for t in chat["turns"]):
        return {"ok": False, "why": "help"}
    old = [k for k, x in shares.items() if x["chat"] == chat["id"] or x["until"] < day]
    if sum(x["by"] == who and k not in old for k, x in shares.items()) >= s["max"]:
        return {"ok": False, "why": "too_many"}
    for k in old:
        del shares[k]
    until = (datetime.date.fromisoformat(day) + datetime.timedelta(days=s["days"])).isoformat()
    turns = [{"who": t["who"], "text": t["text"]} for t in chat["turns"] if t["text"] and (t["who"] == "person" or t["state"] in ("done", "stopped"))]
    shares[share_id] = {"id": share_id, "chat": chat["id"], "by": who, "role": role, "title": chat["title"], "day": day, "until": until, "turns": turns}
    return {"ok": True}


def shares_for(stores, who, role, day):
    """The copies this person may read today, the newest first: their own, those of their role, and those of a role that sees less."""
    out = [x for x in stores.get("shares", {}).values() if x["until"] >= day and (x["by"] == who or x["role"] == role or x["role"] in CHAT["shares"]["above"].get(role, []))]
    return sorted(sorted(out, key=lambda x: x["id"]), key=lambda x: x["day"], reverse=True)


def unshare(stores, who, role, share_id):
    """Ends a copy: who shared it, or the owner."""
    x = stores.get("shares", {}).get(share_id)
    if not x or x["by"] != who and role != "owner":
        return False
    del stores["shares"][share_id]
    return True


def share_on(stores, who, role, share_id, new_id, day):
    """A chat of one's own that goes on from a copy. Its answers count as unchecked: the reader's own records are asked again. None when it may not be read."""
    x = next((s for s in shares_for(stores, who, role, day) if s["id"] == share_id), None)
    if not x:
        return None
    turns = [{"who": "person", "text": t["text"]} if t["who"] == "person" else {**_answer("done"), "text": t["text"], "raw": t["text"]} for t in x["turns"]]
    return {**new_chat(new_id, who, day), "title": x["title"], "turns": turns}


def branch(chat, i, new_id, day):
    """A new chat that goes on from one answer: the same words and files up to it. The first chat stays as it is. None while something is being written."""
    if writing(chat) or not 0 <= i < len(chat["turns"]) or chat["turns"][i]["who"] != "assistant":
        return None
    out = copy.deepcopy({k: v for k, v in chat.items() if k not in ("pinned", "archived")})
    out.update(id=new_id, day=day, turns=out["turns"][:i + 1])
    return out


def keep(chat, who):
    """A chat that was not to be kept is kept after all, only when the person says so."""
    if who != chat["by"] or chat["kept"] or not chat["turns"]:
        return False
    chat["kept"] = True
    return True


def drop_file(chat, i):
    """Takes a file away again; the next answers no longer read it."""
    if writing(chat) or not 0 <= i < len(chat["files"]):
        return False
    del chat["files"][i]
    return True


def as_text(chats, me, it):
    """Chats as one plain text to keep: every title with its day, and who said what. me and it are the names shown for the person and the assistant."""
    parts = []
    for c in chats:
        lines = [f"# {c['title']}", c["day"]] + [f"{me if t['who'] == 'person' else it}: {t['text']}" for t in c["turns"] if t["text"]]
        parts.append("\n\n".join(lines))
    return "\n\n---\n\n".join(parts) + ("\n" if parts else "")


def rename(chat, who, title):
    t = re.sub(r"\s+", " ", title).strip()
    if who != chat["by"] or not t or len(t) > CHAT["title_chars"]:
        return False
    chat["title"] = t
    return True


def delete(stores, chat_id, who):
    """Removes one chat from every store ({store: {key: {"chat": id, ...}}}; chats by their own id). False when it is not theirs."""
    if stores["chats"].get(chat_id, {}).get("by") != who:
        return False
    for name in CHAT["stores"]:
        held = stores.get(name, {})
        for k in [k for k, v in held.items() if (k == chat_id if name == "chats" else v["chat"] == chat_id)]:
            del held[k]
    return True


def expired(stores, plans, day):
    """The chats whose days are over under their person's plan (plans: {person: plan}), and those not kept from an earlier day."""
    out = []
    for c in stores["chats"].values():
        most = rian_choice.P[plans[c["by"]]]["history_days"]
        if not c["kept"] and c["day"] < day or most is not None and _days(c["day"], day) > most:
            out.append(c["id"])
    return sorted(out)


# ---- Turn this into ----
def turn_into(chat, kind, offered, record):
    """A draft from the person's own words in the chat, never from the assistant's. It is only a draft until they confirm it."""
    said = "\n".join(t["text"] for t in chat["turns"] if t["who"] == "person")
    return {**rian_zap.form(kind, offered, said, record), "kind": kind, "chat": chat["id"], "state": "draft"}
