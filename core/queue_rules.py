"""What the owner sets for a section and for the place in LynkQueue (EVERY OPTION, piece 1), on catalog/queue-rules.v1.json. The page's twin is
ts/src/queuerules.ts (contract/vectors/queue-rules.v1.json). A rule is a dict with only what was chosen; {} is everything as it always was.
Section: days: seven of [opens, closes] or None (Monday first), stop: no new tickets, most, usual, goal, near, note, group, kiosk: False.
Place: order: one of R["order"], hours: [[from, to, order]]."""
import json, os, re

from core import queue_tickets as Q

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "queue-rules.v1.json"), encoding="utf-8") as _f: R = json.load(_f)
FIELDS = ("days", "stop", "most", "usual", "goal", "near", "note", "group", "kiosk", "paperwork", "done", "party", "names")


def _whole(v, span): return type(v) is int and span[0] <= v <= span[1]
def _pair(p): return isinstance(p, list) and len(p) == 2 and all(type(m) is int and 0 <= m <= 1440 for m in p)


def wrong(r):
    """What is wrong with a section's rule: its fields, in the order of the page."""
    out = [k for k in r if k not in FIELDS]
    d = r.get("days")
    if d is not None and not (isinstance(d, list) and len(d) == 7 and all(p is None or _pair(p) for p in d) and any(d)): out.append("days")
    out += [k for k in ("most", "usual", "goal", "near", "paperwork", "party") if r.get(k) is not None and not _whole(r[k], R[k])]
    out += [k for k in ("note", "group") if r.get(k) is not None and not (isinstance(r[k], str) and len(r[k].strip()) <= R[k])]
    if r.get("done") is not None and names_wrong(r["done"]): out.append("done")
    n = r.get("names")
    if n is not None and not (isinstance(n, dict) and 1 <= len(n) <= 60 and all(re.fullmatch(r"[a-z]{2,3}(-[A-Z][A-Za-z]{1,3})?", k) and isinstance(v, str) and 1 <= len(v.strip()) <= R["name"] for k, v in n.items())): out.append("names")
    return out + [k for k in ("stop", "kiosk") if r.get(k) is not None and type(r[k]) is not bool]


def party_ok(r, n):
    """May n people come with one ticket here: one always; more only up to the owner's number."""
    return type(n) is int and 1 <= n <= (r.get("party") or 1)


def names_wrong(v):
    """What a counter can say was done: 1 to 12 different names of at most 40 characters."""
    return not (isinstance(v, list) and 1 <= len(v) <= R["done"] and all(isinstance(x, str) and 1 <= len(x.strip()) <= R["done_name"] for x in v) and len({x.strip().lower() for x in v}) == len(v))


def visit_wrong(sections, known):
    """The sections of one visit in the order the person needs them: 1 to 5, each once, each of this place."""
    return not (1 <= len(sections) <= R["visit"] and len(set(sections)) == len(sections) and all(x in known for x in sections))


def in_line(t, now):
    """Does a waiting ticket stand in the line now: not set aside, and not sent on for later. now: whole minutes that never start again."""
    return not t.get("aside") and (t.get("not_before") or 0) <= now


def at_counter(t, counter, own, now):
    """May this counter call it: it stands in the line, and it waits for everybody or for this counter. own: this counter takes only its own."""
    only = t.get("only")
    return in_line(t, now) and (counter in only if only else not own)


def paperwork_left(minutes, done_s, now_s):
    """Seconds a counter still has for the paperwork of the last person; 0 when the next one can be called."""
    return max(0, minutes * 60 - (now_s - done_s)) if minutes and done_s is not None else 0


def notice_wrong(n):
    """A message to everybody who waits: kind (late: we start n minutes later; slow: it takes longer today; own: typed), until (minutes since 1970)."""
    out = [] if n.get("kind") in R["notice"] else ["kind"]
    if n.get("kind") == "late" and not _whole(n.get("minutes"), R["notice_minutes"]): out.append("minutes")
    if n.get("kind") == "own" and not (isinstance(n.get("text"), str) and 1 <= len(n["text"].strip()) <= R["notice_words"]): out.append("text")
    return out + ([] if _whole(n.get("for"), R["notice_minutes"]) else ["for"])


def notice_on(n, section, now):
    """Does it stand for this section now. No sections chosen: for all of them."""
    return bool(n) and now < n["until"] and (not n.get("sections") or section in n["sections"])


def screen_wrong(c, known):
    """What a screen in the hall shows: sections (none: all), last (how many numbers called before), minutes, clock, size."""
    out = [k for k in c if k not in ("sections", "last", "minutes", "clock", "size")]
    if any(x not in known for x in c.get("sections") or []): out.append("sections")
    if c.get("last") is not None and not _whole(c["last"], R["last_called"]): out.append("last")
    return out + ([] if c.get("size", "normal") in R["sizes"] else ["size"])


def report(rows, by):
    """rows: {section, counter, hour, day, state, wait (seconds or None)}. One line for each section, counter, hour or day: [key, tickets, served,
    missed, left, not served, usual wait in whole minutes], the counter None first (never called); and the busiest hour."""
    g, hours = {}, {}
    for r in rows:
        x = g.setdefault(r[by], [0, 0, 0, 0, 0, 0, 0]); x[0] += 1; hours[r["hour"]] = hours.get(r["hour"], 0) + 1
        for i, s in enumerate(("served", "missed", "left", "not_served_today")): x[i + 1] += r["state"] == s
        if r["wait"] is not None: x[5] += r["wait"]; x[6] += 1
    keys = sorted(g, key=lambda k: (k is not None, k if k is not None else ""))
    return {"rows": [[k, *g[k][:5], int((g[k][5] / g[k][6] + 30) // 60) if g[k][6] else None] for k in keys], "busiest_hour": min(hours, key=lambda h: (-hours[h], h)) if hours else None}


def place_wrong(p):
    out = [] if p.get("order", "list") in R["order"] else ["order"]
    h = p.get("hours") or []
    if len(h) > R["order_hours"] or any(not (isinstance(x, list) and len(x) == 3 and _pair(x[:2]) and x[0] != x[1] and x[2] in R["order"]) for x in h): out.append("hours")
    return out


def minutes_left(sec, days, weekday, minute):
    """Minutes until the section closes, or None when it is closed now. With days, last night's late hours still count after midnight."""
    if not days: return Q.minutes_left(sec["opens_min"], sec["closes_min"], minute)
    y, d = days[(weekday - 1) % 7], days[weekday]
    if y and y[1] % 1440 < y[0] and minute < y[1] % 1440: return y[1] % 1440 - minute
    if not d: return None
    o, c = d
    if o % 1440 == c % 1440: return 1440 if days[(weekday + 1) % 7] and days[(weekday + 1) % 7][0] % 1440 == days[(weekday + 1) % 7][1] % 1440 else 1440 - minute
    if o < c: return c - minute if o <= minute < c else None
    return 1440 - minute + c if minute >= o else None


def opens_in(sec, days, weekday, minute):
    """Whole minutes until the section opens the next time (never now); a ticket is for its own day and ends then."""
    if not days: return 1440 - (minute - sec["opens_min"]) % 1440
    for k in range(8):
        d = days[(weekday + k) % 7]
        if d and k * 1440 + d[0] > minute: return k * 1440 + d[0] - minute
    return 7 * 1440


def open_since(sec, days, weekday, minute):
    """Minutes since the section opened, for one that is open now."""
    if not days: return (minute - sec["opens_min"]) % 1440
    y = days[(weekday - 1) % 7]
    return minute + 1440 - y[0] if y and y[1] % 1440 < y[0] and minute < y[1] % 1440 else minute - days[weekday][0]


def why(sec, r, left, given):
    """Why no ticket can be given now, or "". given: tickets of this section so far today."""
    if left is None: return "section_closed"
    if r.get("stop"): return "no_new_tickets"
    if r.get("most") and given >= r["most"]: return "day_full"
    if left < 1440 and sec.get("last_ticket_before_min", 0) > 0 and left <= sec["last_ticket_before_min"]: return "after_last_ticket_time"
    return ""


def way(p, minute):
    """Who is called next at this minute of the day: the way of the hours it falls in, else the place's own."""
    for a, b, w in p.get("hours") or []:
        if (a <= minute < b) if a < b else (minute >= a or minute < b): return w
    return p.get("order", "list")


def counter_order(lines, how):
    """The line of a counter that serves several sections. lines: [{"ids": [in the section's own fair order], "at": {id: minute it was given},
    "goal": minutes or None}] in the order the manager set. list: one section after the other. longest: whoever is first in a section and has
    waited longest. goal: whoever is first and is nearest to (or furthest past) the section's goal; a section without one comes after."""
    if how == "list" or len(lines) < 2: return [i for x in lines for i in x["ids"]]
    at, out = [0] * len(lines), []
    while True:
        heads = [(n, x) for n, x in enumerate(lines) if at[n] < len(x["ids"])]
        if not heads: return out
        def key(h):
            n, x = h; t = x["at"][x["ids"][at[n]]]
            return (0, t, n) if how == "longest" else (0, t + x["goal"], n) if x.get("goal") else (1, t, n)
        n, x = min(heads, key=key); out.append(x["ids"][at[n]]); at[n] += 1
