"""LynkVote's automations while names are collected and while a vote runs (every option on screen, pieces 2 and 3), registered in catalog/automations.v1.json and run by
LynkFlow on services/vote_forward.py and services/vote_running.py. Each tells one person something about themself, once; the private code goes only to the message
engine's own hand-over, never into the log."""
from merchant.cloud import SIGNALS


def register(flow, platform):
    fw = platform.vote_forward

    def say(f, m, kind, aid, name_id, now):
        if "VoteNameTold" not in SIGNALS: raise ValueError("VoteNameTold is not a Business app signal")
        if not fw.ask(m, name_id, kind): return False
        f.emit(m, "VoteNameTold", {"name_id": name_id, "kind": kind}, aid, now); return True

    def asked(f, m, p, now): return {"why": "enough people put this person forward; they are asked themselves, with a private address of their own"} if say(f, m, "name_asked", "vote-name-ask", p["name_id"], now) else None
    def decided(f, m, p, now): return {"why": "the organiser listed or refused this name; the person is told, with the reason of a refusal on their own page"} if say(f, m, "name_decided", "vote-name-decided", p["name_id"], now) else None
    def remind(f, m, p, now):
        n = sum(say(f, m, "name_reminder", "vote-name-remind", k, now) for k in fw.to_remind(m, now)); return {"reminded": n, "why": "a day is left to say yes or no; each person is reminded once"} if n else None

    def message(f, m, p, now):
        run = platform.vote_running; got = [run.send(m, i, now) for i in run.due(m, now)]; return {"messages": len(got), "people": sum(got), "why": "the organiser planned this message for this time; each person gets their own private link, and nobody who voted is reminded"} if got else None

    for aid, fn in {"vote-name-ask": asked, "vote-name-decided": decided, "vote-name-remind": remind, "vote-message-send": message}.items(): flow.handle(aid, fn)
