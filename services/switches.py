"""SWITCHES in the cloud (owner, 29 December 2026; platform.switches): the service switches of core/switches.py, kept in the database, so that every
server and every restart meets the same position. Everything that may be stopped asks here: the front door of every API (services/developers.py),
the pages (public()) and the automations. A person of LynkOmni moves a switch, never a program; what stays on is never stopped."""
import calendar, json, time, uuid
from pathlib import Path

from core import switches as SW
from services.control import COMPANY
from services.improvements import Table

HOME = json.loads((Path(__file__).resolve().parents[1] / "catalog" / "switch-services.v1.json").read_text(encoding="utf-8"))["home"]
STAYS = {"cards:cards.freeze_request": "card_freeze"}            # permissions behind something no switch stops
_at = lambda ts: ts if isinstance(ts, (int, float)) else calendar.timegm(time.strptime(ts[:19], "%Y-%m-%dT%H:%M:%S"))
minute = lambda now: int((time.time() if now is None else now) // 60)


NOT_PROVED = {"ok": False, "why": ["step_up"]}


class ServiceSwitches:
    def __init__(s, p):
        s.p, s.kept, s.staff = p, Table(p.c.store.db, "switches"), Table(p.c.store.db, "switch_staff")
        s.asks = Table(p.c.store.db, "switch_tell")
        s.X = SW.Switches({}, sorted(set(HOME.values())), s._running); s._read()
        p.flow.hold = lambda family, business, now: family in HOME and s.door(family, s.land(business), True, now=now) is not None
        p.notifier.hold = s._message_waits

    def _running(s, thing, now=None):
        """How many of a thing run now, asked of the service or the log that knows."""
        since = (time.time() if now is None else now) - 86400
        if thing == "open_votes":
            v = getattr(s.p, "vote", None); return sum(1 for _, x in v.votes.items() if x["state"] == "open") if v else 0
        if thing == "deliveries_on_the_way":
            d = getattr(s.p, "deliveries", None); return d.db.execute("select count(*) from dl where state in ('accepted','picked_up')").fetchone()[0] if d else 0
        if thing == "payments_waiting":                                      # asked for in the last day and not yet answered by the partner
            new = lambda t: [e for e in s.p.c.store.all_of(t) if _at(e["ts"]) >= since]
            asked = {e["payload"].get("payment_id") for e in new("PaymentRecorded") if e["payload"].get("status") == "pending_confirmation"}
            return len(asked - {e["payload"].get("payment_id") for e in new("PaymentStatusChanged")} - {None})
        return 0
    def running(s, now=None):
        """What a person sees before they switch anything: work under way now. Only an open vote stops a switch; the rest ends first."""
        return {k: s._running(k, now) for k in SW.RULES["shows_running"]}
    def land(s, business):
        """The business's own country, from its registration or from when it was set up; empty when neither says."""
        made = s.p.c.store.of(business, "BusinessCreated"); return s.p.c.profile(business).get("country") or (made[-1]["payload"].get("country") if made else None) or ""
    def _message_waits(s, kind, business, country, now):
        W = SW.RULES["waits"]; family = W["message_areas"].get(kind["area"])
        return family is not None and kind["priority"] in W["message_priorities"] and s.door(family, (s.land(business) if business else None) or country, True, now=now) is not None
    def _read(s):
        k = s.kept.get("now") or {}
        s.X.staff = {w: r["role"] for w, r in s.staff.items()}; s.X.now, s.X.asked = dict(k.get("now", {})), dict(k.get("asked", {})); s.X.log = []
    def _proved(s, who, token, now):
        """A switch is a crucial action: the person proves it is them again, for this act (catalog/ways-in.v1.json step_up)."""
        return s.p.account.ways.step_up_valid(token, SW.RULES["step_up"], now=now, person=who)
    def _do(s, act, now, *a):
        """One act on the positions as they are in the database now: kept, written in the log and told, or nothing at all."""
        s._read(); r = getattr(s.X, act)(*a)
        if r["ok"]:
            s.kept.put("now", {"now": s.X.now, "asked": s.X.asked})
            for x in s.X.log: s.p.c.store.append(COMPANY, "server", f"switch.{x['act']}", {k: x[k] for k in ("what", "to", "countries", "by", "at")})
        return r

    # ---- people
    def set_staff(s, who, role, by):
        """Who may move switches: only the owner says so, and never about themselves once there is an owner."""
        if role not in SW.RULES["roles"]: raise ValueError("this role moves no switches")
        owners = [w for w, r in s.staff.items() if r["role"] == "owner"]
        if owners and (by not in owners or by == who): raise PermissionError("only the owner sets this, and never their own role")
        if not owners and role != "owner": raise PermissionError("the owner comes first")
        s.staff.put(who, {"role": role}); return role
    def switch(s, x, token="", now=None): return s._do("switch", now, x, minute(now)) if s._proved(x.get("by"), token, now) else NOT_PROVED
    def answer(s, what, who, yes, token="", now=None): return s._do("answer", now, what, who, yes, minute(now)) if s._proved(who, token, now) else NOT_PROVED
    def confirm(s, what, who, token="", now=None): return s._do("confirm", now, what, who, minute(now)) if s._proved(who, token, now) else NOT_PROVED
    def open(s, what, who, to, checks_passed, token="", country="", now=None):
        if not s._proved(who, token, now): return NOT_PROVED
        r = s._do("open", now, what, who, to, minute(now), checks_passed, country)
        if r["ok"] and to != "staff": s.after_open(now)
        return r
    def after_open(s, now=None):
        """What waited goes out in its order, and everybody who asked is told once that their service is ready."""
        t = time.time() if now is None else now
        s.p.notifier.release(t); s.p.flow.release(t); told = []
        for k, a in s.asks.items():
            if s.X.position("website" if a["what"] == "website" else a["what"], a["country"]) != "on" or (a["what"] == "everything" and "everything" in s.X.now): continue
            s.asks.pop(k); s.p.notifier.notify("service_back", a["person"], k, t, facts={"service": a["what"]}, lang=a["lang"], country=a["country"]); told.append(a["person"])
        return told

    # ---- Tell me when it is ready
    def tell(s, what, person, country, lang="en", now=None):
        """A signed-in person asks for it themselves; asking twice is one asking. Nothing to tell when it is open already."""
        s._read()
        if s.X.page(what if what in s.X.services else "website", country, minute(now)) is None: return {"asked": False}
        if not any(a["person"] == person and a["what"] == what and a["country"] == country for _, a in s.asks.items()): s.asks.put(uuid.uuid4().hex, {"what": what, "person": person, "country": country, "lang": lang})
        return {"asked": True}
    def untell(s, what, person):
        for k, a in s.asks.items():
            if a["person"] == person and a["what"] == what: s.asks.pop(k)
    def tell_owner(s, now=None):
        """Emergencies nobody confirmed in time: the owner is told once for each."""
        s._read(); out = []
        for w in s.X.owner_to_tell(minute(now)):
            row = s.X.now[w]
            if row.get("told"): continue
            row["told"] = True; out.append(w)
            s.p.c.store.append(COMPANY, "server", "AlertSent", {"kind": "switch_not_confirmed", "ref": w, "detail": {"by": row["by"], "to": row["to"]}, "by_automation": "switch-not-confirmed"})
        if out: s.kept.put("now", {"now": s.X.now, "asked": s.X.asked})
        return out

    # ---- everything that asks
    def door(s, family, country, change, thing="", now=None, staff=False):
        """May a request go on? None when it may; otherwise the seconds after which to try again. A business whose country is not known is
        stopped only by a switch for the whole world."""
        s._read(); home = HOME.get(family)
        what = home or "everything"
        if s.X.may(what, country or "", "change" if change else "see", thing, staff): return None
        return s.X.page(what, country or "", minute(now))["try_again_s"]
    def public(s, country="", now=None):
        """What the pages show, for one country: never who asked or agreed."""
        s._read(); t = minute(now)
        out = {w: s.X.page(w, country, t) for w in ("everything", "website", *s.X.services) if w in s.X.now}
        return {w: p for w, p in out.items() if p and p["what"] == w}
