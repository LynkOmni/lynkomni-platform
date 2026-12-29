"""The legal name of a tenant on a rent agreement and of a guardian or a grown learner at a school (REAL NAME UPDATE 103.9, section 9B).

A LynkOmni account's legal name reaches the landlord or the school only through the gate of identity/account.py, for the registered
uses "lease" and "school_enrolment": the person says yes for that one agreement or enrolment, is told who receives it and why before
anything goes, and finds every single reading in Where your legal name went. The name itself is never kept here, in LynkProperty, in
LynkSchool or in an event. A learner under 18 has no account, so their name is only what the school wrote from its own records."""
from services.improvements import Table

USES = {"lease": ("lynkproperty", ("owner", "manager")), "school_enrolment": ("lynkschool", ("owner", "head", "office"))}


class NamePass:
    def __init__(s, platform):
        s.p, s.given = platform, Table(platform.c.store.db, "name_pass")

    @staticmethod
    def _key(m, use, record, person):
        if use not in USES:
            raise ValueError("a rent agreement or a school enrolment")
        return f"{m}|{use}|{record}|{person}"

    def give(s, m, use, record, person, yes, now=None):
        """The person's own yes, for one agreement or one enrolment. Without it nothing is told and nothing goes; twice is once."""
        k = s._key(m, use, record, person)
        if yes is not True:
            raise PermissionError("only the person's own yes gives their legal name")
        if (s.given.get(k) or {}).get("on"):
            return None
        told = s.p.account.tell_legal_name_use(person, use, m, now)
        s.given.put(k, {"on": True})
        return told

    def stop(s, m, use, record, person):
        """The agreement or the time at the school is over, or the person took it back before it began: it can no longer be read."""
        k = s._key(m, use, record, person)
        if k not in s.given:
            return False
        s.given.put(k, {"on": False})
        return True

    def read(s, m, use, record, person, role, now=None):
        """For the paper itself. Each reading is one line in Where your legal name went."""
        k = s._key(m, use, record, person)
        if role not in USES[use][1]:
            raise PermissionError("this role does not read legal names")
        if not (s.given.get(k) or {}).get("on"):
            raise PermissionError("the person has not given it for this agreement or enrolment")
        return s.p.account.legal_name_for(person, use, m, now)
