"""LynkLayout's keeping place (locked as SEAT, owner 25 December 2026; section 8; blueprint 64.12.12), on core/layouts.py: which layout is used where, for every service of LynkOmni.

- A provider's layout comes first and nobody here changes it; then the business's own; one that is locked needs its owner, or somebody they allow, and a reason.
- Only a confirmed layout is used. What is built with its seats (a bus, a boat) is locked as soon as it is used.
- A layout that would take away a sold place is refused, and the places are named, so that their people get another place or their money back first. A provider's change cannot be
  refused: then the places that are gone are given to the service that sold them, which tells its people (on_gone).
- The guests of a private party are kept apart in the vault and never in the layout, an event or the public copy. Every version stays and can be opened again.
- It belongs to the business that made it: no other business ever reads it."""
import json
import secrets
import time

from core import layouts as LY
from core.secrethash import lookup_digest
from services.improvements import Table

MAY = tuple(LY.LAYOUTS["in_use"]["may_change"])
KEEP = 200                                                          # versions of one layout


class Refused(ValueError):
    def __init__(s, why, places=()): super().__init__(why); s.why, s.places = why, list(places)


class Layouts:
    def __init__(s, platform):
        s.p, s.t, s.v, s.lost = platform, Table(platform.c.store.db, "ly_uses"), Table(platform.c.store.db, "ly_versions"), Table(platform.c.store.db, "ly_lost")
        s.groups = Table(platform.c.store.db, "ly_together")
        s.on_gone = {}                                              # service: fn(merchant, ref, names of the places that are gone, now)

    @staticmethod
    def _key(m, service, ref): return f"{m}|{service}|{ref}"

    def _may(s, m, by, r=None):
        """An owner or a manager. A locked layout: only who locked it, the owner, or somebody they allow."""
        role = s.p.shared.role(m, by)
        if r and r["set_by"]:
            if by != r["set_by"] and by not in r["may"] and role != "owner": raise Refused("locked")
        elif role not in MAY and by not in ((r or {}).get("may") or []): raise Refused("not_allowed")

    def _get(s, m, service, ref):
        r = s.t.get(s._key(m, service, ref))
        if r is None: raise Refused("none")
        return r

    def _put(s, m, service, ref, book, by, why, now, set_by=None, provider="", was=None):
        book = json.loads(json.dumps(book)); guests = {"guests": book.pop("guests", []) or [], "at_table": book.pop("at_table", {}) or {}}; key = s._key(m, service, ref)
        s.p.vault.delete_subject(key)                               # the list of before goes; only the newest is kept
        vault = s.p.vault.put(key, "layout_guests", json.dumps(guests, ensure_ascii=False)) if guests["guests"] else None
        n = (was["n"] if was else 0) + 1; r = {"n": n, "name": book["name"], "book": book, "guests": vault, "set_by": set_by, "provider": provider, "may": (was["may"] if was else []), "at": now}
        s.t.put(key, r); s.v.put(f"{key}|{n}", {"n": n, "book": book, "by": by, "why": why, "at": now}); s.v.pop(f"{key}|{n - KEEP}"); return n

    def _checked(s, book):
        bad = LY.problems(book)
        if bad: raise Refused(bad[0])
        if not book.get("ok"): raise Refused("not_confirmed")

    def use(s, m, service, ref, book, by, sold=(), why="", now=None, base=None, keep=None):
        """The business's own layout, from now on. `sold`: the names of the places somebody has. `base`: the number of the version this person began
        with; when somebody else saved one since, or this device had no internet, both changes become one, and what both changed is asked first
        (Refused "both" with each question; `keep` holds the answers). Gives back the number of this version."""
        t = time.time() if now is None else now; was = s.t.get(s._key(m, service, ref))
        if was and was["provider"]: raise Refused("fixed")
        s._may(m, by, was); s._checked(book)
        if was and base is not None and base != was["n"]:
            old = s.v.get(f"{s._key(m, service, ref)}|{base}")
            if old is None or not old["book"]: raise Refused("too_old")
            r = LY.merge(old["book"], book, was["book"], keep)
            if r["clashes"]: raise Refused("both", r["clashes"])
            book = r["book"]; s._checked(book)
        if was and was["set_by"] and not why.strip(): raise Refused("reason")
        book = LY.keep_names(was["book"] if was else None, book); lost = LY.gone(book, sold, t)
        if lost: raise Refused("sold", lost)
        built = book["kind"] in LY.LAYOUTS["in_use"]["built"]
        return s._put(m, service, ref, book, by, why.strip()[:200], t, set_by=(was["set_by"] if was else None) or (by if built else None), was=was)

    def arrive(s, m, service, ref, provider, book, sold=(), now=None, holders=None):
        """A provider sent its layout: kept as it is. The service that sold the places hears which of them are gone, once for each change, and
        each person who bought one (holders: place -> account) is told once and chooses another free place or the money back."""
        t = time.time() if now is None else now; bad = LY.problems(book)
        if bad: raise Refused(bad[0])
        was, book = s.t.get(s._key(m, service, ref)), {**book, "ok": True}; book = LY.keep_names(was["book"] if was else None, book)
        if was and was["provider"] and LY.public(was["book"]) == LY.public(book): return []
        chairs = s._chairs(was["book"], t) if was else set(); s._put(m, service, ref, book, provider, "", t, provider=provider, was=was); lost = LY.gone(book, sold, t)
        if lost and service in s.on_gone: s.on_gone[service](m, ref, lost, t)
        people = {}
        for name in lost:
            if (holders or {}).get(name): people.setdefault(holders[name], []).append(name)
        for person, names in people.items():
            i = f"{s._key(m, service, ref)}|{s.t.get(s._key(m, service, ref))['n']}|{person}"
            s.lost.put(i, {"id": i, "m": m, "service": service, "ref": ref, "person": person, "places": names, "chairs": sum(x in chairs for x in names), "state": "waits", "to": [], "at": t})
            s.p.notifier.notify("booking_place_gone", person, f"place:{i}", t, record=i, facts={"places": len(names)})
        return lost

    @staticmethod
    def _chairs(book, t): called = LY.names(book, t); return {called[x["id"]] for x in LY.places(book, t) if x["mark"] == "wheelchair"}

    def waiting(s, m, service, ref):
        """The people whose places are gone and who have not chosen yet, for the business's own page."""
        return [r for _, r in s.lost.items() if (r["m"], r["service"], r["ref"]) == (m, service, ref) and r["state"] == "waits"]

    def choose(s, person, i, places=None, sold=()):
        """The person's own answer, once: as many other places as they lost, all free, or (none named) their money back. The places are given by the
        service that sells them; the money is owed until the payment provider confirms it."""
        r = s.lost.get(i)
        if r is None or r["person"] != person: raise KeyError("there is no such change")
        if r["state"] != "waits": return r
        if places:
            use = s.t.get(s._key(r["m"], r["service"], r["ref"])); out = set(LY.gone(use["book"], places, r["at"]) if use else places)
            taken = [x for x in places if x in out or x in sold or any(x in o["to"] for _, o in s.lost.items() if (o["m"], o["service"], o["ref"]) == (r["m"], r["service"], r["ref"]))]
            if taken or len(set(places)) != len(r["places"]): raise Refused("taken" if taken else "how_many", taken)
            if use and sum(x in s._chairs(use["book"], r["at"]) for x in places) != r.get("chairs", 0): raise Refused("chair")          # a wheelchair place for who had one, and only then
            r.update(state="moved", to=list(places))
        else: r["state"] = "refund_due"
        s.lost.put(i, r); return r

    def withdraw(s, m, service, ref):
        """The provider sends none any more: then there is none, and none is made up."""
        r = s.t.get(s._key(m, service, ref))
        if r is None or not r["provider"]: return False
        s.t.pop(s._key(m, service, ref)); return True

    def lock(s, m, service, ref, by):
        r = s._get(m, service, ref)
        if r["provider"]: raise Refused("fixed")
        if r["set_by"]: raise Refused("locked")
        s._may(m, by); r["set_by"] = by; s.t.put(s._key(m, service, ref), r)

    def unlock(s, m, service, ref, by, why):
        """Open again: a real change is behind it, so the reason is kept."""
        r = s._get(m, service, ref)
        if r["provider"]: raise Refused("fixed")
        s._may(m, by, r)
        if not why.strip(): raise Refused("reason")
        r["set_by"] = None; s.t.put(s._key(m, service, ref), r); s.v.put(f"{s._key(m, service, ref)}|open{r['n']}", {"n": r["n"], "book": None, "by": by, "why": why.strip()[:200], "at": time.time()})

    def allow(s, m, service, ref, who, by):
        r = s._get(m, service, ref)
        if r["provider"]: raise Refused("fixed")
        s._may(m, by, r); r["may"] = sorted({*r["may"], who}); s.t.put(s._key(m, service, ref), r)

    def own(s, m, service, ref, by):
        """The whole layout for the people of the business, with the guests of a party."""
        r = s._get(m, service, ref)
        if s.p.shared.role(m, by) is None and by not in r["may"]: raise Refused("not_allowed")
        return {**r["book"], **(json.loads(s.p.vault.get(r["guests"])) if r["guests"] else {"guests": [], "at_table": {}})}

    def shown(s, m, service, ref):
        """What a customer's page, a kiosk or the business's own website shows, with who set it."""
        r = s.t.get(s._key(m, service, ref))
        return None if r is None else {"layout": LY.public(r["book"]), "set_by": r["provider"] or None, "version": r["n"], "places": LY.capacity(r["book"], time.time())}

    def shown_all(s, m):
        """Every layout of this business in use, as its own website may show it: never a guest, an answer or a note of its maker."""
        out = []
        for k, r in s.t.items():
            b, service, ref = k.split("|", 2)
            if b == m: out.append({"id": f"{service}.{ref}", "service": service, "name": r["name"], "set_by": r["provider"] or None, "version": r["n"], "places": LY.capacity(r["book"], time.time()), "layout": LY.public(r["book"])})
        return out

    def offers(s, m, service, ref, section, n, taken=(), now=None):
        """What a basic phone or a call offers (core/channels.py seats menu): only from the layout in use."""
        r = s.t.get(s._key(m, service, ref)); return LY.offers(r["book"], section, n, taken, time.time() if now is None else now) if r else []

    # ---- friends who choose their own places, each on their own phone (ts/src/plantogether.ts has the same rules)
    def together(s, m, service, ref, by, n, until, now=None):
        """One person asks up to n-1 others. The code travels in the link after the # and is kept only as a digest. Choosing holds nothing."""
        t = time.time() if now is None else now
        if s.t.get(s._key(m, service, ref)) is None or not (isinstance(n, int) and 2 <= n <= 20) or until <= t: raise Refused("together")
        code = secrets.token_urlsafe(24); i = lookup_digest(code)
        s.groups.put(i, {"id": i, "m": m, "service": service, "ref": ref, "who": [by], "n": n, "until": until, "picks": {}}); return code

    def _group(s, code, t):
        g = s.groups.get(lookup_digest(code))
        if g is None or t >= g["until"]: raise KeyError("this link has ended")
        return g

    def join(s, code, person, now=None):
        g = s._group(code, time.time() if now is None else now)
        if person not in g["who"]:
            if len(g["who"]) >= g["n"]: raise Refused("full")
            g["who"].append(person); s.groups.put(g["id"], g)
        return {"places": dict(g["picks"]), "people": len(g["who"]), "of": g["n"], "until": g["until"]}

    def pick(s, code, person, place, taken=(), now=None):
        """One place each: another one changes it, the same one gives it back; never a friend's place and never one that is gone."""
        t = time.time() if now is None else now; g = s._group(code, t); book = s.t.get(s._key(g["m"], g["service"], g["ref"]))["book"]
        if person not in g["who"]: raise KeyError("this link is not for you yet")
        called = LY.names(book, t); marks = {called[x["id"]]: x["mark"] for x in LY.places(book, t)}
        if g["picks"].get(person) == place: g["picks"].pop(person)
        elif place in g["picks"].values(): raise Refused("friend", [place])
        elif place in taken or marks.get(place, "closed") in ("closed", "companion", "women"): raise Refused("taken", [place])
        else: g["picks"][person] = place
        s.groups.put(g["id"], g); return dict(g["picks"])

    def versions(s, m, service, ref):
        key = s._key(m, service, ref) + "|"
        return [{"n": v["n"], "by": v["by"], "why": v["why"], "at": v["at"]} for k, v in s.v.items() if k.startswith(key) and v["book"]]

    def back(s, m, service, ref, n, by, sold=(), why="", now=None):
        """An earlier version again, by the same rules as a new one."""
        v = s.v.get(f"{s._key(m, service, ref)}|{n}")
        if v is None or not v["book"]: raise Refused("none")
        return s.use(m, service, ref, v["book"], by, sold, why, now)

    def forget(s, m, service, ref):
        """The guests of a party are deleted with it; the layout itself may be used again."""
        r = s._get(m, service, ref); s.p.vault.delete_subject(s._key(m, service, ref)); r["guests"] = None; s.t.put(s._key(m, service, ref), r)
