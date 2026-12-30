"""Voting in a room, on paper and in a meeting, and the organisation's own page, in the cloud (platform.vote_room; LynkVote, every option on
screen, piece 5) on core/vote_room.py. A room's tablet never learns who votes, a paper ballot is nobody's, and every voter counts once. No
event and no line of the book carries a voter's reference together with a code, a ballot or a time of voting."""
import secrets

from core import vote_ballot as BL, vote_crypto as V, vote_desk as D, vote_room as Z, vote_voter as R, vote_written as WN
from core.secrethash import code_hash, code_matches
from services.improvements import Table


class Rooms:
    def __init__(s, p):
        s.p, s.v, s.run, db = p, p.vote, p.vote_running, p.c.store.db
        s.rooms, s.codes, s.piles, s.paper, s.meets, s.listed_ = Table(db, "vz_rooms"), Table(db, "vz_codes"), Table(db, "vz_piles"), Table(db, "vz_paper"), Table(db, "vz_meets"), Table(db, "vz_listed")
        s.visits = {}                                                                        # room: the one visit going on now; never written down
        s.v.at_close.append(s.forget)

    def _now(s, now): return s.v.now() if now is None else now
    def _key(s, vid, ref):
        return next((k for k, x in s.v.voters.items() if k.startswith(vid + "|") and x["ref"] == ref and not x.get("pressure")), None)
    def _when(s, v, now, group=None):
        r = v["rules"]; return R.window(r.get("opens_at"), r.get("closes_at"), now, r.get("early_from"), r.get("early_groups") or (), group)

    # ---- a room and its tablet ------------------------------------------------------------------------------------------------------------
    def open_room(s, m, vid, role, by, name, now=None):
        """The organiser names a room; its tablet is joined once with the room's own long key."""
        v = s.run._may(m, vid, role, by, "run")
        if Z.R["way"]["room"] not in v["rules"]["ways"]: return {"refused": "off"}
        if not Z._k(name): return {"refused": "name"}
        i, key = secrets.token_hex(6), secrets.token_urlsafe(24); s.rooms.put(i, {"m": m, "vote": vid, "name": " ".join(str(name).split())[:60], "key": code_hash(key), "wrong": 0, "last": 0, "open": True}); s.run.write(vid, by, "room_opened", s.rooms.get(i)["name"], now); return {"id": i, "key": key}
    def rooms_of(s, m, vid, role, by):
        s.run._may(m, vid, role, by, "turnout"); return [{"id": k, "name": x["name"], "open": x["open"]} for k, x in s.rooms.items() if x["vote"] == vid]
    def close_room(s, m, vid, role, by, i, now=None):
        s.run._may(m, vid, role, by, "run"); x = s.rooms.get(i)
        if not x or x["vote"] != vid: return {"refused": "state"}
        x["open"] = False; s.finish(i); s._drop(i); s.run.write(vid, by, "room_closed", x["name"], now); return {}
    def _drop(s, room, key=None):
        for k, c in list(s.codes.items()):
            if (room is None or c["room"] == room) and (key is None or c["key"] == key): s.codes.pop(k)

    def let_in(s, m, vid, room, role, by, ref, now=None):
        """A helper knows the person and lets them in: one code that opens the ballot once, on a tablet of this room. Nothing is
        written down about it."""
        v = s.run._may(m, vid, role, by, "voters"); now = s._now(now); x = s.rooms.get(room); key = s._key(vid, ref)
        if not x or x["vote"] != vid or not x["open"]: return {"refused": "room"}
        if not key: return {"refused": "ref"}
        bad = Z.room_problem(v["state"], v["rules"]["ways"], s._when(v, now, s.v._place(v, ref)["group"])) or Z.let_in_problem(s.v.voters.get(key)["used"], v["rules"]["vote_again"])
        if bad: return {"refused": bad}
        code = Z.new_code(lambda: secrets.randbelow(2 ** 32)); s._drop(None, key)
        s.codes.put(secrets.token_hex(8), {"room": room, "key": key, "code": code_hash(code), "until": now + Z.R["code"]["minutes"] * 60}); return {"code": code}

    def enter(s, room, key, typed, now=None):
        """The voter types the code on the room's tablet. The tablet gets the ballot, never the voter's reference or name."""
        x = s.rooms.get(room); now = s._now(now)
        if not x or not x["open"] or not code_matches(key, x["key"]): raise PermissionError("not a tablet of this room")
        wait = Z.wait_left(x["wrong"], x["last"], now)
        if wait: return {"refused": "wait", "seconds": wait}
        code = Z.tidy_code(typed); hit = next((k for k, c in s.codes.items() if c["room"] == room and c["until"] > now and code_matches(code, c["code"])), None)
        if not hit: x["wrong"] += 1; x["last"] = now; return {"refused": "code"}
        place = s.codes.get(hit)["key"]; s.codes.pop(hit); x["wrong"] = 0; v = s.v.votes.get(x["vote"]); y = s.v.voters.get(place)
        bad = Z.room_problem(v["state"], v["rules"]["ways"], s._when(v, now, s.v._place(v, y["ref"])["group"])) or Z.let_in_problem(y["used"], v["rules"]["vote_again"])
        if bad: return {"refused": bad}
        s.finish(room); link = s.v.link(x["vote"], y["ref"]); s.visits[room] = {"key": place, "link": link}
        got = s.p.vote_voter.open(x["m"], x["vote"], link, now); return {k: got[k] for k in got if k not in ("pressure", "sheet", "passing", "voted")}
    def cast(s, room, key, ballot, now=None):
        x, y = s.rooms.get(room), s.visits.get(room)
        if not x or not y or not code_matches(key, x["key"]): raise PermissionError("nobody is voting here now")
        code = s.v.cast_as(x["m"], x["vote"], y["key"], ballot, Z.R["way"]["room"]); s.finish(room); return code
    def finish(s, room):
        """After every vote, and when somebody walks away: the way back into the ballot is gone from the tablet and from here."""
        y = s.visits.pop(room, None)
        if y:
            from services.vote import _fp
            s.v.alias.pop(f"{s.rooms.get(room)['vote']}|{_fp(y['link'])}")
    def forget(s, vid):
        for k, x in s.rooms.items():
            if x["vote"] == vid: s.finish(k); s._drop(k); x["open"] = False

    # ---- paper ------------------------------------------------------------------------------------------------------------------------------
    def to_paper(s, m, vid, role, by, ref, now=None):
        """This person votes on paper: their online place closes, and one more paper ballot may be counted."""
        v = s.run._may(m, vid, role, by, "voters"); key = s._key(vid, ref)
        if Z.R["way"]["paper"] not in v["rules"]["ways"]: return {"refused": "off"}
        if not key: return {"refused": "ref"}
        x = s.v.voters.get(key); bad = Z.to_paper_problem(x["used"], v["state"], v["rules"]["vote_again"])
        if bad: return {"refused": bad}
        x["used"] = "paper"; s._drop(None, key); st = s._st(vid); st["asked"] += 1; s.paper.put(vid, st); s.run.write(vid, by, "on_paper", "", now); return {}
    def back_online(s, m, vid, role, by, ref, now=None):
        """The paper never came or was given back unused: the person votes online again, only while no paper is counted: a paper ballot has no name, so afterwards nobody could tell whether theirs was among them. They can still vote on paper."""
        v = s.run._may(m, vid, role, by, "voters"); key = s._key(vid, ref); x = key and s.v.voters.get(key); st = s._st(vid)
        if not x or x["used"] != "paper" or v["state"] not in ("roll_ready", "open") or st["joined"] + st["spoilt"]: return {"refused": "state"}
        x["used"] = False; st["asked"] -= 1; s.paper.put(vid, st); s.run.write(vid, by, "on_paper", "-", now); return {}
    def _st(s, vid): return dict(s.paper.get(vid) or {"asked": 0, "joined": 0, "spoilt": 0})
    def sums(s, m, vid, role, by):
        s.run._may(m, vid, role, by, "turnout"); st = s._st(vid); return {**st, "left": st["asked"] - st["joined"] - st["spoilt"]}
    def type_pile(s, m, vid, role, by, rows, pile="", now=None):
        """One person types a pile, then another types the same pile without seeing the first. The second learns only the numbers that differ."""
        v = s.run._may(m, vid, role, by, "voters"); qs = BL.questions(v["rules"]); st = s._st(vid); x = s.piles.get(pile) if pile else None
        if Z.R["way"]["paper"] not in v["rules"]["ways"]: return {"refused": "off"}
        if v["state"] != "open" or (pile and (not x or x["vote"] != vid)): return {"refused": "state"}
        waiting = sum(len(y["rows"]) for k, y in s.piles.items() if y["vote"] == vid and k != pile)
        bad = Z.pile_problem(st["asked"], st["joined"] + st["spoilt"] + waiting, len(rows))
        if bad: return {"refused": bad}
        wrong = [i + 1 for i, r in enumerate(rows) if r is not None and Z.ballot_problem(qs, r["answers"])]
        if wrong: return {"refused": "marks", "numbers": wrong}
        clean = [None if r is None else {"answers": r["answers"], "names": r.get("names") or [], "comment": r.get("comment") or ""} for r in rows]
        if not x:
            i = secrets.token_hex(6); s.piles.put(i, {"vote": vid, "by": by, "rows": clean}); return {"id": i}
        if x["by"] == by: s.piles.put(pile, {**dict(x), "rows": clean}); return {"id": pile}                                        # the first person types it again
        differ = Z.pile_differs(x["rows"], clean)
        if differ: return {"refused": "differs", "numbers": differ}
        s.piles.pop(pile); return s._join(m, vid, v, qs, clean, by, now)
    def _join(s, m, vid, v, qs, rows, by, now):
        good = [r for r in rows if r is not None]; order = list(range(len(good))); secrets.SystemRandom().shuffle(order)                # never in the order of the pile
        for i in order:
            r = good[i]; names = r["names"]; texts = {q["id"]: [WN.name_block(n) for n in (names[k] if k < len(names) else [])] for k, q in enumerate(qs) if WN.allowed(q)}
            if v["rules"].get("comment"): texts["comment"] = WN.comment_blocks(r["comment"])
            s.v.cast_paper(m, vid, V.public_ballot(V.lock_ballot(s.v.key(v), vid, v["rules"]["contests"], [*r["answers"], *([[]] if v["rules"].get("comment") else [])], V.real_rng(), texts)))
        st = s._st(vid); st["joined"] += len(good); st["spoilt"] += len(rows) - len(good); s.paper.put(vid, st); s.run.write(vid, by, "paper_joined", f"{len(good)} + {len(rows) - len(good)}", now); return {"joined": len(good), "spoilt": len(rows) - len(good)}
    def waiting(s, m, vid, role, by):
        s.run._may(m, vid, role, by, "voters"); return [{"id": k, "by": x["by"], "many": len(x["rows"])} for k, x in s.piles.items() if x["vote"] == vid]

    # ---- a meeting --------------------------------------------------------------------------------------------------------------------------
    def meet(s, m, vid, role, by, minutes=None, now=None):
        """The code for the shared screen. With minutes, a vote that is ready opens now and closes at that time."""
        v = s.run._may(m, vid, role, by, "run"); now = int(s._now(now))
        if minutes is not None:
            if Z.meeting_problem(minutes): return {"refused": "minutes"}
            if v["state"] != "roll_ready": return {"refused": "state"}
            was = {k: v["rules"].get(k) for k in ("opens_at", "closes_at")}; s.v.change_rules(m, vid, {"opens_at": now, "closes_at": now + minutes * 60}, "opened in a meeting", [by]); bad = D.stops(s.p.vote_desk.look(m, vid, now))
            if bad: s.v.change_rules(m, vid, was, "not ready", [by]); return {"refused": "not_ready", "found": bad}
            s.p.vote_desk.open(m, vid, role); s.run.write(vid, by, "opened", "", now)
        if v["state"] not in ("roll_ready", "open"): return {"refused": "state"}
        i = next((k for k, x in s.meets.items() if x["vote"] == vid), None)
        if not i:
            while not i or i in s.meets: i = Z.new_code(lambda: secrets.randbelow(2 ** 32), Z.R["meeting"]["length"])
            s.meets.put(i, {"m": m, "vote": vid})
        return {"code": i}
    def screen(s, code, now=None):
        """What everybody in the meeting sees: the question, how many voted (from five up) and when it closes. Never who."""
        x = s.meets.get(Z.tidy_code(code)); v = x and s.v.votes.get(x["vote"])
        if not v: return {"state": "none"}
        used = sum(1 for k, y in s.v.voters.items() if k.startswith(v["id"] + "|") and y["used"] and not y.get("pressure")); show = s.v.shown(v["id"])
        return {"state": v["state"], "vote": v["public_id"], "title": (show[0].get("title") if show else "") or "", "closes_at": v["rules"].get("closes_at"), "voted": used if used >= V.VOTE["small_group_min"] else None, "result": s.run.results(v["id"]) if v["state"] == "certified" else None}
    def ask_link(s, code, ref, contact, device, now=None):
        """Somebody in the meeting asks for their own link: the same answer for everybody, and the link goes only to the address on the list."""
        x = s.meets.get(Z.tidy_code(code))
        return s.p.vote_voter.lost(x["m"], x["vote"], ref, contact, device, now) if x else {"answer": "if_it_matches"}

    # ---- the organisation's own page ----------------------------------------------------------------------------------------------------------
    def list_vote(s, m, vid, role, by, on):
        s.run._may(m, vid, role, by, "run"); s.listed_.put(vid, {"on": bool(on)}); return {}
    def home(s, m, now=None):
        now = s._now(now); rows = []; name = {}
        for vid, v in s.v.votes.items():
            if v["merchant"] != m or not (s.listed_.get(vid) or {}).get("on") or s.run._st(vid)["away"]: continue
            show = s.v.shown(vid); r = v["rules"]; name[vid] = (v["public_id"], (show[0].get("title") if show else "") or "", r)
            rows.append({"id": vid, "title": name[vid][1], "state": v["state"], "opens": r.get("opens_at") or 0, "closes": r.get("closes_at") or 0, "listed": True, "shown": s.run._st(vid)["shown"]})
        return [{"vote": name[i][0], "title": name[i][1], "is": w, "opens_at": name[i][2].get("opens_at"), "closes_at": name[i][2].get("closes_at")} for i, w in Z.home_rows(rows, now)]
