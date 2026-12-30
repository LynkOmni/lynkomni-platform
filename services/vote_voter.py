"""The voter's side of LynkVote in the cloud (VOTE UPDATE 68.14, build section 7), on services/vote.py and the rules of core/vote_voter.py.

What a voter does alone: opens their link, tests the device on a second one, casts, checks the public list, votes with a code sheet, gets a
new code when theirs is lost, passes their vote to someone, keeps their votes in their account. And what everyone does: petitions, equal
arguments for and against, contests, a report about a polling place, results. No choice, name or contact is ever in an event or an answer
to somebody else. The events these need join contract version 24; until then only the vote's own events are written."""
import hashlib, secrets, time

import providers
from core import chat, vote_ballot as BL, vote_voter as R, vote_written as WN
from core.secrethash import code_hash, code_matches
from services.billing import vote_contest_share_cents
from services.improvements import Table
from services.vote import REG, _fp

RULES, DAY = R.RULES, 86400
DUMMY = code_hash(secrets.token_hex(8))


def _d(*xs): return hashlib.sha256("|".join(str(x) for x in xs).encode()).hexdigest()


class VoterDirectory:
    """The organisation's own sign-in for voters (ledger item staff_directory): says which member the person who signed in is."""
    def member(self, organisation, answer): raise NotImplementedError


class SandboxVoterDirectory(VoterDirectory):
    """SANDBOX: knows only the answers a test puts in; nothing reaches a real sign-in service until one is connected."""
    def __init__(self): self.known = {}
    def member(self, organisation, answer): return self.known.get((organisation, answer))


class VoterSide:
    def __init__(s, p, directory=None):
        s.p, s.v, db = p, p.vote, p.c.store.db
        s.directory, s.outbox = directory or SandboxVoterDirectory(), []                                      # outbox: what the message engine sends, by vault reference
        s.tests, s.sheets, s.asked, s.passed = Table(db, "vv_tests"), Table(db, "vv_sheets"), Table(db, "vv_asked"), Table(db, "vv_passed")
        s.mine_, s.petitions, s.signs, s.args = Table(db, "vv_mine"), Table(db, "vv_petitions"), Table(db, "vv_signs"), Table(db, "vv_args")
        s.phone = Table(db, "vv_phone"); s.v.at_close.append(s._forget)
        s.reports, s.buys, s.free = Table(db, "vv_reports"), Table(db, "vv_buys"), Table(db, "vv_free")

    def _now(s, now): return s.v.now() if now is None else now
    def _limit(s, what, who, most, now):
        """At most so many of these in a day for one person or device; only a fingerprint is kept."""
        k = _d(what, who, int(now // DAY)); r = s.asked.get(k) or {"n": 0}
        if r["n"] >= most: return False
        s.asked.put(k, {"n": r["n"] + 1}); return True
    def _voter(s, m, vid, code):
        v = s.v._vote(m, vid); x = s.v.voters.get(s.v.place(vid, code))
        if not x: raise PermissionError("this code is not on the roll")
        return v, x

    # ---- opening the link ------------------------------------------------------------------------------------------------------------
    def open(s, m, vid, code, now=None):
        """What the voter's page needs, and nothing about the voter: the rules, the key to lock with, when, and whether they voted."""
        v, x = s._voter(m, vid, code); r = v["rules"]; now = s._now(now); mine = BL.asked(BL.questions(r), s.v._place(v, x["ref"])["group"])
        when = R.window(r.get("opens_at"), r.get("closes_at"), now, r.get("early_from"), r.get("early_groups") or (), s.v._place(v, x["ref"])["group"])
        return {"vote": v["public_id"], "kind": r["kind"], "method": r["method"], "ballot": REG["methods"][r["method"]]["ballot"], "candidates": r["candidates"], "when": when if v["state"] == "open" else "soon" if v["state"] in ("set_up", "roll_ready") else "closed",
                "opens_at": r.get("opens_at"), "closes_at": r.get("closes_at"), "voted": x["used"] is True, "again": bool(r["vote_again"]), "blank": bool(r.get("blank")), "top": r.get("top"), "points": r.get("points"), "assurance": r["assurance"],
                "comment": bool(r.get("comment")), "questions": [{**{k: q.get(k) for k in ("id", "method", "candidates", "seats", "least", "most", "blank", "top", "points")}, "written": WN.allowed(q), "ballot": REG["methods"][q["method"]]["ballot"]} for q in mine], "show": [y for q, y in zip(BL.questions(r), s.v.shown(vid)) if q["id"] in {z["id"] for z in mine}],
                "contests": s.v.contests_of(v, x["ref"]), "key": s.v.key(v) if v["state"] == "open" else None, "pressure": bool(r.get("pressure")), "sheet": s.v.place(vid, code) in s.sheets, "passing": r["kind"] in RULES["delegation"]["kinds"]}

    def sign_in_with_directory(s, m, vid, answer, now=None):
        """The organisation's own sign-in instead of a code: the person gets a fresh code for this visit; the earlier one stops."""
        v = s.v._vote(m, vid)
        if v["rules"].get("sign_in") != "directory": raise PermissionError("this vote does not use the organisation's sign-in")
        ref = s.directory.member(m, answer)
        if ref is None or not any(x["ref"] == ref for x in v["roll"]): raise PermissionError("not on the roll")
        return s._new_code(m, vid, ref, "directory")
    def _new_code(s, m, vid, ref, reason):
        """A fresh code for this place on the roll. A ballot already cast, a passed vote and a sheet stay with the place."""
        old = [(k, dict(x)) for k, x in s.v.voters.items() if k.startswith(vid + "|") and x["ref"] == ref and not x.get("pressure")]
        code = secrets.token_urlsafe(12); key = f"{vid}|{_fp(code)}"
        for k, x in old:
            s.v.voters.pop(k); s.v.voters.put(key, x); s.v.unlink(vid, [k])
            for t in (s.v.links, s.sheets, s.passed):
                y = t.get(k)
                if y is not None: t.pop(k); t.put(key, dict(y))
        s.v._emit(m, "VoteCredentialReissued", {"vote_id": vid, "reason": reason}); return code

    # ---- the second device -----------------------------------------------------------------------------------------------------------
    def logo(s, m):
        """The organisation's own logo for the first page and the results, only once it passed its check; never on the ballot."""
        return next(iter(s.p.images.shown(m, "logo")), None)

    def test(s, m, vid, code, ballot, now=None):
        """The voter tests the device instead of casting: this ballot is spoilt for good. The second device reads it with the seed the first
        one shows it; the cloud never gets the seed, so it learns nothing."""
        v, x = s._voter(m, vid, code); now = s._now(now); s.v._need(v, "open"); fp = R.ballot_print(ballot)
        if not s._limit("test", f"{vid}|{x['ref']}", RULES["device_test"]["most"], now): raise PermissionError("too_many_tests")
        if not s.v_check(v, x["ref"], ballot): raise ValueError("ballot_proof_failed")
        s.v.spoilt.put(f"{vid}|{fp}", {"at": now}); i = secrets.token_urlsafe(9)
        s.tests.put(i, {"vid": vid, "ballot": ballot, "ref": x["ref"], "until": now + RULES["device_test"]["minutes"] * 60}); s.v.challenged(m, vid, fp); return i
    def v_check(s, v, ref, ballot):
        from core import vote_crypto as V
        return V.check_ballot(s.v.key(v), v["id"], s.v.contests_of(v, ref), ballot)
    def tested(s, i, now=None):
        """For the second device: the locked ballot and what is needed to open it with the seed, for a few minutes."""
        t = s.tests.get(i)
        if not t or s._now(now) >= t["until"]: raise KeyError("this test has ended")
        v = s.v.votes.get(t["vid"]); return {"vote_id": t["vid"], "key": s.v.key(v), "contests": s.v.contests_of(v, t["ref"]), "candidates": v["rules"]["candidates"], "questions": [{"id": q["id"], "method": q["method"], "candidates": q["candidates"]} for q in BL.questions(v["rules"])], "ballot": t["ballot"]}

    # ---- the receipt -----------------------------------------------------------------------------------------------------------------
    def check(s, vid, receipt):
        """Is this ballot on the public list? The answer is the same for every ballot there: never who, when, what, or whether it was replaced."""
        v = s.v.votes.get(vid); on = bool(v) and f"{vid}|{str(receipt).strip().lower()}" in s.v.ballots
        return {"on_list": on, "state": v["state"] if v else None, "copies": len(s.v.mirrors) if v and s.v.witnessed(v["merchant"]) else 0}

    # ---- a lost code -----------------------------------------------------------------------------------------------------------------
    def lost(s, m, vid, ref, contact, device, now=None):
        """The same answer for everyone. A new code goes only to the contact already on the roll, never to one typed here."""
        same, now = {"answer": "if_it_matches"}, s._now(now); v = s.v.votes.get(vid)
        if not v or v["merchant"] != m or not s._limit("lost_device", device, 3 * RULES["lost_code"]["most_a_day"], now): return same
        place = next((x for x in v["roll"] if x["ref"] == ref), None); typed = str(contact).strip().lower()
        to = next((r for f, r in (place or {}).get("vault", {}).items() if f in ("email", "phone") and s.p.vault.get(r).strip().lower() == typed), None) if place else None
        if not to or v["state"] not in ("roll_ready", "open") or not s._limit("lost", f"{vid}|{ref}", RULES["lost_code"]["most_a_day"], now): return same      # only right tries count, so a stranger cannot lock anyone out
        used = any(x["ref"] == ref and x["used"] is True and not x.get("pressure") for k, x in s.v.voters.items() if k.startswith(vid + "|"))
        if used and not v["rules"]["vote_again"]: s.outbox.append({"to": to, "kind": "already_voted", "vote": vid}); return same
        s.outbox.append({"to": to, "kind": "new_code", "vote": vid, "code": s._new_code(m, vid, ref, "lost")}); return same

    # ---- under pressure --------------------------------------------------------------------------------------------------------------
    def pressure_code(s, m, vid, code):
        """A second code that works the same and whose ballot is set aside. Shown once, told nowhere; made only with the voter's own code."""
        v, x = s._voter(m, vid, code)
        if not v["rules"].get("pressure") or v["state"] not in ("roll_ready", "open"): raise PermissionError("not offered in this vote")
        new = secrets.token_urlsafe(12)
        if x.get("pressure"): return new                                                                     # asked with a pressure code: it looks the same and does nothing
        for k, y in s.v.voters.items():
            if k.startswith(vid + "|") and y["ref"] == x["ref"] and y.get("pressure"): s.v.voters.pop(k)
        key = f"{vid}|{_fp(new)}"; s.v.voters.put(key, {"ref": x["ref"], "used": False, "pressure": True}); sh = s.sheets.get(s.v.place(vid, code))
        if sh: s.sheets.put(key, {**dict(sh), "rows": sh["spare"]})                                                                   # the same page, sheet and all
        return new

    # ---- code sheets -----------------------------------------------------------------------------------------------------------------
    def load_sheets(s, m, vid, rows_by_ref):
        """The organiser's offline printer sends only locked ballots under fingerprints. Every one is checked; none can be told apart."""
        v = s.v._vote(m, vid); s.v._need(v, "roll_ready", "open")
        if v["rules"]["assurance"] not in RULES["sheet"]["assurance"] or REG["methods"][v["rules"]["method"]]["ballot"] not in RULES["sheet"]["methods"] or v["rules"].get("more") or v["rules"].get("weights") or v["rules"].get("written") or v["rules"].get("comment"): raise PermissionError("code sheets are for high-assurance votes with one choice")
        keys = {x["ref"]: k for k, x in s.v.voters.items() if k.startswith(vid + "|") and not x.get("pressure")}
        for ref, made in rows_by_ref.items():
            if ref not in keys or not all(s.v_check(v, ref, r["ballot"]) for r in made["rows"] + made["spare"]) or [r["print"] for r in made["rows"]] != [r["print"] for r in made["spare"]]: raise ValueError("a sheet that does not check")
        kept = lambda rows: {r["print"]: {"ballot": r["ballot"], "sealed": r["sealed"]} for r in rows}
        for ref, made in rows_by_ref.items():
            for k in [k for k, x in s.v.voters.items() if k.startswith(vid + "|") and x["ref"] == ref]:
                s.sheets.put(k, {"sheet": made["sheet"], "rows": kept(made["spare" if s.v.voters[k].get("pressure") else "rows"]), "spare": kept(made["spare"])})
        return len(rows_by_ref)
    def cast_by_sheet(s, m, vid, code, choice_code):
        """The voter types the code of their choice; the check number that comes back must be the one printed beside it."""
        v, _ = s._voter(m, vid, code); key = s.v.place(vid, code); sh = s.sheets.get(key)
        if not sh: raise PermissionError("no code sheet")
        row = sh["rows"].get(R.sheet_print(vid, sh["sheet"], choice_code))
        if not row: raise ValueError("no such code on the sheet")
        receipt = s.v.cast_as(m, vid, key, row["ballot"], "online_link" if "online_link" in v["rules"]["ways"] else v["rules"]["ways"][0], sheet=True); return {"receipt": receipt, "check": R.open_number(vid, sh["sheet"], choice_code, row["sealed"])}

    def _forget(s, vid):
        """The vote closed: every sheet goes, because it could tie a voter to a ballot. A voting sheet's number answers only that it closed."""
        for k, _ in s.sheets.items():
            if k.startswith(vid + "|"): s.sheets.pop(k)
        for k, x in s.phone.items():
            if x["vote"] == vid: s.phone.put(k, {"m": x["m"], "vote": vid, "over": True})

    # ---- voting by basic phone: number menu, text message, call ----------------------------------------------------------------------
    def load_phone_sheets(s, m, vid, sheets, by):
        """What the maker's own device sends: each sheet's number, its PINs under a slow hash and locked ballots under fingerprints. No
        voter, no code and no choice. Every ballot is checked before any sheet is kept."""
        v = s.v._vote(m, vid); s.v._need(v, "roll_ready", "open"); P, con = RULES["phone"], v["rules"]["contests"]
        if not set(P["ways"]) & set(v["rules"]["ways"]) or REG["methods"][v["rules"]["method"]]["ballot"] not in P["methods"] or v["rules"].get("more") or v["rules"].get("weights") or v["rules"].get("written") or v["rules"].get("comment"): raise PermissionError("voting sheets are for votes with one choice that are open to phones")
        many, second, seen = con[0]["options"] + (0 in con[0]["totals"]), 2 if v["rules"].get("pressure") else 1, set()
        for x in sheets:
            if len(x["number"]) != P["number_digits"] or not (x["number"].isascii() and x["number"].isdigit()) or x["number"] in s.phone or x["number"] in seen: raise ValueError("a sheet number is taken or not whole")
            seen.add(x["number"])
            if len(x["pins"]) != second or len(x["rows"]) != second or any(len({r["print"] for r in rows}) != many or not all(R.V.check_ballot(s.v.key(v), vid, con, r["ballot"]) for r in rows) for rows in x["rows"]): raise ValueError("a sheet that does not check")
        for x in sheets:
            s.phone.put(x["number"], {"m": m, "vote": vid, "maker": by, "ref": None, "pins": list(x["pins"]), "rows": [{r["print"]: {"ballot": r["ballot"], "sealed": r["sealed"]} for r in rows} for rows in x["rows"]], "bad": 0, "until": 0, "over": False})
        return len(sheets)
    def give_phone_sheet(s, m, vid, number, ref, by):
        """Someone other than the maker hands over a closed sheet and records its number. A second sheet for the same voter stops the first."""
        v = s.v._vote(m, vid); s.v._need(v, "roll_ready", "open"); x = s.phone.get(str(number))
        if not x or x["vote"] != vid or x["over"]: raise ValueError("no such sheet")
        if x["maker"] == by: raise PermissionError("two_people")
        if x["ref"] is not None: raise ValueError("this sheet was already given")
        if not any(y["ref"] == ref for y in v["roll"]): raise ValueError("not on the roll")
        for k, y in s.phone.items():
            if y["vote"] == vid and y.get("ref") == ref: s._stop(k)
        x["ref"] = ref
        if len(x["pins"]) > 1: s.v.voters.put(f"{vid}|phone:{number}", {"ref": ref, "used": False, "pressure": True})
    def _stop(s, number):
        x = s.phone.get(number); s.v.voters.pop(f"{x['vote']}|phone:{number}"); s.phone.put(number, {**dict(x), "ref": None, "maker": None, "pins": [], "rows": []})
    def stop_phone_sheet(s, m, vid, number):
        """A lost or opened sheet. A ballot already cast with it stays."""
        x = s.phone.get(str(number))
        if not x or x["m"] != m or x["vote"] != vid or x["over"]: raise ValueError("no such sheet")
        s._stop(str(number))
    def _sheet(s, number, pin, line, now):
        """The sheet, which of its PINs was typed, and why not. A number nobody was given answers exactly like a wrong PIN."""
        P, x = RULES["phone"], s.phone.get(str(number)); k = _d("phone_line", line, int(now // DAY)); wrong = (s.asked.get(k) or {"n": 0})["n"]
        if wrong >= P["wrong_for_one_line_a_day"]: return None, 0, "too_many"
        if x and x["over"]: return None, 0, "closed"
        if x and x["until"] > now: return None, 0, "wait"
        at = next((i for i, h in enumerate(x["pins"]) if code_matches(str(pin), h)), None) if x and x["ref"] is not None else None
        if at is not None:
            x["bad"] = 0; return x, at, None
        s.asked.put(k, {"n": wrong + 1})
        if x and x["ref"] is not None:
            x["bad"] += 1
            if x["bad"] % P["tries"] == 0: x["until"] = now + P["waits_s"][min(x["bad"] // P["tries"], len(P["waits_s"])) - 1]
        elif not x: code_matches(str(pin), DUMMY)                                                                # takes as long as a real one
        return None, 0, "wrong"
    def _phone_place(s, x, number, at):
        vid = x["vote"]
        if at: return f"{vid}|phone:{number}"
        return next(k for k, y in s.v.voters.items() if k.startswith(vid + "|") and y["ref"] == x["ref"] and not y.get("pressure"))
    def phone_look(s, number, pin, line, now=None):
        """What a call or a menu may read out once the sheet and its PIN fit: the choices in this sheet's own order, and whether a vote came."""
        now = s._now(now); x, at, why = s._sheet(number, pin, line, now)
        if why: return {"refused": why}
        v = s.v.votes.get(x["vote"]); r, y = v["rules"], s.v.voters.get(s._phone_place(x, str(number), at))
        when = R.window(r.get("opens_at"), r.get("closes_at"), now, r.get("early_from"), r.get("early_groups") or (), s.v._place(v, x["ref"])["group"]) if v["state"] == "open" else "soon"
        if when in ("soon", "closed"): return {"refused": when}
        return {"choices": [r["candidates"][i] for i in R.order(r["candidates"], str(number))], "blank": 0 in r["contests"][0]["totals"], "voted": y["used"] is True, "again": bool(r["vote_again"])}
    def phone_vote(s, number, pin, code, way, line, now=None):
        """The voter typed the code of their choice. The check number that comes back must be the one printed beside it."""
        now = s._now(now); x, at, why = s._sheet(number, pin, line, now)
        if why: return {"refused": why}
        v = s.v.votes.get(x["vote"])
        if v["state"] != "open": return {"refused": "soon"}
        if way not in RULES["phone"]["ways"] or way not in v["rules"]["ways"]: return {"refused": "way"}
        who = R.phone_who(number, pin); row = x["rows"][at].get(R.sheet_print(x["vote"], who, code))
        if not row: return {"refused": "code"}
        look = s.phone_look(number, pin, line, now)
        if "refused" in look: return look
        try: s.v.cast_as(x["m"], x["vote"], s._phone_place(x, str(number), at), row["ballot"], way, sheet=True)
        except PermissionError: return {"refused": "voted"}
        return {"check": R.open_number(x["vote"], who, code, row["sealed"])}

    # ---- passing a vote on -----------------------------------------------------------------------------------------------------------
    def pass_to(s, m, vid, code, to_ref):
        v, x = s._voter(m, vid, code); me, d = s.v.place(vid, code), RULES["delegation"]
        if v["rules"]["kind"] not in d["kinds"] or v["state"] not in ("roll_ready", "open"): raise PermissionError("votes are not passed on here")
        if x["used"]: raise PermissionError("already voted")
        if to_ref == x["ref"] or not any(r["ref"] == to_ref for r in v["roll"]): raise ValueError("choose someone else on the roll")
        s.passed.put(me, {"vid": vid, "from": x["ref"], "to": to_ref, "state": "asked"}); return "asked"
    def take_back(s, m, vid, code):
        s._voter(m, vid, code); was = s.passed.pop(s.v.place(vid, code))
        if was and was["state"] == "accepted": s.v._emit(m, "VoteDelegated", {"vote_id": vid, "what": "taken_back"})
        return was is not None
    def passed_to_me(s, m, vid, code):
        _, x = s._voter(m, vid, code); return [{"id": _d("passed", k)[:16], "from": y["from"], "state": y["state"]} for k, y in s.passed.items() if y["vid"] == vid and y["to"] == x["ref"]]
    def _one(s, m, vid, code, i):
        _, x = s._voter(m, vid, code); hit = next(((k, y) for k, y in s.passed.items() if y["vid"] == vid and y["to"] == x["ref"] and _d("passed", k)[:16] == i), None)
        if not hit: raise KeyError("not passed to you")
        return hit
    def answer_pass(s, m, vid, code, i, yes):
        k, y = s._one(m, vid, code, i)
        if yes and sum(1 for x in s.passed_to_me(m, vid, code) if x["state"] == "accepted") >= RULES["delegation"]["most_for_one"]: raise PermissionError("too_many_passed")
        if yes and y["state"] != "accepted": y["state"] = "accepted"; s.v._emit(m, "VoteDelegated", {"vote_id": vid, "what": "accepted"})
        elif yes: pass
        else: s.passed.pop(k)
    def cast_for(s, m, vid, code, i, ballot):
        """Casts the vote someone passed on: its own locked ballot. The person who passed it on may still vote themselves instead."""
        k, y = s._one(m, vid, code, i)
        if y["state"] != "accepted": raise PermissionError("accept it first")
        if s.v.voters.get(k)["used"] is True: raise PermissionError("they voted themselves")
        return s.v.cast_as(m, vid, k, ballot, "proxy")

    # ---- the voter's own account (account.lynkomni.com/votes) ------------------------------------------------------------------------
    def join_account(s, m, vid, ref, person, group=None):
        code = s.v.add_account_voter(m, vid, ref, person, group); s.mine_.put(f"{person}|{vid}", {"m": m, "vid": vid, "ref": ref, "receipt": None}); return code
    def keep_receipt(s, person, vid, receipt):
        """Only when the person asks; it is theirs alone and shows no choice."""
        x = s.mine_.get(f"{person}|{vid}")
        if not x or not s.check(vid, receipt)["on_list"]: return False
        x["receipt"] = receipt; return True
    def forget_receipt(s, person, vid):
        """The person deletes a receipt they kept. Their vote stays as it is."""
        x = s.mine_.get(f"{person}|{vid}")
        if not x or not x["receipt"]: return False
        x["receipt"] = None; return True
    def mine(s, person, now=None):
        """What is on my ballot: every vote this person is on the roll for, what waits for them first."""
        now, out = s._now(now), []
        for k, x in s.mine_.items():
            if not k.startswith(person + "|"): continue
            v = s.v.votes.get(x["vid"]); r = v["rules"]; used = any(y["ref"] == x["ref"] and y["used"] is True for q, y in s.v.voters.items() if q.startswith(x["vid"] + "|") and not y.get("pressure"))
            when = R.window(r.get("opens_at"), r.get("closes_at"), now, r.get("early_from"), r.get("early_groups") or (), s.v._place(v, x["ref"])["group"]) if v["state"] == "open" else "soon" if v["state"] in ("set_up", "roll_ready") else "closed"
            out.append({"vid": x["vid"], "vote": v["public_id"], "kind": r["kind"], "candidates": r["candidates"], "when": when, "voted": used, "opens_at": r.get("opens_at"), "closes_at": r.get("closes_at"), "receipt": x["receipt"], "results": v["state"] in RULES["results"]["states"]})
        return sorted(out, key=lambda o: ({"open": 0, "early": 0, "soon": 1, "closed": 2}[o["when"]] if not o["voted"] else 3, o["closes_at"] or 0))

    # ---- petitions -------------------------------------------------------------------------------------------------------------------
    def petition(s, m, title, text, goal, closes_at, regions=None):
        if isinstance(goal, bool) or not isinstance(goal, int) or goal < 1 or not title.strip() or not text.strip() or len(text) > RULES["petition"]["most_letters"]: raise ValueError("a petition needs a title, its words and a goal")
        i = secrets.token_hex(8); s.petitions.put(i, {"m": m, "title": title.strip(), "text": text.strip(), "goal": goal, "closes_at": closes_at, "regions": dict(regions or {}), "reached_at": None}); return i
    def sign(s, i, person, region=None, show_name=False, now=None):
        """person: the account, or the fingerprint of a contact that was just confirmed by its code. Signing twice is one signature."""
        q, now = s.petitions[i], s._now(now)
        if now >= q["closes_at"]: raise PermissionError("closed")
        k = f"{i}|{_d('sign', i, person)}"
        if k in s.signs: return False
        s.signs.put(k, {"region": region, "person": person if show_name else None, "at": now}); s.v._emit(q["m"], "PetitionSigned", {"petition": i, "what": "signed"})
        if q["reached_at"] is None and s._enough(i, q): q["reached_at"] = now; s.v._emit(q["m"], "PetitionSigned", {"petition": i, "what": "goal_reached"})
        return True
    def unsign(s, i, person, now=None):
        if s._now(now) >= s.petitions[i]["closes_at"]: raise PermissionError("closed")
        off = s.signs.pop(f"{i}|{_d('sign', i, person)}") is not None
        if off: s.v._emit(s.petitions[i]["m"], "PetitionSigned", {"petition": i, "what": "taken_off"})
        return off
    def _by_region(s, i):
        out = {}
        for k, x in s.signs.items():
            if k.startswith(i + "|"): out[x["region"]] = out.get(x["region"], 0) + 1
        return out
    def _enough(s, i, q): c = s._by_region(i); return sum(c.values()) >= q["goal"] and all(c.get(r, 0) >= n for r, n in q["regions"].items())
    def petition_view(s, i, now=None):
        q, c = s.petitions[i], s._by_region(i); shown, hidden = R.groups_shown({k: n for k, n in c.items() if k is not None}); total = sum(c.values())
        names = [s.p.account.display_name(x["person"])["name"] for k, x in s.signs.items() if k.startswith(i + "|") and x["person"]]
        return {"title": q["title"], "text": q["text"], "goal": q["goal"], "signed": total, "share_bp": min(10000, R.share_bp(total, q["goal"])), "regions": shown, "regions_hidden": hidden, "names": names, "reached": s._enough(i, q), "open": s._now(now) < q["closes_at"]}

    # ---- for and against ---------------------------------------------------------------------------------------------------------------
    def argue(s, m, vid, code, side, text, now=None):
        v, x = s._voter(m, vid, code); d, text = RULES["talk"], " ".join(str(text).split())
        if side not in d["sides"] or not text or len(text) > d["most_letters"]: raise ValueError("one side and up to 400 letters")
        if chat.mask(text)["found"] or "@" in text or sum(ch.isdigit() for ch in text) >= 7: raise ValueError("no_contact_details")
        me = _d("argue", vid, x["ref"], side)
        if me in s.args and s.args[me]["state"] == "shown": raise PermissionError("one_each_side")
        s.args.put(me, {"vid": vid, "side": side, "text": text, "state": "waiting", "why": None, "helped": 0, "at": s._now(now)}); return me
    def settle_argument(s, m, vid, i, show, reason=None):
        """The organiser shows it, or refuses it for a reason from the list; the opinion itself is never a reason."""
        s.v._vote(m, vid); a = s.args[i]
        if a["vid"] != vid or (not show and reason not in RULES["talk"]["reasons"]): raise ValueError("a refusal needs its reason")
        a["state"], a["why"] = ("shown", None) if show else ("refused", reason)
    def helped(s, m, vid, code, i):
        _, x = s._voter(m, vid, code); k = _d("helped", i, x["ref"])
        if k in s.asked or s.args[i]["state"] != "shown": return False
        s.asked.put(k, {"n": 1}); s.args[i]["helped"] = s.args[i]["helped"] + 1; return True
    def talk(s, vid, now=None):
        """Equal space for both sides; the order changes every hour, so nothing stays on top."""
        rows = {k: a for k, a in s.args.items() if a["vid"] == vid and a["state"] == "shown"}; pick = R.equal_space({d: sorted(k for k, a in rows.items() if a["side"] == d) for d in RULES["talk"]["sides"]}, int(s._now(now) // 3600))
        return {d: [{"id": i, "text": rows[i]["text"], "helped": rows[i]["helped"]} for i in ids] for d, ids in pick.items()}

    # ---- a problem at a polling place --------------------------------------------------------------------------------------------------
    def report(s, m, vid, kind, place, text, device, now=None):
        d, now = RULES["problem"], s._now(now); s.v._vote(m, vid)
        if kind not in d["kinds"] or len(text or "") > d["most_letters"]: raise ValueError("choose what is wrong")
        if not s._limit("problem", device, d["most_a_day"], now): raise PermissionError("too_many_today")
        i = secrets.token_hex(6); s.reports.put(i, {"m": m, "vid": vid, "kind": kind, "place": place, "text": chat.mask(text or "")["text"], "state": "sent", "at": now, "urgent": kind in d["urgent"]}); s.v._emit(m, "PollingProblemReported", {"vote_id": vid, "report": i, "kind": kind, "urgent": kind in d["urgent"]}); return i
    def reports_for(s, m, vid): return sorted(({"id": k, **{f: x[f] for f in ("kind", "place", "text", "state", "urgent", "at")}} for k, x in s.reports.items() if x["m"] == m and x["vid"] == vid), key=lambda x: (x["state"] == "settled", not x["urgent"], x["at"]))
    def move_report(s, m, i, to):
        x, st = s.reports[i], RULES["problem"]["states"]
        if x["m"] != m or st.index(to) != st.index(x["state"]) + 1: raise ValueError("one step at a time")
        x["state"] = to

    # ---- contests ----------------------------------------------------------------------------------------------------------------------
    def _running(s, v, now): return v["state"] == "open" and R.window(v["rules"].get("opens_at"), v["rules"].get("closes_at"), s._now(now)) == "open"
    def buy(s, m, vid, person, candidate, count, price_minor, currency, now=None):
        """Paid contest votes: asked now, counted only when the provider confirms. Never for anything but a contest."""
        v, d = s.v._vote(m, vid), RULES["contest"]; r = v["rules"]
        if r["kind"] not in d["kinds"]: raise PermissionError("money can never buy a vote here")
        if not s._running(v, now) or candidate not in r["candidates"]: raise PermissionError("not open")
        if any(isinstance(x, bool) or not isinstance(x, int) or x < 1 for x in (count, price_minor)): raise ValueError("whole numbers only")
        who = _d("contest", vid, person); had = sum(x["count"] for _, x in s.buys.items() if x["who"] == who and x["state"] != "failed")
        if had + count > d["most_for_one"]: raise PermissionError("most_for_one")
        if not providers.ready("paylinks", s.p.c.profile(m)["country"])[0]: raise PermissionError("coming_soon")
        i = secrets.token_hex(8); s.buys.put(i, {"vid": vid, "who": who, "candidate": candidate, "count": count, "amount": count * price_minor, "currency": currency, "state": "sent", "at": s._now(now)}); return i
    def provider_answer(s, i, ok, now=None):
        """Written by the cloud alone, once; a repeat changes nothing. Money confirmed only after the close buys nothing: it is owed back."""
        x = s.buys[i]
        if x["state"] != "sent": return False
        x["state"] = "failed" if not ok else "confirmed" if s._running(s.v.votes.get(x["vid"]), now) else "refund_due"
        s.v._emit(s.v.votes.get(x["vid"])["merchant"], "ContestVotesPaid", {"vote_id": x["vid"], "purchase": i, "state": x["state"], "votes": x["count"], "amount": x["amount"], "currency": x["currency"]}); return True
    def free_vote(s, m, vid, person, candidate, now=None):
        v = s.v._vote(m, vid)
        if v["rules"]["kind"] not in RULES["contest"]["kinds"] or not s._running(v, now) or candidate not in v["rules"]["candidates"]: raise PermissionError("not open")
        k = _d("free", vid, person, int(s._now(now) // DAY))
        if k in s.free: return False
        s.free.put(k, {"vid": vid, "candidate": candidate}); return True
    def contest_totals(s, m, vid):
        v = s.v._vote(m, vid)
        if v["state"] == "open": raise PermissionError("nothing is shown before the close")
        out = {c: 0 for c in v["rules"]["candidates"]}
        for _, x in s.buys.items():
            if x["vid"] == vid and x["state"] == "confirmed": out[x["candidate"]] += x["count"]
        for _, x in s.free.items():
            if x["vid"] == vid: out[x["candidate"]] += 1
        return out
    @staticmethod
    def share_cents(price_cents, count): return vote_contest_share_cents(price_cents) * count

    # ---- results -----------------------------------------------------------------------------------------------------------------------
    def results(s, vid):
        """The public results page, its map and its small copy for other sites: only after the count, small groups never shown."""
        v = s.v.votes.get(vid)
        if not v or v["state"] not in RULES["results"]["states"]: return {"state": "waiting"}
        res, roll = WN.for_everybody(v["results"]), v["roll"]; by = {}
        used = {x["ref"] for k, x in s.v.voters.items() if k.startswith(vid + "|") and x["used"] and not x.get("pressure")}; place = {c: i for i, c in enumerate(v["rules"]["candidates"])}
        for x in roll:
            if x["group"]: by.setdefault(x["group"], [0, 0]); by[x["group"]][0] += 1; by[x["group"]][1] += x["ref"] in used
        shown, hidden = R.groups_shown({g: n for g, (n, _) in by.items()}); cast = len(s.v._counted(vid)); total = sum((res.get("totals") or {}).values())
        return {"state": v["state"], "vote": v["public_id"], "kind": v["rules"]["kind"], "method": v["rules"]["method"], "winners": res.get("winners") or [], "result": {k: x for k, x in res.items() if k != "official"},
                "rows": [{"name": c, "votes": n, "share_bp": R.share_bp(n, total)} for c, n in sorted((res.get("totals") or {}).items(), key=lambda t: (-t[1], place.get(t[0], len(place)), t[0]))],
                "on_roll": len(roll), "ballots": cast, "turnout_bp": R.share_bp(cast, len(roll)), "not_counted": s.v.public_list(vid)["not_counted"], "groups": {g: {"on_roll": by[g][0], "turnout_bp": R.share_bp(by[g][1], by[g][0])} for g in shown}, "groups_hidden": hidden}
