"""LynkLayout's keeping place (locked as SEAT, owner 25 December 2026; section 8; blueprint 64.12.12), on core/layouts.py: which layout is used where, for every service of LynkOmni.

- A provider's layout comes first and nobody here changes it; then the business's own; one that is locked needs its owner, or somebody they allow, and a reason.
- Only a confirmed layout is used. What is built with its seats (a bus, a boat) is locked as soon as it is used.
- A layout that would take away a sold place is refused, and the places are named, so that their people get another place or their money back first. A provider's change cannot be
  refused: then the places that are gone are given to the service that sold them, which tells its people (on_gone).
- The guests of a private party are kept apart in the vault and never in the layout, an event or the public copy. Every version stays and can be opened again.
- It belongs to the business that made it: no other business ever reads it."""
import json
import time

from core import layouts as LY
from services.improvements import Table

MAY = tuple(LY.LAYOUTS["in_use"]["may_change"])
KEEP = 200                                                          # versions of one layout


class Refused(ValueError):
    def __init__(s, why, places=()): super().__init__(why); s.why, s.places = why, list(places)


class Layouts:
    def __init__(s, platform):
        s.p, s.t, s.v = platform, Table(platform.c.store.db, "ly_uses"), Table(platform.c.store.db, "ly_versions")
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

    def use(s, m, service, ref, book, by, sold=(), why="", now=None):
        """The business's own layout, from now on. `sold`: the names of the places somebody has. Gives back the number of this version."""
        t = time.time() if now is None else now; was = s.t.get(s._key(m, service, ref))
        if was and was["provider"]: raise Refused("fixed")
        s._may(m, by, was); s._checked(book)
        if was and was["set_by"] and not why.strip(): raise Refused("reason")
        lost = LY.gone(book, sold, t)
        if lost: raise Refused("sold", lost)
        built = book["kind"] in LY.LAYOUTS["in_use"]["built"]
        return s._put(m, service, ref, book, by, why.strip()[:200], t, set_by=(was["set_by"] if was else None) or (by if built else None), was=was)

    def arrive(s, m, service, ref, provider, book, sold=(), now=None):
        """A provider sent its layout: kept as it is. The service that sold the places hears which of them are gone, once for each change."""
        t = time.time() if now is None else now; bad = LY.problems(book)
        if bad: raise Refused(bad[0])
        was, book = s.t.get(s._key(m, service, ref)), {**book, "ok": True}
        if was and was["provider"] and LY.public(was["book"]) == LY.public(book): return []
        s._put(m, service, ref, book, provider, "", t, provider=provider, was=was); lost = LY.gone(book, sold, t)
        if lost and service in s.on_gone: s.on_gone[service](m, ref, lost, t)
        return lost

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
