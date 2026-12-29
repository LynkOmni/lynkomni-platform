"""LynkChat's phone lines (CHAT 37, the call desk with lines; rules in catalog/chat-world.v1.json team.lines): who may answer which line,
one fair waiting order, a call back that keeps its place, and voicemail by itself when nobody can answer. The reference for
ts/src/chatlines.ts; the shared cases are contract/vectors/chat-world.v1.json phone_lines.

A caller is only the reference of their conversation, never a number or a name. Nothing here reads how much a customer spends. The desk
works on a plain dictionary, so services/chat_world.py can seal it. Each step answers '' when it was done, or why it was not. Times are
whole seconds since 1970 (UTC)."""
import datetime

from core.chat_world import RULES

RULE = RULES["team"]["lines"]


def open_at(cal, at):
    """Is this second inside the line's hours, on the place's own clock (the calendars of ts/src/bizcal.ts)?"""
    m, off = at // 60, cal["offset"]
    for c in cal.get("changes") or []:
        if m >= c["from"]: off = c["offset"]
    day, minute = divmod(m + off, 1440)
    date = datetime.date(1970, 1, 1) + datetime.timedelta(days=day)
    return date.isoweekday() in cal["days"] and date.isoformat() not in cal["holidays"] and cal["open"] <= minute < cal["close"]


class Lines:
    def __init__(s, d=None): s.d = d if d is not None else {"lines": {}, "people": {}, "calls": [], "row": 0, "n": 0}

    # ---- the lines and the people ------------------------------------------------------------------------------------------------------
    def line(s, i, name, cal, people, most, urgent=False):
        if not name.strip(): return "empty"
        if not people: return "people"
        if type(most) is not int or not 1 <= most <= RULE["waiting_max"]: return "most"
        s.d["lines"][i] = {"name": name.strip(), "cal": cal, "people": sorted(set(people)), "most": most, "urgent": bool(urgent)}
        return ""

    def sign(s, who, on, at):
        if not any(who in x["people"] for x in s.d["lines"].values()): return "missing"
        p = s.d["people"].setdefault(who, {"on": False, "since": at, "call": None, "rest": 0, "missed": 0})
        if not on and p["call"] is not None: return "busy"
        if on != p["on"]: p.update(on=bool(on), since=at, missed=0, rest=0)
        return ""

    def _here(s, line): return [w for w in s.d["lines"][line]["people"] if s.d["people"].get(w, {}).get("on")]
    def _call(s, i): return next((c for c in s.d["calls"] if c["id"] == i), None)

    # ---- a call comes in ---------------------------------------------------------------------------------------------------------------
    def come(s, line, who, ref, at):
        """What the caller hears first: wait, or voicemail with its reason (closed, nobody, full). The partner may tell the same call twice."""
        x = s.d["lines"].get(line)
        if not x or not who or not ref: return {"go": "missing"}
        old = next((c for c in s.d["calls"] if c["ref"] == ref), None)
        if old: return {"id": old["id"], "go": "wait" if old["how"] != "voicemail" else "voicemail", "why": old["why"]}
        mine = [c for c in s.d["calls"] if c["line"] == line and c["who"] == who]
        kept = next((c for c in mine if c["state"] == "waiting"), None)
        shut = "closed" if not open_at(x["cal"], at) else "nobody" if not s._here(line) else ""
        if kept and shut: return {"id": kept["id"], "go": "voicemail", "why": shut}        # a promised call back stays promised
        if kept:                                                                     # they asked for a call back and now call themselves: the same place
            kept.update(ref=ref, back=False, next=0)
            return {"id": kept["id"], "go": "wait", "why": ""}
        lost = next((c for c in reversed(mine) if c["how"] == "left" and at - c["ended"] <= RULE["keep_place_s"]), None)
        why = shut or ("full" if len(s.waiting(line)) >= x["most"] else "")
        s.d["n"] += 1
        c = {"id": f"pc-{s.d['n']}", "line": line, "who": who, "ref": ref, "came": lost["came"] if lost and not why else at, "at": at, "state": "ended" if why else "waiting",
             "to": None, "rang": 0, "tried": [], "began": None, "ended": at if why else None, "how": "voicemail" if why else "", "why": why, "back": False, "tries": 0, "next": 0}
        s.d["calls"].append(c)
        return {"id": c["id"], "go": "voicemail" if why else "wait", "why": why}

    # ---- the order ---------------------------------------------------------------------------------------------------------------------
    def waiting(s, line=None):
        """Who came first stands first; urgent lines go before the others."""
        got = [c for c in s.d["calls"] if c["state"] == "waiting" and line in (None, c["line"])]
        return sorted(got, key=lambda c: (not s.d["lines"][c["line"]]["urgent"], c["came"], int(c["id"][3:])))

    def place(s, i):
        """How many callers of the same line stand before this one, and this one: 1 is next."""
        c = s._call(i)
        return s.waiting(c["line"]).index(c) + 1 if c and c["state"] == "waiting" else 0

    def about(s, i, at):
        """Whole minutes to wait, always shown as about; None while there is too little to go by."""
        c, p = s._call(i), s.place(i)
        if not p: return None
        done = [x["ended"] - x["began"] for x in s.d["calls"] if x["line"] == c["line"] and x["how"] == "answered"][-RULE["about_from_last"]:]
        here = len(s._here(c["line"]))
        if len(done) < RULE["about_after_calls"] or not here: return None
        each = sum(done) + len(done) * RULE["wrap_s"]
        return max(1, -(-each * p // (len(done) * here * 60)))

    # ---- ringing -----------------------------------------------------------------------------------------------------------------------
    def tick(s, at):
        """Rings that nobody took go on to the next person; a line with nobody left lets its callers leave a message; then every free
        person gets the call that is theirs. Answers the new rings as [call, person]."""
        for c in s.d["calls"]:
            if c["state"] == "ringing" and at - c["rang"] >= RULE["ring_s"]:
                p = s.d["people"][c["to"]]; p["missed"] += 1; p["call"] = None
                if p["missed"] >= RULE["missed_then_away"]: p.update(on=False, since=at)
                c.update(state="waiting", to=None)
        for c in s.d["calls"]:
            if c["state"] == "waiting" and not c["back"] and not s._here(c["line"]): c.update(state="ended", ended=at, how="voicemail", why="nobody")
        out = []
        free = sorted((p["since"], w) for w, p in s.d["people"].items() if p["on"] and p["call"] is None and p["rest"] <= at)
        for _, w in free:
            mine = [c for c in s.waiting() if w in s.d["lines"][c["line"]]["people"] and c["next"] <= at]
            for c in mine:
                if set(s._here(c["line"])) <= set(c["tried"]): c["tried"] = []
            mine = [c for c in mine if w not in c["tried"]]
            if not mine: continue
            plain = [c for c in mine if not s.d["lines"][c["line"]]["urgent"]]
            c = plain[0] if plain and s.d["row"] >= RULE["urgent_in_a_row"] else mine[0]
            s.d["row"] = s.d["row"] + 1 if s.d["lines"][c["line"]]["urgent"] else 0
            c.update(state="ringing", to=w, rang=at); c["tried"].append(w); s.d["people"][w]["call"] = c["id"]
            out.append([c["id"], w])
        return out

    # ---- a call goes on and ends -------------------------------------------------------------------------------------------------------
    def answer(s, i, who, at):
        c = s._call(i)
        if not c or c["state"] != "ringing" or c["to"] != who: return "missing"
        c.update(state="talking", began=at); s.d["people"][who]["missed"] = 0
        return ""

    def _free(s, c, at, rest):
        if c["to"]: s.d["people"][c["to"]].update(call=None, since=at, rest=at + rest)

    def end(s, i, at):
        """The caller hangs up, or the talk is over. Someone who still waited may call again soon and keeps the place."""
        c = s._call(i)
        if not c or c["state"] == "ended" or (c["back"] and c["state"] == "waiting"): return "missing"
        talked = c["state"] == "talking"
        s._free(c, at, RULE["wrap_s"] if talked else 0)
        c.update(state="ended", ended=at, how="answered" if talked else "left")
        return ""

    def ready(s, who, at):
        """The notes are written: the next call may come."""
        p = s.d["people"].get(who)
        if not p or not p["on"] or p["call"] is not None: return "missing"
        p["rest"] = min(p["rest"], at)
        return ""

    def ask_back(s, i):
        """Hang up without losing the place: the shop calls when the turn comes."""
        c = s._call(i)
        if not c or c["state"] != "waiting" or c["back"]: return "missing"
        c["back"] = True
        return ""

    def no_reply(s, i, at):
        """The shop called back and nobody picked up: once more later, then the person can call again themselves."""
        c = s._call(i)
        if not c or c["state"] != "talking" or not c["back"]: return "missing"
        s._free(c, at, 0); c["tries"] += 1
        if c["tries"] >= RULE["back_tries"]: c.update(state="ended", ended=at, how="not_reached")
        else: c.update(state="waiting", to=None, began=None, tried=[], next=at + RULE["back_again_s"])
        return ""

    def message(s, i, at):
        """A caller who waits chooses to leave a voice message."""
        c = s._call(i)
        if not c or c["state"] != "waiting": return "missing"
        c.update(state="ended", ended=at, how="voicemail", why="chosen")
        return ""

    # ---- the figures -------------------------------------------------------------------------------------------------------------------
    def report(s, line, since, to):
        """What happened to every call that came in this time: each stands in exactly one column."""
        got = [c for c in s.d["calls"] if c["line"] == line and since <= c["at"] < to]
        by = {h: sum(c["how"] == h for c in got) for h in RULE["ends"]}
        waits = [c["began"] - c["at"] for c in got if c["how"] == "answered" and not c["back"]]
        return {"calls": len(got), **by, "open": sum(c["state"] != "ended" for c in got), "longest_wait": max(waits, default=0), "in_time": sum(w <= RULE["in_time_s"] for w in waits)}

    def forget(s, before):
        """Ended calls older than the time the business keeps them are gone."""
        s.d["calls"] = [c for c in s.d["calls"] if c["state"] != "ended" or c["ended"] >= before]
