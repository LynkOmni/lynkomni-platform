"""LynkSchool in the cloud (build section 9B): who is told when a learner is away, and draft report comments. The rules are in
catalog/school.v1.json (record.attendance.tell, record.report_card.comment); the school's records stay in LynkSchool's own engine
(ts/src/schoollive.ts) and only references come here: a learner and a guardian are ids, never a name.

- school-absence-to-guardian (automatic): each class's register says once, for a session, who is away without a reason. Every
  guardian the school and a court allow is told by the way they chose. A guardian held back by a limit is never told, and nobody
  learns that a limit exists.
- school-note-to-families (automatic): an approved newsletter or notice goes once to each person, held in quiet hours; an urgent
  message goes at once, by the bell and the way they chose. school-urgent-unread tells the office once whom to call.
- school-form-reminder (automatic): whoever may answer a question and has not is reminded once, two days before its day.
- school-report-comment-drafts (a draft): the class teacher asks; the parts of a comment come back for the teacher to change.

No event carries a name, a contact, a reason, a health note or money."""
import hashlib
import time

from core import school as R
from contract.tools.validate_contract import uuid7
from merchant.cloud import SIGNALS
from services.improvements import Table

TELL = R.SCHOOL["record"]["attendance"]["tell"]
NOTES, FORMS = R.SCHOOL["families"]["notices"], R.SCHOOL["families"]["forms"]
LIMITS = R.SCHOOL["record"]["guardians"]["limits"]
DAY = 86400
# the school's links and exactly what each event may hold; the invoice's own id is given here
LINKED = {"FeeInvoiced": {"amount", "currency"}, "ClassSynced": {"class", "learners"}, "MarkProposed": {"class", "proposal"}, "LessonAttended": {"class", "present", "absent"}}


class SchoolCloud:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db
        s.guardians, s.told, s.registers, s.notes, s.forms = (Table(db, f"sch_{n}") for n in ("guardians", "told", "registers", "notes", "forms"))

    # ---- what LynkSchool tells the cloud
    def guardian(s, m, learner, person, limit="none", way=None, lang="en"):
        """A guardian of a learner, the limit a head set (it holds at once) and the way they chose. No way chosen: the bell only."""
        if limit not in LIMITS or (way is not None and way not in TELL["channels"]):
            raise ValueError("a limit of this school's register, and a way the guardian chose")
        s.guardians.put(f"{m}|{learner}|{person}", {"m": m, "learner": learner, "person": person, "limit": limit, "way": way, "lang": lang})

    def reach(s, m, learner):
        return sorted((dict(g) for _, g in s.guardians.items() if g["m"] == m and g["learner"] == learner and g["limit"] != "no_contact"), key=lambda g: g["person"])

    def register(s, m, cls, day, part, away, now=None):
        """A class's register for one session reached the cloud: `away` holds the learners marked absent without a reason. Sending the
        same register again tells nobody twice; one that changed tells only what changed."""
        now = int(time.time() if now is None else now)
        key = f"{m}|{cls}|{day}|{part}"
        away, had = sorted(set(away)), (s.registers.get(key) or {"away": []})["away"]
        new, back = [x for x in away if x not in had], [x for x in had if x not in away]
        s.registers.put(key, {"away": away})
        out = []
        if new and not s._too_late(day, now):
            out.append(s.p.cloud.signal(m, "LearnerAbsent", {"class": cls, "day": day, "part": part, "learners": new}, now=now))
        for learner in back:
            s._put_right(m, cls, day, part, learner, now)
        return out

    # ---- telling
    def _tz(s, m):
        from merchant.automations import _tz
        return _tz(s.p.business, m)

    def _too_late(s, day, now):
        from services.tracking import epoch
        return now - epoch(f"{day}T00:00:00Z") > (TELL["late_days"] + 1) * DAY

    def _say(s, f, m, what, t, now):
        payload = {"what": what, "learner": t["learner"], "day": t["day"], "part": t["part"], "channel": t["way"] or "bell", "lang": t["lang"],
                   "held_until": s.p.tracking.quiet_until(now, s._tz(m))}
        if set(payload) - set(SIGNALS["GuardianTold"]["payload"]):
            raise ValueError("GuardianTold is not as written in merchant/events.v1.json")
        f.emit(m, "GuardianTold", payload, "school-absence-to-guardian", now)
        return payload["held_until"]

    def absence(s, f, m, p, now):
        told, nobody = 0, []
        for learner in p["learners"]:
            people = s.reach(m, learner)
            if not people:
                nobody.append(learner)                          # the office is told, so a child away is never passed over in silence
            for g in people:
                k = f"{m}|{learner}|{p['day']}|{p['part']}|{g['person']}"
                if k in s.told and not s.told[k]["taken_back"]:
                    continue
                t = {"m": m, "cls": p["class"], "learner": learner, "day": p["day"], "part": p["part"], "person": g["person"], "way": g["way"], "lang": g["lang"], "taken_back": False}
                t["held_until"] = s._say(f, m, "absent", t, now)
                s.told.put(k, t); told += 1
        if not told and not nobody:
            return None
        if nobody:
            f.emit(m, "AlertSent", {"kind": "learner_absent_nobody_told", "ref": p["class"], "detail": {"day": p["day"], "part": p["part"], "learners": nobody}}, "school-absence-to-guardian", now)
        return {"told": told, "nobody_to_tell": len(nobody), "why": "a learner was marked absent without a reason: each guardian the school allows is told once for that session, by the way they chose"}

    def _put_right(s, m, cls, day, part, learner, now):
        """The mark was wrong. A word still held is taken back; whoever was already told hears that it was put right."""
        for k, t in s.told.items():
            if (t["m"], t["cls"], t["day"], t["part"], t["learner"]) != (m, cls, day, part, learner) or t["taken_back"]:
                continue
            if not (t["held_until"] and t["held_until"] > now):
                s._say(s.p.flow, m, "put_right", t, now)
            s.told.put(k, {**dict(t), "taken_back": True})

    # ---- what the school writes to families, and questions that wait for an answer
    def note_out(s, m, note, kind, learners, now=None):
        """LynkSchool approved a message (ts/src/schoolfamilies.ts): its own reference, its kind and the learners it is about, never the
        words. The same message again changes nothing."""
        now = int(time.time() if now is None else now)
        if kind not in NOTES["kinds"]:
            raise ValueError("a kind of this school's register")
        k = f"{m}|{note}"
        if k in s.notes:
            return None
        s.notes.put(k, {"m": m, "note": note, "kind": kind, "at": now, "people": {}, "called": False})
        return s.p.cloud.signal(m, "SchoolNoteOut", {"note": note, "kind": kind, "learners": sorted(set(learners))}, now=now)

    def _send(s, f, m, what, ref, kind, learner, g, channels, urgent, automation, now):
        held = None if urgent else s.p.tracking.quiet_until(now, s._tz(m))
        for ch in channels:
            f.emit(m, "SchoolNoteTold", {"what": what, "note": ref, "kind": kind, "learner": learner, "channel": ch, "lang": g["lang"], "held_until": held}, automation, now)

    def note(s, f, m, p, now):
        x, urgent = dict(s.notes[f"{m}|{p['note']}"]), p["kind"] == "urgent"
        people = dict(x["people"])
        for learner in p["learners"]:
            for g in s.reach(m, learner):
                if g["person"] in people:
                    continue                                     # one word for each person, however many children they have
                people[g["person"]] = None
                ways = ["bell", *([g["way"]] if g["way"] and g["way"] != "bell" else [])] if urgent else [g["way"] or "bell"]
                s._send(f, m, "note", p["note"], p["kind"], learner, g, ways, urgent, "school-note-to-families", now)
        s.notes.put(f"{m}|{p['note']}", {**x, "people": people})
        return {"told": len(people), "why": "the school approved this message: everybody it may reach is told once"} if people else None

    def read(s, m, note, person, now=None):
        k = f"{m}|{note}"
        x = dict(s.notes[k]) if k in s.notes else None
        if not x or person not in x["people"]:
            return False
        if x["people"][person] is None:
            s.notes.put(k, {**x, "people": {**x["people"], person: int(time.time() if now is None else now)}})
        return True

    def unread(s, f, m, p, now):
        due = [(k, dict(x)) for k, x in s.notes.items() if x["m"] == m and x["kind"] == "urgent" and not x["called"] and now - x["at"] >= NOTES["unread_s"]]
        n = 0
        for k, x in due:
            left = sorted(q for q, t in x["people"].items() if t is None)
            s.notes.put(k, {**x, "called": True})
            if left:
                n += len(left)
                f.emit(m, "AlertSent", {"kind": "school_urgent_unread", "ref": x["note"], "detail": {"people": left}}, "school-urgent-unread", now)
        return {"to_call": n, "why": "an urgent message was not read in time: the office is told whom to call"} if n else None

    def form(s, m, form, due, learners):
        """A question the school asks for these learners, with the day its answer is needed."""
        k = f"{m}|{form}"
        had = s.forms.get(k) or {}
        s.forms.put(k, {"m": m, "form": form, "due": due, "learners": sorted(set(learners)), "answers": had.get("answers", []), "reminded": had.get("reminded", [])})

    def answered(s, m, form, learner, person):
        k = f"{m}|{form}"
        x = dict(s.forms[k])
        s.forms.put(k, {**x, "answers": sorted({*x["answers"], f"{learner}|{person}"})})

    def remind(s, f, m, p, now):
        from services.tracking import epoch
        n = 0
        for k, x in [(k, dict(x)) for k, x in s.forms.items() if x["m"] == m]:
            left = epoch(f"{x['due']}T23:59:59Z") - now
            if not 0 <= left < (FORMS["remind_days"] + 1) * DAY:
                continue
            done = set(x["reminded"])
            for learner in x["learners"]:
                for g in s.reach(m, learner):
                    if g["limit"] != "none" or f"{learner}|{g['person']}" in x["answers"] or g["person"] in done:
                        continue                                 # only who may answer, and once however many children wait
                    done.add(g["person"]); n += 1
                    s._send(f, m, "question", x["form"], "form", learner, g, [g["way"] or "bell"], False, "school-form-reminder", now)
            s.forms.put(k, {**x, "reminded": sorted(done)})
        return {"reminded": n, "why": "a question from the school has no answer yet and its day is near"} if n else None

    # ---- draft comments
    def comments(s, f, m, p, now):
        rows = [{"learner": x["learner"], **R.comment_parts(x["subjects"], x["sessions"], x["here_bp"])} for x in p["cards"]]
        rows = [x for x in rows if x["strong"] or x["grow"] or x["here_bp"] is not None or x["missing"]]
        if not rows:
            return None
        return {"class": p["class"], "term": p["term"], "drafts": rows, "why": "the class teacher asked for draft comments; each one waits for the teacher to change it and keep it"}


    # ---- what the links did (ts/src/schoollinks.ts told)
    def linked(s, m, told):
        """Fees that became invoices, classes put beside LynkAcademy's, marks proposed and lessons attended, written once each. Only
        what the contract holds is written: counts, a class's own label and fingerprints. Anything else is refused, never cut away."""
        wrote = 0
        for x in told:
            keys = LINKED.get(x.get("event"))
            if keys is None or set(x.get("refs", ())) != keys or not isinstance(x.get("ref"), str) or not x["ref"]:
                raise ValueError("only what the contract holds for LynkSchool's links")
            p = dict(x["refs"])
            if x["event"] == "FeeInvoiced":
                p["invoice_id"] = uuid7()
            if any(isinstance(v, (bool, float)) or (isinstance(v, int) and v < 0) for v in p.values()):
                raise ValueError("counts and money are whole numbers")
            wrote += bool(s.p.c.store.append(m, "server", x["event"], p, id_=hashlib.sha256(f"{m}|{x['event']}|{x['ref']}".encode()).hexdigest()[:32]))
        return wrote


def register(flow, platform):
    sc = platform.school = SchoolCloud(platform)
    flow.handle("school-absence-to-guardian", sc.absence)
    flow.handle("school-note-to-families", sc.note)
    flow.handle("school-urgent-unread", sc.unread)
    flow.handle("school-form-reminder", sc.remind)
    flow.handle("school-report-comment-drafts", sc.comments)
    return sc
