"""LynkQuery's view of a business's branches in LynkMap's own search (improvement 54, task QRY-30): how high each branch stands when a
person searches from 49 spots around it, where it is weak, and whose places stand above it most often.

Only LynkMap is asked, by the rules of its own search (core/map_find.py); no other search engine's map is ever read. It knows only what
LynkMap shows everybody: places their owners chose to show. A spot is a number from 1 to 49, never a position."""
import heapq
import json
import math
from collections import Counter

from core import map_find
from core.location import distance_mm
from services import query as Q
from services.query_keep import Refused, _today, norm

R = Q.REG["grid"]
PRIVATE = {"home", "customer"}


class MapDoor:
    """What LynkMap shows everybody. cloud: services/map_cloud.py MapCloud, read only through its own functions."""
    def __init__(s, cloud): s.c = cloud

    def own(s, owner): return [p for p in s.c.shown(owner) if p["kind"] not in PRIVATE]

    def everyone(s): return [(o, p) for o, in s.c.db.execute("select distinct owner from map_place where public=1 order by owner").fetchall() for p in s.own(o)]


def spots(at):
    """49 spots around a branch, row by row from the north-west; the same square as qyGridPoints in ts/src/queryrank.ts."""
    side = math.isqrt(R["points"]); h = (side - 1) / 2; dl = R["step_m"] * 1_000_000 / 111_320; dg = dl / max(.01, math.cos(math.radians(at[0] / 1e6)))
    whole = lambda x: math.floor(x + .5)
    turn = lambda x: (x + 180_000_000) % 360_000_000 - 180_000_000
    return [(max(-90_000_000, min(90_000_000, whole(at[0] + (h - r) * dl))), turn(whole(at[1] + (c - h) * dg))) for r in range(side) for c in range(side)]


def stands(place, fits):
    """The branch's place at each spot, 0 where it is not among the first ten, and who stood above it. fits: [(score, place)] that fit the word."""
    n = next((s for s, p in fits if p["place_id"] == place["place_id"]), 0); L = R["shown"]
    if not n: return [0] * R["points"], Counter()
    metres = lambda a, p: (distance_mm(a, tuple(p["at"])) + 500) // 1000
    better = [p["place_id"] for s, p in fits if s > n]
    at = tuple(place["at"]); reach = 2 * max(metres(x, place) for x in spots(at)) + 2          # further away than this is never nearer than the branch
    even = [p for s, p in fits if s == n and p["place_id"] != place["place_id"] and abs(p["at"][0] - at[0]) * .11 <= reach and metres(at, p) <= reach]
    out, above = [], Counter()
    for x in spots(at):
        mine = (metres(x, place), place["place_id"]); l = better + [p["place_id"] for p in even if (metres(x, p), p["place_id"]) < mine]
        above.update(l); out.append(len(l) + 1 if len(l) < L else 0)
    return out, above


class QueryNear:
    TABLES = ("qy_near", "qy_near_was")

    def __init__(s, cloud, places=None):
        s.q, s.db, s.places = cloud, cloud.db, places
        s.db.executescript("""create table if not exists qy_near(owner text, site text, word text, branch text, name text, day text, at integer, spots text, above text, was integer, primary key(owner, site, word, branch));
            create table if not exists qy_near_was(owner text, site text, word text, branch text, day text, spots text, primary key(owner, site, word, branch, day)) without rowid;""")

    def _site(s, owner, site):
        r = s.db.execute("select client from qy_site where owner=? and site=?", (owner, site)).fetchone()
        if not r: raise Refused("not_found")
        if r[0] is not None: raise Refused("not_allowed")                    # a client's branches belong to the client, not to the agency
        return site

    # ---- a change from a device (through query_keep.apply)
    def _near(s, owner, d, at, now):
        site, w = s._site(owner, d["site"]), norm(d["word"])
        if not w or not map_find.fold(w) or type(d["on"]) is not bool: raise Refused("not_complete")
        if not d["on"]: s.db.execute("delete from qy_near_was where owner=? and site=? and word=?", (owner, site, w)); s.db.execute("delete from qy_near where owner=? and site=? and word=?", (owner, site, w)); return site
        if s.places is None: raise Refused("no_door")
        have = [x for x, in s.db.execute("select word from qy_near where owner=? and site=? group by word order by max(at) desc, word", (owner, site)) if x != w]
        for x in have[R["words"] - 1:]: s.db.execute("delete from qy_near_was where owner=? and site=? and word=?", (owner, site, x)); s.db.execute("delete from qy_near where owner=? and site=? and word=?", (owner, site, x))
        if not s._look(owner, site, [w], s.places.everyone(), now): raise Refused("no_branches")
        return site

    def _look(s, owner, site, words, everyone, now):
        mine = [p for o, p in everyone if o == owner][:R["branches"]]; own = {p["place_id"] for p in mine}; names = {p["place_id"]: p["name"] for _, p in everyone}; day = _today(now)
        for w in words if mine else []:
            fits = [(n, p) for _, p in everyone if (n := map_find.score(w, p))]
            old = {b: (json.loads(x), d, z) for b, x, d, z in s.db.execute("select branch, spots, day, was from qy_near where owner=? and site=? and word=?", (owner, site, w))}
            s.db.execute("delete from qy_near where owner=? and site=? and word=?", (owner, site, w))
            for p in mine:
                l, above = stands(p, fits); o = old.get(p["place_id"])
                was = None if not o else o[2] if o[1] == day else good(o[0])
                top = [names[i] for i, _ in sorted(((i, n) for i, n in above.items() if i not in own), key=lambda x: (-x[1], x[0]))[:3]]
                if o and o[1] != day: s.db.execute("insert or replace into qy_near_was values(?,?,?,?,?,?)", (owner, site, w, p["place_id"], o[1], json.dumps(o[0])))
                s.db.execute("insert into qy_near values(?,?,?,?,?,?,?,?,?,?)", (owner, site, w, p["place_id"], p["name"], day, now, json.dumps(l), json.dumps(top, ensure_ascii=False), was))
            days = [x for x, in s.db.execute("select distinct day from qy_near_was where owner=? and site=? and word=? order by day desc", (owner, site, w))][R["older"]:]
            if days: s.db.execute("delete from qy_near_was where owner=? and site=? and word=? and day<=?", (owner, site, w, days[0]))
        return len(mine)

    # ---- by itself
    def week(s, owner, now=None):
        """Every word looked at again; LynkMap changes every day, a business's place in it with it."""
        t, n = Q._now(now), 0
        if s.places is None: return 0
        todo = {}
        for site, w in s.db.execute("select distinct site, word from qy_near where owner=? order by site, word", (owner,)): todo.setdefault(site, []).append(w)
        everyone = s.places.everyone() if todo else []
        for site, l in todo.items(): n += len(l); s._look(owner, site, l, everyone, t)
        s.db.commit(); return n

    def who(s, owner, site, asked, line, now=None):
        """The first ten at each of the 49 spots around one own branch, as LynkMap would show them now; nothing of it is kept."""
        branch, _, w = asked.partition(":"); w, empty = norm(w), {"line": line, "kind": "no"}
        if s.places is None or not w: return empty
        s._site(owner, site); everyone = s.places.everyone(); me = next((p for o, p in everyone if o == owner and p["place_id"] == branch), None); own = {p["place_id"] for o, p in everyone if o == owner}
        if not me or not s.db.execute("select 1 from qy_near where owner=? and site=? and word=?", (owner, site, w)).fetchone(): return empty
        metres = lambda a, p: (distance_mm(a, tuple(p["at"])) + 500) // 1000; at = tuple(me["at"]); far = 2 * max(metres(x, me) for x in spots(at)) + 4; L, by = R["shown"], {}
        for _, p in everyone:
            if (n := map_find.score(w, p)): by.setdefault(n, []).append((metres(at, p), p["place_id"], p))
        keep, better = [], 0
        for n in sorted(by, reverse=True):          # a place can only be among the first ten when fewer than ten as good ones are nearer from everywhere
            if better >= L: break
            l = sorted(by[n], key=lambda x: x[:2]); edge = l[min(L, len(l)) - 1][0] + far; keep += [(n, p) for d, _, p in l if d <= edge]; better += len(l)
        rows = [heapq.nsmallest(L, keep, key=lambda x: (-x[0], metres(q, x[1]), x[1]["place_id"])) for q in spots(at)]
        ids = list(dict.fromkeys(p["place_id"] for l in rows for _, p in l)); at_ = {i: n for n, i in enumerate(ids)}; names = {p["place_id"]: p["name"] for _, p in keep}
        return {"line": line, "kind": "near", "word": w, "name": me["name"], "who": [names[i] for i in ids], "mine": [at_[i] for i in ids if i in own], "spots": [[at_[p["place_id"]] for _, p in l] for l in rows]}

    # ---- for the screens
    def report(s, owner, site, most=R["rows"]):
        """None where there is no LynkMap or the website is a client's. The weakest branches first; what is not shown is counted."""
        if s.places is None or s.db.execute("select 1 from qy_site where owner=? and site=? and client is not null", (owner, site)).fetchone(): return None
        rows = s.db.execute("select word, branch, name, day, at, spots, above, was from qy_near where owner=? and site=? order by word, branch", (owner, site)).fetchall()
        mine, words = {p["place_id"] for p in s.places.own(owner)}, {}
        for w, b, name, day, at, l, above, was in rows:
            if b in mine: words.setdefault(w, {"word": w, "day": day, "at": at, "branches": []})["branches"].append({"id": b, "name": name, "spots": json.loads(l), "was": was, "above": json.loads(above)})
        out = []
        for x in sorted(words.values(), key=lambda x: (-x["at"], x["word"])):
            l = sorted(x["branches"], key=lambda b: (good(b["spots"]), b["name"]))
            for b in l[:most]: b["older"] = [[d, json.loads(y)] for d, y in s.db.execute("select day, spots from qy_near_was where owner=? and site=? and word=? and branch=? order by day desc", (owner, site, x["word"], b["id"]))]
            out.append({"word": x["word"], "day": x["day"], "all": len(l), "good": sum(good(b["spots"]) for b in l), "branches": l[:most]})
        return {"branches": len(mine), "words": out}


def good(l): return sum(0 < x <= R["good"] for x in l)
