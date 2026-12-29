"""LynkAcademy in the cloud (build section 11), on catalog/academy.v1.json: what an organisation's own devices keep of its courses, learners, results and
certificates, so other tools can read them (LynkAPI) and anybody can check a certificate; and the courses another tool sends, which wait as drafts until a
person takes them over in LynkAcademy, where publishing always needs somebody else. A learner is only the organisation's own code, never a name or a contact."""
import secrets
import time

from core import academy as AC
from core.api_fields import LANGUAGES
from core.secrethash import lookup_digest
from services.improvements import Table


class Academy:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db
        s.rows, s.inbox, s.codes = Table(db, "ac_rows"), Table(db, "ac_inbox"), Table(db, "ac_codes")

    # ---- what the organisation's own devices send
    def take(s, m, role, device, records):
        """Each record carries when it was so (at): the newest stays, whatever order they come in, and the same one again changes nothing. A record with a field that is not in the
        register is refused whole: a name cannot slip in."""
        if role not in ("owner", "lead"): raise PermissionError("the owner or a training lead keeps the courses")
        out = {"joined": 0, "again": 0, "refused": []}
        if len(records) > AC.CLOUD["most_records"]: raise ValueError("too many records at once")
        for x in records:
            at, kind, f = x.get("at"), x.get("kind"), x.get("fields")
            if isinstance(at, bool) or not isinstance(at, int) or at < 0 or not AC.record_ok(kind, f): out["refused"].append(f.get("id") if isinstance(f, dict) else None); continue
            k = f"{m}|{kind}|{f['id']}"; was = s.rows.get(k)
            if was is not None and (was["at"], was["device"]) >= (at, device): out["again"] += 1; continue
            s.rows.put(k, {"at": at, "device": device, "f": f})
            if kind == "certificate": s.codes.put(lookup_digest(f["code"]), {"at": k})
            out["joined"] += 1
        return out

    def all(s, m, kind): return [dict(x["f"]) for i, x in s.rows.items() if i.startswith(f"{m}|{kind}|")]

    # ---- courses another tool sends
    def bring(s, m, title, lang, lessons, now=None):
        """A course from another tool, whole or not at all; it is only a draft that waits for a person."""
        why = "lang" if lang not in LANGUAGES else AC.course_problem(title, lessons)
        if why: raise ValueError(AC.SAYS[why])
        i = f"in-{secrets.token_hex(5)}"
        x = {"m": m, "title": title.strip(), "lang": lang, "lessons": [{"title": y["title"].strip(), "text": y["text"].strip(), "minutes": y.get("minutes") or 5} for y in lessons], "at": int(time.time() if now is None else now), "taken": None}
        s.inbox.put(i, x); return i
    def waiting(s, m): return [{"id": i, **{k: x[k] for k in ("title", "lang", "lessons", "at")}} for i, x in s.inbox.items() if x["m"] == m and x["taken"] is None]
    def taken(s, m, role, by, i, course):
        """A person made the draft theirs on their device; from then on it is shown under its own number there."""
        if role not in ("owner", "lead", "author", "teacher"): raise PermissionError("somebody who builds courses takes it over")
        x = s.inbox.get(i)
        if not x or x["m"] != m: raise KeyError("there is no such course")
        if x["taken"] is None: s.inbox.put(i, {**x, "taken": course, "by": by, "lessons": []})
        return True

    # ---- the public check: the course, who gave it and whether it still counts, never the person
    def check(s, code, today):
        at = s.codes.get(lookup_digest(str(code).strip().lower()))
        if not at: return None
        at = at["at"]; x = s.rows[at]["f"]; m = at.split("|")[0]; c = s.rows.get(f"{m}|course|{x['course']}"); by = s.p.business.db.execute("select username from biz where lynkoid=?", (m,)).fetchone()
        return {"state": AC.certificate_state(x["state"], x["until"], today), "course": c["f"]["title"] if c else "", "organisation": f"@{by[0]}" if by and by[0] else "", "day": x["day"], "until": x["until"]}
