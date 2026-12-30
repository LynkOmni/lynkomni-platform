"""The organiser's side of LynkVote in the cloud (VOTE UPDATE 68.14, build section 14), on services/vote.py and core/vote_desk.py: the look
before opening, the test on a key of its own, opening, closing later with a second person, live turnout with small groups hidden, and
certifying by someone who did not set the vote up. Who the trustees are is kept here, never in an event."""
from core import vote_crypto as V, vote_ballot as BL, vote_desk as D, vote_voter as R
from services.improvements import Table
from services.vote import REG

DESK = D.DESK


class VoteDesk:
    def __init__(s, p): s.p, s.v, s.kept = p, p.vote, Table(p.c.store.db, "vd_kept")

    def _k(s, vid): return dict(s.kept.get(vid) or {"trustees": [], "maker": None, "giver": None, "tested": None, "asked": None, "look": None})
    def _lead(s, role):
        if role not in DESK["roles"]["organiser"]: raise PermissionError("role")

    def people(s, m, vid, role, trustees=None, maker=None, giver=None):
        """Who holds a key part, who makes the voting sheets and who gives them out."""
        s._lead(role); v = s.v._vote(m, vid); s.v._need(v, "set_up", "roll_ready"); k = s._k(vid)
        if trustees is not None:
            if v["publics"] or len(trustees) != v["rules"]["trustees"]: raise ValueError("trustees")
            k["trustees"] = [str(x).strip() for x in trustees]
        if maker is not None: k["maker"] = maker
        if giver is not None: k["giver"] = giver
        s.kept.put(vid, k)

    def look(s, m, vid, now=None):
        v = s.v._vote(m, vid); r, k, now = v["rules"], s._k(vid), int(s.v.now() if now is None else now); g = s.v.gov.get(m); ent = s.v.limit(m); most = ent.get("voters_per_vote")
        first = lambda x: next((s.p.vault.get(x["vault"][f]) for f in ("email", "phone") if f in x["vault"]), None)
        qs, show = BL.questions(r), s.v.shown(vid)
        vote = {"choices": r["candidates"], "more": [{"choices": q["candidates"]} for q in qs[1:]], "numbers_wrong": sum(1 for q in qs if BL.number_problem(q)), "not_choose": any(BL.kind(q["method"]) != "choose" or q.get("written") for q in qs) and r["method"] != "weighted", "unequal": BL.unequal(show, qs) if show else 0, "only": BL.only_problem(qs, [x["group"] for x in v["roll"]]), "ballot": REG["methods"][r["method"]]["ballot"], "quorum_bp": r["quorum"] and r["quorum"] * 10000 // max(1, len(v["roll"])), "majority": r["majority"], "opens": int(r.get("opens_at") or now), "closes": int(r.get("closes_at") or 0), "ways": r["ways"], "written": bool(r.get("comment") or any(q.get("written") for q in qs)),
                "trustees": k["trustees"], "threshold": r["threshold"], "maker": k["maker"], "giver": k["giver"], "tested": k["tested"] == s._what(r)}
        return D.look(vote, [{"ref": x["ref"], "contact": first(x), "group": x["group"], "weight": x["weight"]} for x in v["roll"]], g and g["rules"], now, None if ent.get("extra_1000_voters_cents") else most)
    @staticmethod
    def _what(r): return [x for q in BL.questions(r) for x in (q["method"], *q["candidates"], *([f"+{q['written']}"] if q.get("written") else []))] + (["comment"] if r.get("comment") else [])           # a test counts only for the ballot it was made with

    def test(s, m, vid, role, rng=None):
        """The real way on a key made for this test only, for every question: locked, checked, added up unopened, opened by a threshold."""
        s._lead(role); v = s.v._vote(m, vid); s.v._need(v, "set_up", "roll_ready"); r, rng, tid = v["rules"], rng or V.real_rng(), f"test-{vid}"
        parts = [V.trustee_part(i, r["threshold"], rng, tid) for i in range(1, r["trustees"] + 1)]; pub = [x["public"] for x in parts]; h = V.joint_key(pub); js = list(range(1, r["threshold"] + 1)); each = []
        for q in BL.questions(r):
            n = len(q["candidates"]); con = {"id": q["id"], "options": n, "values": [0, 1], "totals": [1], **({"text": q["written"]} if q.get("written") else {})}; locked = [V.public_ballot(V.lock_ballot(h, tid, [con], [[int(k == i) for k in range(n)]], rng)) for i in D.test_choices(n)]
            if not all(V.check_ballot(h, tid, [con], b) for b in locked): return {"right": False, "totals": []}
            totals = []
            for i in range(n):
                ct = V.multiply([b[0]["cts"][i] for b in locked]); totals.append(V.combine(ct, [V.partial_open(pub, j, sum(V.share_for(x, j) for x in parts) % V.Q, ct, rng, f"{tid}:{i}") for j in js], len(locked)))
            each.append(totals)
        right = all(D.test_right(x) for x in each); k = s._k(vid); k["tested"] = s._what(r) if right else None; s.kept.put(vid, k); return {"right": right, "totals": each[0], **({"more": each[1:]} if len(each) > 1 else {})}

    def open(s, m, vid, role):
        s._lead(role); bad = D.stops(s.look(m, vid))
        if bad: raise ValueError("not_ready:" + ",".join(x["what"] for x in bad))
        s.v.open(m, vid)

    def ask_later(s, m, vid, role, by, closes, reason):
        s._lead(role); v = s.v._vote(m, vid); s.v._need(v, "open"); why = D.later(v["rules"]["closes_at"] or 0, closes, reason, by, "\0")
        if why: raise ValueError(why)
        k = s._k(vid); k["asked"] = {"by": by, "closes": closes, "reason": reason.strip()}; s.kept.put(vid, k)
    def agree_later(s, m, vid, role, by):
        s._lead(role); v = s.v._vote(m, vid); k = s._k(vid); a = k["asked"]
        if not a: raise ValueError("nothing asked")
        why = D.later(v["rules"]["closes_at"] or 0, a["closes"], a["reason"], a["by"], by)
        if why: raise PermissionError(why)
        s.v.change_rules(m, vid, {"closes_at": a["closes"]}, a["reason"], [a["by"], by]); k["asked"] = None; s.kept.put(vid, k)

    def turnout(s, m, vid):
        """How many voted, and in which groups; a group small enough to point at someone is hidden. Never who."""
        v = s.v._vote(m, vid); place = {x["ref"]: x["group"] for x in v["roll"]}; all_, voted = {}, {}
        for g in place.values(): all_[g or ""] = all_.get(g or "", 0) + 1
        for k, x in s.v.voters.items():
            if k.startswith(vid + "|") and x["used"] and not x.get("pressure"): g = place.get(x["ref"]) or ""; voted[g] = voted.get(g, 0) + 1
        shown = R.groups_shown(all_)[0]; n = sum(voted.values()); return {"voters": len(place), "voted": n, "share_bp": R.share_bp(n, len(place)), "groups": {g: [voted.get(g, 0), c] for g, c in sorted(shown.items())}, "hidden": len(all_) - len(shown)}

    def certify(s, m, vid, role, by):
        if role not in DESK["roles"]["certify"]: raise PermissionError("role")
        if D._key(by) == D._key(s.v._vote(m, vid)["by"]): raise PermissionError("two_people")
        return s.v.certify(m, vid)
