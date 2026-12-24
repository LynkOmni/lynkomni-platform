"""The position store of the shared location core (LOCATION UPDATE, master blueprint section 91; rules in catalog/location.v1.json,
read through core/location.py). The one place in LynkOmni where a position is kept; LynkMotion, LynkTrace, LynkGuard and LynkSentry
read it only through here.

- What comes in: a position is kept only for an owned unit, a worker at a moment they had agreed and were on shift, or a person's own
  share at a moment it was on. The moment is the position's own time, so late offline positions follow the same rule.
- How it is kept: encrypted (AES-256-GCM), each unit and day under its own key, which is itself locked by the store's master key. The
  key is thrown away with the day, so nothing readable is left. The table shows which unit and which day, never where or when.
- How long: the plan's days, never longer than the country allows, then deleted by itself (tick). A person's share leaves nothing
  behind once it ends, and a worker who withdraws has everything deleted at once. Only a legal hold keeps a business's records longer.
- Who sees: only the viewers of the register; a driver only for the times the unit was theirs. Every look is written down, refusals
  included. No method here gives a customer or LynkOmni support a position.
- No event carries a position: the log says only that a unit was added, removed or erased."""
import json
import os
import secrets
import sqlite3
import time


from contract.tools.validate_contract import uuid7
from core import location as L
from core import tracker_in
from core.regions import country


def AESGCM(key):
    """The cipher, brought in only when a position store is made: jobs that never keep a position (the provider check among them)
    run without the encryption library."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM as cipher
    return cipher(key)

DAY = 86_400
AREA = {"vessel": "lynkmotion_sea", "aircraft": "lynkmotion_air", "drone": "lynkmotion_air"}       # everything else is on land
LIMIT = {"vessel": ("vessels", "extra_vessel_cents"), "aircraft": ("aircraft", "extra_aircraft_cents"), "drone": ("drones", None)}
FIELDS = ("device", "seq", "t", "lat", "lon", "acc_m", "speed_mms", "suspect", "engine_on", "via")
SHARE_KEEP_DAYS = 30                     # the longest a share can last (identity/arrive_safe.py)


class PlanLimit(PermissionError):
    pass


def master_key():
    """The store's master key. PLACEHOLDER: from the environment, or new for this run; the real one is held by a key service
    (ledger later item position_store_keys)."""
    k = os.environ.get("LYNK_POSITION_KEY")
    return bytes.fromhex(k) if k else secrets.token_bytes(32)


class PositionStore:
    def __init__(s, p, key=None, now=time.time):
        s.p, s.db, s.now, s._key, s._cipher = p, p.c.store.db, now, key, None      # the cipher is made at the first position, never at start-up
        s.db.executescript("""
        create table if not exists loc_units(unit text primary key, merchant text, subject text, kind text, added real, removed real);
        create table if not exists loc_devices(device text primary key, unit text);
        create table if not exists loc_spans(unit text, what text, who text, start integer, ends integer);
        create table if not exists loc_keys(unit text, day integer, locked blob, primary key(unit, day));
        create table if not exists loc_rows(unit text, day integer, box blob);
        create table if not exists loc_seen(device text, seq integer, unit text, day integer, primary key(device, seq));
        create table if not exists loc_looks(merchant text, unit text, viewer text, role text, at real, from_t integer, to_t integer, outcome text);
        create index if not exists loc_rows_by on loc_rows(unit, day);
        create index if not exists loc_seen_by on loc_seen(unit, day);
        create index if not exists loc_spans_by on loc_spans(unit, what);""")


    def _master(s):
        if s._cipher is None:
            s._cipher = AESGCM(s._key or master_key())
        return s._cipher
    def _now(s, now):
        return int(s.now() if now is None else now)

    def _say(s, m, what, unit, **more):
        s.p.c.store.append(m, "server", f"location.{what}", dict(more, unit=unit))

    # ---- units, their trackers and the times that count
    def _unit(s, m, unit):
        r = s.db.execute("select subject, kind from loc_units where unit=? and merchant=? and removed is null", (unit, m)).fetchone()
        if not r:
            raise KeyError("no such unit in this business")
        return {"subject": r[0], "kind": r[1]}

    def allowance(s, m, kind):
        """What the plan gives for this kind: units included (None: no limit), used, and the price of one more in cents (None: not offered)."""
        name, extra = LIMIT.get(kind, ("units", "extra_unit_cents"))
        ent = s.p.billing.entitlement(m, AREA.get(kind, "lynkmotion_land"))
        same = [k for k in L.KINDS if LIMIT.get(k, ("units",))[0] == name]
        used = s.db.execute(f"select count(*) from loc_units where merchant=? and subject<>'person' and removed is null and kind in ({','.join('?' * len(same))})", (m, *same)).fetchone()[0]
        return {"included": ent[name], "used": used, "extra_cents": ent.get(extra) if extra else None}

    def add_unit(s, m, subject, kind, now=None):
        """A unit to follow. A person's own share is never counted; a unit over the plan is added only where the plan sells one more."""
        if L.REG["subjects"].get(subject, {}).get("store", "never") == "never":
            raise PermissionError("this is never tracked")
        if kind not in L.KINDS or (subject in ("worker", "person")) != (kind == "person"):
            raise ValueError("unknown kind of unit")
        extra = False
        if subject != "person":
            a = s.allowance(m, kind)
            extra = a["included"] is not None and a["used"] >= a["included"]
            if extra and a["extra_cents"] is None:
                raise PlanLimit(f"the plan includes {a['included']}")
        unit = uuid7()
        s.db.execute("insert into loc_units values(?,?,?,?,?,null)", (unit, m, subject, kind, s._now(now)))
        s.db.commit()
        s._say(m, "unit_added", unit, subject=subject, kind=kind, extra=extra)
        return {"unit": unit, "extra": extra}

    def add_device(s, m, unit, device):
        """The phone or tracker of a unit. One device reports for one unit; moving it takes it off the other one first."""
        s._unit(m, unit)
        r = s.db.execute("select unit from loc_devices where device=?", (device,)).fetchone()
        if r and r[0] != unit:
            raise PermissionError("this device already reports for another unit")
        s.db.execute("insert or replace into loc_devices values(?,?)", (device, unit))
        s.db.commit()

    def drop_device(s, m, unit, device):
        s._unit(m, unit)
        s.db.execute("delete from loc_devices where device=? and unit=?", (device, unit))
        s.db.commit()

    def _open(s, unit, what, who, now):
        if s.db.execute("select 1 from loc_spans where unit=? and what=? and who=? and ends is null", (unit, what, who)).fetchone():
            return
        s.db.execute("insert into loc_spans values(?,?,?,?,null)", (unit, what, who, now))
        s.db.commit()

    def _close(s, unit, what, who, now):
        s.db.execute("update loc_spans set ends=max(start, ?) where unit=? and what=? and who=? and ends is null", (now, unit, what, who))
        s.db.commit()

    def _during(s, unit, what, who, t):
        return s.db.execute("select 1 from loc_spans where unit=? and what=? and who=? and start<=? and (ends is null or ends>?)", (unit, what, who, t, t)).fetchone() is not None

    def _of(s, m, unit, subject):
        if s._unit(m, unit)["subject"] != subject:
            raise ValueError(f"only for a {subject}")

    def consent(s, m, unit, by, now=None):
        """The worker's own yes, given by the worker."""
        s._of(m, unit, "worker")
        if by != unit:
            raise PermissionError("only the worker gives their own consent")
        s._open(unit, "consent", unit, s._now(now))

    def withdraw(s, m, unit, by, now=None):
        """The worker's no: nothing more is kept and what was kept is deleted, unless a legal hold keeps it."""
        s._of(m, unit, "worker")
        if by != unit:
            raise PermissionError("only the worker withdraws their own consent")
        s._close(unit, "consent", unit, s._now(now))
        out = s._erase(m, unit)
        if out["erased"]:                                # a position still waiting on the phone finds no yes to stand on
            s.db.execute("delete from loc_spans where unit=? and what='consent'", (unit,))
            s.db.commit()
        return out

    def shift(s, m, unit, on, now=None):
        s._of(m, unit, "worker")
        (s._open if on else s._close)(unit, "shift", unit, s._now(now))

    def assign(s, m, unit, driver, on=True, now=None):
        """Whose unit it is now. A driver sees the unit only for the times it was theirs."""
        s._of(m, unit, "asset")
        (s._open if on else s._close)(unit, "driver", driver, s._now(now))

    def share(s, m, unit, by, grantee, ends_at, now=None):
        """A person's own share (identity/arrive_safe.py holds the consent and the end)."""
        s._of(m, unit, "person")
        n = s._now(now)
        if by != unit:
            raise PermissionError("only the person shares their own position")
        if not n < ends_at <= n + SHARE_KEEP_DAYS * DAY:
            raise ValueError("a share ends within 30 days")
        s.db.execute("insert into loc_spans values(?,?,?,?,?)", (unit, "share", grantee, n, int(ends_at)))
        s.db.commit()

    def stop_share(s, m, unit, by, grantee=None, now=None):
        s._of(m, unit, "person")
        if by != unit:
            raise PermissionError("only the person stops their own share")
        n = s._now(now)
        s.db.execute("update loc_spans set ends=? where unit=? and what='share' and ends>?" + (" and who=?" if grantee else ""), (n, unit, n, *([grantee] if grantee else [])))
        s.db.commit()
        if not s._sharing(unit, n):
            s._erase(m, unit)

    def _sharing(s, unit, t):
        return s.db.execute("select 1 from loc_spans where unit=? and what='share' and start<=? and ends>?", (unit, t, t)).fetchone() is not None

    def _may_store(s, unit, subject, t, now):
        """At the position's own time, and with the person's yes still standing now: a no also stops what is still on its way."""
        if subject == "worker" and not s._during(unit, "consent", unit, now):
            return "no_consent"
        if subject == "person" and not s._sharing(unit, now):
            return "share_off"
        return L.may_store(subject, owned=subject == "asset", consent=s._during(unit, "consent", unit, t), on_shift=s._during(unit, "shift", unit, t), share_on=s._sharing(unit, t))

    # ---- how long
    def keep_days(s, m, unit):
        u = s._unit(m, unit)
        if u["subject"] == "person":
            return SHARE_KEEP_DAYS
        plan = s.p.billing.entitlement(m, AREA.get(u["kind"], "lynkmotion_land"))["history_days"]
        if u["subject"] == "asset":                      # a protected thing keeps what LynkGuard's plan keeps, whichever is longer
            plan = max(plan, s.p.billing.entitlement(m, "lynkguard")["history_days"])
        law = (country(s.p.c.profile(m).get("country")).get("location") or {}).get("keep_days")      # unknown until the lawyer confirms it
        return L.keep_days(plan, law)

    # ---- coming in
    def _day_key(s, unit, day, make):
        tag = f"{unit}|{day}".encode()
        r = s.db.execute("select locked from loc_keys where unit=? and day=?", (unit, day)).fetchone()
        if r:
            return AESGCM(s._master().decrypt(r[0][:12], r[0][12:], tag)), tag
        if not make:
            return None, tag
        key, nonce = secrets.token_bytes(32), os.urandom(12)
        s.db.execute("insert into loc_keys values(?,?,?)", (unit, day, nonce + s._master().encrypt(nonce, key, tag)))
        return AESGCM(key), tag

    def receive(s, m, device, fixes, now=None):
        """Positions from a device, in any order, sent again or days late. Returns how many were kept, and how many were not and why."""
        n = s._now(now)
        r = s.db.execute("select unit from loc_devices where device=?", (device,)).fetchone()
        if not r:
            raise PermissionError("this device was never added")
        unit = r[0]
        subject, keep_s = s._unit(m, unit)["subject"], s.keep_days(m, unit) * DAY
        days, no = {}, {}
        for x in fixes:
            x = {k: v for k, v in dict(x, device=device).items() if k in FIELDS and v is not None}
            why = L.refuse(x, n, keep_s)
            if why is None:
                ok = s._may_store(unit, subject, x["t"], n)
                why = None if ok == "yes" else ok
            if why is None:
                try:
                    s.db.execute("insert into loc_seen values(?,?,?,?)", (device, x["seq"], unit, x["t"] // DAY))
                except sqlite3.IntegrityError:
                    why = "repeated"
            if why:
                no[why] = no.get(why, 0) + 1
            else:
                days.setdefault(x["t"] // DAY, []).append(x)
        for day, rows in days.items():
            key, tag = s._day_key(unit, day, True)
            nonce = os.urandom(12)
            s.db.execute("insert into loc_rows values(?,?,?)", (unit, day, nonce + key.encrypt(nonce, json.dumps(rows, separators=(",", ":")).encode(), tag)))
        s.db.commit()
        return {"kept": sum(map(len, days.values())), "refused": no}

    def receive_raw(s, m, device, source, text, how=None, now=None):
        """What a tracker, a phone, a vehicle's own data or a trip file sent (core/tracker_in.py), through the same door as every
        other position: the device must have been added, and consent and shift decide. Lines nobody could read are counted by why."""
        got = tracker_in.read(source, device, text, how)
        out = s.receive(m, device, got["fixes"], now)
        for b in got["bad"]:
            out["refused"][b["why"]] = out["refused"].get(b["why"], 0) + 1
        return out

    # ---- looking
    def _read(s, m, unit, t0, t1, now):
        t0 = max(t0, now - s.keep_days(m, unit) * DAY)       # past its time a position is gone, even before the cleaning runs
        out = []
        for day in range(t0 // DAY, t1 // DAY + 1) if t1 >= t0 else ():
            key, tag = s._day_key(unit, day, False)
            if key is None:
                continue
            for (box,) in s.db.execute("select box from loc_rows where unit=? and day=? order by rowid", (unit, day)).fetchall():
                out += [x for x in json.loads(key.decrypt(box[:12], box[12:], tag)) if t0 <= x["t"] <= t1]
        return out

    def _log(s, m, unit, viewer, role, now, t0, t1, outcome):
        s.db.execute("insert into loc_looks values(?,?,?,?,?,?,?,?)", (m, unit, viewer, role, now, t0, t1, outcome))
        s.db.commit()

    def look(s, m, viewer, role, unit, t0, t1, now=None):
        """The positions of one unit between two times, put in order and checked, for someone who may see them. Every try is written down."""
        n = s._now(now)
        try:
            u = s._unit(m, unit)
        except KeyError:
            s._log(m, unit, viewer, role, n, t0, t1, "refused")
            raise PermissionError("nothing to see") from None
        sharing = role == "share_grantee" and s._during(unit, "share", viewer, n)
        if L.may_see(role, u["subject"], share_on=sharing) != "position" or (role == "self" and viewer != unit):
            s._log(m, unit, viewer, role, n, t0, t1, "refused")
            raise PermissionError("nothing to see")
        rows = s._read(m, unit, t0, min(t1, n + L.REG["fix"]["future_s"]), n)
        if role == "assigned_driver":
            rows = [x for x in rows if s._during(unit, "driver", viewer, x["t"])]
        elif role == "share_grantee":
            rows = [x for x in rows if s._during(unit, "share", viewer, x["t"])]
        s._log(m, unit, viewer, role, n, t0, t1, "seen")
        return L.join(rows, u["kind"], n, s.keep_days(m, unit) * DAY)["kept"]

    def looks(s, m, by_role, unit=None):
        """Who looked, newest first: the owner and managers read it; a worker or person reads their own through mine."""
        if by_role not in ("owner", "manager"):
            raise PermissionError("the owner or a manager reads who looked")
        rows = s.db.execute("select unit, viewer, role, at, from_t, to_t, outcome from loc_looks where merchant=? and (? is null or unit=?) order by rowid desc", (m, unit, unit)).fetchall()
        return [dict(zip(("unit", "viewer", "role", "at", "from", "to", "outcome"), r)) for r in rows]

    def mine(s, m, unit):
        """What a tracked worker or person always sees: who looked at them, in which role and when."""
        return [{k: r[k] for k in ("viewer", "role", "at", "outcome")} for r in s.looks(m, "owner", unit)]

    # ---- going away
    def _held(s, m, unit):
        return bool(s.p.enterprise.held(m, unit))

    def _drop(s, unit, before_day=None):
        cond, args = ("unit=?", (unit,)) if before_day is None else ("unit=? and day<?", (unit, before_day))
        gone = s.db.execute(f"delete from loc_keys where {cond}", args).rowcount
        s.db.execute(f"delete from loc_rows where {cond}", args)
        s.db.execute(f"delete from loc_seen where {cond}", args)
        s.db.commit()
        return gone

    def _erase(s, m, unit):
        if s._held(m, unit):
            return {"erased": False, "why": "legal_hold"}
        gone = s._drop(unit)
        if gone:
            s._say(m, "erased", unit)
        return {"erased": True, "days": gone}

    def remove_unit(s, m, by_role, unit, now=None):
        if by_role not in ("owner", "manager"):
            raise PermissionError("the owner or a manager removes a unit")
        s._unit(m, unit)
        if s._held(m, unit):
            return {"erased": False, "why": "legal_hold"}
        out = s._erase(m, unit)
        s.db.execute("update loc_units set removed=? where unit=?", (s._now(now), unit))
        s.db.execute("delete from loc_devices where unit=?", (unit,))
        s.db.commit()
        s._say(m, "unit_removed", unit)
        return out

    def tick(s, now=None):
        """Cloud, every day: whole days past their time are deleted with their keys, and ended shares leave nothing behind."""
        n, days = s._now(now), 0
        for unit, m, subject in s.db.execute("select unit, merchant, subject from loc_units where removed is null").fetchall():
            if s._held(m, unit):
                continue
            if subject == "person" and not s._sharing(unit, n):
                days += s._drop(unit)
            else:
                days += s._drop(unit, (n - s.keep_days(m, unit) * DAY) // DAY)
        return days
