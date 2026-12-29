"""LynkChat's figures (CHAT; rules in catalog/chat-world.v1.json team.figures): how many chats and calls came in, how long customers waited
for a first answer, and when they waited too long. The reference for ts/src/chatfigures.ts; shared cases in contract/vectors/chat-world.v1.json.

A row is one chat or call: person (only counted, never shown), at (whole minutes on the business's own clock), channel, lang, waited (whole
minutes of the open hours until the first answer, or until now), promised and answered. Nobody of the team is in a row, so these
figures can never rank them. A group of fewer than five customers is hidden, and when hiding one group would give it away, the next
smallest is hidden too."""
from core.chat_world import RULES

RULE = RULES["team"]["figures"]
DAY = 1440


def _people(rows): return len({r["person"] for r in rows})


def _part(rows, n):
    """The wait that n of 100 customers did not go over (the nearest rank, so always a wait that really happened)."""
    w = sorted(r["waited"] for r in rows)
    return w[-(-len(w) * n // 100) - 1]


def _group(rows):
    return {"chats": len(rows), "people": _people(rows), "answered": sum(r["answered"] for r in rows),
            "late": sum(r["waited"] > r["promised"] for r in rows), "half": _part(rows, 50), "most": _part(rows, RULE["most_of_100"])}


def _by(rows, f):
    got = {}
    for r in rows: got.setdefault(f(r), []).append(r)
    size = {k: _people(v) for k, v in got.items()}
    hidden = {k for k, n in size.items() if n < RULE["smallest"]}
    if len(hidden) == 1 and len(got) > 1: hidden.add(min((k for k in got if k not in hidden), key=lambda k: (size[k], k)))
    return [{"key": k, **_group(v)} for k, v in sorted(got.items()) if k not in hidden], len(hidden)


def weekday(at): return (at // DAY + 3) % 7 + 1                                       # 1 Monday to 7 Sunday


def figures(rows, since, to):
    """All figures of the time from since to before to, beside the same length of time just before it."""
    now, old = [r for r in rows if since <= r["at"] < to], [r for r in rows if 2 * since - to <= r["at"] < since]
    out = {"all": None, "before": None, "hidden": {}, "slots": []}
    if _people(now) >= RULE["smallest"]: out["all"] = _group(now)
    if _people(old) >= RULE["smallest"]: out["before"] = _group(old)
    if not out["all"]: return out
    for name, f in (("day", lambda r: r["at"] // DAY), ("hour", lambda r: r["at"] % DAY // 60), ("channel", lambda r: r["channel"]), ("lang", lambda r: r["lang"])):
        out[name], out["hidden"][name] = _by(now, f)
    slots, _ = _by(now, lambda r: weekday(r["at"]) * 100 + r["at"] % DAY // 60)
    late = [s for s in slots if s["late"]]
    late.sort(key=lambda s: (-(s["late"] * 1_000_000 // s["chats"]), -s["late"], s["key"]))
    out["slots"] = [{"weekday": s["key"] // 100, "hour": s["key"] % 100, "late": s["late"], "chats": s["chats"]} for s in late[:RULE["slots_shown"]]]
    return out


def staff(rows, today, an_hour):
    """People needed through a week: [{weekday, since, to (whole hours), people, least, most}], hours that need the same number together.
    today is a whole day since 1970; None while one of the last weeks has no chat or call. An estimate, never who should work."""
    weeks, got = RULE["staff_weeks"], {}
    for r in rows:
        back = today - 1 - r["at"] // DAY
        if 0 <= back < weeks * 7: got.setdefault((weekday(r["at"]), r["at"] % DAY // 60), [0] * weeks)[back // 7] += 1
    if not got or 0 in [sum(v[w] for v in got.values()) for w in range(weeks)]: return None
    up, out = lambda a, b: -(-a // b), []
    for (day, hour), n in sorted(got.items()):
        x = {"weekday": day, "since": hour, "to": hour + 1, "people": up(sum(n), weeks * an_hour), "least": up(min(n), an_hour), "most": up(max(n), an_hour)}
        if out and (out[-1]["weekday"], out[-1]["to"], out[-1]["people"]) == (day, hour, x["people"]):
            out[-1].update(to=hour + 1, least=min(out[-1]["least"], x["least"]), most=max(out[-1]["most"], x["most"]))
        else: out.append(x)
    return out
