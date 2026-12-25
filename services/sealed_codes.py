"""Check codes a business seals its own documents with (LynkCheck, master blueprint section 117; the API's part of build table 117.16
row 11), on LynkFiles' own codes (services/files.py): one kind of code, checked in one place.

Rules kept here: the document itself never comes to LynkOmni, only its sha256 fingerprint; the code is given once and kept only as a
digest; a check says who sealed it by the business's @handle, never a name, a customer or what the document is; a withdrawn code says
so for ever and never counts again. The month's codes come from the plan (billing FEATURES lynkcheck codes_per_month)."""
import hashlib, re, time

from core.api_fields import SEAL_SAYS

SAYS = {**SEAL_SAYS, "handle": "choose the business's handle first: a code says who sealed the document", "plan_codes": "the plan holds no more check codes this month",
        "not_a_code": "a check code looks like ABCD-EFGH-JKLM"}
FIELDS = ("id", "sha256", "issuer", "state", "made_at")


class SealedCodes:
    def __init__(s, p):
        s.p, s.db = p, p.c.store.db
        s.db.execute("create table if not exists check_code(id text primary key, owner text, sha256 text, issuer text, state text, made_at integer, digest text unique)")

    def seal(s, owner, sha256, now=None):
        """A new code for one document; the code itself is given only here."""
        t = int(time.time() if now is None else now)
        if not re.fullmatch(r"[0-9a-f]{64}", sha256): raise ValueError("sha256")
        handle = s.db.execute("select username from biz where lynkoid=?", (owner,)).fetchone()
        if not handle or not handle[0]: raise ValueError("handle")
        most, month = s.p.billing.entitlement(owner, "lynkcheck")["codes_per_month"], time.strftime("%Y-%m", time.gmtime(t))
        if most is not None and s.db.execute("select count(*) from check_code where owner=? and strftime('%Y-%m', made_at, 'unixepoch')=?", (owner, month)).fetchone()[0] >= most: raise ValueError("plan_codes")
        code, digest = s.p.files.issue_seal(sha256, "@" + handle[0]); id_ = digest[:24]          # the code cannot be worked out from it
        s.db.execute("insert into check_code values(?,?,?,?,?,?,?)", (id_, owner, sha256, "@" + handle[0], "valid", t, digest)); s.db.commit()
        return {**s.get(owner, id_), "code": code}

    def withdraw(s, owner, id_):
        """The document no longer counts: everyone who checks its code is told. It never comes back."""
        if not s.get(owner, id_): raise KeyError("there is no such record")
        s.p.files.withdraw_seal(s.db.execute("select digest from check_code where id=?", (id_,)).fetchone()[0]); s.db.execute("update check_code set state='withdrawn' where id=?", (id_,)); s.db.commit()
        return {**s.get(owner, id_), "code": None}

    def of(s, owner): return [dict(zip(FIELDS, r)) for r in s.db.execute("select id, sha256, issuer, state, made_at from check_code where owner=? order by made_at, rowid", (owner,)).fetchall()]
    def get(s, owner, id_): return next((x for x in s.of(owner) if x["id"] == id_), None)

    def check(s, code):
        """Anyone's code: what it seals, who sealed it and whether it still counts; None when nobody was ever given it."""
        if not s.p.files.check_code_shape(code): raise ValueError("not_a_code")
        row = s.db.execute("select id, sha256, issuer, state, made_at from check_code where digest=?", (hashlib.sha256(code.upper().encode()).hexdigest(),)).fetchone()
        return dict(zip(FIELDS, row)) if row else None
