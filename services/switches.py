"""SWITCHES in the cloud (owner, 29 December 2026; platform.switches): the service switches of core/switches.py, kept in the database, so that every
server and every restart meets the same position. Everything that may be stopped asks here: the front door of every API (services/developers.py),
the pages (public()) and the automations. A person of LynkOmni moves a switch, never a program; what stays on is never stopped."""
import json, time
from pathlib import Path

from core import switches as SW
from services.control import COMPANY
from services.improvements import Table

HOME = json.loads((Path(__file__).resolve().parents[1] / "catalog" / "switch-services.v1.json").read_text(encoding="utf-8"))["home"]
STAYS = {"cards:cards.freeze_request": "card_freeze"}            # permissions behind something no switch stops
minute = lambda now: int((time.time() if now is None else now) // 60)


class ServiceSwitches:
    def __init__(s, p):
        s.p, s.kept, s.staff = p, Table(p.c.store.db, "switches"), Table(p.c.store.db, "switch_staff")
        s.X = SW.Switches({}, sorted(set(HOME.values())), s._running); s._read()

    def _running(s, thing):
        """How many votes are open now, asked of LynkVote itself."""
        v = getattr(s.p, "vote", None)
        return sum(1 for _, x in v.votes.items() if x["state"] == "open") if thing == "open_votes" and v else 0
    def _read(s):
        k = s.kept.get("now") or {}
        s.X.staff = {w: r["role"] for w, r in s.staff.items()}; s.X.now, s.X.asked = dict(k.get("now", {})), dict(k.get("asked", {})); s.X.log = []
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
    def switch(s, x, now=None): return s._do("switch", now, x, minute(now))
    def answer(s, what, who, yes, now=None): return s._do("answer", now, what, who, yes, minute(now))
    def confirm(s, what, who, now=None): return s._do("confirm", now, what, who, minute(now))
    def open(s, what, who, to, checks_passed, country="", now=None): return s._do("open", now, what, who, to, minute(now), checks_passed, country)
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
