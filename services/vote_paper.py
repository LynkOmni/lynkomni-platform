"""Paper ballots in the cloud (LynkVote, build section 13), on services/vote.py and the rules of core/vote_paper.py. A paper is never joined to a
voter: the roll knows that somebody voted on paper, a batch knows its papers by their place in it, and the choice is locked before it leaves the
scanning table. Every counted paper writes the vote's own BallotCast; nothing here writes a new kind of event."""
from core import vote_crypto as V, vote_paper as P, vote_voter as R
from services.improvements import Table

RULES = P.RULES


class PaperVote:
    def __init__(s, p):
        s.p, s.v, db = p, p.vote, p.c.store.db
        s.state, s.batches, s.papers = Table(db, "vp_state"), Table(db, "vp_batches"), Table(db, "vp_papers")
        s.v.paper = s

    # ---- who voted on paper ----------------------------------------------------------------------------------------------------------
    def _open(s, m, vid, way=None):
        v = s.v._vote(m, vid); s.v._need(v, "open"); r = v["rules"]
        if not set(RULES["ways"]) & set(r["ways"]) or way and way not in r["ways"]: raise PermissionError("this way to vote is not open for this vote")
        if r["method"] in RULES["never_for"]: raise PermissionError("a paper cannot say how much it weighs: this vote is online only")
        return v
    def _s(s, vid): return s.state.get(vid) or {"given": {w: 0 for w in RULES["ways"]}, "back": 0, "why": [], "seed": None, "drawn": [], "read": {}, "again": {}}
    def _voter(s, vid, ref):
        for k, x in s.v.voters.items():
            if k.startswith(vid + "|") and x["ref"] == ref and not x.get("pressure"): return k, x
        raise KeyError("this person is not on the roll")

    def give(s, m, vid, ref, by, way="paper_scan"):
        """The person gets a paper ballot, or their postal envelope is opened: crossed off the same roll at once, so nobody counts twice."""
        v = s._open(m, vid, way); k, x = s._voter(vid, ref)
        if x["used"] == "paper": raise PermissionError("already voted on paper")
        if x["used"] and not v["rules"]["vote_again"] and x["used"] != "proxy": raise PermissionError("already voted")
        g = v["rules"]
        if way == "paper_scan" and R.window(g.get("opens_at"), g.get("closes_at"), s.v.now(), g.get("early_from"), g.get("early_groups") or (), s.v._place(v, ref)["group"]) in ("soon", "closed"): raise PermissionError("voting is not open now")
        for j, y in list(s.v.voters.items()):                                                                   # a pressure code of the same person ends too
            if j.startswith(vid + "|") and y["ref"] == ref: s.v.voters.put(j, {**y, "used": "paper"})
            if j.startswith(vid + "|") and y["ref"] == ref and s.v.links.get(j):
                code = s.v.links.get(j)["code"]; b = s.v.ballots.get(f"{vid}|{code}")
                if b["counts"]: b["counts"] = False; s.v._emit(m, "BallotReplaced", {"vote_id": vid, "by": "in_person"})
                s.v.links.pop(j)
        st = s._s(vid); st["given"] = {**st["given"], way: st["given"][way] + 1}; s.state.put(vid, st); return True

    def came_back(s, m, vid, ref, by):
        """The paper came back unused, for example torn before it was in the box: the person may vote again, on paper or online."""
        s._open(m, vid); k, x = s._voter(vid, ref)
        if x["used"] != "paper": raise ValueError("this person has no paper ballot")
        for j, y in list(s.v.voters.items()):
            if j.startswith(vid + "|") and y["ref"] == ref: s.v.voters.put(j, {**y, "used": False})
        st = s._s(vid); st["back"] += 1; s.state.put(vid, st); return True

    # ---- the batches -----------------------------------------------------------------------------------------------------------------
    def batch(s, m, vid, by, name, count):
        """A pile counted by hand before it goes through the scanner."""
        s._open(m, vid)
        if isinstance(count, bool) or not isinstance(count, int) or not 0 < count <= RULES["batch_most"]: raise ValueError(f"a pile holds 1 to {RULES['batch_most']} papers")
        if s.batches.get(f"{vid}|{name}") or "|" in name or not name.strip(): raise ValueError("this pile has a name of its own")
        s.batches.put(f"{vid}|{name}", {"name": name, "by": by, "count": count, "state": "open", "closed_by": None}); return name
    def _b(s, vid, name, state="open"):
        b = s.batches.get(f"{vid}|{name}")
        if not b: raise KeyError("no such pile")
        if b["state"] != state: raise ValueError(f"the pile is {b['state']}")
        return b
    def _papers(s, vid, name=None): return [x for k, x in s.papers.items() if k.startswith(f"{vid}|" + (f"{name}|" if name else ""))]

    def paper(s, m, vid, name, number, ballot=None, aside=None, people=()):
        """One paper of a pile, by its place in it. ballot: locked on the scanning table. aside: why it does not count, decided by two people.
        The same paper sent again gets the same answer."""
        v = s._open(m, vid); b = s._b(vid, name); key = f"{vid}|{name}|{number}"; had = s.papers.get(key)
        if isinstance(number, bool) or not isinstance(number, int) or not 1 <= number <= b["count"]: raise ValueError("there is no such paper in this pile")
        if had:
            if had["aside"] == aside and had["print"] == (R.ballot_print(ballot) if ballot else None): return had["code"]
            raise ValueError("this paper was read already")
        if aside is not None:
            if aside not in RULES["aside"] or ballot is not None: raise ValueError("a paper is set aside only for a reason of the rules")
            if len(set(people)) < 2: raise PermissionError("two different people set a paper aside")
            s.papers.put(key, {"id": f"{name}|{number}", "code": None, "print": None, "aside": aside, "people": sorted(set(people))}); return None
        if not ballot or not V.check_ballot(s.v.key(v), vid, v["rules"]["contests"], ballot): raise ValueError("ballot_proof_failed")
        f = P.figures(**s._sums(vid))
        if f["missing"] < 1: raise ValueError("more papers than were given out")
        fp = f"{vid}|{R.ballot_print(ballot)}"
        if s.v.seen.get(fp) or fp in s.v.spoilt: raise PermissionError("a copy of another ballot is never cast")
        code = V.tracking_code(v["head"], vid, ballot); s.v.seen.put(fp, {"code": code}); s.v.ballots.put(f"{vid}|{code}", {"code": code, "ballot": ballot, "counts": True})
        v["head"] = code; s.papers.put(key, {"id": f"{name}|{number}", "code": code, "print": R.ballot_print(ballot), "aside": None, "people": sorted(set(people))})
        s.v._emit(m, "BallotCast", {"vote_id": vid, "tracking_code": code, "way": "paper_scan"}); s.v.publish_mirrors(vid); return code

    def close_batch(s, m, vid, name, by):
        """The pile is done only when the scanner saw as many papers as the hand counted."""
        s._open(m, vid); b = s._b(vid, name); seen = len(s._papers(vid, name))
        if seen != b["count"]: raise ValueError(f"the pile has {b['count']} papers and {seen} were read")
        s.batches.put(f"{vid}|{name}", {**b, "state": "closed", "closed_by": by}); return seen

    # ---- does it add up ----------------------------------------------------------------------------------------------------------------
    def _sums(s, vid):
        st, ps = s._s(vid), s._papers(vid); return {"given": sum(st["given"].values()), "back": st["back"], "counted": sum(x["code"] is not None for x in ps), "aside": sum(x["aside"] is not None for x in ps)}
    def sums(s, m, vid): s.v._vote(m, vid); return P.figures(**s._sums(vid))
    def explain(s, m, vid, people, reason):
        """Papers are missing: two different people say why. It stays beside the result for everyone to see."""
        s._open(m, vid); missing = P.figures(**s._sums(vid))["missing"]
        if missing <= 0: raise ValueError("no paper is missing")
        if len(set(people)) < 2: raise PermissionError("two different people explain missing papers")
        if not reason.strip() or len(reason) > RULES["reason_max"]: raise ValueError("a reason is needed")
        st = s._s(vid); st["why"] = st["why"] + [{"missing": missing, "people": sorted(set(people)), "reason": reason.strip()}]; s.state.put(vid, st); return missing
    def ready(s, vid):
        """Asked by the vote before it closes: every pile is done, and every paper is somewhere or its absence explained."""
        st = s._s(vid)
        if any(b["state"] == "open" for k, b in s.batches.items() if k.startswith(vid + "|")): raise ValueError("a pile of paper ballots is still open")
        missing = P.figures(**s._sums(vid))["missing"]
        if missing and not (st["why"] and st["why"][-1]["missing"] == missing): raise ValueError(f"{missing} paper ballots are not accounted for")

    # ---- the check by hand ---------------------------------------------------------------------------------------------------------------
    def draw(s, m, vid, number):
        """After the count: a number thrown in public draws the papers two people read by hand. It is thrown once."""
        v = s.v._vote(m, vid); s.v._need(v, "counted"); st = s._s(vid); seed = P.public_number(number)
        if st["seed"]: raise ValueError("the papers were drawn already")
        if not seed: raise ValueError(f"the public number has at least {RULES['draw_least']} digits")
        st["seed"] = seed; st["drawn"] = P.draw(f"{vid}|{seed}", [x["id"] for x in s._papers(vid) if x["code"]]); s.state.put(vid, st); return st["drawn"]
    def by_hand(s, m, vid, paper, opened_with, says):
        """Two people read a drawn paper; the scanning table shows with which number it was locked, so what was really locked can be read."""
        v = s.v._vote(m, vid); s.v._need(v, "counted"); st = s._s(vid); name = paper.rsplit("|", 1)[0]
        if paper not in st["drawn"] and name not in st["again"]: raise ValueError("this paper was not drawn")
        got = P.settle(says)
        if not got["done"] or got["aside"] is not None: raise PermissionError("two people who agree read the paper")
        x = s.papers.get(f"{vid}|{paper}"); locked = R.read_test(opened_with, s.v.key(v), vid, v["rules"]["contests"], s.v.ballots.get(f"{vid}|{x['code']}")["ballot"])
        same = locked is not None and locked[0] == got["values"]; st["read"] = {**st["read"], paper: same}
        if not same and name not in st["again"]:
            st["again"] = {**st["again"], name: [y["id"] for y in s._papers(vid, name) if y["code"]]}; s.v.flag(m, vid, "batch_clash")
        s.state.put(vid, st); return same
    def put_right(s, m, vid, paper, ballot, people):
        """A paper that was read wrongly, once its whole pile was read again: two people lock the right reading, the wrong one is set aside, and
        the trustees open the count again. Both stay on the public list."""
        v = s.v._vote(m, vid); s.v._need(v, "counted", "closed"); r = s.report(m, vid); x = s.papers.get(f"{vid}|{paper}"); name = paper.rsplit("|", 1)[0]
        if paper not in r["different"]: raise ValueError("this paper and the count agree")
        if any(p.rsplit("|", 1)[0] == name for p in r["waiting"]): raise ValueError("read the whole pile again first")
        if len(set(people)) < 2: raise PermissionError("two different people put a reading right")
        if not V.check_ballot(s.v.key(v), vid, v["rules"]["contests"], ballot): raise ValueError("ballot_proof_failed")
        fp = f"{vid}|{R.ballot_print(ballot)}"
        if s.v.seen.get(fp): raise PermissionError("a copy of another ballot is never cast")
        code = V.tracking_code(v["head"], vid, ballot); s.v.seen.put(fp, {"code": code}); s.v.ballots.get(f"{vid}|{x['code']}")["counts"] = False
        s.v.ballots.put(f"{vid}|{code}", {"code": code, "ballot": ballot, "counts": True}); v["head"] = code; v["state"] = "closed"
        s.papers.put(f"{vid}|{paper}", {**x, "code": code, "print": R.ballot_print(ballot), "was": x["code"], "people": sorted(set(people))}); st = s._s(vid); st["read"] = {**st["read"], paper: True}; s.state.put(vid, st)
        s.v._emit(m, "BallotReplaced", {"vote_id": vid, "by": "vote_again"}); s.v._emit(m, "BallotCast", {"vote_id": vid, "tracking_code": code, "way": "paper_scan"}); s.v.publish_mirrors(vid); return code
    def report(s, m, vid):
        """What anyone may see: figures and numbers of papers, never a choice."""
        s.v._vote(m, vid); st = s._s(vid); must = sorted(set(st["drawn"]) | {p for l in st["again"].values() for p in l})
        return {**P.figures(**s._sums(vid)), "why": st["why"], "seed": st["seed"], "drawn": len(st["drawn"]), "read": len(st["read"]), "waiting": [p for p in must if p not in st["read"]], "different": sorted(p for p, ok in st["read"].items() if not ok), "again": sorted(st["again"])}
    def official(s, m, vid):
        """Asked by the vote before the result is official."""
        if not any(x["code"] for x in s._papers(vid)): return
        r = s.report(m, vid)
        if not r["seed"]: raise ValueError("the papers were not checked by hand yet")
        if r["waiting"]: raise ValueError(f"{len(r['waiting'])} papers still wait to be read by hand")
        if r["different"]: raise ValueError("papers and the count differ: the result is not official")
