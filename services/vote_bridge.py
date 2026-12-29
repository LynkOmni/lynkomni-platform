"""LynkVote for a house decision and for a school's own elections (LynkProperty and LynkSchool, build section 9B; links property-vote
and school-vote of catalog/connections.v1.json).

A secret decision of an owners' group is never counted in LynkProperty: each unit gets one ballot of its own weight in LynkVote and only
the certified totals come back. A school's election of a class or house leader works the same way, one ballot each, and gives only who was
chosen: a head and the family still say yes before anybody leads (ts/src/schoolwide.ts). Nothing here opens a ballot or says who chose
what; the codes are handed on once, to whoever runs the vote, and are never kept. No event of this bridge holds a name."""
from services.improvements import Table

HEADER = ["ref", "name", "email", "group", "weight"]
FEWEST = 3                                                    # with fewer ballots the total itself would tell who chose what


class VoteBridge:
    def __init__(s, platform):
        s.p, s.open_ = platform, Table(platform.c.store.db, "vote_bridge")      # "business|service|ref" -> the vote

    def _start(s, m, service, ref, by, kind, method, options, rows, closes_at, consent, quorum=None, rng=None):
        k = f"{m}|{service}|{ref}"
        if k in s.open_:
            return {"vote": s.open_[k]["vote"], "codes": {}}                    # asked twice: one vote, and the codes were given once
        if len(rows) < FEWEST:
            raise ValueError("too_few")
        if not consent:
            raise PermissionError("the organisation's own yes to put these people on a roll")
        v = s.p.vote
        vid = v.create(m, by, kind, method, options, closes_at=closes_at, quorum=quorum, ways=("online_link",))
        report = v.import_roll(m, vid, "upload", HEADER, rows, consent)
        if not report.get("codes"):
            raise ValueError("roll")
        s.open_.put(k, {"vote": vid, "service": service, "ref": ref, "taken": False})
        return {"vote": vid, "codes": report["codes"]}

    def motion(s, m, motion, by, weights, speaks, closes_at, consent):
        """An owners' group's secret decision: one ballot for each unit that has a weight and somebody who speaks for it."""
        rows = [[u, speaks[u], "", "", str(w)] for u, w in sorted(weights.items()) if speaks.get(u) and w > 0]
        return s._start(m, "lynkproperty", motion, by, "motion", "weighted", ["yes", "no"], rows, closes_at, consent)

    def leader(s, m, election, by, standing, voters, closes_at, consent):
        """A class or house leader: learners who stand, by reference, and one ballot for each voter's reference. No name goes along."""
        if len(set(standing)) < 2:
            raise ValueError("at least two different choices")
        return s._start(m, "lynkschool", election, by, "election_one_seat", "plurality", list(standing), [[x, x, "", "", ""] for x in sorted(set(voters))], closes_at, consent)

    def _done(s, m, service, ref):
        r = s.open_.get(f"{m}|{service}|{ref}")
        v = r and s.p.vote.votes.get(r["vote"])
        return v if v and v["state"] == "certified" else None

    def motion_result(s, m, motion):
        """What LiveTogether.close asks for (ts/src/propertycare.ts): the weight for, against and taking part. None until it is certified."""
        v = s._done(m, "lynkproperty", motion)
        if not v:
            return None
        weight = {x["ref"]: x["weight"] for x in v["roll"]}
        here = sum(weight[r["ref"]] for k, r in s.p.vote.voters.items() if k.startswith(f"{v['id']}|") and r["used"])
        t = v["results"]["totals"]
        return {"yes": t["yes"], "no": t["no"], "here": here}

    def leader_result(s, m, election):
        """Who was chosen, by reference. None until it is certified; a draw names nobody, and a head decides what follows."""
        v = s._done(m, "lynkschool", election)
        return None if not v else (v["results"]["winners"][0] if len(v["results"]["winners"]) == 1 else "")
