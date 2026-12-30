"""LynkVote in the cloud (VOTE UPDATE, master blueprint 68; section 4 step E2), on the security core of core/vote_crypto.py and the
counting methods of core/vote_count.py (catalog/vote.v1.json).

A vote goes from set-up to certified result through the events of contract version 12. The cloud:
- keeps the rules and locks them when voting opens; a later change needs two different people and a reason, and shows in the log;
- runs the key ceremony with the trustees: it keeps only their public parts and proofs, never a key part;
- builds the roll from LynkCRM, LynkAcc, LynkAttend or a Move in file (the check report first, nothing goes in with an error); names
  and contacts go to the PII vault, a voter's code is kept only as its fingerprint, and the plan's voter limit applies;
- takes ballots that were locked on the voter's device, checks every proof and puts each on the public list under its tracking code.
  It never sees a choice, and the list never shows who cast a ballot or when. Where the rules allow voting again, the newer ballot
  replaces the older one; the link that makes this possible is deleted when the vote closes;
- closes on time and opens only totals (or, for methods that read each ballot, the ballots after a shuffle with a proof), and only with
  a threshold of trustees whose every part carries a proof; then counts with the vote's method and publishes the results and proofs;
- certifies the result: sealed is true only when the trust-service partner confirms.

The governance home (68.9) keeps by-laws, committees, the register of decisions and who must act, and minutes signed electronically.
Federations (68.3) combine their branches' published results by a rule, never a branch's ballots or roll. LynkVote never claims to be
unhackable; LynkOmni is never the electoral body.
"""
import hashlib, json, secrets, time

from contract.tools.validate_contract import uuid7
from core import enterprise as E
from core import vote_ballot as BL
from core import vote_count as C
from core import vote_crypto as V
from core import vote_written as WN
from core import vote_running as N
from core import vote_voter as R
from services.improvements import Table
from services.vote_partners import SandboxVoteIdentity, SandboxVoteMirror, SandboxVotePost, SandboxVoteSeal

REG = V.VOTE


def _sha(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, default=str).encode()).hexdigest()


def _fp(code):
    return hashlib.sha256(("lynkvote-code|" + code).encode()).hexdigest()


class Voting:
    def __init__(s, p, now=time.time, identity=None, seal=None, post=None, mirrors=None):
        s.p, s.now, db = p, now, p.c.store.db
        s.identity, s.seal, s.post = identity or SandboxVoteIdentity(), seal or SandboxVoteSeal(), post or SandboxVotePost()
        s.mirrors = mirrors if mirrors is not None else [SandboxVoteMirror("sandbox-witness-a"), SandboxVoteMirror("sandbox-witness-b")]
        s.votes, s.voters, s.ballots, s.links = Table(db, "vote_votes"), Table(db, "vote_voters"), Table(db, "vote_ballots"), Table(db, "vote_links")
        s.gov, s.decisions, s.minutes, s.history = Table(db, "vote_gov"), Table(db, "vote_decisions"), Table(db, "vote_minutes"), Table(db, "vote_history")
        s.spoilt, s.seen = Table(db, "vote_spoilt"), Table(db, "vote_seen")
        s.alias, s.days = Table(db, "vote_alias"), Table(db, "vote_days")       # further private links of one voter (each reminder brings one), and how many voted on each day of the vote
        s.shows, s.comments = Table(db, "vote_shows"), Table(db, "vote_comments")
        s.at_close = []                                          # what else forgets a vote's voters when it closes (services/vote_voter.py)

    # ---- helpers ---------------------------------------------------------------------------------------------------------------
    def _emit(s, m, type_, payload):
        s.p.c.store.append(m, "server", type_, payload)

    def _vote(s, m, vid):
        v = s.votes.get(vid)
        if not v or v["merchant"] != m:
            raise KeyError("no such vote")
        return v

    def _need(s, v, *states):
        if v["state"] not in states:
            raise ValueError(f"the vote is {v['state']}")

    def place(s, vid, code):
        """The place on the roll this code opens: the voter's own code, or the one of a later message, which opens the same place."""
        k = f"{vid}|{_fp(code)}"; a = s.alias.get(k); return a["key"] if a else k

    def link(s, vid, ref):
        """One more private link for the message to this voter. Every link of a voter opens the same one place on the roll, so nobody votes
        twice, and an older message keeps working until the voter gets a new code."""
        key = next((k for k, x in s.voters.items() if k.startswith(vid + "|") and x["ref"] == ref and not x.get("pressure")), None)
        if not key: raise KeyError("not on the roll")
        code = secrets.token_urlsafe(12); s.alias.put(f"{vid}|{_fp(code)}", {"key": key}); return code
    def unlink(s, vid, keys):
        for k, x in list(s.alias.items()):
            if x["key"] in keys: s.alias.pop(k)

    def limit(s, m):
        return s.p.billing.entitlement(m, "lynkvote")

    @staticmethod
    def contests_for(method, candidates, seats=1, top=None, points=None, weight=1, blank=False, least=None, most=None):
        """The contest a ballot must fit (core/vote_ballot.py); the proofs check it, so a ballot can only hold allowed values. A weighted
        vote gives a voter of weight w one choice worth w (the weight is on the roll; the choice stays locked)."""
        return [BL.contest({"method": method, "candidates": candidates, "top": top, "points": points, "blank": blank, "least": least, "most": most}, weight=weight)]

    # ---- set-up ----------------------------------------------------------------------------------------------------------------
    def create(s, m, by, kind, method, candidates, assurance="basic", ways=("online_link",), seats=1, trustees=3, threshold=2,
               vote_again=False, majority="simple", quorum=None, closes_at=None, federation_id=None, top=None, points=None,
               costs=None, budget_total=None, blank=False, opens_at=None, early_from=None, early_groups=(), pressure=False, sign_in="code", least=None, most=None, more=(), only=None, weights=False, names_later=False, written=0, comment=False):
        if kind not in REG["kinds"] or method not in REG["methods"] or assurance not in REG["assurance"]:
            raise ValueError("unknown kind, method or assurance level")
        if any(w not in REG["ways"] for w in ways):
            raise ValueError("unknown way to vote")
        if assurance == "public_election":
            raise PermissionError("Coming to your country soon.")     # only where the law allows and after certification (ledger later vote_certification)
        if not (REG["trustees"]["min"] <= trustees <= REG["trustees"]["max"]) or not (trustees // 2 < threshold <= trustees):
            raise ValueError("trustees: " + REG["trustees"]["threshold_rule"])
        if len(set(candidates)) != len(candidates) or len(candidates) < (0 if names_later and method not in ("yes_no", "budget") and not federation_id else 2):   # names_later: people are put forward first (services/vote_forward.py)
            raise ValueError("at least two different choices")
        if federation_id:
            fed = s.votes.get(federation_id)
            if not fed or not fed.get("federation") or m not in fed["branches"]:
                raise PermissionError("a branch vote needs the federation's link")
        if method == "budget" and (not isinstance(costs, dict) or set(costs) != set(candidates) or not isinstance(budget_total, int)
                                   or any(isinstance(c, bool) or not isinstance(c, int) or c <= 0 for c in costs.values())):
            raise ValueError("a budget vote needs each project's cost and the total, in whole minor units")
        first = {"method": method, "candidates": list(candidates), "least": least, "most": most, "written": written, "weights": weights}
        if WN.allowed_problem(first) or (written and federation_id): raise ValueError("a voter cannot write a name on this question")
        if BL.number_problem(first): raise ValueError("how many may be chosen does not fit this ballot")
        more = s._more(m, more, federation_id, names_later, weights)
        vid = uuid7()
        public = s.p.ids.assign("VOT", vid)
        rules = {"kind": kind, "method": method, "candidates": list(candidates), "seats": seats, "assurance": assurance, "ways": list(ways),
                 "trustees": trustees, "threshold": threshold, "vote_again": vote_again, "majority": majority, "quorum": quorum,
                 "closes_at": closes_at, "top": top, "points": points, "costs": costs, "budget_total": budget_total,
                 "seed": secrets.token_hex(16), "blank": blank, "opens_at": opens_at, "early_from": early_from, "early_groups": list(early_groups),
                 "pressure": pressure, "sign_in": sign_in}
        if least is not None or most is not None: rules.update(least=least, most=most)
        if more: rules["more"] = more
        if only: rules["only"] = list(only)
        if written: rules["written"] = written
        if comment: rules["comment"] = True
        if weights:                                                                    # shares: every question marks one choice, worth the votes the person holds
            if federation_id or any(BL.kind(q["method"]) != "choose" for q in BL.questions(rules)): raise ValueError("people with several votes can only mark one choice in each question")
            rules["weights"] = True
        if BL.REG["room"]["way"]["paper"] in ways and (weights or method == "weighted" or any(q.get("only") for q in BL.questions(rules))): raise ValueError("this vote cannot be on paper")
        contests = rules["contests"] = BL.contests(rules)
        s.votes.put(vid, {"id": vid, "public_id": public, "merchant": m, "by": by, "state": "set_up", "rules": rules, "publics": [],
                          "roll": [], "roll_locked": False, "extra_voters": 0, "federation_id": federation_id, "federation": None, "branches": []})
        ev = {"vote_id": vid, "kind": kind, "method": method, "assurance": assurance, "contests": len(contests)}
        if federation_id:
            ev["federation_id"] = federation_id
        s._emit(m, "VoteCreated", ev)
        return vid

    def _more(s, m, more, federation_id=None, names_later=False, weights=False):
        """The questions after the first: {method, candidates, seats, least, most, blank, top, points, majority, costs, budget_total, only, written}."""
        if not more: return []
        if len(more) >= BL.B["most_questions"] or federation_id: raise ValueError("too many questions, or a federation's vote, which has one")
        out = []
        for n, q in enumerate(more):
            if set(q) - {"method", "candidates", "seats", "least", "most", "blank", "top", "points", "majority", "costs", "budget_total", "only", "written"}: raise ValueError("a question has a part nobody knows")
            c = [str(x).strip() for x in q.get("candidates") or []]
            if q.get("method") not in REG["methods"] or q["method"] == "weighted" or len(c) < (0 if names_later and q["method"] not in ("yes_no", "budget") else 2) or len(set(c)) != len(c): raise ValueError("each question needs its way of counting and at least two different choices")
            if q["method"] == "budget" and (set(q.get("costs") or {}) != set(c) or not q.get("budget_total")): raise ValueError("a budget vote needs each project's cost and the total, in whole minor units")
            row = {**q, "id": f"q{n + 2}", "candidates": c, "seats": q.get("seats") or 1}
            if WN.allowed_problem({**row, "weights": weights}): raise ValueError("a voter cannot write a name on this question")
            if BL.number_problem(row): raise ValueError("how many may be chosen does not fit this ballot")
            out.append(row)
        return out

    def show(s, m, vid, rows):
        """The words, photos, videos and papers beside the questions and names. Kept beside the rules by their fingerprint, so they are
        locked with them; never in an event."""
        v = s._vote(m, vid); s._need(v, "set_up", "roll_ready"); bad = BL.show_problems(rows, BL.questions(v["rules"]))
        if bad: return {"refused": bad}
        s.shows.put(vid, {"rows": rows}); v["rules"] = {**v["rules"], "show_sha256": _sha(rows)}; return {}
    def shown(s, vid): return (s.shows.get(vid) or {"rows": []})["rows"]

    def change_rules(s, m, vid, changes, reason, approvers):
        """Before opening, the organiser changes rules freely. After the rules lock, two different authorised people and a reason."""
        v = s._vote(m, vid)
        s._need(v, "set_up", "roll_ready", "open")
        if any(k in changes for k in ("method", "candidates", "contests", "seed", "trustees", "threshold", "more", "least", "most", "show_sha256", "written", "comment")) and v["state"] == "open":
            raise PermissionError("what a ballot holds and who opens it never change while voting is open")
        rules = dict(v["rules"], **changes)
        if any(k in changes for k in ("method", "candidates", "more", "least", "most", "top", "points", "blank", "written", "comment")) and "contests" not in changes: rules["contests"] = BL.contests(rules)
        if v["state"] == "open":
            if len(set(approvers)) < 2:
                raise PermissionError("a change after the rules locked needs two different people")
            s._emit(m, "VoteRulesChanged", {"vote_id": vid, "rules_sha256": _sha(rules), "reason": reason, "approvers": len(set(approvers))})
        v["rules"] = rules
        return _sha(rules)

    # ---- the key ceremony ------------------------------------------------------------------------------------------------------
    def key_ceremony(s, m, vid, rng=None):
        """Each trustee makes their key part on their own device; the cloud receives only the public part with its proof. This sandbox
        ceremony returns the key parts to the trustees (the caller) and keeps none of them."""
        v = s._vote(m, vid)
        s._need(v, "set_up")
        rng = rng or V.real_rng()
        n, t = v["rules"]["trustees"], v["rules"]["threshold"]
        parts = [V.trustee_part(i, t, rng, vid) for i in range(1, n + 1)]
        for part in parts:
            s.publish_trustee(m, vid, part["public"])
        keys = {j: sum(V.share_for(p, j) for p in parts) % V.Q for j in range(1, n + 1)}   # handed privately to each trustee
        return keys

    def publish_trustee(s, m, vid, public):
        v = s._vote(m, vid)
        s._need(v, "set_up")
        ok = V.check_part(public, vid)
        if not ok:
            raise ValueError("the trustee's proof does not check")
        if any(p["index"] == public["index"] for p in v["publics"]):
            raise ValueError("this trustee already published")
        v["publics"] = v["publics"] + [public]
        s._emit(m, "TrusteeKeyPublished", {"vote_id": vid, "trustee": public["index"], "commitments_sha256": _sha(public["commits"]), "proof_ok": True})

    def key(s, v):
        return V.joint_key(v["publics"])

    # ---- the roll --------------------------------------------------------------------------------------------------------------
    def import_roll(s, m, vid, source, header, rows, consent_id):
        """Members from LynkCRM, LynkAcc, LynkAttend or a Move in file become voters, with the organisation's consent record.
        Returns the check report; nothing goes in while it has an error."""
        v = s._vote(m, vid)
        s._need(v, "set_up")
        if v["roll_locked"]:
            raise ValueError("the roll is locked")
        if source not in ("lynkcrm", "lynkacc", "lynkattend", "upload"):
            raise ValueError("unknown roll source")
        report = E.check("voters", header, rows)
        have = {x["ref"] for x in v["roll"]}
        dup = [n for n, r in enumerate(rows, 1) if r[header.index("ref")].strip() in have]
        for n in dup:
            report["errors"].append({"row": n, "column": "ref", "issue": "already_on_roll"})
        report["ok"] = not report["errors"]
        if not report["ok"]:
            return report
        ent, total = s.limit(m), len(v["roll"]) + len(rows)
        cap = ent.get("voters_per_vote")
        extra = 0
        if cap is not None and total > cap:
            if not ent.get("extra_1000_voters_cents"):
                raise PermissionError("this plan covers {} voters in a vote; choose a bigger plan to add more".format(cap))
            extra = -(-(total - cap) // 1000)            # whole blocks of 1,000, billed by the plan's extra price
        idx = {c: i for i, c in enumerate(header)}
        get = lambda r, c: (r[idx[c]].strip() if c in idx and idx[c] < len(r) else "")
        codes = {}
        roll = list(v["roll"])
        for r in rows:
            ref = get(r, "ref")
            vault = {f: s.p.vault.put(f"{vid}|{ref}", f, get(r, f)) for f in ("name", "email", "phone") if get(r, f)}
            code = secrets.token_urlsafe(12)
            codes[ref] = code                                                                  # sent to the voter only, never stored
            roll.append({"ref": ref, "group": get(r, "group") or None, "weight": int(get(r, "weight") or 1), "vault": vault})
            s.voters.put(f"{vid}|{_fp(code)}", {"ref": ref, "used": False})
        v["roll"], v["extra_voters"] = roll, extra
        s._emit(m, "VoteRollImported", {"vote_id": vid, "source": source, "voters": len(rows), "consent_id": consent_id})
        report["codes"] = codes
        return report

    def add_account_voter(s, m, vid, ref, person, group=None, weight=1):
        """A LynkOmni account on the roll of a vote that needs the legal name (a public or certified roll): the name comes only
        through the gate (REAL NAME UPDATE 103), told first and listed in Where your legal name went. Returns the voter's code once."""
        v = s._vote(m, vid)
        s._need(v, "set_up")
        if v["roll_locked"]:
            raise ValueError("the roll is locked")
        if any(x["ref"] == ref for x in v["roll"]):
            raise ValueError("already on the roll")
        name_ref = s.p.account.share_legal_name_ref(person, "vote_roll", m)
        code = secrets.token_urlsafe(12)
        v["roll"] = list(v["roll"]) + [{"ref": ref, "group": group, "weight": int(weight), "vault": {"name": name_ref}}]
        s.votes.put(vid, v)
        s.voters.put(f"{vid}|{_fp(code)}", {"ref": ref, "used": False})
        return code

    def lock_roll(s, m, vid):
        v = s._vote(m, vid)
        s._need(v, "set_up")
        if not v["roll"]:
            raise ValueError("the roll is empty")
        v["roll_locked"], v["state"] = True, "roll_ready"
        s._emit(m, "VoteRollLocked", {"vote_id": vid, "voters": len(v["roll"]), "roll_sha256": _sha(sorted(x["ref"] for x in v["roll"]))})

    def reissue(s, m, vid, ref, reason):
        """A voter lost their link or code: the old one stops working and a new one is sent. Who it was is never in the event."""
        v = s._vote(m, vid)
        s._need(v, "roll_ready", "open")
        old = [k for k, x in s.voters.items() if k.startswith(vid + "|") and x["ref"] == ref]
        if not old:
            raise KeyError("not on the roll")
        if any(s.voters.get(k)["used"] for k in old):
            raise PermissionError("this voter has already voted")
        for k in old:
            s.voters.pop(k)
        s.unlink(vid, old)
        code = secrets.token_urlsafe(12)
        s.voters.put(f"{vid}|{_fp(code)}", {"ref": ref, "used": False})
        s._emit(m, "VoteCredentialReissued", {"vote_id": vid, "reason": reason})
        return code

    # ---- voting ----------------------------------------------------------------------------------------------------------------
    def open(s, m, vid):
        v = s._vote(m, vid)
        s._need(v, "roll_ready")
        if len(v["publics"]) != v["rules"]["trustees"]:
            raise ValueError("every trustee must publish their key part first")
        if any(len(q["candidates"]) < 2 for q in BL.questions(v["rules"])): raise ValueError("every question needs at least two different choices")
        s._emit(m, "VoteRulesLocked", {"vote_id": vid, "rules_sha256": _sha(v["rules"])})
        v["state"], v["head"], v["opened"] = "open", "start", s.now()
        s._emit(m, "VoteOpened", {"vote_id": vid, "key_sha256": _sha(str(s.key(v)))})

    def cast(s, m, vid, code, ballot, way="online_link"):
        """A ballot locked on the voter's device arrives with the voter's code. The cloud checks the code and every proof, puts the
        ballot on the public list and returns the tracking code (the receipt). It never learns the choice."""
        v = s._vote(m, vid)
        s._need(v, "open")
        if way not in v["rules"]["ways"]:
            raise PermissionError("this way to vote is not open for this vote")
        return s.cast_as(m, vid, s.place(vid, code), ballot, way)

    def cast_as(s, m, vid, key, ballot, way, sheet=False):
        """Casts for one place on the roll (the key is the fingerprint of its code). A vote passed to someone else is replaced by the
        voter's own; a ballot under a pressure code is taken like any other and set aside."""
        v, voter = s._vote(m, vid), s.voters.get(key)
        s._need(v, "open")
        if not voter:
            raise PermissionError("this code is not on the roll")
        if R.window(v["rules"].get("opens_at"), v["rules"].get("closes_at"), s.now(), v["rules"].get("early_from"), v["rules"].get("early_groups") or (), s._place(v, voter["ref"])["group"]) in ("soon", "closed"):
            raise PermissionError("voting is not open now")
        if voter["used"] == "paper": raise PermissionError("this person votes on paper")
        fp = f"{vid}|{R.ballot_print(ballot)}"
        twin = s.seen.get(fp)                                     # every locked ballot is unlike any other
        if twin and sheet:
            return s._back_to(m, vid, key, voter, twin["code"])   # a code of the voter's own sheet typed again
        if twin and voter["used"] is True:
            return twin["code"]                                   # the device sends again what already arrived: the same receipt, counted once
        if twin:
            raise PermissionError("a copy of another ballot is never cast")
        if voter["used"] and not v["rules"]["vote_again"] and voter["used"] != "proxy":
            raise PermissionError("already voted")
        if fp in s.spoilt:
            raise PermissionError("a tested ballot is never cast")
        if not V.check_ballot(s.key(v), vid, s.contests_of(v, voter["ref"]), ballot):
            raise ValueError("ballot_proof_failed")
        answers = [f"{vid}|part|{x}" for x in R.part_prints(ballot)]
        if any(x in s.seen for x in answers): raise PermissionError("a copy of another ballot is never cast")          # one answer copied from another voter's ballot would tell how they voted
        for x in answers: s.seen.put(x, {"code": ""})
        tcode = V.tracking_code(v["head"], vid, ballot)
        s.seen.put(fp, {"code": tcode})                           # the ballot's own fingerprint and its public code, never whose it is
        s.ballots.put(f"{vid}|{tcode}", {"code": tcode, "ballot": ballot, "counts": not voter.get("pressure"), "place": v.get("cast", 0)})
        v["cast"] = v.get("cast", 0) + 1
        link = key
        prev = s.links.get(link)
        if prev:
            old = s.ballots.get(f"{vid}|{prev['code']}")
            old["counts"] = False
            s._emit(m, "BallotReplaced", {"vote_id": vid, "by": "vote_again"})                  # never which ballot: the events must not tell what the voter kept to themselves
        if v["rules"]["vote_again"] or way == "proxy":
            s.links.put(link, {"code": tcode})                       # deleted at closing, so no ballot can be tied to a voter afterwards
        if not voter["used"] and not voter.get("pressure"):                  # one more on this day: only the number, never who or which ballot
            d = f"{vid}|{N.day_of(v['rules'].get('opens_at') or v.get('opened') or s.now(), s.now())}"; s.days.put(d, {"n": (s.days.get(d) or {"n": 0})["n"] + 1})
        voter["used"] = "proxy" if way == "proxy" else True
        v["head"] = tcode
        s._emit(m, "BallotCast", {"vote_id": vid, "tracking_code": tcode, "way": way})
        s.publish_mirrors(vid)                                # every witness's copy follows the list at once
        return tcode

    def cast_paper(s, m, vid, ballot):
        """A paper ballot that two people typed alike (services/vote_room.py): locked, checked and chained like every other. It belongs to no
        place on the roll, because nobody knows whose it is."""
        v = s._vote(m, vid); s._need(v, "open"); fp = f"{vid}|{R.ballot_print(ballot)}"; answers = [f"{vid}|part|{x}" for x in R.part_prints(ballot)]
        if fp in s.seen or any(x in s.seen for x in answers): raise PermissionError("a copy of another ballot is never cast")
        if not V.check_ballot(s.key(v), vid, v["rules"]["contests"], ballot): raise ValueError("ballot_proof_failed")
        tcode = V.tracking_code(v["head"], vid, ballot)
        for x in [fp, *answers]: s.seen.put(x, {"code": tcode if x == fp else ""})
        s.ballots.put(f"{vid}|{tcode}", {"code": tcode, "ballot": ballot, "counts": True, "place": v.get("cast", 0)}); v["cast"] = v.get("cast", 0) + 1; v["head"] = tcode
        s._emit(m, "BallotCast", {"vote_id": vid, "tracking_code": tcode, "way": BL.REG["room"]["way"]["paper"]}); s.publish_mirrors(vid); return tcode

    def _back_to(s, m, vid, key, voter, tcode):
        """A sheet's own ballot is already on the public list: it is never listed twice. The same code sent again gives the same receipt;
        a voter who may vote again and goes back to an earlier code has that ballot counted again, and the later one set aside."""
        now = s.links.get(key)
        if now and now["code"] != tcode:
            s.ballots.get(f"{vid}|{now['code']}")["counts"] = False
            s.ballots.get(f"{vid}|{tcode}")["counts"] = not voter.get("pressure")
            now["code"] = tcode
            s._emit(m, "BallotReplaced", {"vote_id": vid, "by": "vote_again"})
        voter["used"] = True
        return tcode

    def ballot_contests(s, m, vid, code):
        """What the voter's device locks against: the vote's contest, or for a weighted vote the one sized by the voter's weight."""
        return s.contests_of(s._vote(m, vid), s.voters.get(s.place(vid, code))["ref"])

    @staticmethod
    def _place(v, ref):
        return next(x for x in v["roll"] if x["ref"] == ref)

    def contests_of(s, v, ref):
        r = v["rules"]; place = s._place(v, ref); mine = BL.asked(BL.questions(r), place.get("group"))
        if r.get("weights"): return [BL.contest(q, q["id"], place["weight"]) for q in mine] + [c for c in r["contests"] if c["id"] == "comment"]
        if any(q.get("only") for q in BL.questions(r)): return [c for c in r["contests"] if c["id"] in {"comment", *(q["id"] for q in mine)}]           # some questions are only for some groups
        return r["contests"] if r["method"] != "weighted" else s.contests_for("weighted", r["candidates"], weight=s._place(v, ref)["weight"], blank=r.get("blank", False)) + r["contests"][1:]

    def challenged(s, m, vid, tracking_code):
        """The voter tested the device instead of casting: recorded, never counted."""
        s._need(s._vote(m, vid), "open")
        s._emit(m, "BallotChallenged", {"vote_id": vid, "tracking_code": tracking_code})

    def public_list(s, vid):
        """The public list. Which ballots were replaced or set aside is never public: someone who pressed a voter could look it up. After
        closing only their number is; accredited observers get the rest (not_counted_for)."""
        v = s.votes.get(vid)
        entries = [x for k, x in s.ballots.items() if k.startswith(vid + "|")]
        return {"codes": sorted(x["code"] for x in entries), "head": v.get("head"),
                "not_counted": None if v["state"] == "open" else sum(1 for x in entries if not x["counts"])}

    def not_counted_for(s, m, vid, role):
        """For an accredited observer or a trustee after closing, so the count can be worked out again from the counted ballots alone."""
        if role not in ("observer", "trustee"):
            raise PermissionError("only an accredited observer or a trustee")
        s._need(s._vote(m, vid), "closed", "counted", "certified")
        return sorted(x["code"] for k, x in s.ballots.items() if k.startswith(vid + "|") and not x["counts"])

    # ---- mirrors and witnesses (68.7) -----------------------------------------------------------------------------------------
    def publish_mirrors(s, vid):
        """Sends the public list (head and tracking codes only) to every witness's mirror."""
        pub = s.public_list(vid)
        return [w.publish(vid, pub["head"], pub["codes"]) for w in s.mirrors]

    def check_mirrors(s, m, vid):
        """Compares each witness's copy with LynkOmni's own list. A difference is flagged once as mirror_mismatch for the organiser
        and observers; nothing is changed or removed. Returns each witness's state."""
        pub = s.public_list(vid)
        mine = {"head": pub["head"], "codes": sorted(pub["codes"])}
        out = {}
        for w in s.mirrors:
            held = w.held(vid)
            out[w.name] = "missing" if held is None else ("same" if held == mine else "different")
        if "different" in out.values() and not any(e["payload"]["vote_id"] == vid and e["payload"]["kind"] == "mirror_mismatch"
                                                    for e in s.p.c.store.of(m, "VoteAnomalyFlagged")):
            s.flag(m, vid, "mirror_mismatch")
        return out

    def witnessed(s, m):
        """Whether the public page may say the list is mirrored by independent witnesses: only once the witnesses are signed."""
        from providers import ready
        return ready("vote_mirror", s.p.c.profile(m)["country"])[0]

    def remind(s, m, vid, round_):
        v = s._vote(m, vid)
        s._need(v, "open")
        waiting = [x["ref"] for k, x in s.voters.items() if k.startswith(vid + "|") and not x["used"] and not x.get("pressure")]
        s._emit(m, "VoteReminderSent", {"vote_id": vid, "round": round_})
        return len(waiting)

    def close(s, m, vid):
        v = s._vote(m, vid)
        s._need(v, "open")
        for k, _ in s.links.items():
            if k.startswith(vid + "|"):
                s.links.pop(k)
        for forget in s.at_close:
            forget(vid)                                            # code sheets and voting sheets go too: they could tie a voter to a ballot
        n = sum(1 for k, x in s.ballots.items() if k.startswith(vid + "|") and x["counts"])
        v["state"] = "closed"
        s._emit(m, "VoteClosed", {"vote_id": vid, "ballots": n, "list_head": v["head"] if v["head"] != "start" else _sha("empty")})
        return n

    # ---- counting --------------------------------------------------------------------------------------------------------------
    def _counted(s, vid):
        return [x["ballot"] for k, x in s.ballots.items() if k.startswith(vid + "|") and x["counts"]]

    def to_open(s, m, vid, rng=None):
        """What the trustees must open. Totals for homomorphic methods; for methods that read each ballot, every ballot row after a
        shuffle with its proof (BallotsShuffled), so no row can be tied to its tracking code."""
        v = s._vote(m, vid)
        s._need(v, "closed")
        ballots, qs = s._counted(vid), BL.questions(v["rules"])
        parts = [s._opening(m, v, q, s._answers(ballots, q), i, rng or V.real_rng()) for i, q in enumerate(qs)]
        if v["rules"].get("comment"): parts.append(s._comments_opening(m, v, [c["text"] for c in s._answers(ballots, {"id": "comment"})], len(qs), rng or V.real_rng()))
        v["opening"] = parts[0] if len(parts) == 1 else {"mode": "several", "cts": [ct for p in parts for ct in p["cts"]], "parts": [{**{k: x for k, x in p.items() if k != "cts"}, "n": len(p["cts"])} for p in parts]}
        return v["opening"]["cts"]

    @staticmethod
    def _answers(ballots, q): return [c for b in ballots for c in b if c["contest"] == q["id"]]           # a question for some groups is on their ballots only

    def _comments_opening(s, m, v, rows, at, rng):
        """The comments, mixed by themselves. They are no part of the result, so neither the mixing nor what it opens is ever published."""
        sh = V.shuffle(s.key(v), rows, rng, f"{v['id']}:comment", rounds=REG["shuffle"]["rounds"]) if rows else {"rows": []}
        if rows: s._emit(m, "BallotsShuffled", {"vote_id": v["id"], "round": at + 1, "proof_sha256": _sha(sh["proof"])})
        return {"mode": "comment", "cts": [ct for row in sh["rows"] for ct in row]}

    def _opening(s, m, v, q, contests, at, rng):
        """One question's values to open. Every question is mixed by itself, so nothing ties one voter's answers together. A written name is
        mixed with the mark that belongs to it, and with nothing else of the ballot unless the ballot is read as a whole."""
        w = WN.allowed(q); n, vid, totals = len(q["candidates"]), v["id"], []
        if REG["methods"][q["method"]]["secret_count"] == "homomorphic":
            totals = [V.multiply([c["cts"][i] for c in contests]) if contests else V.encrypt(s.key(v), 0, 0) for i in range(n)]
            if not w: return {"mode": "totals", "cts": totals}
        rows, tag = [[*(c["cts"][n:] if totals else c["cts"]), *(c.get("text") or [])] for c in contests], vid if not at else f"{vid}:{q['id']}"
        sh = V.shuffle(s.key(v), rows, rng, tag, rounds=REG["shuffle"]["rounds"]) if rows else {"rows": [], "proof": []}
        if rows and not V.check_shuffle(s.key(v), rows, sh, tag): raise ValueError("the shuffle proof does not check")
        s._emit(m, "BallotsShuffled", {"vote_id": vid, "round": at + 1, "proof_sha256": _sha(sh["proof"])})
        return {"mode": "rows", "cts": [*totals, *(ct for row in sh["rows"] for ct in row)], "width": (w if totals else n + w) + w, "proof": sh["proof"], **({"totals": len(totals), "words": w} if w else {})}

    def publish_tally(s, m, vid, parts_by_trustee):
        """parts_by_trustee: {trustee index: [one partial opening per value to open, each with its proof]}. Every part must check
        and a threshold of trustees must take part; then the totals are read and counted with the vote's method."""
        v = s._vote(m, vid)
        s._need(v, "closed")
        op, rules = v["opening"], v["rules"]
        if len(parts_by_trustee) < rules["threshold"]:
            raise PermissionError("a threshold of trustees must open the count together")
        for j, parts in parts_by_trustee.items():
            if len(parts) != len(op["cts"]) or any(p["index"] != j for p in parts) or not all(V.check_partial(v["publics"], p, ct, f"{vid}:{i}") for i, (p, ct) in enumerate(zip(parts, op["cts"]))):
                raise ValueError(f"trustee {j}'s opening does not check")
        chosen = sorted(parts_by_trustee)[:rules["threshold"]]
        heaviest = max([x["weight"] for x in v["roll"]] or [1])
        qs, ballots = BL.questions(rules), s._counted(vid); cast = len(ballots)
        limit = max(1, cast) * max([heaviest] + [max(q.get("top") or 5, q.get("points") or 1, len(q["candidates"]) + WN.allowed(q)) for q in qs])
        words, opened = s._words(op), lambda i: [parts_by_trustee[j][i] for j in chosen]
        values = [s._word(V.combine_value(ct, opened(i))) if i in words else V.combine(ct, opened(i), limit) for i, ct in enumerate(op["cts"]) if words.get(i) != "comment"]
        said = [V.combine_value(ct, opened(i)) for i, ct in enumerate(op["cts"]) if words.get(i) == "comment"]; k = WN.C["blocks"]
        if rules.get("comment"): s.comments.put(vid, {"list": [t for t in (WN.read_comment(said[i:i + k]) for i in range(0, len(said), k)) if t], "ballots": cast})      # apart from the result: only the organiser reads them
        results = s._results(v, values)
        proofs = {"parts": {str(j): parts_by_trustee[j][:len(values)] for j in chosen}, "opened": values}
        v["results"], v["proofs"], v["state"] = results, proofs, "counted"
        s._emit(m, "TallyPublished", {"vote_id": vid, "results_sha256": _sha(results), "proofs_sha256": _sha(proofs), "trustees": len(chosen)})
        return results

    @staticmethod
    def _words(op):
        """Which of the values to open are words: {place: "name" or "comment"}."""
        out, at = {}, 0
        for part in op["parts"] if op["mode"] == "several" else [{**op, "n": len(op["cts"])}]:
            if part["mode"] == "comment": out.update({at + i: "comment" for i in range(part["n"])})
            elif part.get("words"):
                t, w = part["totals"], part["width"]; out.update({at + i: "name" for i in range(t, part["n"]) if (i - t) % w >= w - part["words"]})
            at += part["n"]
        return out
    @staticmethod
    def _word(x):
        """A written name as it is published: its words, or the bare number where a changed page locked something else."""
        raw = V.text_bytes(x); t = None if raw is None else WN._text(raw)
        return "x:" + format(x, "x") if t is None else "t:" + t

    def _results(s, v, values):
        """Every question counted from the opened values, with the organiser's joined spellings (join_names)."""
        rules, op, qs, ballots, got, at = v["rules"], v["opening"], BL.questions(v["rules"]), s._counted(v["id"]), [], 0
        for q, part in zip(qs, op["parts"] if op["mode"] == "several" else [{**op, "n": len(values)}]):
            mine = values[at:at + part["n"]]; at += part["n"]
            who, cast = [x for x in v["roll"] if BL.asked([q], x.get("group"))], len(s._answers(ballots, q))
            q = dict(q, members=sum(x["weight"] for x in who) if rules.get("weights") else len(who))
            if part.get("words"): got.append(s._count_written(q, part, mine, cast, (v.get("joined") or {}).get(q["id"]) or [])); continue
            got.append(s._count(q, part, mine, cast - sum(mine) if q.get("blank") and part["mode"] == "totals" and not rules.get("weights") else None))
        return got[0] if len(got) == 1 else {"questions": got, "official": True}

    @staticmethod
    def _count_written(q, part, mine, cast, joins):
        """A question on which voters could write a name: counted as if the written names had stood on the ballot."""
        t, w, k = part["totals"], part["width"], part["words"]; kind = REG["methods"][q["method"]]["ballot"]
        rows = [(mine[i:i + w - k], [WN.read_name(V.text_number(x[2:].encode())) if x.startswith("t:") else "" for x in mine[i + w - k:i + w]]) for i in range(t, len(mine), w)]
        x = WN.with_names(q, kind, mine[:t], rows, joins)
        out = Voting._count({**q, "candidates": x["names"]}, {"mode": "rows" if kind == "rank" else "totals", "width": len(x["names"])}, x["values"],
                            cast - sum(mine[:t]) - sum(sum(r) for r, _ in rows) if q.get("blank") and kind == "choose" else None)
        return {**out, "written": x["written"], "unnamed": x["unnamed"], "on_ballot": x["on_ballot"], **({"joined": [list(j) for j in joins]} if joins else {})}

    def join_names(s, m, vid, qid, pairs, approvers):
        """Written spellings that mean the same person, after the count and before the result is certified: two different people. The result
        is counted again from the same opened values, and the joins stand in it for everybody to read."""
        v = s._vote(m, vid); s._need(v, "counted")
        if len(set(approvers)) < WN.W["join"]["least_people"]: raise PermissionError("two_people")
        q = next(q for q in BL.questions(v["rules"]) if q["id"] == qid)
        names, done = s.written_names(v, qid), []
        for a, b in pairs:
            why = WN.join_problem(done, a, b, names, q["candidates"])
            if why: raise ValueError(why)
            done.append([a, b])
        v["joined"] = {**(v.get("joined") or {}), qid: done}; v["results"] = s._results(v, v["proofs"]["opened"])
        s._emit(m, "TallyPublished", {"vote_id": vid, "results_sha256": _sha(v["results"]), "proofs_sha256": _sha(v["proofs"]), "trustees": v["rules"]["threshold"]})
        return v["results"]
    def written_names(s, v, qid):
        """Every spelling written on one question, as opened."""
        op, at = v["opening"], 0
        for q, part in zip(BL.questions(v["rules"]), op["parts"] if op["mode"] == "several" else [{**op, "n": len(op["cts"])}]):
            if q["id"] == qid and part.get("words"):
                words = s._words({**part, "mode": "rows"} | {"cts": [None] * part["n"]}); mine = v["proofs"]["opened"][at:at + part["n"]]
                return [t for t in (WN.read_name(V.text_number(mine[i][2:].encode())) for i in words if mine[i].startswith("t:")) if t]
            at += part["n"]
        return []

    def record(s, vid, role=None):
        """Everything a stranger needs to check a counted vote with their own copy of the published tool (ts/src/votecheck.ts), line by
        line: the rules and the trustees' public parts, every locked ballot in the order of the public list, the shuffle and its proof
        where ballots are read one by one, the trustees' openings with their proofs, and the result. Never a voter, a code, a choice, a
        time or a way of voting. A weighted vote's ballots carry no weight, because a weight could tell who voted; the tool says so."""
        v = s.votes.get(vid)
        if not v or v["state"] not in ("counted", "certified"): raise PermissionError("a vote's record is published once it is counted")
        kept = sorted((b for k, b in s.ballots.items() if k.startswith(vid + "|")), key=lambda b: b.get("place", 0))      # the order they came in, whatever changed since
        if role not in ("observer", "trustee") and any(not b["counts"] for b in kept): raise PermissionError("a vote with replaced ballots is checked by its accredited observers")   # the counted ones alone would show which ballot was set aside, to someone who pressed a voter
        op, pr = v["opening"], v["proofs"]; x = lambda o: {k: x(w) for k, w in o.items()} if isinstance(o, dict) else [x(w) for w in o] if isinstance(o, (list, tuple)) else format(o, "x") if isinstance(o, int) and not isinstance(o, bool) else o
        yield {"line": "vote", "format": 1, "id": vid, "public_id": v["public_id"], "rules": v["rules"], "rules_sha256": _sha(v["rules"]), "voters": len(v["roll"]), **({"held": sum(x["weight"] for x in v["roll"])} if v["rules"].get("weights") else {}),
               **({"asked": [sum(x["weight"] if v["rules"].get("weights") else 1 for x in v["roll"] if BL.asked([q], x.get("group"))) for q in BL.questions(v["rules"])]} if any(q.get("only") for q in BL.questions(v["rules"])) else {}),
               "trustees": [{"index": t["index"], "commits": x(t["commits"]), "proof": x(t["proof"])} for t in v["publics"]]}
        for b in kept:
            yield {"line": "ballot", "code": b["code"], "counts": b["counts"], "ballot": [{"contest": c["contest"], **{f: x(c[f]) for f in ("cts", "proofs", "total_proof", "text", "text_proofs") if f in c}} for c in b["ballot"]]}
        at = 0
        for k, part in enumerate(op["parts"] if op["mode"] == "several" else [{**op, "n": len(op["cts"])}]):
            cts, tell = op["cts"][at:at + part["n"]], {"question": k} if k else {}; at += part["n"]
            if part["mode"] != "rows": continue
            cts = cts[part.get("totals", 0):]; w = part["width"]; yield {"line": "rows", **tell, "rows": x([cts[i:i + w] for i in range(0, len(cts), w)])}
            for r in part["proof"]: yield {"line": "round", **tell, "open": r["open"], "perm": r["perm"], "rand": x(r["rand"]), "shadow": x(r["shadow"])}
        for j, parts in pr["parts"].items(): yield {"line": "opening", "trustee": int(j), "parts": x([{"d": q["d"], "proof": q["proof"]} for q in parts])}
        yield {"line": "result", "opened": pr["opened"], "results": v["results"], "certificate_sha256": _sha({"vote": v["public_id"], "results": v["results"], "rules": _sha(v["rules"])})}

    @staticmethod
    def trustee_open(publics, j, x_j, cts, vid, rng=None):
        """Runs on trustee j's own device: its part of opening each value, each with its proof. The key part never leaves it."""
        rng = rng or V.real_rng()
        return [V.partial_open(publics, j, x_j, ct, rng, f"{vid}:{i}") for i, ct in enumerate(cts)]

    @staticmethod
    def _count(rules, op, values, blank_ballots=None):
        gone = (rules.get("gone") or {}).get(rules.get("id", "main")) or []
        if gone:                                                                       # names that stepped back after the opening (core/vote_running.py)
            names, values, had = N.leave_out(rules["candidates"], op["mode"], REG["methods"][rules["method"]]["ballot"] == "rank", values, gone)
            return dict(Voting._count({**rules, "candidates": names, "gone": None}, {**op, "width": len(names)}, values, blank_ballots), stepped_back=had)
        cands, method, seed, seats = rules["candidates"], rules["method"], rules["seed"], rules["seats"]
        if op["mode"] == "totals":
            totals = dict(zip(cands, values))
            marks = [c for c in cands for _ in range(totals[c])]                  # the totals read as one mark per vote counted
            one = [totals]                                                         # or as one combined ballot
            if method == "yes_no":
                out = C.yes_no(marks, rules["majority"], members=rules.get("members"), quorum=rules.get("quorum"))
            elif method in ("plurality", "weighted"):
                out = C.plurality(marks, cands, seats, seed=seed)
            elif method == "two_round":
                out = C.two_round(marks, cands, seed=seed)
            elif method == "approval":
                out = C.score(one, cands, max(values + [1]), seats, seed=seed)
            elif method == "score":
                out = C.score(one, cands, max(values + [1]), seats, seed=seed)
            elif method == "cumulative":
                out = C.cumulative(one, cands, sum(values), seats, seed=seed)
            elif method == "budget":
                out = C.budget(one, rules["costs"], rules["budget_total"], seed=seed)
            elif method in ("dhondt", "sainte_lague", "modified_sainte_lague"):
                out = getattr(C, method)(totals, seats, seed=seed)
            elif method.startswith("largest_remainder_"):
                out = C.largest_remainder(totals, seats, method.rsplit("_", 1)[1], seed=seed)
            else:
                raise ValueError(f"{method} is not counted from totals")
            blank = {"blank": blank_ballots} if blank_ballots is not None and method in ("plurality", "yes_no") else {}
            return dict(out, totals=totals, method=method, official=True, **blank)
        w = op["width"]
        rows = [values[i:i + w] for i in range(0, len(values), w)]
        ballot = REG["methods"][method]["ballot"]
        if ballot != "rank":
            marked = [dict(zip(cands, row)) for row in rows]
            if method == "star":
                out = C.star(marked, cands, rules.get("top") or 5, seed=seed)
            elif method == "majority_judgment":
                out = C.majority_judgment(marked, cands, rules.get("top") or 5, seed=seed)
            else:
                out = C.quadratic(marked, cands, (rules.get("top") or 3) ** 2, seed=seed)
            return dict(out, method=method, official=True)
        ballots, spoilt = [], 0
        for row in rows:
            ranks = [r for r in row if r]
            if len(set(ranks)) != len(ranks) or sorted(ranks) != list(range(1, len(ranks) + 1)):
                spoilt += 1                                                       # a rank list that skips or repeats is published as spoilt
                continue
            ballots.append([cands[i] for i in sorted((i for i in range(w) if row[i]), key=lambda i: row[i])])
        fn = getattr(C, method)
        out = fn(ballots, cands, seats, seed=seed) if method == "stv" else fn(ballots, cands, seed=seed)
        return dict(out, spoilt=spoilt, method=method, official=True)

    def certify(s, m, vid):
        """The official result: signed and published; sealed only when the trust-service partner confirms."""
        v = s._vote(m, vid)
        s._need(v, "counted")
        cert = _sha({"vote": v["public_id"], "results": v["results"], "rules": _sha(v["rules"])})
        answer = s.seal.seal(vid, cert)
        v["state"] = "certified"
        s._emit(m, "VoteResultCertified", {"vote_id": vid, "certificate_sha256": cert, "sealed": bool(answer.get("sealed"))})
        return {"certificate_sha256": cert, "sealed": bool(answer.get("sealed")), "seal_state": answer.get("state")}

    def flag(s, m, vid, kind):
        """An unusual pattern for the organiser and observers to look at; it never removes a ballot and never names anyone."""
        s._vote(m, vid)
        s._emit(m, "VoteAnomalyFlagged", {"vote_id": vid, "kind": kind})

    # ---- federations -----------------------------------------------------------------------------------------------------------
    def create_federation(s, m, by, kind, method, candidates, rule="pooled", seats=1):
        if rule not in REG["federation"]["rules"]:
            raise ValueError("unknown federation rule")
        fid = s.create(m, by, kind, method, candidates, seats=seats)
        f = s.votes.get(fid)
        f["federation"] = rule
        return fid

    def link_branch(s, m, fid, branch, consent_id):
        f = s._vote(m, fid)
        if not f.get("federation") or not consent_id:
            raise PermissionError("a branch joins with its own consent")
        f["branches"] = f["branches"] + [branch]

    def federation_result(s, m, fid):
        """Combines only the branches' published results. A branch below the small-group rule is in the total, never shown alone."""
        f = s._vote(m, fid)
        rule, cands = f["federation"], f["rules"]["candidates"]
        branch_votes = [x for _, x in s.votes.items() if x.get("federation_id") == fid and x["state"] in ("counted", "certified")]
        small = REG["small_group_min"]
        pooled, shown, branch_wins, delegates = {c: 0 for c in cands}, [], {c: 0 for c in cands}, {c: 0 for c in cands}
        for b in branch_votes:
            totals = b["results"].get("totals") or {}
            n = sum(totals.values())
            for c in cands:
                pooled[c] += totals.get(c, 0)
            if b["results"].get("winners"):
                branch_wins[b["results"]["winners"][0]] += 1
            if rule == "delegates":
                for c, seats in C.dhondt(totals, b["rules"]["seats"], seed=b["rules"]["seed"])["seats"].items():
                    delegates[c] += seats
            shown.append({"vote": b["public_id"], "totals": totals, "n": n})
        keep = {x["vote"] for x in shown if x["n"] >= small}
        if rule == "pooled":                                          # the total is public here, so one hidden branch alone would be given away by it
            keep = set(R.groups_shown({x["vote"]: x["n"] for x in shown}, small)[0])
        shown = [{"vote": x["vote"], "totals": x["totals"]} for x in shown if x["vote"] in keep]
        score = {"pooled": pooled, "branch_vote": branch_wins, "delegates": delegates}[rule]
        ranked = sorted(cands, key=lambda c: (-score[c], C.lots(cands, f["rules"]["seed"]).index(c)))
        return {"rule": rule, "score": score, "winners": ranked[:f["rules"]["seats"]], "branches": len(branch_votes), "shown": shown,
                "hidden": len(branch_votes) - len(shown)}

    # ---- the governance home ---------------------------------------------------------------------------------------------------
    def set_up_governance(s, m, by, org_kind, bylaws_sha256=None):
        tpl = REG["governance"]["templates"].get(org_kind)
        if tpl is None:
            raise ValueError("no template for this kind of organisation; start from a blank set of rules")
        s.gov.put(m, {"kind": org_kind, "rules": dict(tpl), "bylaws_sha256": bylaws_sha256, "committees": {}, "by": by})
        return dict(tpl)

    def add_committee(s, m, cid, members):
        """members: {member ref: role}; roles from the register; names stay in LynkCRM or the vault."""
        g = s.gov.get(m)
        if any(r not in REG["governance"]["roles"] + ["chair", "secretary", "clerk", "member"] for r in members.values()):
            raise ValueError("unknown role")
        g["committees"] = dict(g["committees"], **{cid: dict(members)})

    def record_decision(s, m, outcome, actions=(), vote_id=None, due=None):
        """actions: [{"who": member ref, "what": text}] kept in the register; the event carries only how many are owed."""
        if outcome not in REG["governance"]["outcomes"]:
            raise ValueError("unknown outcome")
        if vote_id:
            v = s._vote(m, vote_id)
            if v["state"] not in ("counted", "certified"):
                raise ValueError("a decision from a vote waits for its count")
        did = uuid7()
        s.decisions.put(did, {"id": did, "merchant": m, "outcome": outcome, "vote_id": vote_id, "due": due,
                              "actions": [dict(a, done=False) for a in actions]})
        ev = {"decision_id": did, "outcome": outcome, "actions": len(actions)}
        if vote_id:
            ev["vote_id"] = vote_id
        if due:
            ev["due"] = due
        s._emit(m, "DecisionRecorded", ev)
        return did

    def owed(s, m, who=None):
        """The register's open actions, for the person who must act or for everyone."""
        return [dict(a, decision=d["id"]) for _, d in s.decisions.items() if d["merchant"] == m
                for a in d["actions"] if not a["done"] and (who is None or a["who"] == who)]

    def action_done(s, m, did, index):
        d = s.decisions.get(did)
        if not d or d["merchant"] != m:
            raise KeyError("no such decision")
        acts = [dict(a) for a in d["actions"]]
        acts[index]["done"] = True
        d["actions"] = acts

    def draft_minutes(s, m, text):
        g = s.gov.get(m)
        if not g:
            raise ValueError("set up the governance home first")
        mid = uuid7()
        s.minutes.put(mid, {"merchant": m, "sha256": hashlib.sha256(text.encode()).hexdigest(), "need": list(g["rules"]["minutes_signers"]), "signed": {}})
        return mid

    def sign_minutes(s, m, mid, role, who):
        """Each required role signs once; when all have signed, the minutes are final and MinutesSigned is written."""
        x = s.minutes.get(mid)
        if not x or x["merchant"] != m:
            raise KeyError("no such minutes")
        if role not in x["need"] or role in x["signed"]:
            raise PermissionError("not a signer, or already signed")
        if who in x["signed"].values():
            raise PermissionError("one person signs once, in one role")
        x["signed"] = dict(x["signed"], **{role: who})
        if set(x["signed"]) == set(x["need"]):
            s._emit(m, "MinutesSigned", {"minutes_id": mid, "minutes_sha256": x["sha256"], "signers": len(x["signed"])})
            return True
        return False

    # ---- move in -----------------------------------------------------------------------------------------------------------------
    def move_in_history(s, m, rows):
        """Past votes from another voting service, kept as read-only history labelled as moved in; LynkOmni never re-certifies them."""
        out = []
        for r in rows:
            if not r.get("title") or not isinstance(r.get("totals"), dict) or any(isinstance(n, bool) or not isinstance(n, int) or n < 0 for n in r["totals"].values()):
                raise ValueError("each past vote needs a title and whole-number totals")
            hid = uuid7()
            s.history.put(hid, {"merchant": m, "title": r["title"], "totals": r["totals"], "held_on": r.get("held_on"), "label": "moved_in"})
            out.append(hid)
        return out
