"""An interview by video in LynkJobs, in the cloud (core/job_video.py has the rules; platform.job_video; section 8B).

- The room is made by the video partner signed for the business's country (ledger live_video, service jobs_video); until then "coming_soon".
- Only the person who applied and the interviewers named come in, each with their own signed-in account on one device at a time.
- Nothing is recorded or kept: no picture, no sound, no word, not even who came. The rooms live in memory and are gone when they close."""
from core import job_video as V
from providers import ready
from services.jobs import _now


class JobVideo:
    def __init__(s, platform, partner=None):
        if partner is None:
            from services.storefront_partners import SandboxLiveVideo
            partner = SandboxLiveVideo()
        s.p, s.partner, s.rooms = platform, partner, {}

    def _room(s, m, meet, t):
        e = s.p.jobs._engine(m, t); x = e and next((y for y in e.meets if y["id"] == meet), None)
        if not x or x["off"] or x["picked"] is None or x.get("how") != "video": s.rooms.pop((m, meet), None); return None
        a, at = e.app(x["app"]), x["times"][x["picked"]]
        if a["end"] or a["gone"]: s.rooms.pop((m, meet), None); return None
        r = s.rooms.get((m, meet)); panel = [w for w in x["panel"] if not e.tied(x["app"], w)]
        if r is None or (r.start, r.end_at, r.panel) != (at["from"], at["to"], panel): r = s.rooms[(m, meet)] = V.Room(a["person"], panel, at["from"], at["to"]); r.seat = None; r.country = e.org(m)["country"]
        return r
    def look(s, m, meet, who, now=None):
        t = _now(now); r = s._room(m, meet, t); return r.says(t) if r and (who == r.person or who in r.panel) else None
    def enter(s, m, meet, who, device, now=None):
        t = _now(now); r = s._room(m, meet, t)
        if not r: return "no"
        if who != r.person and who not in r.panel: return "no"
        if not ready("jobs_video", r.country)[0]: return "coming_soon"
        got = r.enter(who, device, t)
        if got == "in":
            if r.seat is None: r.seat = s.partner.open_room(m, 1 + len(r.panel))
            s.partner.join(r.seat, "person" if who == r.person else f"interviewer-{r.panel.index(who) + 1}")          # the partner never learns who it is
        return got
    def leave(s, m, meet, who, now=None): r = s._room(m, meet, _now(now)); return bool(r and r.leave(who))
    def end(s, m, meet, who, now=None): r = s._room(m, meet, _now(now)); return bool(r and r.end(who))
