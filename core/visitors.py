"""Visitors who are invited before the day (LynkAttend, build section 13). The rules alone, on whole days and minutes of the place; the Python
reference of ts/src/visitorlive.ts (contract/vectors/visitors.v1.json; run python3 tools/visitors_vectors.py after a change). Numbers: catalog/visitors.v1.json."""
import datetime as dt, hashlib, json, pathlib, unicodedata

R = json.loads((pathlib.Path(__file__).resolve().parent.parent / "catalog/visitors.v1.json").read_text(encoding="utf-8"))


def day_no(d):
    """The number of a calendar day YYYY-MM-DD, or None when there is no such day."""
    try: x = dt.date.fromisoformat(d) if isinstance(d, str) and len(d) == 10 else None
    except ValueError: return None
    return x.toordinal() if x else None


def problems(v, today):
    """Everything wrong with an invitation, at once: names, host, days, times."""
    names = [n.strip() for n in v["names"] if n.strip()]; a, z, t = day_no(v["from"]), day_no(v["until"]), day_no(today); out = []
    if not 1 <= len(names) <= R["names_at_once"] or any(len(n) > R["name_max"] for n in names): out.append("names")
    if not v["host"]: out.append("host")
    if a is None or z is None or a < t or z < a or z - a >= R["longest_days"] or a - t > R["ahead_days"] or (v.get("every") and z - a < v["every"]): out.append("days")
    if not 0 <= v["start"] < v["end"] <= 1439: out.append("times")
    if v.get("every", 0) not in R["every"] or type(v.get("every", 0)) is not int: out.append("every")
    if len(v.get("group", "")) > R["group_max"]: out.append("group")
    if len(set([v["host"], *v.get("hosts", ())])) > R["hosts_max"] or len(set(v.get("tell", ()))) > R["hosts_max"]: out.append("hosts")
    return out


def coming(v, day):
    """True on a day of the visit: every day from the first to the last, or only the same weekday as the first."""
    n, a = day_no(day), day_no(v["from"]); return a <= n <= day_no(v["until"]) and (not v.get("every") or (n - a) % v["every"] == 0)


def next_day(v, today):
    """The next day the visitor is expected, today included; None when there is none."""
    a, z, t = day_no(v["from"]), day_no(v["until"]), day_no(today); n = max(a, t); step = v.get("every") or 1; n += -(n - a) % step
    return dt.date.fromordinal(n).isoformat() if n <= z else None


def plain_name(name):
    """A name for comparing only: small letters, no accents, no signs, the words in order of the alphabet. Mensah Ama is Ama Mensah."""
    s = "".join(c for c in unicodedata.normalize("NFD", name) if not "\u0300" <= c <= "\u036f")
    s = "".join(c if unicodedata.category(c)[0] in "LNM" else " " for c in unicodedata.normalize("NFC", s).lower()); return " ".join(sorted(s.split()))


def on_list(name, rows, today):
    """The first name to check that is the same name and still kept; None when there is none."""
    n, t = plain_name(name), day_no(today)
    return next((r for r in rows if n and plain_name(r["name"]) == n and t - day_no(r["added"]) <= R["list_kept_days"]), None)


def state(v, today):
    """waiting, expected, inside, over, no_show, refused or cancelled."""
    if v["cancelled"]: return "cancelled"
    if v["refused"]: return "refused"
    if v["log"] and v["log"][-1]["out"] is None: return "inside"
    if v["approved"] is None: return "waiting" if today <= v["until"] else "over"
    return "expected" if today <= v["until"] else "over" if v["log"] else "no_show"


def door(v, today, minute):
    """What the kiosk says when a right code is typed: ok, inside, or why not now."""
    s = state(v, today)
    if s == "inside": return "inside"
    if s != "expected": return "ask"
    if not coming(v, today): return "other_day"
    if minute < v["start"] - R["early_minutes"]: return "early"
    return "ask" if minute > v["end"] else "ok"


def paper_mark(title, text):
    """The fingerprint of a paper: a visitor signs exactly this."""
    return hashlib.sha256(f"{title}\n{text}".encode()).hexdigest()


def kind_problems(k):
    """Everything wrong with a kind of visitor: its name, too many questions, and the number of each question that cannot stay as it is."""
    out = []
    if k["id"] not in R["kinds"]["given"] and not 1 <= len(k["name"].strip()) <= R["kinds"]["name_max"]: out.append("name")
    if len(k["questions"]) > R["kinds"]["questions_max"]: out.append("questions")
    return out + [f"q{i}" for i, q in enumerate(k["questions"]) if not 1 <= len(q["text"].strip()) <= R["kinds"]["question_max"] or q["type"] not in R["kinds"]["types"] or q["alert"] not in (("", "yes", "no") if q["type"] == "yes_no" else ("",))]


def unanswered(k, answers):
    """The questions that still need an answer, or a shorter one."""
    if not k: return []
    a = lambda q: answers.get(q["id"], "").strip()
    return [q["id"] for q in k["questions"] if (q["must"] and not a(q)) or len(a(q)) > R["kinds"]["answer_max"] or (q["type"] == "yes_no" and a(q) not in ("", "yes", "no"))]


def asks_manager(k, answers):
    """This kind always waits for a manager, or an answer asks for one. Never a refusal, and the visitor is not told why."""
    return bool(k) and (k["manager"] or any(q["alert"] and answers.get(q["id"], "").strip() == q["alert"] for q in k["questions"]))


def setting_problems(s, people):
    """Everything wrong with the place's own settings for visitors."""
    out, names = [], [plain_name(k["name"]) for k in s["kinds"] if k["id"] not in R["kinds"]["given"]]
    if s["walk_in"] and s["fallback"] not in people: out.append("fallback")
    if len(s["welcome"]) > R["words_max"]: out.append("welcome")
    if len(s["bye"]) > R["words_max"]: out.append("bye")
    if R["badge"]["always"] not in s["badge"] or any(x not in R["badge"]["parts"] for x in s["badge"]): out.append("badge")
    if len(s["kinds"]) > R["kinds"]["max"] or len(set(names)) != len(names) or any(kind_problems(k) for k in s["kinds"]): out.append("kinds")
    return out


def pass_text(code): return R["pass_start"] + code


def pass_read(text):
    """The code on a pass held up to the camera; nothing when it is another code."""
    c = text[len(R["pass_start"]):] if text.startswith(R["pass_start"]) else ""; return c if len(c) == R["code_digits"] and c.isascii() and c.isdigit() else ""


def find_host(typed, people):
    """The one person whose name holds every word that was typed; nothing when there is none or more than one."""
    w = plain_name(typed).split(); hit = [p["id"] for p in people if all(x in plain_name(p["name"]).split() for x in w)] if len("".join(w)) >= R["host_letters"] else []
    return hit[0] if len(hit) == 1 else ""


def visit_hours(v, tz):
    """Each coming day of the visit with its start and end in seconds, on the clock of the place: what a calendar file says."""
    out, d = [], next_day(v, v["from"])
    while d:
        b = [int(dt.datetime.combine(dt.date.fromisoformat(d), dt.time(m // 60, m % 60), tz).timestamp()) for m in (v["start"], v["end"])]; out.append([d, *b])
        d = next_day(v, dt.date.fromordinal(day_no(d) + 1).isoformat())
    return out


def match(row, words, day, state_):
    """A line of the visitors' list against a search: every word stands in the name, the day and the state are the same or not asked for."""
    n = plain_name(row["name"]); return all(w in n for w in plain_name(words).split()) and day in ("", row["day"]) and state_ in ("", row["state"])


def fix_problems(row, change, now):
    """What is wrong with a correction of a line: nothing changed, no reason, no name, or hours that cannot be."""
    out = [] if any(change.get(k) not in (None, row[k]) for k in ("name", "host", "out")) else ["same"]
    if "name" in change and not 1 <= len(change["name"].strip()) <= R["name_max"]: out.append("name")
    if change.get("out") is not None and not row["in"] <= change["out"] <= now: out.append("out")
    if not 1 <= len(change["why"].strip()) <= R["reason_max"]: out.append("why")
    return out


def steps(v, paper, doc, listed, kind=None, answers=None):
    """What is still missing before the visitor may go in: paper, questions, document, then a manager or nothing."""
    if v["paper"] and paper and (v["signed"] or {}).get("mark") != paper["mark"]: return "paper"
    if unanswered(kind, answers or {}): return "questions"
    if doc not in R["documents"]: return "document"
    return "manager" if doc == "none" or listed or v.get("walk") or asks_manager(kind, answers or {}) else "in"
