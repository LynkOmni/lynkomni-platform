"""LynkQueue ticket rules (LynkQ, NEW UPDATE 4, owner locked 2026-11-11, master blueprint section 63). The Python reference;
ts/src/queue.ts must agree on contract/vectors/people.v1.json (run python3 tools/people_vectors.py after a change).

A ticket number is the 3-character section code, a dash and a 6-character Lynk Code from the Lynk Alphabet (2 to 9 and A to Z without
O, 0, I and 1, so nothing is confused): LAB-A2K9P2. Codes count up from 222222 to ZZZZZZ, 32 to the power of 6 = 1,073,741,824 for each
section at each place, and a code is never used twice there. Codes that would spell a rude word are skipped. The order is fair: first
come, first served, appointments at their time, priority by the manager's balance; staff press Call next and never choose."""

ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
CODE_LENGTH = 6
SECTION_LENGTH = 3
CAPACITY = len(ALPHABET) ** CODE_LENGTH          # 1,073,741,824
CALLS_BEFORE_MISSED = 3
PUT_BACK_MINUTES = 15
PUT_BACK_AFTER = 3            # a missed ticket put back goes in after the next 3 people
RUNNING_LATE_PLACES = 3       # running late moves a ticket back 3 places, once
PRIORITY_BALANCE = 3          # default: 1 priority after every 3 others
APPOINTMENT_GRACE_MINUTES = 10
PLEASE_COME_AT = 5            # "Please come now" when 5 people are left
LONGEST_SERVICE_MINUTES = 240
MESSAGE_FRESH_MINUTES = 15    # "It is your turn" is never sent later than this: an old one would send someone running for nothing
BLOCK_SIZE = 1000             # codes set aside for each device for when it is cut off
# Words never spelled in a ticket code or a section code (checked after the code is made). Written in the Lynk Alphabet, so words
# that need O, I, 0 or 1 cannot appear anyway. Country packs may add words for their languages.
BLOCKED = ("FUCK", "FUK", "FCK", "SHT", "CUNT", "DCK", "PUSY", "PUSSY", "SLUT", "WHRE", "RAPE", "NAZ", "KKK", "XXX", "SEX", "ANAL", "ANUS",
           "CUM", "TWAT", "WANK", "FAG", "NGGA", "NGR", "PUTA", "PUTE", "MERDE", "SUCK", "KYS", "STFU", "WTF", "KILL")


def code(n):
    """The n-th code (n from 0), before any skipping: 0 is 222222 and CAPACITY - 1 is ZZZZZZ."""
    if not 0 <= n < CAPACITY:
        raise ValueError("no such code")
    out = []
    for _ in range(CODE_LENGTH):
        n, r = divmod(n, len(ALPHABET))
        out.append(ALPHABET[r])
    return "".join(reversed(out))


def index(c):
    """The position of a code in the count."""
    if not valid_code(c):
        raise ValueError(f"{c} is not a Lynk Code")
    n = 0
    for ch in c:
        n = n * len(ALPHABET) + ALPHABET.index(ch)
    return n


def valid_code(c):
    return isinstance(c, str) and len(c) == CODE_LENGTH and all(ch in ALPHABET for ch in c)


def valid_section(s):
    return isinstance(s, str) and len(s) == SECTION_LENGTH and all(ch in ALPHABET for ch in s) and not rude(s)


def rude(text):
    return any(w in text for w in BLOCKED)


def next_code(after=None):
    """The next code to give out after the last one given (None for the very first), skipping rude words. Returns None when the
    section's codes are used up (it then gets a new section code; old codes are never reused)."""
    n = 0 if after is None else index(after) + 1
    while n < CAPACITY:
        c = code(n)
        if not rude(c):
            return c
        n += 1
    return None


def ticket_number(section, c):
    return f"{section}-{c}"


def reserve_block(after, size=BLOCK_SIZE):
    """A block of codes set aside for one device: the first code and the last code (rude words skipped inside the block when used)."""
    first = next_code(after)
    if first is None:
        return None
    last = code(min(index(first) + size - 1, CAPACITY - 1))
    return {"first": first, "last": last}


def pick_next(waiting, served_since_priority, now_minute, balance=PRIORITY_BALANCE):
    """Who Call next brings, fairly. waiting is a list of tickets {"id", "seq" (arrival order), "priority": bool, "appointment": minute
    or None, "held": bool}; held tickets (On hold, Running late in effect) are skipped. Appointments due within the grace come first,
    then a priority ticket once `balance` others have been served since the last priority (or when no one else waits), else the oldest."""
    live = [t for t in waiting if not t.get("held")]
    if not live:
        return None
    due = sorted((t for t in live if t.get("appointment") is not None and t["appointment"] <= now_minute + APPOINTMENT_GRACE_MINUTES),
                 key=lambda t: (t["appointment"], t["seq"]))
    if due:
        return due[0]["id"]
    normal = sorted((t for t in live if not t.get("priority") and t.get("appointment") is None), key=lambda t: t["seq"])
    prio = sorted((t for t in live if t.get("priority") and t.get("appointment") is None), key=lambda t: t["seq"])
    if prio and (served_since_priority >= balance or not normal):
        return prio[0]["id"]
    if normal:
        return normal[0]["id"]
    later = sorted(live, key=lambda t: (t.get("appointment") or 0, t["seq"]))
    return later[0]["id"]


def line_order(waiting, served_since_priority, now_minute, balance=PRIORITY_BALANCE):
    """The whole line, exactly as pick_next would call it one by one, in a single pass (a full hall is a thousand people)."""
    live, since, out = [t for t in waiting if not t.get("held")], served_since_priority, []
    appts = sorted((t for t in live if t.get("appointment") is not None), key=lambda t: (t["appointment"], t["seq"]))
    due = [t for t in appts if t["appointment"] <= now_minute + APPOINTMENT_GRACE_MINUTES]
    normal = sorted((t for t in live if not t.get("priority") and t.get("appointment") is None), key=lambda t: t["seq"])
    prio = sorted((t for t in live if t.get("priority") and t.get("appointment") is None), key=lambda t: t["seq"])
    for t in due:
        out.append(t["id"]); since = 0 if t.get("priority") else since + 1
    n = p = 0
    while n < len(normal) or p < len(prio):
        if p < len(prio) and (since >= balance or n >= len(normal)):
            out.append(prio[p]["id"]); p, since = p + 1, 0
        else:
            out.append(normal[n]["id"]); n, since = n + 1, since + 1
    return out + [t["id"] for t in appts[len(due):]]


def place_of(ticket_id, order):
    """The person's place as a plain number (1 = next)."""
    return order.index(ticket_id) + 1


def wait_minutes(place, average_service_minutes, open_counters):
    """About how long, rounded up; always shown as an estimate."""
    if open_counters < 1:
        return None
    return -(-(place * average_service_minutes) // open_counters)


def minutes_left(opens, closes, minute):
    """Minutes until a section closes, or None when it is closed now. A section may stay open past midnight (20:00 to 06:00). Opening and
    closing at the same time, or 00:00 to 24:00, is open all day and night: always a whole day left."""
    if opens % 1440 == closes % 1440:
        return 1440
    if opens < closes:
        return closes - minute if opens <= minute < closes else None
    return 1440 - minute + closes if minute >= opens else closes - minute if minute < closes else None


def learned(hundredths, seconds):
    """The usual serving time after one more person, in hundredths of a minute, so small steps are never rounded away. A counter left
    "serving" for hours (someone forgot to finish) teaches nothing."""
    if not 0 < seconds <= LONGEST_SERVICE_MINUTES * 60:
        return hundredths
    return max(50, (hundredths * 9 + seconds * 100 // 60 + 5) // 10)


def usual_minutes(hundredths):
    return max(1, (hundredths + 50) // 100)


def seq_between(order, ticket_id, seqs, special=()):
    """The arrival number that puts a ticket where the new order has it. Only ordinary tickets count: a priority or appointment ticket
    (special) stands in the line by its own rule, so its arrival number says nothing about the people beside it."""
    i = order.index(ticket_id)
    before = [seqs[t] for t in order[:i] if t not in special]
    after = [seqs[t] for t in order[i + 1:] if t not in special]
    low = before[-1] if before else (after[0] - 1 if after else 0)
    return (low + after[0]) / 2 if after else low + 0.5


def put_back(order, ticket_id, missed_minute, now_minute):
    """Put a missed ticket back after the next 3 people, once, within 15 minutes; returns the new order or None when too late."""
    if now_minute - missed_minute > PUT_BACK_MINUTES:
        return None
    rest = [t for t in order if t != ticket_id]
    at = min(PUT_BACK_AFTER, len(rest))
    return rest[:at] + [ticket_id] + rest[at:]


def running_late(order, ticket_id):
    """Move a ticket back 3 places (once per ticket)."""
    rest = [t for t in order if t != ticket_id]
    at = min(order.index(ticket_id) + RUNNING_LATE_PLACES, len(rest))
    return rest[:at] + [ticket_id] + rest[at:]


# ---- journeys across sections and places (LynkQueue leader gap journey_analytics, section 6) ------------------------------
JOURNEY_MIN_GROUP = 5         # a path or a "left at" group with fewer tickets is never shown on its own, only counted as hidden
JOURNEY_OUTCOMES = ("served", "left", "missed", "not_served_today")


def _avg(total, n):
    """Whole minutes, half rounded up; None with nothing to count."""
    return None if not n else (2 * total + n) // (2 * n)


def journeys(places):
    """places: [{"place": name, "tickets": [{"steps": [{"section", "at", "called", "done", "outcome"}]}]}], times in whole minutes.
    Each ticket's steps are the sections it went through, in order (Send to adds a step); the last step's outcome is the ticket's.
    For each place: tickets, each outcome, the usual whole journey for tickets served (first joined to last done), the usual wait
    (joined to called) and the usual time at the counter (called to done), each over the steps that have them; then the paths
    ("SRV>PAY") with at least JOURNEY_MIN_GROUP tickets, each with its usual journey and its slowest step by usual wait, the
    sections people left from (5 or more), and how many tickets sit in groups too small to show. Places are listed busiest first."""
    out = []
    for p in places:
        tickets = [t for t in p["tickets"] if t.get("steps")]
        counts = {o: 0 for o in JOURNEY_OUTCOMES}
        jt = jn = wt = wn = st = sn = 0
        paths, left = {}, {}
        for t in tickets:
            steps, last = t["steps"], t["steps"][-1]
            o = last.get("outcome")
            if o in counts: counts[o] += 1
            for s in steps:
                if s.get("called") is not None: wt += s["called"] - s["at"]; wn += 1
                if s.get("called") is not None and s.get("done") is not None and s.get("outcome") in ("served", "sent"): st += s["done"] - s["called"]; sn += 1
            key = ">".join(s["section"] for s in steps)
            g = paths.setdefault(key, {"n": 0, "jt": 0, "jn": 0, "w": {}})
            g["n"] += 1
            if o == "served" and last.get("done") is not None:
                d = last["done"] - steps[0]["at"]; jt += d; jn += 1; g["jt"] += d; g["jn"] += 1
            for s in steps:
                if s.get("called") is not None:
                    w = g["w"].setdefault(s["section"], [0, 0]); w[0] += s["called"] - s["at"]; w[1] += 1
            if o == "left": left[last["section"]] = left.get(last["section"], 0) + 1
        shown, hidden = [], 0
        for key in sorted(paths, key=lambda k: (-paths[k]["n"], k)):
            g = paths[key]
            if g["n"] < JOURNEY_MIN_GROUP: hidden += g["n"]; continue
            slow = sorted(g["w"].items(), key=lambda kv: (-_avg(kv[1][0], kv[1][1]), kv[0]))
            shown.append({"path": key, "tickets": g["n"], "journey_minutes": _avg(g["jt"], g["jn"]), "slowest": slow[0][0] if slow else None})
        left_shown = sorted(([s, n] for s, n in left.items() if n >= JOURNEY_MIN_GROUP), key=lambda x: (-x[1], x[0]))
        out.append({"place": p["place"], "tickets": len(tickets), **counts, "journey_minutes": _avg(jt, jn), "wait_minutes": _avg(wt, wn),
                    "serve_minutes": _avg(st, sn), "paths": shown, "left_from": left_shown,
                    "hidden": hidden})
    return sorted(out, key=lambda r: (-r["tickets"], r["place"]))


# ---- the ticket holder's questions (LynkQueue leader gap ai_assistant, section 6) --------------------------------------------
ASK_INTENTS = ("where", "how_long", "counter", "number", "running_late", "leave")
ASK_CONFIRM = ("running_late", "leave")       # these change the ticket, so they need the person's Confirm


def ask_answer(intent, ticket):
    """The answer to one question about the person's own ticket, from the ticket alone: (word key, values, act needing Confirm or
    None). ticket: {"number", "state", "place", "minutes", "counter", "late_used"}. Never a guess: a question the ticket cannot answer
    says so."""
    st = ticket["state"]
    if intent not in ASK_INTENTS: return "ppl_qa_a_unknown", {}, None
    if st not in ("waiting", "called"): return "ppl_qa_a_finished", {}, None
    if intent == "number": return "ppl_qa_a_number", {"number": ticket["number"]}, None
    if intent == "counter":
        return ("ppl_qa_a_counter", {"counter": ticket["counter"]}, None) if st == "called" and ticket.get("counter") else ("ppl_qa_a_not_called", {}, None)
    if st == "called": return "ppl_qa_a_called", {"counter": ticket.get("counter") or ""}, None
    if intent == "where": return "ppl_qa_a_where", {"n": ticket["place"]}, None
    if intent == "how_long": return ("ppl_qa_a_how_long", {"m": ticket["minutes"]}, None) if ticket.get("minutes") is not None else ("ppl_qa_a_no_estimate", {}, None)
    if intent == "running_late":
        return ("ppl_qa_a_late_used", {}, None) if ticket.get("late_used") else ("ppl_qa_a_late_confirm", {"n": RUNNING_LATE_PLACES}, "late")
    return "ppl_qa_a_leave_confirm", {}, "leave"


def _clean(text):
    return "".join(c.lower() if (c.isalpha() or c.isdigit()) else " " for c in text or "")


def ask_words(text):
    """The words of a question that carry meaning: four letters or more (short words such as "the" or "où" count only through
    their pieces, so they never decide a question on their own)."""
    return {w for w in _clean(text).split() if len(w) > 3}


def ask_pieces(text):
    """Three-letter pieces across the words, so languages written without spaces match too."""
    flat = _clean(text).replace(" ", "")
    return {flat[i:i + 3] for i in range(len(flat) - 2)}


ASK_LONG_WORD = 5     # a shared word this long names the question by itself


def ask_intent(text, phrasings):
    """Which question someone asked, in their own words, typed or said: phrasings is {intent: [questions in the person's language
    and English]}. A question matches when it shares a word of five letters or more with one of the intent's questions, or when
    at least half of its three-letter pieces are found there; among matches the most shared (a word 3, a piece 1) wins, ties to the
    earlier intent. None when nothing matches: the answer then says what can be asked. A wrong guess is worse than none."""
    qw, qp, best, top = ask_words(text), ask_pieces(text), None, 0
    for intent in ASK_INTENTS:
        for p in phrasings.get(intent, ()):
            w, pc = qw & ask_words(p), len(qp & ask_pieces(p))
            if not (any(len(x) >= ASK_LONG_WORD for x in w) or (qp and 2 * pc >= len(qp))): continue
            score = 3 * len(w) + pc
            if score > top: best, top = intent, score
    return best
