"""Rules in LynkChat: when this happens in a chat, do that (catalog/flows.v1.json chat; the cloud's side of ts/src/chatrules.ts). A rule is written by
a lead or the owner, tried on past chats with nothing sent, switched on by a second person, paused or removed. It acts only on what happens after it
is switched on, does each step once, and its own steps start no rule. An automatic answer is a saved reply of the team without blanks, goes once to
each chat, never counts as the team's answer and never goes while a person has the chat. What a customer wrote is read for the test and kept in no run."""
import hashlib, json, os

from core import bizcal, inbox as I

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FLOWS = json.load(open(os.path.join(ROOT, "catalog", "flows.v1.json"), encoding="utf-8")); RULE, LIMITS, MOVES = FLOWS["chat"], FLOWS["limits"], FLOWS["moves"]
WHENS = ("chat_opened", "chat_message", "chat_waiting", "chat_solved")
IFS = ("words", "label", "channel", "lang", "priority", "open"); THENS = ("reply", "group", "priority", "label", "note")
OWNER = "owner"
no = lambda why: {"ok": False, "why": why}


def problem(b, r):
    """What is wrong with a rule before it is kept, or ""."""
    f, t = r["if"], r["then"]
    if r["when"] not in WHENS or set(f) - set(IFS) or set(t) - set(THENS): return "when"
    if not r["name"].strip(): return "name"
    if not any((t.get(k) or "").strip() for k in THENS): return "nothing"
    if len(f.get("words") or "") > RULE["words_chars"]: return "words"
    if r["when"] == "chat_waiting" and r.get("minutes") not in RULE["wait_minutes"]: return "minutes"
    if r["when"] == "chat_solved" and ((f.get("words") or "").strip() or t.get("reply") or t.get("priority") or t.get("group")): return "solved"
    if t.get("priority") and t["priority"] not in I.CC["priorities"] or f.get("priority") and f["priority"] not in I.CC["priorities"]: return "priority"
    if t.get("reply"):
        s = next((x for x in b.saved if x["id"] == t["reply"] and x["owner"] is None), None)
        if not s: return "reply"
        if any(I.LEFT.search(x) for x in (s["text"], *s["variants"].values())): return "blanks"
    return ""


def fits(b, r, conv, msg, at):
    """Is everything that is filled in true for this chat (and this message of it)?"""
    c, f = b.convs[conv], r["if"]; m = b.by_msg.get(msg) if msg else None; has = lambda a, x: x.strip().casefold() in a.casefold()
    when = m["at"] if m else at
    return not ((f.get("words") or "").strip() and not has(m["text"] if m else "", f["words"]) or (f.get("label") or "").strip() and f["label"].strip().casefold() not in [t.casefold() for t in c["tags"]]
                or f.get("channel") and f["channel"] != c["channel"] or f.get("lang") and f["lang"] != c["lang"] or f.get("priority") and f["priority"] != c["priority"]
                or f.get("open") and (f["open"] == "yes") != (bizcal.minutes(b.cal(c["calendar"]), when, when + 1) > 0))


class Rules:
    def __init__(s, box, told=lambda conv, kind, r: None):
        """told hears what a rule did that others must know: an answer that went out, a chat given to another group."""
        s.b, s.told, s.all, s.seen, s.sent, s.runs, s.n, s.left = box, told, {}, set(), set(), [], 0, 0

    def may(s, who): return who == OWNER or s.b._lead(who) and not s.b.agents[who]["gone"]
    @staticmethod
    def print_(r): return hashlib.sha256(json.dumps([r[k] for k in ("name", "when", "minutes", "if", "then")], sort_keys=True).encode()).hexdigest()

    # ---- writing one, trying it, switching it on
    def add(s, by, r):
        if not s.may(by): return no("role")
        r = {"name": r["name"].strip(), "when": r["when"], "minutes": r.get("minutes"), "if": {k: v for k, v in (r.get("if") or {}).items() if v}, "then": {k: v for k, v in (r.get("then") or {}).items() if v}}; why = problem(s.b, r)
        if why: return no(why)
        s.n += 1; i = f"ru-{s.n}"; s.all[i] = {**r, "id": i, "by": by, "state": "draft", "tried": None, "asked": None, "approved": None, "day": None, "today": 0}; return {"ok": True, "id": i}
    def _to(s, by, i, state):
        r = s.all.get(i)
        if not s.may(by): return no("role")
        if not r: return no("missing")
        if state not in MOVES[r["state"]]: return no("state")
        r["state"] = state; return {"ok": True}
    def try_(s, by, i, at):
        """On the chats of the last days, with nothing sent and nothing changed: how many chats or messages it fits, and how many steps that is."""
        r = s.all.get(i)
        if not s.may(by): return no("role")
        if not r or r["state"] == "retired": return no("missing")
        n = sum(fits(s.b, r, c, m, t) for _, kind, c, m, t, minutes in s._events(at) if t >= at - RULE["last_days"] * 1440 and kind == r["when"] and (kind != "chat_waiting" or minutes == r["minutes"]))
        r["tried"] = s.print_(r); return {"ok": True, "runs": n, "acts": n * len(r["then"])}
    def ask(s, by, i):
        r = s.all.get(i)
        if r and s.may(by) and r["tried"] != s.print_(r): return no("simulate")
        out = s._to(by, i, "in_review")
        if out["ok"]: r["asked"] = by
        return out
    def yes(s, by, i, at):
        """A second person's yes switches it on. What is already there is left alone."""
        r = s.all.get(i)
        if not s.may(by): return no("role")
        if not r or r["state"] != "in_review": return no("state" if r else "missing")
        if by in (r["by"], r["asked"]): return no("own")
        s.look(at); s._remember(at); r["state"] = "published"; r["approved"] = by; return {"ok": True}
    def pause(s, by, i): return s._to(by, i, "paused")
    def resume(s, by, i, at):
        if not s.may(by): return no("role")
        if (s.all.get(i) or {}).get("state") != "paused": return no("state")
        s.look(at); s._remember(at); return s._to(by, i, "published")
    def remove(s, by, i): return s._to(by, i, "retired")
    def list(s): return [{**{k: r[k] for k in ("id", "name", "when", "minutes", "if", "then", "state", "by")}, "ran": sum(1 for x in s.runs if x["rule"] == r["id"])} for r in s.all.values() if r["state"] != "retired"]

    # ---- what happens in the inbox
    def _events(s, at):
        """(its own name, what, chat, message, when, minutes waited): each thing once."""
        for c in list(s.b.convs.values()):
            if c.get("joined"): continue
            ms = [m for m in s.b.of(c["id"]) if m["from_customer"] and not m.get("removed")]
            yield f"o:{c['id']}", "chat_opened", c["id"], ms[0]["id"] if ms else None, c["opened"], None
            for m in ms: yield f"m:{m['id']}", "chat_message", c["id"], m["id"], m["at"], None
            wait = None if c["state"] in ("solved", "closed") else next(iter(s.b.unanswered(c["id"])), None)
            if wait:
                n = bizcal.minutes(s.b.cal(c["calendar"]), wait["at"], at)
                for k in RULE["wait_minutes"]:
                    if n >= k: yield f"w:{wait['id']}:{k}", "chat_waiting", c["id"], wait["id"], at, k
            if c["solved_at"] is not None: yield f"s:{c['id']}:{c['solved_at']}", "chat_solved", c["id"], None, c["solved_at"], None
    def _remember(s, at): s.seen.update(e[0] for e in s._events(at))
    def look(s, at):
        """Lets the rules that are on act on what is new; returns how many ran. A step of a rule starts no rule in the same look."""
        on = [r for r in s.all.values() if r["state"] == "published"]
        if not on: return 0
        fresh = [e for e in s._events(at) if e[0] not in s.seen]; s.seen.update(e[0] for e in fresh); n = 0
        for _, kind, conv, msg, _t, minutes in fresh:
            for r in on:
                if kind != r["when"] or kind == "chat_waiting" and minutes != r["minutes"] or not fits(s.b, r, conv, msg, at): continue
                if r["day"] != at // 1440: r["day"], r["today"] = at // 1440, 0
                if r["today"] >= LIMITS["max_runs_per_day"]: s.left += 1; continue
                r["today"] += 1; n += 1; s.runs.append({"rule": r["id"], "conv": conv, "at": at, "did": s._act(r, conv, at)})
        return n
    def _act(s, r, conv, at):
        """The answer first: a note by a person of the team would count as somebody having the chat."""
        b, t = s.b, r["then"]; c = b.convs[conv]; by = r["by"] if r["by"] in b.agents else next((a["id"] for a in b.agents.values() if a["role"] in ("lead", "admin") and not a["gone"]), None); did = []
        def done(step, x):
            if not x["ok"]: s.left += 1
            did.append([step, "done" if x["ok"] else x["why"]]); return x["ok"]
        if t.get("reply"):
            f = b.fill(t["reply"], {}, c["lang"]) if (conv, t["reply"]) not in s.sent else no("once"); x = b.assist(conv, f["text"], at, False) if f["ok"] else f
            if done("reply", x): s.sent.add((conv, t["reply"])); s.told(conv, "reply", x)
        if by is None: return did
        if t.get("priority"): done("priority", b.set_priority(conv, t["priority"], by, at))
        if t.get("label"): done("label", b.add_label(conv, t["label"], by))
        if t.get("note"): done("note", b.write(conv, by, "note", t["note"].strip(), at))
        if t.get("group") and c["group"] != t["group"]:
            if done("group", b.transfer(conv, t["group"], by, r["name"], at)): s.told(conv, "group", {})
        return did
