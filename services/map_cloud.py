"""LynkMap in the cloud (MAP, section 7B; rules: core/map_rules.py, catalog/map.v1.json): a person's and a team's places and lists on every
device, links that end, sharing where I am, road news, corrections, changed names, and offline areas that are due.

A private place (its name, its position and what to look for) is kept only in the vault. A shared position is only the last one, only in memory,
and is gone when the share ends or is stopped. A link's code is in the answer once and kept as a digest. No signal and no automation's record carries
a name, a position, a contact or anyone's words."""
import json
import re
import secrets
import time
import unicodedata
import uuid
from datetime import date

from core import map_rules as R
from core.regions import enabled
from core.secrethash import lookup_digest
from services.translation import ContentTranslator

DESK = "lynkmap"          # the map itself: names, road news and corrections belong to no business
HOST = "https://app.lynkomni.com/map"
CONTACT = re.compile(r"@|https?:|www\.|(?:\d[\s().-]?){7,}", re.I)


def _now(now): return int(time.time() if now is None else now)


class MapCloud:
    def __init__(s, platform):
        s.p, s.vault, s.db = platform, platform.vault, platform.c.store.db
        s.feeds = {}          # feed id -> a reader with changes(after) -> (rows, after); joined with the online account
        s.last = {}           # share_id -> (position, moment): never written down
        s.db.executescript("""
        create table if not exists map_place(place_id text primary key, owner text, kind text, ref text, public integer, version integer, made integer, seen_at integer);
        create table if not exists map_list(owner text, name text, place_id text, primary key(owner, name, place_id));
        create table if not exists map_link(digest text primary key, owner text, place_id text, ends integer, off integer);
        create table if not exists map_share(share_id text primary key, who text, viewers text, ends integer, off integer);
        create table if not exists map_report(road text, kind text, t integer, by_digest text, gone integer, checker integer);
        create table if not exists map_shop(place_id text primary key, owner text, offers text, hours text);
        create table if not exists map_card(place_id text primary key, owner text, card text);
        create table if not exists map_pass(road text, by_digest text, t integer, mms integer);
        create table if not exists map_fuel(at text, fuel text, minor integer, currency text, t integer, by_digest text, primary key(at, fuel, by_digest));
        create table if not exists map_trip(country text, by_digest text, day integer, planned_s integer, took_s integer);
        create table if not exists map_helps(who text primary key);
        create table if not exists map_route(owner text, route_id text, roads text, primary key(owner, route_id));
        create table if not exists map_list_link(digest text primary key, owner text, name text, ends integer, may_add integer, off integer);
        create table if not exists map_list_vote(digest text, item text, by_digest text, primary key(digest, item, by_digest));
        create table if not exists map_list_note(id text primary key, digest text, item text, by_digest text, by_name text, ref text, at integer, unique(digest, item, by_digest));
        create table if not exists map_list_guest(item text primary key, digest text, by_digest text, by_name text, ref text);
        create table if not exists map_fix(fix_id text primary key, target text, kind text, words_ref text, by_digest text, state text, sent integer, decided_by text);
        create table if not exists map_name(change_id text primary key, place text, kind text, lang text, text text, from_day text, source text, by_digest text, said integer, checks text, state text, live_at integer);
        create table if not exists map_known(place text primary key, kind text, seen_at integer);
        create table if not exists map_feed(feed text primary key, after text, read_at integer, failed_at integer);
        create table if not exists map_after(place text primary key, how text, next text, at integer);
        create table if not exists map_use(owner text, service text, record text, paper text, place text, primary key(owner, service, record));
        create table if not exists map_shape(area_id text primary key, owner text, kind text, ref text, minor integer, currency text, state text, version integer, made integer);
        create table if not exists map_told(n integer primary key autoincrement, change_id text unique);
        create table if not exists map_busy(busy_id text primary key, kind text, lat integer, lon integer, name text, weekdays text, date text, month_day integer, start integer, stop integer, by_digest text, sure integer);
        create table if not exists map_own(owner text primary key, colour text, sites text);
        create table if not exists map_promise(rule text primary key, owner text, late_min integer, kind text, minor integer, currency text, most integer, by_digest text, start integer, stop integer);
        create table if not exists map_offer(owner text, "order" text, rule text, kind text, late_s integer, minor integer, currency text, t integer, taken text, primary key(owner, "order", rule));
        create table if not exists map_area(owner text, area_id text, saved integer, primary key(owner, area_id));""")

    # ---- places and lists, on every device of their owner
    def _tier(s, owner):
        return s.p.billing.tier(owner, "lynkmap") or "free"

    def put(s, owner, kind, name, at, landmark="", public=False, place_id=None, version=None, now=None, more=None):
        """A new place, or a change to one. version: what the device last had; an older one is answered with what is kept, never overwritten."""
        name = (name or "").strip()
        if not name or len(name) > R.MAP["places"]["name_max"]: raise ValueError("name")
        if not R.place_ok(at): raise ValueError("place")
        if kind not in R.MAP["places"]["kinds"]: raise ValueError("kind")
        more = s._more(more or {})
        t, row = _now(now), s._row(owner, place_id) if place_id else None
        if place_id and not row: raise LookupError("no such place")
        if row and version is not None and version != row["version"]: return {**s.get(owner, place_id), "clash": True}
        if not row and s.db.execute("select count(*) from map_place where owner=?", (owner,)).fetchone()[0] >= R.MAP["plans"][s._tier(owner)]["places"]: raise ValueError("plan_places")
        ref = s.vault.put(owner, "map_place", json.dumps({**more, "name": name, "at": list(at), "landmark": landmark.strip()}))
        if row: s.db.execute("delete from pii_vault where ref=?", (row["ref"],))
        pid = place_id or str(uuid.uuid4())
        s.db.execute("insert or replace into map_place values(?,?,?,?,?,?,?,?)", (pid, owner, kind, ref, int(public), (row["version"] + 1) if row else 1, row["made"] if row else t, t)); s.db.commit()
        if more.get("biz") and public: s.on_the_map(owner, pid, more["biz"]["offers"], more.get("hours")); s.card(owner, pid, {k: v for k, v in more["biz"].items() if k != "offers"})
        return s.get(owner, pid)

    @staticmethod
    def _more(x):
        """What else the owner wrote about a place: other names, the gate, the floor, a note and the hours, for its own eyes; biz, what everyone sees of a business. Nothing else is taken."""
        X = R.MAP["places"]; out = {}
        if x.get("nicknames"):
            out["nicknames"] = [str(n).strip()[:X["name_max"]] for n in list(x["nicknames"])[:X["nicknames_max"]] if str(n).strip()]
        if x.get("gate") is not None:
            if not R.place_ok(x["gate"]): raise ValueError("place")
            out["gate"] = list(x["gate"])
        for k, most in (("floor", 40), ("note", X["note_max"])):
            if x.get(k): out[k] = str(x[k])[:most]
        if x.get("hours"):
            h = [{k: q.get(k) for k in ("day", "open", "close")} for q in list(x["hours"])[:50]]
            if any(type(v) is not int for q in h for v in q.values()) or not all(0 <= q["day"] <= 6 and 0 <= q["open"] < q["close"] <= 2880 for q in h): raise ValueError("hours")
            out["hours"] = h
        if x.get("biz"): out["biz"] = MapCloud._biz(x["biz"])
        return out

    @staticmethod
    def _words(offers):
        X, words = R.MAP["shops"], [str(w).strip() for w in offers]
        if not 1 <= len(words) <= X["offers_most"] or any(not w or len(w) > X["offer_max"] for w in words): raise ValueError("offers")
        return words

    @staticmethod
    def _card(x):
        """What a business writes on its card besides its offers and hours."""
        C, off = R.MAP["card"], x.get("off")
        if set(x) - {"phone", "books", "has", "off"} or any(k not in C["has"] for k in x.get("has") or []) or type(x.get("books", False)) is not bool: raise ValueError("kind")
        if x.get("phone") and not (str(x["phone"]).startswith("+") and str(x["phone"])[1:].replace(" ", "").isdigit() and 7 <= len(str(x["phone"]).replace(" ", "")) <= 16): raise ValueError("number")
        if off is not None:
            a, b = (date.fromisoformat(str(off.get(k))) for k in ("from", "to"))
            if b < a: raise ValueError("days")
            x = {**x, "off": {"from": a.isoformat(), "to": b.isoformat()}}
        return x

    @staticmethod
    def _biz(b): return {"offers": MapCloud._words(b.get("offers") or []), **MapCloud._card({k: v for k, v in b.items() if k != "offers"})}

    def _row(s, owner, place_id):
        r = s.db.execute("select place_id, owner, kind, ref, public, version, made, seen_at from map_place where place_id=? and owner=?", (place_id, owner)).fetchone()
        return dict(zip(("place_id", "owner", "kind", "ref", "public", "version", "made", "seen_at"), r)) if r else None

    def get(s, owner, place_id):
        r = s._row(owner, place_id)
        return {"place_id": place_id, "kind": r["kind"], "public": bool(r["public"]), "version": r["version"], **json.loads(s.vault.get(r["ref"]))} if r else None

    def places(s, owner):
        return [s.get(owner, r[0]) for r in s.db.execute("select place_id from map_place where owner=? order by made, place_id", (owner,)).fetchall()]

    def shown(s, owner):
        """What a customer sees of a business: only what it chose to show."""
        return [{k: p[k] for k in ("place_id", "kind", "name", "at", "landmark")} for p in s.places(owner) if p["public"]]

    def on_the_map(s, owner, place_id, offers, hours=None):
        """A business puts one of its shown places on the map for everyone, with its own words for what it offers and its hours
        [{day, open, close}] in minutes. None as offers takes it off again."""
        p = s.get(owner, place_id)
        if offers is None:
            s.db.execute("delete from map_shop where place_id=? and owner=?", (place_id, owner)); s.db.commit(); return False
        if not p or not p["public"]: raise ValueError("not_shown")
        words = s._words(offers)
        for h in hours or []:
            if any(type(h.get(k)) is not int for k in ("day", "open", "close")) or not (0 <= h["day"] <= 6 and 0 <= h["open"] < h["close"] <= 2880): raise ValueError("hours")
        s.db.execute("insert or replace into map_shop values(?,?,?,?)", (place_id, owner, json.dumps(words), json.dumps(hours) if hours is not None else None)); s.db.commit(); return True

    def card(s, owner, place_id, x):
        """What the business writes on its card besides its offers and hours: phone, whether it takes bookings, what it has. Prices come from its Storefront."""
        if not s.db.execute("select 1 from map_shop where place_id=? and owner=?", (place_id, owner)).fetchone(): raise LookupError("no such place")
        x = s._card(x); s.db.execute("insert or replace into map_card values(?,?,?)", (place_id, owner, json.dumps(x))); s.db.commit()

    def businesses(s, box, stars=None):
        """Everyone's view of an area [south, west, north, east]: name, place, offers, hours and, from stars(owner), the reviews of real buyers."""
        out = []
        for pid, owner, offers, hours in s.db.execute("select place_id, owner, offers, hours from map_shop order by place_id").fetchall():
            p = s.get(owner, pid)
            if not p or not p["public"] or not (box[0] <= p["at"][0] <= box[2] and box[1] <= p["at"][1] <= box[3]): continue
            n, total = stars(owner) if stars else (0, 0)
            out.append({"id": pid, "name": p["name"], "at": p["at"], "offers": json.loads(offers), "hours": json.loads(hours) if hours else None, "reviews": n, "stars_sum": total, **json.loads((s.db.execute("select card from map_card where place_id=?", (pid,)).fetchone() or ("{}",))[0])})
        return out

    def told(s, place_id, lang=None):
        """What people wrote about a business that stands on the map, newest first; who wrote it only when the writer chose to show it. lang:
        the reader's; a review in another language also comes translated by LynkOmni's own engine, and only when the translation is sure."""
        r = s.db.execute("select owner from map_shop where place_id=?", (place_id,)).fetchone(); p = s.get(r[0], place_id) if r else None
        if not p or not p["public"]: raise LookupError("no such place")
        out = s.p.market.reviews_of_shop(r[0])
        if not lang or s.p.chat_world.words is None: return out
        s.read = getattr(s, "read", None) or ContentTranslator(s.p.chat_world.words); s.read.engine = s.p.chat_world.words
        def one(x):
            if not x.get("lang") or x["lang"] == lang or not x["text"]: return x
            got = s.read.show(x["text"], x["lang"], lang, online=True); return {**x, "read": got["text"]} if got["translated"] else x
        return [one(x) for x in out]

    def photo(s, owner, place_id, data, ask=False):
        """A photo of the gate, by the picture rules of the whole platform (services/images.py); a new one takes the place of the old, None takes it away. ask: the
        person believes the scan is wrong (a house number is writing too); the photo stays hidden until a person at LynkOmni decides."""
        if not s._row(owner, place_id): raise LookupError("no such place")
        if data is not None: return s.p.images.add(owner, "gate_photo", data, for_id=place_id, ask_for_check=ask)
        for i in s.p.images.shown(owner, "gate_photo", place_id): s.p.images.remove(owner, i)

    def remove(s, owner, place_id):
        r = s._row(owner, place_id)
        if not r: return False
        s.photo(owner, place_id, None); s.db.execute("delete from map_shop where place_id=?", (place_id,)); s.db.execute("delete from map_card where place_id=?", (place_id,))
        for q in ("delete from map_place where place_id=?", "delete from map_list where place_id=?", "delete from map_link where place_id=?"): s.db.execute(q, (place_id,))
        s.db.execute("delete from pii_vault where ref=?", (r["ref"],)); s.db.commit()
        return True

    def in_list(s, owner, name, place_id, on=True):
        if not s._row(owner, place_id): raise LookupError("no such place")
        if on: s.db.execute("insert or ignore into map_list values(?,?,?)", (owner, name.strip(), place_id))
        else: s.db.execute("delete from map_list where owner=? and name=? and place_id=?", (owner, name.strip(), place_id))
        s.db.commit()

    def lists(s, owner):
        out = {}
        for n, p in s.db.execute("select name, place_id from map_list where owner=? order by name, place_id", (owner,)): out.setdefault(n, []).append(p)
        return out

    # ---- a business's own areas: where it delivers and for how much, where it sells, where it never goes
    AREA = ("area_id", "kind", "ref", "price_minor", "currency", "state", "version")

    def put_area(s, owner, x, area_id=None, now=None):
        """A new area, or a change to one: only the fields given change. The name and the corners are kept in the vault."""
        was = s.area(owner, area_id) if area_id else None
        if area_id and not was: raise LookupError("no such area")
        y = {k: x[k] if k in x else (was or {}).get(k) for k in ("name", "kind", "points", "price_minor", "currency")}; state = x.get("state") or (was or {}).get("state") or "on"
        bad = R.area_problems(y)
        if bad: raise ValueError(bad[0])
        if state not in ("on", "off"): raise ValueError("state")
        most = R.MAP["plans"][s._tier(owner)]["areas"]
        if state == "on" and most is not None and sum(a["state"] == "on" and a["area_id"] != area_id for a in s.areas(owner)) >= most: raise ValueError("plan_areas")
        t, i, old = _now(now), area_id or str(uuid.uuid4()), s.db.execute("select ref, made from map_shape where area_id=?", (area_id,)).fetchone() if was else None
        ref = s.vault.put(owner, "map_area", json.dumps({"name": y["name"].strip(), "points": [list(p) for p in y["points"]]}))
        if old: s.db.execute("delete from pii_vault where ref=?", (old[0],))
        s.db.execute("insert or replace into map_shape values(?,?,?,?,?,?,?,?,?)", (i, owner, y["kind"], ref, y["price_minor"], y["currency"], state, (was["version"] + 1) if was else 1, old[1] if old else t)); s.db.commit()
        return s.area(owner, i)

    def areas(s, owner):
        return [s._area(r) for r in s.db.execute("select area_id, kind, ref, minor, currency, state, version from map_shape where owner=? order by made, area_id", (owner,)).fetchall()]

    def area(s, owner, area_id):
        r = s.db.execute("select area_id, kind, ref, minor, currency, state, version from map_shape where owner=? and area_id=?", (owner, area_id)).fetchone()
        return s._area(r) if r else None

    def _area(s, r):
        x = dict(zip(s.AREA, r)); ref = x.pop("ref"); return {**x, **json.loads(s.vault.get(ref))}

    def deliver_to(s, owner, at, currency=None):
        """The area that counts for a door (R.area_for): its price, or that nobody goes there. The door itself is never kept."""
        if not R.place_ok(at): raise ValueError("place")
        a = R.area_for([{**x, "id": x["area_id"]} for x in s.areas(owner)], at, currency); return s.area(owner, a["area_id"]) if a else None

    # ---- links that end
    def link(s, owner, place_id, days=None, now=None):
        a = R.MAP["address"]; days = a["share_default_days"] if days is None else days; p = s.get(owner, place_id)
        if not p: raise LookupError("no such place")
        if not isinstance(days, int) or not a["share_days"][0] <= days <= a["share_days"][1]: raise ValueError("days")
        if not p["landmark"]: raise ValueError("nothing_to_look_for")
        code, ends = secrets.token_urlsafe(24), _now(now) + days * R.DAY
        s.db.execute("insert into map_link values(?,?,?,?,0)", (lookup_digest(code), owner, place_id, ends)); s.db.commit()
        return {"url": f"{HOST}#{code}", "ends": ends}

    def open_link(s, code, now=None):
        r = s.db.execute("select owner, place_id, ends, off from map_link where digest=?", (lookup_digest(code or ""),)).fetchone()
        p = s.get(r[0], r[1]) if r and not r[3] and r[2] > _now(now) else None
        return {**{k: p[k] for k in ("name", "at", "landmark")}, **({"photo": ph[0]} if (ph := s.p.images.shown(r[0], "gate_photo", r[1])) else {})} if p else None

    def stop_links(s, owner, place_id):
        n = s.db.execute("update map_link set off=1 where owner=? and place_id=? and off=0", (owner, place_id)).rowcount; s.db.commit()
        return n

    # ---- a list opened to others: anyone with the link sees it, one vote a person, and places from others only while the owner allows it
    def list_link(s, owner, name, days=None, may_add=False, now=None):
        a = R.MAP["address"]; days = a["share_default_days"] if days is None else days
        if name not in s.lists(owner): raise LookupError("no such list")
        if type(days) is not int or not a["share_days"][0] <= days <= a["share_days"][1]: raise ValueError("days")
        s.list_off(owner, name); code, ends = secrets.token_urlsafe(24), _now(now) + days * R.DAY
        s.db.execute("insert into map_list_link values(?,?,?,?,?,0)", (lookup_digest(code), owner, name, ends, int(may_add is True))); s.db.commit()
        return {"url": f"{HOST}#{code}", "ends": ends}

    def list_off(s, owner, name):
        """The link ends, and with it every vote and note written through it."""
        for (d,) in s.db.execute("select digest from map_list_link where owner=? and name=? and off=0", (owner, name)).fetchall():
            for (ref,) in s.db.execute("select ref from map_list_note where digest=?", (d,)).fetchall(): s.db.execute("delete from pii_vault where ref=?", (ref,))
            s.db.execute("delete from map_list_note where digest=?", (d,)); s.db.execute("delete from map_list_vote where digest=?", (d,))
        n = s.db.execute("update map_list_link set off=1 where owner=? and name=? and off=0", (owner, name)).rowcount; s.db.commit(); return n

    def list_may_add(s, owner, name, on):
        n = s.db.execute("update map_list_link set may_add=? where owner=? and name=? and off=0", (int(on is True), owner, name)).rowcount; s.db.commit()
        if not n: raise LookupError("no such list")

    def _list_live(s, code, now):
        r = s.db.execute("select digest, owner, name, ends, may_add from map_list_link where digest=? and off=0 and ends>?", (lookup_digest(code or ""), _now(now))).fetchone()
        return dict(zip(("digest", "owner", "name", "ends", "may_add"), r)) if r else None

    def open_list(s, code, now=None, who=None):
        """What anybody with the link sees: the places, who added one, the notes, and how many voted for each; never who owns it. who: marks this person's own vote and note."""
        L = s._list_live(code, now)
        if not L: return None
        n = dict(s.db.execute("select item, count(*) from map_list_vote where digest=? group by item", (L["digest"],)).fetchall()); me = lookup_digest(who) if who else ""
        mine = {i for (i,) in s.db.execute("select item from map_list_vote where digest=? and by_digest=?", (L["digest"], me)).fetchall()}
        own = [{"item": i, "name": p["name"], "at": p["at"], "landmark": p["landmark"], "by": None} for i in s.lists(L["owner"]).get(L["name"], []) if (p := s.get(L["owner"], i))]
        got = [{"item": i, "by": by, **json.loads(s.vault.get(ref))} for i, by, ref in s.db.execute("select item, by_name, ref from map_list_guest where digest=? order by item", (L["digest"],)).fetchall()]
        notes = s._notes(L["digest"], me)
        return {"name": L["name"], "ends": L["ends"], "may_add": bool(L["may_add"]), "places": [{**x, "votes": n.get(x["item"], 0), "notes": notes.get(x["item"], []), **({"voted": x["item"] in mine} if who else {})} for x in own + got]}

    def _notes(s, digest, me=""):
        out = {}
        for i, item, by, name, ref in s.db.execute("select id, item, by_digest, by_name, ref from map_list_note where digest=? order by at, id", (digest,)).fetchall(): out.setdefault(item, []).append({"id": i, "by": name, "text": s.vault.get(ref), **({"mine": True} if by == me else {})})
        return out

    def list_note(s, who, shown_name, code, item, text, now=None):
        """One note for each person and place, seen by all who have the link; an empty one takes it off. Never a contact."""
        L, text = s._list_live(code, now), " ".join(str(text).split()); d = lookup_digest(who)
        if not L or item not in [x["item"] for x in s.open_list(code, now)["places"]]: raise LookupError("no such place")
        if len(text) > R.MAP["opened"]["note_max"]: raise ValueError("how_long")
        if CONTACT.search(unicodedata.normalize("NFKC", text)): raise ValueError("contact")
        for (ref,) in s.db.execute("select ref from map_list_note where digest=? and item=? and by_digest=?", (L["digest"], item, d)).fetchall(): s.db.execute("delete from pii_vault where ref=?", (ref,))
        s.db.execute("delete from map_list_note where digest=? and item=? and by_digest=?", (L["digest"], item, d))
        if text: s.db.execute("insert into map_list_note values(?,?,?,?,?,?,?)", (str(uuid.uuid4()), L["digest"], item, d, str(shown_name)[:R.MAP["places"]["name_max"]], s.vault.put(L["owner"], "map_note", text), _now(now)))
        s.db.commit()

    def list_note_off(s, owner, note_id):
        """The owner of the list takes a note off."""
        r = s.db.execute("select n.ref from map_list_note n join map_list_link l on l.digest=n.digest where n.id=? and l.owner=?", (note_id, owner)).fetchone()
        if not r: raise LookupError("no such note")
        s.db.execute("delete from pii_vault where ref=?", (r[0],)); s.db.execute("delete from map_list_note where id=?", (note_id,)); s.db.commit()

    def open_any(s, code, now=None, who=None):
        """What is behind a link somebody sent: a place, a list, or where a person is, for the people they chose; None when it has ended,
        without saying which it was."""
        if (p := s.open_link(code, now)): return {"kind": "place", **p}
        if (L := s.open_list(code, now, who)): return {"kind": "list", **L, **({"own": True} if who and s._list_live(code, now)["owner"] == who else {})}
        x = s._share(code, _now(now)) if who else None
        if x and who in x["viewers"]:
            w, n = s.where_is(who, code, now), s.p.account.shown_as(x["who"], now)
            return n and {"kind": "person", "name": n["name"], "at": w["at"] if w else None, "t": _now(now) - (w["age_s"] if w else 0), "ends": x["ends"]}
        return None

    def list_vote(s, who, code, item, on=True, now=None):
        L = s._list_live(code, now); d = lookup_digest(who)
        if not L or item not in [x["item"] for x in s.open_list(code, now)["places"]]: raise LookupError("no such place")
        if on: s.db.execute("insert or ignore into map_list_vote values(?,?,?)", (L["digest"], item, d))
        else: s.db.execute("delete from map_list_vote where digest=? and item=? and by_digest=?", (L["digest"], item, d))
        s.db.commit()

    def list_add(s, who, shown_name, code, name, at, landmark="", now=None):
        """A place from somebody the list was shared with, kept with the name they show."""
        L, P = s._list_live(code, now), R.MAP["places"]
        if not L: raise LookupError("no such list")
        if not L["may_add"]: raise PermissionError("the owner did not open it")
        if not name.strip() or len(name) > P["name_max"]: raise ValueError("name")
        if not R.place_ok(at): raise ValueError("place")
        if s.db.execute("select count(*) from map_list_guest where digest=? and by_digest=?", (L["digest"], lookup_digest(who))).fetchone()[0] >= R.MAP["card"]["guest_most"]: raise ValueError("many")
        i = "g-" + str(uuid.uuid4()); ref = s.vault.put(L["owner"], "map_place", json.dumps({"name": name.strip(), "at": list(at), "landmark": landmark[:P["note_max"]]}))
        s.db.execute("insert into map_list_guest values(?,?,?,?,?)", (i, L["digest"], lookup_digest(who), shown_name[:P["name_max"]], ref)); s.db.commit(); return i

    # ---- sharing where I am: on purpose, for a time, seen only by those named
    def share_me(s, who, viewers, seconds, now=None):
        if not R.share_seconds_ok(seconds): raise ValueError("how_long")
        viewers = sorted({v for v in viewers if v and v != who})
        if not viewers: raise ValueError("people")
        sid, ends = str(uuid.uuid4()), _now(now) + seconds
        s.db.execute("insert into map_share values(?,?,?,?,0)", (sid, who, json.dumps(viewers), ends)); s.db.commit()
        return {"share_id": sid, "ends": ends}

    def _share(s, sid, now):
        r = s.db.execute("select who, viewers, ends, off from map_share where share_id=?", (sid,)).fetchone()
        if not r or r[3] or r[2] <= now: s.last.pop(sid, None); return None
        return {"who": r[0], "viewers": json.loads(r[1]), "ends": r[2]}

    def i_am(s, who, share_id, at, now=None):
        t = _now(now); x = s._share(share_id, t)
        if not x or x["who"] != who: return False
        if not R.place_ok(at): raise ValueError("place")
        s.last[share_id] = (tuple(at), t)
        return True

    def where_is(s, viewer, share_id, now=None):
        t = _now(now); x = s._share(share_id, t)
        if not x or viewer not in x["viewers"] or share_id not in s.last: return None
        at, seen = s.last[share_id]
        return {"at": list(at), "age_s": t - seen, "ends": x["ends"]}

    def shows_me(s, viewer, now=None):
        """Everybody who shows this person where they are now, for the one list on their map; what has ended is not in it."""
        t, out = _now(now), []
        for sid, who, viewers, ends in s.db.execute("select share_id, who, viewers, ends from map_share where off=0 and ends>? order by ends", (t,)).fetchall():
            if viewer not in json.loads(viewers) or not (n := s.p.account.shown_as(who, t)): continue
            w = s.where_is(viewer, sid, t); out.append({"id": sid, "name": n["name"], "at": w["at"] if w else None, "t": t - (w["age_s"] if w else 0), "ends": ends})
        return out

    def stop_me(s, who, share_id):
        n = s.db.execute("update map_share set off=1 where share_id=? and who=? and off=0", (share_id, who)).rowcount; s.db.commit()
        s.last.pop(share_id, None) if n else None
        return bool(n)

    # ---- live traffic: a road, its direction and a speed, from those who said yes; never who, never a position, and gone within minutes
    def share_speed(s, who, on=True):
        """A person's yes, or a business's for its own vehicles; taking it back also takes back what was sent."""
        if on: s.db.execute("insert or ignore into map_helps values(?)", (who,))
        else:
            s.db.execute("delete from map_helps where who=?", (who,)); s.db.execute("delete from map_pass where by_digest=?", (lookup_digest(who),)); s.db.execute("delete from map_trip where by_digest=?", (lookup_digest(who),))
        s.db.commit(); return bool(on)

    def passed(s, who, road, on, mode, mms, now=None):
        """One road driven from end to end. False without a yes or for a speed that cannot be true. An account counts once, however many trips."""
        T, t = R.MAP["traffic"], _now(now); g = next((k for k, v in T["groups"].items() if mode in v), None)
        s.db.execute("delete from map_pass where t <= ?", (t - R.MAP["learn"]["speed_window_s"],)); s.db.commit()
        if not g or not isinstance(road, str) or not road or type(mms) is not int or not 0 < mms <= T["most_mms"]: return False
        if not s.db.execute("select 1 from map_helps where who=?", (who,)).fetchone(): return False
        s.db.execute("insert into map_pass values(?,?,?,?)", (f"{road}{'>' if on else '<'}{g}", lookup_digest(who), t, mms)); s.db.commit(); return True

    def traffic(s, country, box, roads, partner=None, now=None):
        """Speeds for the roads of an area: LynkOmni's own first, the signed partner's for the rest, each with its source and age."""
        t = _now(now); own = R.flow([dict(zip(("road", "by", "t", "mms"), r)) for r in s.db.execute("select road, by_digest, t, mms from map_pass")], t)
        want = {f"{r}{d}" for r in roads for d in "<>"}; out = {k: {**v, "source": "LynkOmni"} for k, v in own.items() if any(k.startswith(w) for w in want)}
        if partner is not None and enabled(country, "traffic_data"):
            a = partner.speeds(*box, list(roads), t)
            for x in a.get("speeds", []) if a.get("ok") else []:
                k = f"{x['road']}{'>' if x['on'] else '<'}big"
                if type(x["mms"]) is int and x["mms"] > 0: out.setdefault(k, {"mms": x["mms"], "vehicles": None, "age_s": max(0, t - a["made"]), "source": a["source"]})
        return out

    # ---- the rain on a way (MAP 46), only from the signed weather partner
    def rain(s, country, line, took_s, partner=None, now=None):
        """The forecast around a way for the next hours, or None when it is not known. The partner is asked about a few rounded places, never
        about a person; an answer without its source, too old, or not in whole numbers is thrown away."""
        N, t = R.MAP["rain"], _now(now)
        if partner is None or len(line) < 2 or type(took_s) is not int or took_s <= 0 or not enabled(country, "weather_data"): return None
        near = lambda x: round(x / 100_000) * 100_000
        step = max(1, len(line) // 24); places = list(dict.fromkeys((near(a), near(b)) for a, b in [*line[::step], line[-1]]))
        a = partner.rain(places, t, t + N["ahead_min"] * 60 + took_s)
        if not a.get("ok") or not a.get("source") or not -60 <= t - a["made"] <= N["old_s"]: return None
        if any(type(h["um"]) is not int or h["um"] < 0 or type(h["t"]) is not int for c in a["cells"] for h in c["hours"]): return None
        return {"source": a["source"], "made": a["made"], "cells": a["cells"]}

    # ---- local life (MAP 45): when a place is busy, told by one and agreed by another, never who
    def busy_tell(s, by, kind, at, name, weekdays=(), date="", month_day=0, start=0, end=1440, business=None):
        """business: the business the person speaks for, when it is the one that checked and owns this place; then nobody else is needed."""
        why = R.busy_problem(kind, name, list(weekdays), date, month_day, start, end)
        if why or not R.place_ok(at): raise ValueError(why or "place")
        if business is not None: s._decides(business, by)
        own = business is not None and any(x["owner"] == business and x["at"] == list(at) for x in s._own_public(business))
        pay, match = kind == "payday", kind == "match"
        row = (kind, at[0], at[1], name.strip(), json.dumps([] if pay or match else sorted(set(weekdays))), date if match else "", month_day if pay else 0, 0 if pay else start, 1440 if pay else end)
        if s.db.execute("select 1 from map_busy where kind=? and lat=? and lon=? and name=? and weekdays=? and date=? and month_day=? and start=? and stop=?", row).fetchone(): raise ValueError("twice")
        bid = str(uuid.uuid4()); s.db.execute("insert into map_busy values(?,?,?,?,?,?,?,?,?,?,?,?)", (bid, *row, lookup_digest(by), int(own))); s.db.commit(); return bid

    def _own_public(s, business):
        return [{"owner": business, "at": s.get(business, r[0])["at"]} for r in s.db.execute("select place_id from map_place where owner=? and public=1", (business,)).fetchall()]

    def busy_agree(s, by, busy_id):
        r = s.db.execute("select by_digest, sure from map_busy where busy_id=?", (busy_id,)).fetchone()
        if not r: raise LookupError("no such busy time")
        if not r[1] and r[0] == lookup_digest(by): raise PermissionError("someone else agrees")
        s.db.execute("update map_busy set sure=1 where busy_id=?", (busy_id,)); s.db.commit()

    # ---- what a litre costs at a filling station: from people who were there, each counted once, gone after seven days
    def fuel_tell(s, who, at, fuel, minor, currency, now=None):
        F = R.MAP["fuel_price"]
        if not R.place_ok(at): raise ValueError("place")
        if fuel not in R.MAP["exhaust"]["g_per_l"]: raise ValueError("kind")
        if type(minor) is not int or not 0 < minor <= F["most_minor"] or not re.fullmatch(r"[A-Z]{3}", currency or ""): raise ValueError("amount")
        t = _now(now); s.db.execute("delete from map_fuel where t <= ?", (t - F["keep_s"],))
        s.db.execute("insert or replace into map_fuel values(?,?,?,?,?,?)", (",".join(map(str, at)), fuel, minor, currency, t, lookup_digest(who))); s.db.commit()

    def fuel_prices(s, places, fuel, currency, now=None):
        """For each station the middle price, how many people said it and how new it is; None while too few did."""
        out = []
        for at in list(places)[:R.MAP["fuel_price"]["places_most"]]:
            if not R.place_ok(at): raise ValueError("place")
            told = [dict(zip(("fuel", "minor", "currency", "t", "by"), r)) for r in s.db.execute("select fuel, minor, currency, t, by_digest from map_fuel where at=?", (",".join(map(str, at)),))]
            out.append(R.fuel_price(told, fuel, currency, _now(now)))
        return out

    def busy_near(s, south, west, north, east):
        """The agreed busy times of an area, for a device to work out what a way meets."""
        K = ("id", "kind", "at", "name", "weekdays", "date", "month_day", "from", "to")
        return [dict(zip(K, (r[0], r[1], [r[2], r[3]], r[4], json.loads(r[5]), *r[6:10]))) for r in s.db.execute("select * from map_busy where sure=1 and lat between ? and ? and lon between ? and ? order by name, start", (south, north, west, east))]

    # ---- the organisation's own colour, and its map on its own website (Pro)
    def _can(s, owner, feature):
        return bool((s.p.billing.entitlement(owner, "lynkmap") or {}).get(feature))

    def own_look(s, owner, by, colour):
        """colour: '#0A7D4B', or None for LynkMap's own. How it is shown on each style is worked out where it is drawn."""
        s._decides(owner, by)
        if colour is not None:
            if not s._can(owner, "map_pin_colour"): raise PermissionError("plan")
            if not re.fullmatch(r"#[0-9A-Fa-f]{6}", colour): raise ValueError("colour")
        s.db.execute("insert into map_own values(?,?,'[]') on conflict(owner) do update set colour=excluded.colour", (owner, colour and colour.upper())); s.db.commit()

    def own_sites(s, owner, by, sites):
        """The sites that may show this organisation's map; the names that are not a public site come back and nothing changes."""
        s._decides(owner, by); hosts = [R.site_host(x) for x in sites]; bad = [x for x, h in zip(sites, hosts) if h is None]
        if sites and not s._can(owner, "map_on_website"): raise PermissionError("plan")
        if bad: return {"ok": False, "bad": bad}
        hosts = sorted(set(hosts))
        if len(hosts) > R.MAP["own"]["sites_most"]: raise ValueError("many")
        s.db.execute("insert into map_own values(?,null,?) on conflict(owner) do update set sites=excluded.sites", (owner, json.dumps(hosts))); s.db.commit(); return {"ok": True, "sites": hosts}

    def own(s, owner):
        """What its customers' map follows now: a plan that ended takes both away, and nothing is deleted."""
        r = s.db.execute("select colour, sites from map_own where owner=?", (owner,)).fetchone() or (None, "[]")
        return {"colour": r[0] if s._can(owner, "map_pin_colour") else None, "sites": json.loads(r[1]) if s._can(owner, "map_on_website") else []}

    def embed_headers(s, owner):
        """The headers of the map inside another page: only the named sites may show it, and no cookie is ever set there."""
        from core import pagesafety
        sites = s.own(owner)["sites"]; who = " ".join(f"https://{h}" for h in sites) or "'none'"
        out = {k: v.replace("frame-ancestors 'none'", f"frame-ancestors {who}") for k, v in pagesafety.HEADERS.items() if k.lower() != "x-frame-options" or not sites}
        return {**out, "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()"}

    # ---- a promise with a remedy (MAP 55): the business's own rules, offered by themselves
    RULE = ("rule", "late_min", "kind", "minor", "currency", "most", "by_digest", "start", "stop")

    def promises(s, owner):
        return [dict(zip(s.RULE, r)) for r in s.db.execute(f"select {', '.join(s.RULE)} from map_promise where owner=? order by late_min, rule", (owner,))]

    def _decides(s, owner, who):
        if s.p.shared.role(owner, who) not in R.MAP["remedy"]["who"]: raise PermissionError("only an owner or a manager")

    def promise(s, owner, by, late_min, kind, minor=0, currency="", most=0, alone=False, now=None):
        """A new rule. A credit waits for a second owner or manager; alone: the business has only one person who could approve."""
        s._decides(owner, by); lo, hi = R.MAP["remedy"]["late_min"]; money = kind == "credit"
        if kind not in R.MAP["remedy"]["kinds"]: raise ValueError("kind")
        if type(late_min) is not int or not lo <= late_min <= hi: raise ValueError("minutes")
        if money and (type(minor) is not int or type(most) is not int or not 0 < minor <= most or currency != s.p.c.profile(owner)["currency"]): raise ValueError("money")
        if any(r["stop"] is None and (r["kind"], r["late_min"]) == (kind, late_min) for r in s.promises(owner)): raise ValueError("twice")
        rid = str(uuid.uuid4()); s.db.execute("insert into map_promise values(?,?,?,?,?,?,?,?,?,?)", (rid, owner, late_min, kind, minor if money else 0, currency if money else "", most if money else 0, lookup_digest(by), _now(now) if not money or alone else None, None)); s.db.commit()
        return rid

    def promise_approve(s, owner, by, rule, now=None):
        s._decides(owner, by); r = next((r for r in s.promises(owner) if r["rule"] == rule and r["start"] is None and r["stop"] is None), None)
        if not r: raise LookupError("no such rule waits")
        if r["by_digest"] == lookup_digest(by): raise PermissionError("someone else approves")
        s.db.execute("update map_promise set start=? where rule=?", (_now(now), rule)); s.db.commit()

    def promise_end(s, owner, by, rule, now=None):
        """Ended for new promises; deliveries promised before keep it."""
        s._decides(owner, by); n = s.db.execute("update map_promise set stop=? where rule=? and owner=? and stop is null", (_now(now), rule, owner)).rowcount; s.db.commit(); return bool(n)

    def late(s, owner, order, made, promised_to, expected=None, arrived=None, by_customer=False, now=None):
        """A service says how a delivery goes; the automation offers what the business promised. No name, address or position."""
        if any(x is not None and type(x) is not int for x in (made, promised_to, expected, arrived)): raise ValueError("time")
        s.p.cloud.signal(owner, "DeliveryLate", {"order": order, "made": made, "promised_to": promised_to, "expected": expected, "arrived": arrived, "by_customer": bool(by_customer)}, now=now)
        return s.offers(owner, order)

    def offers(s, owner, order=None):
        K = ("order", "rule", "kind", "late_s", "minor", "currency", "t", "taken")
        return [dict(zip(K, r)) for r in s.db.execute('select "order", rule, kind, late_s, minor, currency, t, taken from map_offer where owner=? order by rowid', (owner,)) if order in (None, r[0])]

    def take_credit(s, owner, order, customer_id, now=None):
        """The customer takes the credit offered: store credit in the business's own books, once."""
        o = next((o for o in s.offers(owner, order) if o["kind"] == "credit" and not o["taken"]), None)
        if not o or not customer_id: return None
        cid = str(uuid.uuid4())
        s.p.cloud.event(owner, "StoreCreditIssued", {"credit_id": cid, "customer_id": customer_id, "amount": o["minor"], "currency": o["currency"], "reason": "goodwill"}, now=now)
        s.db.execute('update map_offer set taken=? where owner=? and "order"=? and rule=?', (cid, owner, order, o["rule"])); s.db.commit()
        return cid

    # ---- how exact the map is, published for every country
    def finished(s, who, country, planned_s, took_s, now=None):
        """A finished trip of somebody who shares their speed: the country, the time said and the time it took. No way, no place, only the day."""
        X, T, t = R.MAP["exact"], R.MAP["times"], _now(now); s.db.execute("delete from map_trip where day <= ?", (t // 86_400 - X["days"],)); s.db.commit()
        if any(type(v) is not int or v <= 0 for v in (planned_s, took_s)) or not T["least_bp"] * planned_s <= took_s * 10_000 <= T["most_bp"] * planned_s: return False
        if not (isinstance(country, str) and len(country) == 2) or not s.db.execute("select 1 from map_helps where who=?", (who,)).fetchone(): return False
        s.db.execute("insert into map_trip values(?,?,?,?,?)", (country, lookup_digest(who), t // 86_400, planned_s, took_s)); s.db.commit(); return True

    def exact(s, country):
        """{within, trips}, or None: not measured there yet."""
        return R.exact([dict(zip(("by", "planned_s", "took_s"), r)) for r in s.db.execute("select by_digest, planned_s, took_s from map_trip where country=?", (country,))])

    # ---- road news
    def report(s, by, road, kind, gone=False, checker=False, now=None):
        if kind not in R.MAP["reports"]["kinds"]: raise ValueError("kind")
        t = _now(now); was = {(x["road"], x["kind"]): x["state"] for x in s.news(t)}
        s.db.execute("insert into map_report values(?,?,?,?,?,?)", (road, kind, t, lookup_digest(by), int(gone), int(checker))); s.db.commit()
        x = next((x for x in s.news(t) if (x["road"], x["kind"]) == (road, kind)), None)
        if x and x["state"] == "stands" and was.get((road, kind)) != "stands": s.p.cloud.signal(DESK, "RoadReported", {"road": road, "kind": kind, "state": "stands"}, now=now)
        return x["state"] if x else "gone"

    def news(s, now=None):
        return R.road_news([dict(zip(("road", "kind", "t", "by", "gone", "checker"), r)) for r in s.db.execute("select road, kind, t, by_digest, gone, checker from map_report")], _now(now))

    def plan(s, owner, route_id, roads):
        """The roads of a planned route, so a closed one is known before leaving; an empty list ends it."""
        s.db.execute("delete from map_route where owner=? and route_id=?", (owner, route_id))
        if roads: s.db.execute("insert into map_route values(?,?,?)", (owner, route_id, json.dumps(sorted(set(roads)))))
        s.db.commit()

    # ---- corrections: checked by someone else
    def correct(s, by, target, kind, words, now=None):
        c = R.MAP["corrections"]
        if kind not in c["kinds"]: raise ValueError("kind")
        t, d = _now(now), lookup_digest(by)
        many = s.db.execute("select count(*) from map_fix where by_digest=? and sent>?", (d, t - c["mass"]["window_s"])).fetchone()[0] + 1 > c["mass"]["count"]
        fid = str(uuid.uuid4())
        s.db.execute("insert into map_fix values(?,?,?,?,?,?,?,null)", (fid, target, kind, s.vault.put(by, "map_words", words[:R.MAP["places"]["note_max"]]), d, "checking" if many else "sent", t)); s.db.commit()
        s.p.cloud.signal(DESK, "MapCorrectionSent", {"fix_id": fid, "kind": kind, "held": many}, now=now)
        return {"fix_id": fid, "held": many}

    def fixes(s, by):
        """A person's own corrections and where each stands, the newest first."""
        return [{"fix_id": f, "kind": k, "words": s.vault.get(w), "state": st, "sent": t} for f, k, w, st, t in s.db.execute("select fix_id, kind, words_ref, state, sent from map_fix where by_digest=? order by sent desc, fix_id", (lookup_digest(by),)).fetchall()]

    def decide(s, fix_id, yes, checker, role):
        r = s.db.execute("select by_digest, state from map_fix where fix_id=?", (fix_id,)).fetchone()
        if not r or r[1] not in ("sent", "checking"): raise LookupError("nothing waits")
        if not R.may(role, "check"): raise PermissionError("the owner or a manager checks")
        if lookup_digest(checker) == r[0]: raise PermissionError("nobody checks their own correction")
        s.db.execute("update map_fix set state=?, decided_by=? where fix_id=?", ("accepted" if yes else "refused", checker, fix_id)); s.db.commit()
        return "accepted" if yes else "refused"

    def waiting(s): return [r[0] for r in s.db.execute("select fix_id from map_fix where state in ('sent','checking') order by sent, fix_id")]

    # ---- names that change
    def know(s, place, kind, now=None):
        if kind not in R.MAP["names"]["kinds"]: raise ValueError("kind")
        s.db.execute("insert or replace into map_known values(?,?,?)", (place, kind, _now(now))); s.db.commit()

    def say_name(s, place, lang, text, source, by, from_day=None, now=None):
        """A new name for a place. Days are written 2026-12-24; without one it counts from the day it is checked."""
        k = s.db.execute("select kind from map_known where place=?", (place,)).fetchone(); text = " ".join((text or "").split())
        if not k: raise LookupError("no such place")
        if source not in R.MAP["names"]["sources"]: raise ValueError("source")
        if not text or len(text) > R.MAP["names"]["text_max"] or "://" in text or "@" in text or sum(c.isdigit() for c in text) >= 7: raise ValueError("name")
        if R.name_step(k[0], source, 1, [], 0, 0) == "refused": raise PermissionError("source")
        t, d = _now(now), lookup_digest(by)
        if s.db.execute("select 1 from map_name where place=? and lang=? and text=? and by_digest=? and state not in ('refused','undone')", (place, lang, text, d)).fetchone(): raise ValueError("asked_twice")
        cid = str(uuid.uuid4())
        s.db.execute("insert into map_name values(?,?,?,?,?,?,?,?,?,?,?,null)", (cid, place, k[0], lang, text, from_day, source, d, t, "[]", "said")); s.db.commit(); s._walk(t)
        return {"change_id": cid, "state": s.db.execute("select state from map_name where change_id=?", (cid,)).fetchone()[0]}

    def check_name(s, change_id, checker, now=None):
        r = s.db.execute("select by_digest, checks from map_name where change_id=? and state not in ('live','refused','undone')", (change_id,)).fetchone()
        if not r: raise LookupError("nothing waits")
        if lookup_digest(checker) == r[0]: raise PermissionError("nobody checks their own name")
        s.db.execute("update map_name set checks=? where change_id=?", (json.dumps(sorted(set(json.loads(r[1])) | {checker})), change_id)); s.db.commit(); s._walk(_now(now))
        return s.db.execute("select state from map_name where change_id=?", (change_id,)).fetchone()[0]

    def read_names(s, now=None):
        """The daily look at the name sources (catalog/map.v1.json names.feeds). Each reader answers changes(after) -> (rows, after) with rows
        {place, lang, name, from_day}: a new name follows the ordinary rules, and the name we already show means it was looked at today."""
        t, N, out = _now(now), R.MAP["names"], {"said": 0, "same": 0, "dropped": 0, "left_out": 0, "failed": []}
        for fid in sorted(s.feeds):
            F, who = N["feeds"][fid], "feed:" + fid; r = s.db.execute("select after from map_feed where feed=?", (fid,)).fetchone(); after = r[0] if r else None
            try:
                rows, nxt = s.feeds[fid].changes(after); rows = list(rows)
                if len(rows) > N["feed_most"]: raise ValueError("too many at once")          # a broken file must not rename the world
            except Exception:
                s.db.execute("insert into map_feed values(?,?,null,?) on conflict(feed) do update set failed_at=excluded.failed_at", (fid, after, t)); out["failed"].append(fid); continue
            for x in rows:
                k = s.db.execute("select kind from map_known where place=?", (x.get("place"),)).fetchone(); text = " ".join(str(x.get("name") or "").split()); lang = x.get("lang") or "en"
                if not k or k[0] not in F["kinds"]: out["left_out"] += 1; continue
                gone = s.db.execute("update map_name set state='refused' where place=? and lang=? and by_digest=? and text<>? and coalesce(from_day,'')=? and state not in ('live','refused','undone')", (x["place"], lang, lookup_digest(who), text, x.get("from_day") or "")).rowcount
                out["dropped"] += gone
                if text == s.name(x["place"], lang): s.db.execute("update map_known set seen_at=max(seen_at,?) where place=?", (t, x["place"])); out["same"] += 1; continue
                try: s.say_name(x["place"], lang, text, F["source"], who, x.get("from_day"), t); out["said"] += 1
                except (ValueError, LookupError, PermissionError): out["left_out"] += 1
            s.db.execute("insert or replace into map_feed values(?,?,?,null)", (fid, None if nxt is None else str(nxt), t))
        s.db.commit(); return out

    def quiet_feeds(s, now=None):
        """Feeds that have not answered for feed_quiet_days: the staff desk shows them, and names keep their "last checked" day."""
        t = _now(now); seen = dict(s.db.execute("select feed, read_at from map_feed"))
        return [f for f in sorted(s.feeds) if t - (seen.get(f) or 0) > R.MAP["names"]["feed_quiet_days"] * R.DAY]

    def _walk(s, t):
        """Moves each name one step where its rule allows it; answers what became live now."""
        day, live = time.strftime("%Y-%m-%d", time.gmtime(t)), []
        for cid, place, kind, lang, text, from_day, source, said, checks in s.db.execute("select change_id, place, kind, lang, text, from_day, source, said, checks from map_name where state not in ('live','refused','undone') order by said, change_id").fetchall():
            people = s.db.execute("select count(distinct by_digest) from map_name where place=? and lang=? and text=? and source='person' and said>? and state not in ('refused','undone')", (place, lang, text, t - R.MAP["names"]["agree_window_s"])).fetchone()[0]
            st = R.name_step(kind, source, people, json.loads(checks), said, t)
            if st == "live" and from_day and from_day > day: st = "waiting"
            if st == "live" and s.name(place, lang) == text: s.db.execute("update map_name set state='live', live_at=? where change_id=?", (t, cid)); continue      # five people said the same: one change, told once
            s.db.execute("update map_name set state=?, live_at=? where change_id=?", (st, t if st == "live" else None, cid))
            if st == "live": s.db.execute("insert or ignore into map_told(change_id) values(?)", (cid,)); s.db.execute("update map_known set seen_at=? where place=?", (t, place)); live.append((cid, place, kind))
        s.db.commit()
        for cid, place, kind in live: s._tell(place, "PlaceNameChanged", {"change_id": cid, "place_ref": place, "kind": kind}, t)
        return [c for c, _, _ in live]

    def _tell(s, place, type_, payload, t):
        """A fact about a place (contract version 24), once to LynkMap's own team and once to each business that has a record there."""
        for who in [DESK] + [o for (o,) in s.db.execute("select distinct owner from map_use where place=? order by owner", (place,)).fetchall()]: s.p.cloud.fact(who, type_, payload, now=t)

    def undo_name(s, change_id, by, why, now=None):
        """A name that was wrong is taken back: the one before it shows again. Only the newest live name of its language, with a reason, and never by who said it."""
        r = s.db.execute("select place, kind, lang, by_digest, live_at from map_name where change_id=? and state='live'", (change_id,)).fetchone()
        if not r or s.db.execute("select 1 from map_name where place=? and lang=? and state='live' and live_at>?", (r[0], r[2], r[4])).fetchone(): raise LookupError("not the name that shows now")
        if not (why or "").strip(): raise ValueError("reason")
        if lookup_digest(by) == r[3]: raise PermissionError("nobody checks their own name")
        t = _now(now); s.db.execute("update map_name set state='undone' where change_id=? or (place=? and lang=? and state='live' and live_at=?)", (change_id, r[0], r[2], r[4])); s.db.commit()
        s._tell(r[0], "PlaceNameUndone", {"change_id": change_id, "place_ref": r[0], "kind": r[1]}, t)
        return s.name(r[0], r[2])

    def became(s, place, how, next_places, by, checked_by, now=None):
        """Towns join, countries part, a street is cut in two or is gone: the old one stays findable and points to what it became (ts/src/mapnames.ts became)."""
        known = lambda x: s.db.execute("select 1 from map_known where place=?", (x,)).fetchone()
        nxt = list(dict.fromkeys(next_places))
        if not known(place) or s.after(place): raise LookupError("no such place")
        if by == checked_by: raise PermissionError("nobody checks their own change")
        if how not in ("merged", "split", "removed") or place in nxt or not all(known(x) for x in nxt) or not {"merged": len(nxt) == 1, "split": len(nxt) >= 2, "removed": not nxt}[how]: raise ValueError("how")
        t = _now(now); s.db.execute("insert into map_after values(?,?,?,?)", (place, how, json.dumps(nxt), t)); s.db.commit()
        s._tell(place, "PlaceSucceeded", {"place_ref": place, "how": how, "next_refs": nxt}, t)

    def after(s, place):
        r = s.db.execute("select how, next from map_after where place=?", (place,)).fetchone()
        return {"how": r[0], "next": json.loads(r[1])} if r else None

    def name(s, place, lang="en"):
        r = s.db.execute("select text from map_name where place=? and lang=? and state='live' order by live_at desc, change_id limit 1", (place, lang)).fetchone()
        return r[0] if r else None

    def changes(s, after=0, place=None, lang=None, limit=50):
        """Every name that changed, in order, after a number: what a program or a phone without internet takes next. Never who said it."""
        q, v = "select t.n, m.place, m.kind, m.lang, m.text, coalesce(m.from_day, date(m.live_at,'unixepoch')) from map_told t join map_name m using(change_id) where t.n>?", [after]
        for col, x in (("place", place), ("lang", lang)):
            if x is not None: q += f" and m.{col}=?"; v.append(x)
        return [dict(zip(("n", "place", "kind", "lang", "name", "from_day"), r)) for r in s.db.execute(q + " order by t.n limit ?", (*v, limit)).fetchall()]

    def name_on(s, place, lang, day):
        """The name that counted on a day, or None when none is known that far back."""
        r = [x for x in s.changes(0, place, lang, -1) if x["from_day"] <= day]
        return max(r, key=lambda x: (x["from_day"], x["n"])) if r else None

    def uses(s, owner, service, record, paper, place):
        """A record that stands at a place. paper: what kind it is, so an issued one keeps the name of its day."""
        s.db.execute("insert or replace into map_use values(?,?,?,?,?)", (owner, service, record, paper, place)); s.db.commit()

    # ---- maps for no internet
    def saved_area(s, owner, area_id, now=None):
        s.db.execute("insert or replace into map_area values(?,?,?)", (owner, area_id, _now(now))); s.db.commit()

    def due_areas(s, owner, wifi, charging, now=None):
        return [a for a, t in s.db.execute("select area_id, saved from map_area where owner=? order by area_id", (owner,)) if R.area_due(t, _now(now), wifi, charging)]


class MapAutomations:
    """The nine automations of LynkMap (catalog/automations.v1.json map-*). None moves money or writes to a customer: an offer waits until the
    customer takes it."""
    def __init__(s, platform): s.p, s.m = platform, platform.map_cloud

    def names_follow(s, f, subject, p, now):
        if subject == DESK and s.m.feeds: s.m.read_names(now)
        live = s.m._walk(int(now)) if subject == DESK else []
        return {"changes": live, "why": "a checked name reached its day, so it shows everywhere; the old one still finds the place"} if live else None

    def names_due(s, f, subject, p, now):
        if subject != DESK: return None
        stale = R.MAP["names"]["stale_days"]
        due = [x for x, k, t in s.m.db.execute("select place, kind, seen_at from map_known order by place") if now - t > stale[k] * R.DAY]
        return {"places": due[:500], "count": len(due), "why": "these places' names were not checked for longer than their kind allows"} if due else None

    def address_draft(s, f, subject, p, now):
        if subject == DESK: return None
        rows = s.m.db.execute("select service, record, paper from map_use where owner=? and place=? order by service, record", (subject, p["place_ref"])).fetchall()
        keep = R.MAP["names"]["never_changed"]; change = [{"service": a, "record": b} for a, b, c in rows if c not in keep]
        if not change: return None
        return {"change_id": p["change_id"], "records": change, "kept": sum(c in keep for _, _, c in rows), "why": "the street of these records has a new name; the new address waits as a draft, and issued papers keep the old one"}

    def road_fade(s, f, subject, p, now):
        if subject != DESK: return None
        longest, n = R.MAP["reports"]["kinds"], 0
        for kind, k in longest.items(): n += s.m.db.execute("delete from map_report where kind=? and t<=?", (kind, int(now) - k["live_s"])).rowcount
        s.m.db.commit()
        return {"faded": n, "why": "these road reports were older than their kind lives"} if n else None

    def new_way(s, f, subject, p, now):
        if subject != DESK or R.MAP["reports"]["kinds"][p["kind"]]["does"] != "blocks": return None
        hit = [{"owner": o, "route": r} for o, r, roads in s.m.db.execute("select owner, route_id, roads from map_route order by owner, route_id") if p["road"] in json.loads(roads)]
        return {"road": p["road"], "routes": hit, "why": "two people closed a road that these planned routes use; each device finds its new way"} if hit else None

    def share_ends(s, f, subject, p, now):
        if subject != DESK: return None
        n = s.m.db.execute("update map_share set off=1 where off=0 and ends<=?", (int(now),)).rowcount; s.m.db.commit()
        for sid in list(s.m.last): s.m._share(sid, int(now))      # an ended one forgets its position
        return {"ended": n, "why": "the time the person chose is over, so nobody sees them any more"} if n else None

    def corrections_due(s, f, subject, p, now):
        w = s.m.waiting() if subject == DESK else []
        return {"fix_id": p["fix_id"], "waiting": len(w), "held": p["held"], "why": "a correction waits for a person who did not send it"} if p["fix_id"] in w else None

    def area_refresh(s, f, subject, p, now):
        due = s.m.due_areas(subject, True, True, now)
        return {"areas": due, "only_on": ["wifi", "charging"], "why": "these saved areas are more than thirty days old; the device fetches them on Wi-Fi while it charges"} if due else None

    def late_offer(s, f, subject, p, now):
        if subject == DESK: return None
        out = R.remedies_due(s.m.promises(subject), s.m.offers(subject), p, int(now))
        for o in out: s.m.db.execute("insert or ignore into map_offer values(?,?,?,?,?,?,?,?,null)", (subject, o["order"], o["rule"], o["kind"], o["late_s"], o["minor"], o["currency"], o["t"]))
        s.m.db.commit()
        return {"order": p["order"], "offered": [{k: o[k] for k in ("kind", "minor", "currency")} for o in out], "why": "this delivery is late, and the business wrote beforehand what the customer then gets"} if out else None


def register(flow, platform):
    a = MapAutomations(platform)
    for aid, fn in {"map-names-follow": a.names_follow, "map-names-due": a.names_due, "map-address-draft": a.address_draft, "map-road-news-fade": a.road_fade, "map-new-way": a.new_way,
                    "map-share-ends": a.share_ends, "map-corrections-due": a.corrections_due, "map-area-refresh": a.area_refresh, "map-late-offer": a.late_offer}.items(): flow.handle(aid, fn)
    return a
