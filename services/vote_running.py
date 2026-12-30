"""Running a vote in the cloud (platform.vote_running; LynkVote, every option on screen, piece 3) on core/vote_running.py: own words and days
for messages, voters corrected or added after the start by two people, a name that steps back, the vote's own book, people with less
rights, results shown and taken back, and old votes put away. No event carries a name, a reference, a contact or anyone's words, and
nothing here knows how anybody voted. Lines of the book that count ballots say how many, never when one came."""
import secrets

from core import vote_ballot as BL, vote_running as N, vote_written as WN
from services.improvements import Table
from services.vote import _fp

DAY = 86400
KIND = {"invitation": "vote_invitation", "reminder": "vote_reminder", "results": "vote_results"}


class Running:
    def __init__(s, p):
        s.p, s.v, db = p, p.vote, p.c.store.db
        s.msgs, s.failed, s.asks, s.people_, s.state_, s.lines = Table(db, "vr_msgs"), Table(db, "vr_failed"), Table(db, "vr_asks"), Table(db, "vr_people"), Table(db, "vr_state"), Table(db, "vr_book")
        s.outbox = []                                                                       # what the message engine sends, by vault reference

    def _now(s, now): return s.v.now() if now is None else now
    def right(s, vid, role, by):
        """What this person may do in this vote: their role in the business, or what the owner or a manager gave them for this vote alone."""
        if role in ("owner", "manager"): return role
        return next((x["right"] for x in (s.people_.get(vid) or {"rows": []})["rows"] if N.key(x["name"]) == N.key(by)), "staff")
    def _may(s, m, vid, role, by, what):
        v = s.v._vote(m, vid)
        if not N.may(s.right(vid, role, by), what): raise PermissionError("role")
        return v
    def _say(s, m, type_, now, **payload): return s.p.cloud.signal(m, type_, payload, now=now)
    def _st(s, vid): return dict(s.state_.get(vid) or {"shown": False, "why": "", "away": False})

    # ---- the book --------------------------------------------------------------------------------------------------------------------
    def write(s, vid, by, kind, words="", now=None):
        """One more line, tied to the one before it. by and words stay here, never in an event."""
        rows = (s.lines.get(vid) or {"rows": []})["rows"]; at, before = int(s._now(now)), rows[-1]["print"] if rows else ""
        s.lines.put(vid, {"rows": rows + [{"n": len(rows) + 1, "at": at, "by": by, "kind": kind, "words": words, "print": N.line_print(before, len(rows) + 1, at, by, kind, words)}]})
    def book(s, m, vid, role, by):
        s._may(m, vid, role, by, "book"); rows = (s.lines.get(vid) or {"rows": []})["rows"]; return {"lines": rows, "wrong": N.book_wrong(rows)}

    # ---- people with less rights -----------------------------------------------------------------------------------------------------
    def give(s, m, vid, role, by, name, right, now=None):
        s._may(m, vid, role, by, "people"); rows = (s.people_.get(vid) or {"rows": []})["rows"]; bad = N.people_problem(name, right, [x["name"] for x in rows])
        if bad: return {"refused": bad}
        s.people_.put(vid, {"rows": rows + [{"name": N._t(name), "right": right}]}); s.write(vid, by, "people", f"{N._t(name)} +{right}", now); return {}
    def take(s, m, vid, role, by, name, now=None):
        s._may(m, vid, role, by, "people"); rows = (s.people_.get(vid) or {"rows": []})["rows"]; left = [x for x in rows if N.key(x["name"]) != N.key(name)]
        if len(left) == len(rows): return {"refused": "state"}
        s.people_.put(vid, {"rows": left}); s.write(vid, by, "people", f"{N._t(name)} -", now); return {}

    # ---- messages --------------------------------------------------------------------------------------------------------------------
    def _persons(s, v):
        vid = v["id"]; used = {x["ref"] for k, x in s.v.voters.items() if k.startswith(vid + "|") and x["used"] and not x.get("pressure")}
        first = lambda x: next((x["vault"][f] for f in ("email", "phone") if f in x["vault"]), None)
        return [{"ref": x["ref"], "group": x["group"], "voted": x["ref"] in used, "contact": first(x), "failed": f"{vid}|{x['ref']}" in s.failed} for x in v["roll"]]
    def plan(s, m, vid, role, by, kind, at=0, subject="", words="", to="everybody", group="", now=None):
        v = s._may(m, vid, role, by, "messages"); now = s._now(now); r = v["rules"]
        if v["state"] not in ("roll_ready", "open", *(("closed", "counted", "certified") if kind == "results" else ())): return {"refused": "roll_first" if v["state"] == "set_up" else "state"}
        others = [x["at"] for _, x in s.msgs.items() if x["vote"] == vid and x["kind"] == "reminder" and x["state"] != "stopped" and kind == "reminder"]
        bad = N.words_problem(subject, words) or N.day_problem(kind, at, now, r.get("opens_at") or 0, r.get("closes_at") or float("inf"), others)
        if to not in N.N["messages"]["to"] or (to == "group" and N.key(group) not in {N.key(x["group"]) for x in v["roll"] if x["group"]}): bad = bad or "group"
        if kind != "reminder" and any(x["vote"] == vid and x["kind"] == kind and x["state"] == "waiting" and x["to"] == to and N.key(x["group"]) == N.key(group) for _, x in s.msgs.items()): bad = bad or "twice"
        if bad: return {"refused": bad}
        i = secrets.token_hex(8); s.msgs.put(i, {"vote": vid, "m": m, "kind": kind, "at": at, "subject": N._t(subject), "words": str(words or "").strip(), "to": to, "group": N._t(group), "state": "waiting", "sent": 0, "no_address": 0})
        s.write(vid, by, "message", f"{kind} {int(at)}", now); return {"id": i}
    def stop(s, m, vid, role, by, i, now=None):
        s._may(m, vid, role, by, "messages"); x = s.msgs.get(i)
        if not x or x["vote"] != vid or x["state"] != "waiting": return {"refused": "state"}
        s.msgs.put(i, {**x, "state": "stopped"}); s.write(vid, by, "message", f"{x['kind']} -", now); return {}
    def planned(s, m, vid, role, by):
        v = s._may(m, vid, role, by, "messages"); who = s._persons(v)
        return sorted(({"id": k, **x, "people": len(N.to_whom(x["kind"], x["to"], x["group"], who)["send"]) if x["state"] == "waiting" else x["sent"]} for k, x in s.msgs.items() if x["vote"] == vid), key=lambda x: (x["at"], x["id"]))
    def due(s, m, now=None):
        """Messages whose time has come. A reminder whose vote is over is stopped, never sent late."""
        now = s._now(now); out = []
        for k, x in s.msgs.items():
            if x["m"] != m or x["state"] != "waiting" or x["kind"] == "results" or x["at"] > now: continue
            v = s.v.votes.get(x["vote"])
            if now >= (v["rules"].get("closes_at") or float("inf")) or v["state"] not in ("roll_ready", "open"): s.msgs.put(k, {**x, "state": "stopped"}); continue
            out.append(k)
        return out
    def send(s, m, i, now=None):
        """Hands one planned message to the message engine: to each person their own private link, never a link of somebody else."""
        x = s.msgs.get(i); v = s.v._vote(m, x["vote"])
        if x["state"] != "waiting": return 0
        got = N.to_whom(x["kind"], x["to"], x["group"], s._persons(v)); place = {y["ref"]: y for y in v["roll"]}; show = (s.v.shown(v["id"]) or [{}])[0].get("title") or v["public_id"]
        for ref in got["send"]:
            y = place[ref]; name = s.p.vault.get(y["vault"]["name"]) if y["vault"].get("name") else ""; said = {"name": name, "vote": show, "ends": v["rules"].get("closes_at") or ""}
            s.outbox.append({"to": next(y["vault"][f] for f in ("email", "phone") if f in y["vault"]), "kind": KIND[x["kind"]], "vote": v["id"], "subject": N.fill(x["subject"], said), "words": N.fill(x["words"], said), "code": None if x["kind"] == "results" else s.v.link(v["id"], ref)})
        s.msgs.put(i, {**x, "state": "sent", "sent": len(got["send"]), "no_address": got["no_address"]}); s._say(m, "VoteMessageSent", s._now(now), vote_id=v["id"], kind=x["kind"], people=len(got["send"])); return len(got["send"])
    def delivered(s, m, vid, ref, ok):
        """The message engine says whether a message reached this voter's address."""
        s.v._vote(m, vid); k = f"{vid}|{ref}"
        if ok: s.failed.pop(k)
        else: s.failed.put(k, {"at": s.v.now()})
    def not_reached(s, m, vid, role, by):
        v = s._may(m, vid, role, by, "voters"); return [x["ref"] for x in s._persons(v) if x["failed"] or not x["contact"]]

    # ---- the voter list after the start ----------------------------------------------------------------------------------------------
    def ask_change(s, m, vid, role, by, c, now=None):
        v = s._may(m, vid, role, by, "voters"); c = {k: N._t(c.get(k)) for k in ("kind", "ref", "name", "contact", "group", "reason")}
        if v["state"] not in ("roll_ready", "open"): return {"refused": "state"}
        bad = N.change_problem(c, [x["ref"] for x in v["roll"]])
        if bad: return {"refused": bad}
        most = s.v.limit(m).get("voters_per_vote")
        if c["kind"] == "add" and most is not None and len(v["roll"]) + 1 > most and not s.v.limit(m).get("extra_1000_voters_cents"): return {"refused": "over_plan"}
        ref = next((x["ref"] for x in v["roll"] if N.key(x["ref"]) == N.key(c["ref"])), c["ref"]); i = secrets.token_hex(8)
        s.asks.put(i, {"vote": vid, "by": by, "kind": c["kind"], "ref": ref, "group": c["group"], "reason": c["reason"], **{f: s.p.vault.put(f"{vid}|{i}", f, c[f]) for f in ("name", "contact") if c[f]}}); s.write(vid, by, "asked", f"{c['kind']} {ref}: {c['reason']}", now); return {"id": i}
    def asked(s, m, vid, role, by):
        s._may(m, vid, role, by, "voters"); return [{"id": k, "by": x["by"], "kind": x["kind"], "ref": x["ref"], "reason": x["reason"], "group": x["group"], **{f: s.p.vault.get(x[f]) for f in ("name", "contact") if x.get(f)}} for k, x in s.asks.items() if x["vote"] == vid]
    def answer_change(s, m, vid, role, by, i, ok, now=None):
        """A second person agrees; a voter who gets a new address gets a new private link, and every earlier one stops."""
        v = s._may(m, vid, role, by, "run"); x = s.asks.get(i)
        if not x or x["vote"] != vid: return {"refused": "state"}
        if ok:
            bad = N.agree_problem(x["by"], by) or (None if v["state"] in ("roll_ready", "open") else "state")
            if bad: return {"refused": bad}
        s.asks.pop(i); code = None
        if ok:
            if x["kind"] == "add":
                if any(N.key(y["ref"]) == N.key(x["ref"]) for y in v["roll"]): return {"refused": "same_ref"}
                roll, code = {"ref": x["ref"], "group": x["group"] or None, "weight": 1, "vault": {}}, secrets.token_urlsafe(12); v["roll"] = list(v["roll"]) + [s._put(vid, roll, x)]; s.v.voters.put(f"{vid}|{_fp(code)}", {"ref": x["ref"], "used": False})
            else:
                v["roll"] = [s._put(vid, dict(y), x) if y["ref"] == x["ref"] else y for y in v["roll"]]
                if x["kind"] == "contact": code = s.p.vote_voter._new_code(m, vid, x["ref"], "address_changed"); s.failed.pop(f"{vid}|{x['ref']}")
            s._say(m, "VoteVoterChanged", s._now(now), vote_id=vid, what=x["kind"], role=role)
        for f in ("name", "contact"):
            if x.get(f): s.p.vault.drop(x[f])
        s.write(vid, by, ("voter_added" if x["kind"] == "add" else "voter_corrected") if ok else "agreed", x["ref"] if ok else f"{x['ref']} -", now)
        if code:
            y = next(y for y in v["roll"] if y["ref"] == x["ref"]); to = next((y["vault"][f] for f in ("email", "phone") if f in y["vault"]), None)
            if to: s.outbox.append({"to": to, "kind": "vote_invitation", "vote": vid, "subject": "", "words": "", "code": code})
        return {}
    def _put(s, vid, y, x):
        """The new name or address in the vault; an address with an @ is an email, any other a phone number."""
        vault = dict(y["vault"]); say = lambda f, value: vault.__setitem__(f, s.p.vault.put(f"{vid}|{y['ref']}", f, value))
        if x.get("name") and x["kind"] != "contact": say("name", s.p.vault.get(x["name"]))
        if x.get("contact") and x["kind"] != "name":
            to = s.p.vault.get(x["contact"])
            for f in ("email", "phone"): vault.pop(f, None)
            say("email" if "@" in to else "phone", to)
        return {**y, "vault": vault}

    # ---- a name that steps back ------------------------------------------------------------------------------------------------------
    def step_back(s, m, vid, role, by, q, name, reason, now=None):
        v = s._may(m, vid, role, by, "run"); r = v["rules"]; one = next((x for x in BL.questions(r) if x["id"] == q), None)
        if v["state"] != "open" or not one: return {"refused": "state"}
        bad = N.gone_problem(one["method"], one["candidates"], (r.get("gone") or {}).get(q) or [], name, reason)
        if bad: return {"refused": bad}
        i = f"{vid}|gone"
        if s.asks.get(i): return {"refused": "asked"}
        s.asks.put(i, {"vote": "", "at": vid, "by": by, "q": q, "gone": name, "reason": N._t(reason)}); s.write(vid, by, "asked", f"{name}: {N._t(reason)}", now); return {}
    def stepping(s, m, vid): s.v._vote(m, vid); return s.asks.get(f"{vid}|gone")
    def answer_step(s, m, vid, role, by, ok, now=None):
        v = s._may(m, vid, role, by, "run"); x = s.asks.get(f"{vid}|gone")
        if not x or v["state"] != "open": return {"refused": "state"}
        if ok and N.agree_problem(x["by"], by): return {"refused": "two_people"}
        s.asks.pop(f"{vid}|gone")
        if not ok: s.write(vid, by, "agreed", f"{x['gone']} -", now); return {}
        gone = {k: list(y) for k, y in (v["rules"].get("gone") or {}).items()}; gone[x["q"]] = [*gone.get(x["q"], []), x["gone"]]
        s.v.change_rules(m, vid, {"gone": gone}, "a name stepped back", [x["by"], by]); s.write(vid, by, "stepped_back", x["gone"], now); return {}

    # ---- written names and comments (piece 4) ----------------------------------------------------------------------------------------
    def written(s, m, vid, role, by):
        """After the count: every written spelling and how many wrote it, by question, with what is joined or set aside."""
        v = s._may(m, vid, role, by, "results")
        if v["state"] not in ("counted", "certified"): return {}
        return {q["id"]: {"names": sorted(([t, n] for t, n in WN.spellings(s.v.written_names(v, q["id"])).values()), key=lambda x: (-x[1], [ord(c) for c in x[0]])), "joined": (v.get("joined") or {}).get(q["id"]) or []} for q in BL.questions(v["rules"]) if WN.allowed(q)}
    def ask_join(s, m, vid, role, by, q, a, b, reason="", now=None):
        """Two spellings are one person, or (b empty) that person does not stand. Somebody else confirms before anything is counted again."""
        v = s._may(m, vid, role, by, "results"); one = next((x for x in BL.questions(v["rules"]) if x["id"] == q and WN.allowed(x)), None)
        if v["state"] != "counted" or not one: return {"refused": "state"}
        if not WN.key(b) and N.reason_problem(reason): return {"refused": "reason"}
        bad = WN.join_problem((v.get("joined") or {}).get(q) or [], a, b, s.v.written_names(v, q), one["candidates"])
        if bad: return {"refused": bad}
        if s.asks.get(f"{vid}|join"): return {"refused": "asked"}
        s.asks.put(f"{vid}|join", {"vote": "", "at": vid, "by": by, "q": q, "a": WN.tidy(a), "b": WN.tidy(b), "reason": N._t(reason)}); s.write(vid, by, "asked", s._pair(a, b, reason), now); return {}
    @staticmethod
    def _pair(a, b, reason=""): return f"{WN.tidy(a)} = {WN.tidy(b)}" if WN.key(b) else f"{WN.tidy(a)}: {N._t(reason)}"
    def joining(s, m, vid): s.v._vote(m, vid); return s.asks.get(f"{vid}|join")
    def answer_join(s, m, vid, role, by, ok, now=None):
        v = s._may(m, vid, role, by, "results"); x = s.asks.get(f"{vid}|join")
        if not x or v["state"] != "counted": return {"refused": "state"}
        if ok and N.agree_problem(x["by"], by): return {"refused": "two_people"}
        s.asks.pop(f"{vid}|join")
        if not ok: s.write(vid, by, "agreed", f"{s._pair(x['a'], x['b'], x['reason'])} -", now); return {}
        s.v.join_names(m, vid, x["q"], [*((v.get("joined") or {}).get(x["q"]) or []), [x["a"], x["b"]]], [x["by"], by]); s.write(vid, by, "joined", s._pair(x["a"], x["b"], x["reason"]), now); return {}
    def comments(s, m, vid, role, by):
        """Only the organiser reads what voters wrote, once five or more ballots count, in the mixed order: never who, when or beside which answer."""
        v = s._may(m, vid, role, by, "run"); x = s.v.comments.get(vid)
        if v["state"] not in ("counted", "certified") or not x: return {"state": "waiting"}
        return {"state": "few"} if x["ballots"] < N.V.VOTE["small_group_min"] else {"state": "ready", "list": list(x["list"]), "ballots": x["ballots"]}

    # ---- the days, results, old votes ------------------------------------------------------------------------------------------------
    def days(s, m, vid, role, by):
        s._may(m, vid, role, by, "turnout"); return N.days_shown({k.split("|")[1]: x["n"] for k, x in s.v.days.items() if k.startswith(vid + "|")})
    def show(s, m, vid, role, by, on, reason="", now=None):
        v = s._may(m, vid, role, by, "results"); st = s._st(vid); now = s._now(now); bad = N.show_problem(v["state"], st["shown"], on, reason)
        if bad: return {"refused": bad}
        s.state_.put(vid, {**st, "shown": bool(on), "why": "" if on else N._t(reason)}); s.write(vid, by, "shown" if on else "taken_back", "" if on else N._t(reason), now)
        if on:
            for k, x in list(s.msgs.items()):
                if x["vote"] == vid and x["kind"] == "results" and x["state"] == "waiting": s.send(m, k, now)
        s._say(m, "VoteResultsShown", now, vote_id=vid, shown=bool(on), role=role); return {}
    def own_results(s, vid): return any(x["vote"] == vid and x["kind"] == "results" and x["state"] == "sent" for _, x in s.msgs.items())
    def results(s, vid):
        """What a voter sees: the results once the organiser shows them, or why they were taken back."""
        st = s._st(vid); return s.p.vote_voter.results(vid) if st["shown"] else {"state": "taken_back", "why": st["why"]} if st["why"] else {"state": "waiting"}
    def put_away(s, m, vid, role, by, on=True, now=None):
        v = s._may(m, vid, role, by, "run"); st = s._st(vid)
        if v["state"] not in N.N["away"] + ["roll_ready"] or st["away"] == bool(on): return {"refused": "state"}
        s.state_.put(vid, {**st, "away": bool(on)}); s.write(vid, by, "put_away" if on else "brought_back", "", now); return {}
    def list(s, m, away=False): return [k for k, v in s.v.votes.items() if v["merchant"] == m and s._st(k)["away"] == away]
