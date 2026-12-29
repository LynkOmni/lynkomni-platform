"""An interview by video in LynkJobs (section 8B; rules in catalog/jobs.v1.json interview.video; the TypeScript twin is in ts/src/jobsvideo.ts, the
cases contract/vectors/jobvideo.v1.json). One room for the person and the interviewers named. Each comes in with their own account, on one device
at a time. It opens shortly before the time and closes by itself. Nothing is recorded and nothing said or shown is kept."""
import json
import os

from core.jobs import JOBS

V = JOBS["interview"]["video"]
EARLY, LATE = V["early_minutes"] * 60, V["late_minutes"] * 60


class Room:
    def __init__(s, person, panel, start, end): s.person, s.panel, s.start, s.end_at, s.on, s.over = person, list(panel), start, end, {}, False

    def says(s, now):
        """early, over, empty, waiting (somebody is alone) or open (the person and an interviewer are there)."""
        if s.over or now >= s.end_at + LATE: return "over"
        if now < s.start - EARLY: return "early"
        return "empty" if not s.on else "open" if s.person in s.on and len(s.on) > 1 else "waiting"

    def enter(s, who, device, now):
        if who != s.person and who not in s.panel: return "no"
        if s.says(now) in ("early", "over"): return s.says(now)
        if s.on.get(who, device) != device: return "other_device"
        s.on[who] = device; return "in"

    def leave(s, who): return s.on.pop(who, None) is not None

    def end(s, who):
        """An interviewer ends it for everybody; the person just leaves."""
        if who not in s.panel or s.over: return False
        s.on, s.over = {}, True; return True


def vectors():
    out, r = [], Room("ama", ["bo", "eve"], 10_000, 12_700)
    for x in (("says", 9_399), ("enter", "ama", "d1", 9_399), ("enter", "ama", "d1", 9_400), ("says", 9_400), ("enter", "ama", "d2", 9_401), ("enter", "cy", "d9", 9_500), ("enter", "bo", "till", 9_900), ("says", 10_000), ("enter", "eve", "d3", 10_100), ("leave", "ama"),
              ("leave", "ama"), ("says", 10_200), ("enter", "ama", "d2", 10_210), ("says", 10_210), ("end", "ama"), ("says", 14_499), ("says", 14_500), ("end", "eve"), ("end", "eve"), ("says", 12_000), ("enter", "bo", "till", 12_000)):
        out.append([x[0], list(x[1:]), getattr(r, x[0])(*x[1:])])
    return {"early": EARLY, "late": LATE, "steps": out}


PATH = os.path.join(os.path.dirname(__file__), "..", "contract", "vectors", "jobvideo.v1.json")
if __name__ == "__main__":
    with open(PATH, "w", encoding="utf-8") as f: json.dump(vectors(), f, separators=(",", ":")); f.write("\n")
