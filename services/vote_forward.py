"""Putting people forward before a vote, in the cloud (platform.vote_forward; LynkVote, every option on screen, piece 2) on
core/vote_forward.py. A voter comes with their own private code; the person who was put forward answers with a code of their own that ends
with the answers. Who supports whom is kept only as fingerprints with a salt that is thrown away when the ballot is made. A typed name that
is nobody on the list is told to the organiser alone. No event, message or answer carries a name, a reference, a contact or anyone's words."""
import hashlib, secrets

from core import vote_ballot as BL, vote_forward as W
from services.improvements import Table
from core.vote_desk import DESK

DAY = 86400


def _fp(x): return hashlib.sha256(str(x).encode()).hexdigest()


class Forward:
    def __init__(s, p):
        s.p, s.v, db = p, p.vote, p.c.store.db
        s.rounds, s.names, s.lost, s.codes, s.outbox = Table(db, "vf_rounds"), Table(db, "vf_names"), Table(db, "vf_lost"), Table(db, "vf_codes"), []

    def _now(s, now): return s.v.now() if now is None else now
    def _lead(s, role):
        if role not in DESK["roles"]["organiser"]: raise PermissionError("the owner or a manager collects the names")
    def _say(s, m, type_, now, **payload): return s.p.cloud.signal(m, type_, payload, now=now)
    def _roll(s, v): return [(x["ref"], s.p.vault.get(x["vault"]["name"]) if x.get("vault", {}).get("name") else "") for x in v["roll"]]
    def _round(s, m, vid):
        v = s.v._vote(m, vid); r = s.rounds.get(vid)
        if not r: raise PermissionError("no names are collected for this vote")
        return v, r
    def _of(s, vid): return [(k, x) for k, x in s.names.items() if x["vote"] == vid]
    def _state(s, r, x, now): return W.state(x, r["needs"], W.when(r, now) == "over")

    # ---- the organiser ---------------------------------------------------------------------------------------------------------------
    def plan(s, m, vid, role, now=None, **kw):
        """When names are collected, for which questions, how many a voter may put forward, how many must support a name, and what a
        person may add. kw: starts, ends, answer_by, asks_for, each, needs, own, asks."""
        s._lead(role); v = s.v._vote(m, vid); s.v._need(v, "set_up", "roll_ready"); now = s._now(now); was = s.rounds.get(vid)
        new = {"asks_for": [q["id"] for q in BL.questions(v["rules"]) if q["method"] != "yes_no"], "each": W.F["each"]["start"], "needs": W.F["needs"]["start"], "own": True, "asks": list(W.F["asks"]), **kw}
        bad = W.settings_problem(new, [q["id"] for q in BL.questions(v["rules"]) if q["method"] != "yes_no"], v["rules"].get("opens_at") or float("inf"))
        if bad: return {"refused": bad}
        if was and was["made"]: return {"refused": "made"}
        if any(x["q"] not in new["asks_for"] for _, x in s._of(vid)): return {"refused": "has_names"}
        s.rounds.put(vid, {**new, "merchant": m, "salt": was["salt"] if was else secrets.token_hex(16), "made": False}); s._say(m, "VoteNamesOpened", now, vote_id=vid, questions=len(new["asks_for"]), needs=new["needs"], role=role); return {}

    def look(s, m, vid, role, now=None):
        """Everybody who was put forward, with how many support them, never who; and the typed names that are nobody on the list."""
        s._lead(role); v, r = s._round(m, vid); now = s._now(now); names = dict(s._roll(v))
        return {"names": [{"id": k, "q": x["q"], "ref": x["ref"], "name": names.get(x["ref"], ""), "supporters": x["supporters"], "state": s._state(r, x, now), "shown": x["shown"], "reason": x["reason"]} for k, x in s._of(vid)],
                "lost": [{"id": k, "q": x["q"], "name": s.p.vault.get(x["name"]) if x["name"] else "", "ref": x["ref"]} for k, x in s.lost.items() if x["vote"] == vid], "when": W.when(r, now), "made": r["made"]}

    def add(s, m, vid, role, q, ref, lost=None, now=None):
        s._lead(role); v, r = s._round(m, vid)
        if r["made"] or q not in r["asks_for"]: return {"refused": "made" if r["made"] else "questions"}
        who = W.find(s._roll(v), "", ref) or W.find(s._roll(v), ref)
        if not who: return {"refused": "not_on_list"}
        s._support(m, vid, r, q, who, None, s._now(now))
        if lost: s._drop_lost(vid, lost)
        return {}
    def _drop_lost(s, vid, i):
        x = s.lost.get(i)
        if x and x["vote"] == vid: s.lost.pop(i); s.p.vault.drop(x["name"]) if x["name"] else None
    def forget(s, m, vid, role, i): s._lead(role); s._round(m, vid); s._drop_lost(vid, i)

    def decide(s, m, vid, role, name_id, ok, reason="", now=None):
        s._lead(role); _, r = s._round(m, vid); x = s.names.get(name_id); now = s._now(now)
        if not x or x["vote"] != vid or r["made"]: return {"refused": "state"}
        bad = W.decide_problem(s._state(r, x, now), ok, reason)
        if bad: return {"refused": bad}
        s.names.put(name_id, {**x, "kept": "listed" if ok else "refused", "reason": "" if ok else W._t(reason)}); s._say(m, "VoteNameDecided", now, vote_id=vid, name_id=name_id, listed=bool(ok)); return {}

    def ballot(s, m, vid, role, now=None):
        """Everybody listed becomes the ballot, from A to Z, with their own words, photo, video and paper."""
        s._lead(role); v, r = s._round(m, vid); now = s._now(now); s.v._need(v, "set_up", "roll_ready")
        if r["made"]: return {"refused": "made"}
        if W.when(r, now) in ("early", "open"): return {"refused": "still_open"}
        mine = s._of(vid)
        if any(s._state(r, x, now) == "yes" for _, x in mine): return {"refused": "undecided"}
        who, qs, shown = dict(s._roll(v)), BL.questions(v["rules"]), s.v.shown(vid); show = [dict(x) for x in shown] if len(shown) == len(qs) else [{} for _ in qs]; made = {}
        for i, q in enumerate(qs):
            if q["id"] not in r["asks_for"]: continue
            b = W.ballot([{**x["shown"], "name": who[x["ref"]], "ref": x["ref"]} for _, x in mine if x["q"] == q["id"] and s._state(r, x, now) == "listed"])
            if len(b) < 2: return {"refused": "too_few", "question": q["id"]}
            made[q["id"]] = [x["name"] for x in b]; show[i]["names"] = [{k: y for k, y in x.items() if k != "name"} for x in b]
        more = [{**q, "candidates": made.get(q["id"], q["candidates"])} for q in v["rules"].get("more") or []]; changes = {"candidates": made.get("main", v["rules"]["candidates"]), **({"more": more} if more else {})}
        new = {**v["rules"], **changes}
        if any(BL.number_problem(q) for q in BL.questions(new)): return {"refused": "number"}
        bad = BL.show_problems(show, BL.questions(new))
        if bad: return {"refused": "show", "problems": bad}
        s.v.change_rules(m, vid, changes, "", [role]); s.v.show(m, vid, show)
        for k, x in mine: s.names.put(k, {**x, "by": []})
        for k, x in list(s.lost.items()): s._drop_lost(vid, k)
        for k, x in list(s.codes.items()): s.codes.pop(k) if x["vote"] == vid else None
        s.rounds.put(vid, {**r, "made": True, "salt": ""}); s._say(m, "VoteNamesOnBallot", now, vote_id=vid, names=sum(map(len, made.values())), role=role); return {"ready": {q["id"]: W.ready(made[q["id"]], q.get("seats") or 1) for q in qs if q["id"] in made}}

    # ---- the voter -------------------------------------------------------------------------------------------------------------------
    def open(s, m, vid, code, now=None):
        """The voter's page while names are collected: the questions, how many may be put forward and what this voter already did."""
        v, x = s.p.vote_voter._voter(m, vid, code); r = s.rounds.get(vid); now = s._now(now)
        if not r or r["made"]: return {"when": "over"}
        me, who, show = s._me(r, x["ref"]), dict(s._roll(v)), s.v.shown(vid); titles = {q["id"]: (show[i].get("title") if i < len(show) else "") or "" for i, q in enumerate(BL.questions(v["rules"]))}
        return {"when": W.when(r, now), "starts": r["starts"], "ends": r["ends"], "each": r["each"], "needs": r["needs"], "own": r["own"], "questions": [{"id": q, "title": titles[q]} for q in r["asks_for"]],
                "mine": [{"id": k, "q": y["q"], "name": who.get(y["ref"], ""), "asked": y["asked"]} for k, y in s._of(vid) if me in y["by"]]}
    def _me(s, r, ref): return _fp(f"{r['salt']}|{ref}")
    def put(s, m, vid, code, q, name="", ref="", now=None):
        """The same answer whether or not the name is on the list: {} or why the voter cannot put anybody forward now."""
        v, me_ = s.p.vote_voter._voter(m, vid, code); r = s.rounds.get(vid); now = s._now(now)
        if not r or r["made"]: return {"refused": "over"}
        if (not W._t(name) and not W._t(ref)) or len(W._t(name)) > W.F["name_most"] or len(W._t(ref)) > W.F["name_most"]: return {"refused": "name"}
        who = W.find(s._roll(v), name, ref); me = s._me(r, me_["ref"]); mine = [x for _, x in s._of(vid) if x["q"] == q and me in x["by"]]
        bad = W.put_problem(r, now, q, who == me_["ref"], len(mine), who is not None and any(x["ref"] == who for x in mine))
        if bad: return {"refused": bad}
        if who: s._support(m, vid, r, q, who, me, now); return {}
        k = _fp(f"{vid}|{q}|{W.key(name)}|{W.key(ref)}")[:24]
        if k not in s.lost and sum(1 for _, x in s.lost.items() if x["vote"] == vid) < W.F["most_waiting"]: s.lost.put(k, {"vote": vid, "q": q, "name": s.p.vault.put(f"{vid}|{k}", "name", W._t(name)) if W._t(name) else "", "ref": W._t(ref)})
        return {}
    def _support(s, m, vid, r, q, ref, me, now):
        k = _fp(f"{vid}|{q}|{ref}")[:24]; x = s.names.get(k) or {"vote": vid, "q": q, "ref": ref, "by": [], "supporters": 0, "said": None, "back": False, "kept": None, "reason": "", "shown": {}, "asked": False}; by = x["by"] + [me] if me and me not in x["by"] else x["by"]
        n = max(x["supporters"] if x["asked"] else 0, len(by), 0 if me else r["needs"]); ask = n >= r["needs"] and not x["asked"]; s.names.put(k, {**x, "by": by, "supporters": n, "asked": x["asked"] or ask})
        if ask: s._say(m, "VoteNameAsked", now, vote_id=vid, name_id=k)
    def unput(s, m, vid, code, name_id, now=None):
        _, me_ = s.p.vote_voter._voter(m, vid, code); r, x = s.rounds.get(vid), s.names.get(name_id); me = s._me(r, me_["ref"]) if r else ""
        if not x or x["vote"] != vid or me not in x["by"]: return {"refused": "state"}
        if W.when(r, s._now(now)) != "open" or x["asked"]: return {"refused": "over"}                     # the person was asked already
        by = [y for y in x["by"] if y != me]; s.names.put(name_id, {**x, "by": by, "supporters": len(by)}) if by else s.names.pop(name_id); return {}

    # ---- the person who was put forward -----------------------------------------------------------------------------------------------
    def ask(s, m, name_id, kind="name_asked"):
        """The message to the person themself, by the message engine, with a private code of their own. An earlier code stops."""
        x = s.names.get(name_id); v = s.v._vote(m, x["vote"]); place = next((y for y in v["roll"] if y["ref"] == x["ref"]), None); to = next((place["vault"][f] for f in ("email", "phone") if place and place.get("vault", {}).get(f)), None)
        if not to: return False
        for k, y in list(s.codes.items()): s.codes.pop(k) if y["name"] == name_id else None
        code = secrets.token_urlsafe(12); s.codes.put(_fp(code), {"name": name_id, "vote": x["vote"]}); s.outbox.append({"to": to, "kind": kind, "vote": x["vote"], "code": code}); return True
    def _mine(s, m, code):
        c = s.codes.get(_fp(code)); x = s.names.get(c["name"]) if c else None
        if not x or (s.v.votes.get(x["vote"]) or {}).get("merchant") != m: raise PermissionError("this address is not in use any more")
        return c["name"], x, s.rounds.get(x["vote"])
    def asked(s, m, code, now=None):
        k, x, r = s._mine(m, code); now = s._now(now); v = s.v._vote(m, x["vote"]); show = s.v.shown(x["vote"]); at = [q["id"] for q in BL.questions(v["rules"])].index(x["q"])
        return {"vote": v["public_id"], "question": (show[at].get("title") if at < len(show) else "") or "", "supporters": x["supporters"], "state": s._state(r, x, now), "answer_by": r["answer_by"], "asks": r["asks"], "shown": x["shown"], "reason": x["reason"]}
    def answer(s, m, code, yes, shown=None, now=None):
        k, x, r = s._mine(m, code); now = s._now(now); shown = {a: y for a, y in (shown or {}).items() if y and a in r["asks"]}; st = s._state(r, x, now); bad = "made" if r["made"] else W.answer_problem(r, now, st, yes, shown)
        if bad: return {"refused": bad}
        s.names.put(k, {**x, "back": st == "listed" and not yes, "kept": None if st == "listed" and not yes else x["kept"], "said": "yes" if yes or st == "listed" else "no", "shown": shown if yes else {}}); s._say(m, "VoteNameAnswered", now, vote_id=x["vote"], name_id=k, yes=bool(yes)); return {}
    def to_remind(s, m, now=None):
        """Everybody who was asked, has not answered, and has a day left. Once each."""
        now = s._now(now); out = []
        for vid, r in s.rounds.items():
            if r["merchant"] != m or r["made"] or not r["answer_by"] - DAY <= now < r["answer_by"]: continue
            for k, x in s._of(vid):
                if s._state(r, x, now) == "asked" and not x.get("reminded"): s.names.put(k, {**x, "reminded": True}); out.append(k)
        return out
