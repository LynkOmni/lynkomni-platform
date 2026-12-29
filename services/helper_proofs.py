"""Software helpers' proofs in the cloud (LynkCheck, build section 11), on core/helper_proof.py. The owner or a manager makes one and stops it in one
tap; the helper's own key never reaches LynkOmni, only its public half. Every use that is checked here stands in the owner's record: what, when,
by whom it was asked and the answer. Checking is free and says nothing of the helper's owner beyond what the proof itself shows."""
import secrets
import time

from core import helper_proof as H
from core import checks as CK
from core.secrethash import lookup_digest
from services.improvements import Table

D = 86400


def _now(n): return int(time.time() if n is None else n)


class HelperProofs:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db
        s.rows, s.uses, s.seen = Table(db, "hp_rows"), Table(db, "hp_uses"), Table(db, "hp_seen")

    def _set(s, role):
        if role not in ("owner", "manager"): raise PermissionError("the owner or a manager decides this")
    def _mine(s, m, i):
        r = s.rows.get(i)
        if not r or r["merchant"] != m: raise ValueError("unknown")
        return r
    def _on(s, r, t): return r["stopped"] is None and r["until"] > t

    def make(s, m, role, name, does, days, a_day, pub, most=None, now=None):
        """The signed proof, given to the helper once; the business keeps the name it gave the helper, the proof never carries it."""
        s._set(role); t = _now(now); name = " ".join(str(name or "").split())
        if not 0 < len(name) <= 60: raise ValueError("name")
        if isinstance(days, bool) or not isinstance(days, int) or not 1 <= days <= H.HP["most_days"]: raise ValueError("until")
        by = s.p.business.db.execute("select username from biz where lynkoid=?", (m,)).fetchone()
        if not by or not by[0]: raise ValueError("choose the business's handle first")
        n = s.p.billing.entitlement(m, "lynkcheck")["helper_proofs"]; other = sum(h["merchant"] == m and h["on"] and h["until"] > t for h in s.p.check_watch.helpers.values())
        if n is not None and other + sum(r["merchant"] == m and s._on(r, t) for _, r in s.rows.items()) >= n: raise PermissionError("plan_limit")
        if any(r["pub"] == pub and s._on(r, t) for _, r in s.rows.items()): raise ValueError("this helper has a proof already")
        i = secrets.token_hex(6); p = {"v": 1, "id": i, "for": by[0], "does": list(does), "most": most, "a_day": a_day, "since": t, "until": t + days * D, "pub": pub}
        text = H.proof(s.p.check_codes._key(t), p)
        s.rows.put(i, {"merchant": m, "name": name, "does": p["does"], "most": most, "a_day": a_day, "since": t, "until": p["until"], "pub": pub, "stopped": None}); return {"id": i, "proof": text}

    def stop(s, m, role, i, now=None):
        s._set(role); r = s._mine(m, i)
        if r["stopped"] is None: s.rows.put(i, {**r, "stopped": _now(now)})
        return True
    def stop_all(s, m, role, now=None):
        """One tap for every helper, for example after a break-in."""
        s._set(role); n = 0
        for i, r in s.rows.items():
            if r["merchant"] == m and s._on(r, _now(now)): s.stop(m, role, i, now); n += 1
        return n

    def news(s, i, now=None):
        """What anybody holding a proof may ask: whether it was stopped, and how often it was used today. An unknown id says stopped."""
        r = s.rows.get(i); return {"stopped": True, "today": 0} if r is None else {"stopped": r["stopped"] is not None, "today": (s.uses.get(f"{i}|{_now(now) // D}") or {"n": 0})["n"]}

    def check(s, text, asked, now=None):
        """The check with LynkOmni. A number is good once: the same shown proof again proves nothing."""
        t = _now(now); p, u = H.read(text, s.p.check_codes.public_keys(t)); i = p["id"] if p else None
        w = H.word(p, u, asked, t, s.news(i, t) if p else None); r = s.rows.get(i) if p else None
        if r and w not in ("unknown", "not_the_holder", "too_old"):
            k = f"{i}|{lookup_digest(asked['nonce'])}"
            if k in s.seen: w = "not_the_holder"
            else:
                s.seen.put(k, {"at": t}); day = f"{i}|{t // D}"; had = s.uses.get(day) or {"n": 0, "rows": []}
                s.uses.put(day, {"n": had["n"] + (w == "acts_for"), "rows": (had["rows"] + [{"at": t, "act": asked["act"], "to": str(asked["to"])[:H.HP["to_most"]], "minor": asked.get("minor"), "currency": asked.get("currency"), "word": w}])[-500:]})
                if w != "acts_for": s.p.cloud.write(r["merchant"], "CheckHelperRefused", {"helper": i, "why": w}, now=t)
        return {**CK.outcome("helper.proof", w), "native": w, "for": p["for"] if p else None, "does": p["does"] if p else [], "most": p.get("most") if p else None, "until": p["until"] if p else None}

    def list(s, m, now=None):
        t = _now(now); return [{"id": i, "name": r["name"], "does": r["does"], "most": r["most"], "a_day": r["a_day"], "until": r["until"], "state": "stopped" if r["stopped"] is not None else "ended" if r["until"] <= t else "on", "today": s.news(i, t)["today"]} for i, r in s.rows.items() if r["merchant"] == m]
    def record(s, m, role, i):
        s._set(role); s._mine(m, i); return [x for k, d in s.uses.items() if k.startswith(i + "|") for x in d["rows"]]
    def tick(s, now=None):
        """Old records leave after their time; numbers once used are needed only while a shown proof is fresh."""
        t = _now(now)
        for k, _ in s.uses.items():
            if int(k.split("|")[1]) < t // D - H.HP["record_days"]: s.uses.pop(k)
        for k, x in s.seen.items():
            if x["at"] < t - 2 * H.HP["fresh_seconds"]: s.seen.pop(k)
