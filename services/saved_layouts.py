"""Layouts somebody saved (locked as LL, owner 26 December 2026; section 8; blueprint 64.12.12): as many as they want, each with the day on which it goes when nobody uses it.
core/saved_layouts.py keeps the rules. Whoever made the layout, a business or a private person, is `m`; guests' names, food and who sits apart lie in the vault, apart from
the layout, and go at the end of the tier's period even with No Deletion. Bookings, tickets and money records are never touched. No Deletion counts only from the payment
provider's own answer, and nothing here takes money."""
import base64
import json
import secrets
import time
import zlib

from core import layouts as LY
from core import saved_layouts as SV
from core.books import round_div
from core.regions import country
from core.secrethash import lookup_digest
from services.improvements import Table
from services.layouts import MAY, Refused

DAY, SHARE_DAYS = 86400, 30


def small(book):
    """A layout is stored small (F9), so that as many as anybody wants stay cheap; it opens exactly as it was."""
    return base64.b64encode(zlib.compress(json.dumps(book, separators=(",", ":"), ensure_ascii=False).encode(), 9)).decode()


def large(text): return json.loads(zlib.decompress(base64.b64decode(text)))


class SavedLayouts:
    def __init__(s, platform):
        db = platform.c.store.db
        s.p, s.t, s.org, s.n = platform, Table(db, "sv_items"), Table(db, "sv_orgs"), Table(db, "sv_counts"); s.links = Table(db, "sv_links")
        s.tier = lambda m: "free"                                  # LynkBooking's tier of a business; a private host has the Free column
        s.needed = lambda m, i: []                                 # LynkBooking's own answer: sale, present, organiser (catalog/layouts.v1.json saving.needed)

    def _may(s, m, by, only=MAY):
        if by != m and s.p.shared.role(m, by) not in only: raise Refused("not_allowed")

    def _org(s, m, now):
        """What this business has, with the day it went to a lower tier: the shorter period starts then."""
        o, tier = s.org.get(m) or {"tier": s.tier(m)}, s.tier(m); o = dict(o)
        if SV.TIERS.index(tier) < SV.TIERS.index(o["tier"]): o["lower"] = now
        if tier != o["tier"] or m not in s.org: o["tier"] = tier; s.org.put(m, o)
        return o

    def _item(s, m, i):
        r = s.t.get(f"{m}|{i}")
        if r is None: raise KeyError("there is no such layout")
        return r

    def _put(s, r): s.t.put(f"{r['m']}|{r['id']}", dict(r))

    def _state(s, r, org, now): return SV.state({**r, "needed": [*(r.get("needed") or []), *s.needed(r["m"], r["id"])]}, org, now)

    # ---- keeping, opening and finding
    def save(s, m, by, book, now=None, i=None, folder="", event_end=None):
        t = int(time.time() if now is None else now); s._may(m, by); bad = LY.problems(book)
        if bad: raise Refused(bad[0])
        book = json.loads(json.dumps(book)); guests = {"guests": book.pop("guests", []) or [], "at_table": book.pop("at_table", {}) or {}}
        if i is None: c = s.n.get(m) or {"n": 0}; i = f"L{c['n'] + 1}"; s.n.put(m, {"n": c["n"] + 1})
        was = s.t.get(f"{m}|{i}"); key = f"{m}|saved|{i}"; s.p.vault.delete_subject(key)
        vault = s.p.vault.put(key, "layout_guests", json.dumps(guests, ensure_ascii=False)) if guests["guests"] else None
        r = {**(dict(was) if was else {}), "m": m, "id": i, "name": book["name"], "kind": book["kind"], "book": small(book), "places": LY.capacity(book, t), "guests": vault, "last": t, "folder": folder or (was or {}).get("folder", ""), "event_end": event_end or (was or {}).get("event_end")}
        for k in ("told7", "told1", "gone"): r.pop(k, None)
        s._put(r); return i

    def use(s, m, by, i, now=None):
        """Opened, used for something, or Keep It: the period starts again."""
        t = int(time.time() if now is None else now); s._may(m, by); r = s._item(m, i)
        if r.get("gone"): raise Refused("deleted")
        r["last"] = max(r["last"], t); r.pop("told7", None); r.pop("told1", None); s._put(r)
        g = json.loads(s.p.vault.get(r["guests"])) if r["guests"] else {"guests": [], "at_table": {}}
        return {**large(r["book"]), **g}

    def used_offline(s, m, i, at):
        """A device has joined again: its last use counts, even when the layout was already in Deleted Layouts."""
        r = s._item(m, i)
        if r.get("gone") and at < r["gone"]: r.pop("gone")
        r["needed"] = [w for w in r.get("needed") or [] if w != "offline"]
        if at > r["last"]: r["last"] = int(at); r.pop("told7", None); r.pop("told1", None)
        s._put(r)

    def on_device(s, m, i):
        """A device without internet took it along: it is not deleted before that device has joined again."""
        r = s._item(m, i); r["needed"] = [*{*(r.get("needed") or []), "offline"}]; s._put(r)

    def booked(s, m, i, event_end):
        """A supplier or a hall was booked through it: kept free for a year after the event (F1)."""
        r = s._item(m, i); r["booked"] = max(r.get("booked") or 0, int(event_end)); s._put(r)

    def shown(s, m, by, now=None, folder=None, words=""):
        """My Layouts: each with its day, newest first; also those in Deleted Layouts."""
        t = int(time.time() if now is None else now); s._may(m, by); o = s._org(m, t); out = []
        for _, r in s.t.items():
            if r["m"] == m and (folder is None or r["folder"] == folder) and words.strip().lower() in r["name"].lower():
                st = s._state(r, o, t); st.pop("tell", None); out.append({"id": r["id"], "name": r["name"], "kind": r["kind"], "folder": r["folder"], "last": r["last"], "places": r["places"], **st})
        return sorted((x for x in out if x["state"] != "purged"), key=lambda x: -x["last"])

    def file(s, m, by, i, folder):
        s._may(m, by); r = s._item(m, i); r["folder"] = folder.strip()[:40]; s._put(r)

    def again(s, m, by, i, name, event_end, now=None):
        """The same event next year: everything but the guests."""
        r = s._item(m, i); return s.save(m, by, {**large(r["book"]), "name": name, "guests": [], "at_table": {}}, now, None, r["folder"], event_end)

    def branches(s, m, by, i, places, now=None):
        """One layout for every branch (F8), each then changed for its own hall; a hall's own layout has no guests and is confirmed anew."""
        r = s._item(m, i); return [s.save(m, by, {**large(r["book"]), "name": f"{r['name']}, {p}"[:60], "ok": False, "guests": [], "at_table": {}}, now, None, p[:40]) for p in places]

    # ---- the family looks and chooses (F5): a link without an account, and never a guest's name behind it
    def share(s, m, by, ids, now=None):
        t = int(time.time() if now is None else now); s._may(m, by)
        if not 1 <= len(ids) <= 2 or len(set(ids)) != len(ids): raise Refused("number")
        for i in ids: s.use(m, by, i, t)
        code = secrets.token_urlsafe(24); d = lookup_digest(code); s.links.put(d, {"id": d, "m": m, "ids": list(ids), "until": t + SHARE_DAYS * DAY, "votes": {}}); return code

    def _link(s, code, t):
        k = s.links.get(lookup_digest(code))
        if k is None or t >= k["until"]: raise KeyError("this link has ended")
        return k

    def look(s, code, now=None):
        """What the family sees, and whether "Made with LynkLayout" stands under it (E12, the Free tier only)."""
        t = int(time.time() if now is None else now); k = s._link(code, t); v = list(k["votes"].values())
        return {"layouts": [LY.public(large(s._item(k["m"], i)["book"])) for i in k["ids"]], "votes": [v.count(n) for n in range(len(k["ids"]))], "until": k["until"], "made_with": s.tier(k["m"]) == "free"}

    def vote(s, code, who, n, now=None):
        """One vote for each phone (a random word of its own), which can be changed; nobody is asked for a name."""
        k = s._link(code, int(time.time() if now is None else now))
        if len(k["ids"]) < 2 or n not in range(len(k["ids"])) or not 16 <= len(str(who)) <= 100: raise Refused("number")
        d = lookup_digest(who)
        if d not in k["votes"] and len(k["votes"]) >= 500: raise Refused("full")
        k["votes"][d] = n; s.links.put(k["id"], dict(k))

    def end(s, m, by, code):
        s._may(m, by); d = lookup_digest(code); k = s.links.get(d)
        if k is None or k["m"] != m: raise KeyError("this link has ended")
        s.links.pop(d)

    # ---- going and coming back
    def drop(s, m, by, i, now=None):
        """Deleted by a person: also a month in Deleted Layouts. What is still needed stays."""
        t = int(time.time() if now is None else now); s._may(m, by); r = s._item(m, i); st = s._state(r, s._org(m, t), t)
        if st["state"] == "needed" and st["why"] != "offline": raise Refused(st["why"])
        r["gone"] = t; s._put(r)

    def restore(s, m, by, i, now=None):
        t = int(time.time() if now is None else now); s._may(m, by); r = s._item(m, i)
        if s._state(r, s._org(m, t), t)["state"] != "deleted": raise Refused("none")
        for k in ("gone", "told7", "told1"): r.pop(k, None)
        r["last"] = t; s._put(r)

    # ---- No Deletion: one switch for every layout of the organisation, however many
    def forever(s, m, by, yearly=False, now=None):
        """The owner asks for it, with the price seen first. It begins only when the provider confirms the payment."""
        t = int(time.time() if now is None else now); s._may(m, by, ("owner",)); o = s._org(m, t); o["asked"] = {"cents": s.cents(m, SV.price(o["tier"], yearly)), "yearly": bool(yearly), "at": t}; s.org.put(m, o); return dict(o["asked"])

    def cents(s, m, n): return round_div(n * round(country(s.p.c.profile(m)["country"]).get("price_index", 1.0) * 10000), 10000)      # by the country's own price level, like every plan

    def paid(s, m, ok, now=None):
        """The payment provider's answer, written by the cloud alone; a repeated one changes nothing."""
        t = int(time.time() if now is None else now); o = s._org(m, t)
        if ok and o.get("asked"): o.pop("asked"); o.pop("ended", None); o["forever"] = True
        elif not ok and o.get("forever"): o.pop("forever"); o["ended"] = t
        elif not ok: o.pop("asked", None)
        s.org.put(m, o)

    def stop(s, m, by, now=None):
        s._may(m, by, ("owner",)); s.paid(m, False, now)

    def tick(s, now):
        """Once a day: tells in time, deletes what nobody needs, and forgets guests whose time is over. Told late, a layout still has its whole week."""
        t, done, orgs = int(now), {"told": 0, "deleted": 0, "purged": 0, "guests": 0}, {}
        for _, r in s.t.items():
            o = orgs.get(r["m"]) or orgs.setdefault(r["m"], s._org(r["m"], t)); st = s._state(r, o, t)
            if r["guests"] and st.get("guests") and t >= st["guests"]: s.p.vault.delete_subject(f"{r['m']}|saved|{r['id']}"); r["guests"] = None; s._put(r); done["guests"] += 1
            if st["state"] == "purged": s.p.vault.delete_subject(f"{r['m']}|saved|{r['id']}"); s.t.pop(f"{r['m']}|{r['id']}"); done["purged"] += 1
            elif st["state"] == "delete": r["gone"] = t; s._put(r); done["deleted"] += 1
            elif st.get("tell"):
                r[f"told{st['tell']}"] = t; s._put(r); done["told"] += 1
                s.p.notifier.notify("layout_deletes_soon", r["m"], f"layout:{r['m']}:{r['id']}:{st['date']}:{st['tell']}", t, record=r["id"], facts={"days": st["tell"]})
        for d, k in s.links.items():
            if t >= k["until"]: s.links.pop(d)
        return done
