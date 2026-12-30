"""LynkQuery on the customer's own website (owner, 25 December 2026; improvements 39, 42, 44, 53 and 69; rules: catalog/query.v1.json speed,
fixes, moved, listings and front_door): how fast pages feel to real visitors as totals, approved words shown by the website's own small
script, old addresses watched after a move, listings that disagree with the business's own facts, and a free check an agency puts on its website.

A visitor is never kept: a speed is a step on a scale, a checked address goes with its answer. Only what a person approved and put live is shown."""
import datetime as dt
import json
import re
import os
import secrets
import urllib.parse

from core.secrethash import lookup_digest
from services import query as Q
from services.query_keep import Refused, _day, _today, _whole

SPEED, MOVED, LIST, DOOR, FIX = (Q.REG[k] for k in ("speed", "moved", "listings", "front_door", "fixes"))
WORDS = os.path.join(Q.ROOT, "web", "querychecks")


def level(kind, value):
    x = SPEED["kinds"][kind]
    return "good" if value <= x["good"] else "slow" if value > x["slow"] else "middle"


def within(kind, steps):
    """The step that three of four visits stay within. None below the smallest number of visits."""
    n = sum(steps.values())
    if n < SPEED["least"]: return None
    seen = 0
    for edge in SPEED["kinds"][kind]["steps"]:
        seen += steps.get(edge, 0)
        if seen * 100 >= n * SPEED["share_pct"]: return edge


def look(old, new, a):
    """What an old address does today, against where it should lead."""
    if a is None: return "closed"
    same = lambda x, y: urllib.parse.unquote(x).rstrip("/") == urllib.parse.unquote(y).rstrip("/")
    if a["loop"] or a["status"] == 0 or a["status"] >= 400: return "broken"
    if not a["hops"]: return "still_there"
    if not same(a["address"], new): return "elsewhere"
    return "long_way" if len(a["hops"]) > 1 else "for_now" if a["hops"][0]["status"] not in (301, 308) else "right"


class QuerySite:
    TABLES = ("qy_speed", "qy_moved_to", "qy_listing", "qy_fix", "qy_door", "qy_door_day", "qy_face", "qy_lookat", "qy_lookat_page")

    def __init__(s, cloud):
        s.q, s.db, s.others = cloud, cloud.db, lambda owner, who: False        # others: is there another owner or manager? (the platform's role map)
        s.db.executescript("""
        create table if not exists qy_speed(owner text, site text, day text, page text, device text, kind text, step integer, n integer, primary key(owner, site, day, page, device, kind, step));
        create table if not exists qy_moved_to(owner text, site text, old text, new text, at integer, read_at integer, state text, told text, primary key(owner, site, old));
        create table if not exists qy_listing(owner text, site text, address text, at integer, read_at integer, state text, missing text, primary key(owner, site, address));
        create table if not exists qy_who(owner text, name text, person text, primary key(owner, name));
        create table if not exists qy_fix(id integer primary key, owner text, site text, page text, part text, was text, now text, state text, by_who text, approved_by text, live_at integer, reason text, made integer, shows_from text, shows_to text);
        create table if not exists qy_face(owner text, site text, page text, title text, descr text, h1 text, lang text, primary key(owner, site, page));
        create table if not exists qy_door(ticket text primary key, owner text, address text, lang text, at integer, answer text);
        create table if not exists qy_lookat(owner text, site text, host text, at integer, primary key(owner, site, host));
        create table if not exists qy_lookat_page(owner text, site text, host text, address text, got text, primary key(owner, site, host, address));
        create table if not exists qy_door_day(owner text, day text, n integer, primary key(owner, day));""")
        cloud.site = s

    # ---- how fast it feels (39): sent by the website's own script when a visitor leaves a page
    def speed(s, key, origin, agent, body, now=None):
        t = Q._now(now); who, b = s.q._from(key, origin, agent, t), Q._small(body)
        if who and b and set(b) <= {"page", "kind_of_device", *SPEED["kinds"]} and b.get("kind_of_device") in Q.COUNTER["devices"] and isinstance(b.get("page"), str) and b["page"].startswith("/"):
            day, page = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t)), Q.clean_page(b["page"])
            if s.db.execute("select 1 from qy_visit where owner=? and site=? and day>=? and page=? limit 1", (*who, _today(t - Q.DAY), page)).fetchone():       # only a page that was counted
                for kind, x in SPEED["kinds"].items():
                    v = b.get(kind)
                    if _whole(v, 0, x["steps"][-1]): s.db.execute("insert into qy_speed values(?,?,?,?,?,?,?,1) on conflict do update set n=n+1", (*who, day, page, b["kind_of_device"], kind, next(e for e in x["steps"] if v <= e)))
        s.db.commit()

    def speeds(s, owner, site, now=None):
        """The whole website first, then its most opened pages. A figure from too few visits is no data."""
        since, by = _today(Q._now(now) - SPEED["days"] * Q.DAY), {}
        for page, kind, step, n in s.db.execute("select page, kind, step, sum(n) from qy_speed where owner=? and site=? and day>=? group by page, kind, step", (owner, site, since)):
            for p in ("", page):
                d = by.setdefault(p, {}).setdefault(kind, {}); d[step] = d.get(step, 0) + n
        out = []
        for p, kinds in by.items():
            row = {"page": p, "visits": max(sum(d.values()) for d in kinds.values())}
            for k in SPEED["kinds"]:
                v = within(k, kinds.get(k, {})); row[k] = None if v is None else {"within": v, "level": level(k, v)}
            if any(row[k] for k in SPEED["kinds"]): out.append(row)
        return sorted(out, key=lambda r: (r["page"] != "", -r["visits"], r["page"]))[:SPEED["pages"] + 1]

    def pace(s, owner, site, day):
        """The whole website's speed month by month, this month included and the newest first, and by kind of device in the last days. What came from too few visits is left out."""
        d = dt.date.fromisoformat(day); n = d.year * 12 + d.month - SPEED["months"]; first = f"{n // 12:04d}-{n % 12 + 1:02d}-01"
        def rows(col, a):
            by = {}
            for k, kind, step, m in s.db.execute(f"select {col}, kind, step, sum(n) from qy_speed where owner=? and site=? and day between ? and ? group by 1, kind, step", (owner, site, a, day)): by.setdefault(k, {}).setdefault(kind, {})[step] = m
            for k, kinds in by.items():
                got = [None if (v := within(x, kinds.get(x, {}))) is None else {"within": v, "level": level(x, v)} for x in SPEED["kinds"]]
                if any(got): yield [k, max(sum(x.values()) for x in kinds.values()), *got]
        return {"months": sorted(rows("substr(day,1,7)", first), reverse=True), "devices": sorted(rows("device", (d - dt.timedelta(days=SPEED["days"] - 1)).isoformat()), key=lambda r: (-r[1], r[0]))}

    # ---- changes from a device (through query_keep.apply)
    def _moved(s, owner, d, at, now):
        site, pairs = s.q.keep._own(owner, d["site"]), d["pairs"]
        if not isinstance(pairs, list) or not 0 < len(pairs) <= MOVED["most"]: raise Refused("too_many")
        for old, new in pairs:
            if any(not isinstance(x, str) or len(x) > Q.ROBOT["address_max"] or s.q.host_of(x) != site for x in (old, new)) or old == new: raise Refused("not_yours")
        have = {o for o, in s.db.execute("select old from qy_moved_to where owner=? and site=?", (owner, site))}
        if len(have | {o for o, _ in pairs}) > MOVED["most"]: raise Refused("plan_limit")
        s.db.executemany("insert or replace into qy_moved_to values(?,?,?,?,?,null,null,null)", [(owner, site, o, n, now) for o, n in pairs])
        return site

    def _listing(s, owner, d, at, now):
        site, a = s.q.keep._own(owner, d["site"]), d["address"]; h = s.q.host_of(a)
        if not h or "." not in h or len(a) > Q.ROBOT["address_max"] or h == site: raise Refused("bad_address")
        if set(h.split(".")[:-1]) & set(Q.ROBOT["never_labels"]): raise Refused("engine")      # a search engine's maps are looked at by a person
        if s.db.execute("select count(*) from qy_listing where owner=? and site=? and address<>?", (owner, site, a)).fetchone()[0] >= LIST["most"]: raise Refused("plan_limit")
        s.db.execute("insert or ignore into qy_listing values(?,?,?,?,null,null,'[]')", (owner, site, a, now)); s._wait(owner, h, a, "listing", now)
        return site

    def _listing_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_listing where owner=? and site=? and address=?", (owner, site, d["address"])).rowcount: raise Refused("not_found")
        return site

    def _last(s, owner, page, part, today=""):
        r = s.db.execute("select id, state, by_who, live_at from qy_fix where owner=? and page=? and part=? order by (state='undone' and (part in ('link','text') or shows_from is not null or shows_to is not null)) or coalesce(shows_to, '9')<?, id desc limit 1", (owner, page, part, today)).fetchone()      # links and sentences are undone one step at a time, the newest first
        return dict(zip(("id", "state", "by", "live_at"), r)) if r else None

    def _fix(s, owner, d, at, now):
        """A drafted fix, by a person or by LynkAssist for one. One at a time for each part of a page."""
        site, page, part = s.q.keep._own(owner, d["site"]), d["page"], d["check"]; was, to = d["before"], d["after"]
        if s.q.host_of(page) != site: raise Refused("not_yours")
        if part not in FIX["text_max"] or not isinstance(was, str) or not isinstance(to, str) or len(to) > FIX["text_max"][part] or to == was: raise Refused("not_complete")
        if part in ("data", "link", "text") and not s._proper(part, to, site): raise Refused("not_complete")
        r = s._last(owner, page, part, _today(now))
        if r and r["state"] in ("draft", "approved"): raise Refused("already_done")
        s.db.execute("insert into qy_fix(owner, site, page, part, was, now, state, by_who, made) values(?,?,?,?,?,?,'draft',?,?)", (owner, site, page, part, was, to, "LynkAssist" if d.get("assist") else s.q.keep.who, now))
        return site

    def _proper(s, part, text, site):
        """Page data is one object of the open words for page data; links lead only to own pages, from plain words, a few on one page; a sentence is known by its old words, each once, and an empty new one takes it away."""
        try: x = json.loads(text)
        except ValueError: return False
        if part == "data": return isinstance(x, dict) and x.get("@context") == "https://schema.org" and isinstance(x.get("@type"), str)
        if part == "text":
            low, high = FIX["text_letters"]
            return isinstance(x, list) and 0 < len(x) <= FIX["texts_most"] and all(isinstance(l, list) and len(l) == 2 and all(isinstance(v, str) and v == " ".join(v.split()) and len(v) <= high for v in l) and len(l[0]) >= low and l[0] != l[1] for l in x) and len({l[0] for l in x}) == len(x)
        return isinstance(x, list) and 0 < len(x) <= FIX["links_most"] and all(isinstance(l, list) and len(l) == 2 and all(isinstance(v, str) for v in l) and l[0].strip() and len(l[0]) <= FIX["link_letters"] and s.q.host_of(l[1]) == site for l in x)

    # ---- a title or description drafted by LynkAssist from a finding
    def faces(s, owner, site, pages):
        """What a finished check knows of each page's own title, description and first heading."""
        s.db.execute("delete from qy_face where owner=? and site=?", (owner, site))
        s.db.executemany("insert or ignore into qy_face values(?,?,?,?,?,?,?)", [(owner, site, p["address"], p["title"][:600], p["desc"][:1200], p["h1"][:600], p.get("lang") or "") for p in pages if p["status"] == 200 and not p["hops"] and not p["hidden"]])

    def _line(s, owner, site, page, part, now):
        """One draft, or why there is none. It says only what the page and the business's own facts say, and fits the length search shows."""
        from services.query_write import honest
        if part not in FIX["drafted"]: raise Refused("not_complete")
        r = s.db.execute("select title, descr, h1, lang from qy_face where owner=? and site=? and page=?", (owner, site, page)).fetchone()
        if not r: raise Refused("not_found")
        if not s.q.write.writer: raise Refused("no_door")
        was, (low, high) = r[0] if part == "title" else r[1], FIX["drafted"][part]
        facts = [{"name": f["name"], "value": f["value"]} for f in s.q.desk.facts(owner, site) if f["source"]]
        got = s.q.write.writer.line({"part": part, "lang": r[3], "title": r[0], "heading": r[2], "description": r[1], "facts": facts, "letters_low": low, "letters_high": high})
        text = " ".join(got["text"].split()) if got["ok"] else ""
        if not low <= len(text) <= high or text == was or honest(text, facts, " ".join(r[:3]))[1]: raise Refused("not_clear")
        s._fix(owner, {"site": site, "page": page, "check": part, "before": was, "after": text, "assist": True}, now, now)

    def _fix_ask(s, owner, d, at, now): site = s.q.keep._own(owner, d["site"]); s._line(owner, site, d["page"], d["check"], now); return site

    def propose(s, owner, now=None):
        """The week's drafts, for the findings worth most. What a person refused lately is not written again."""
        t, n, parts = Q._now(now), 0, {i: p for p, l in FIX["from_checks"].items() for i in l} | {"seldom": "title"}
        if not s.q.write.writer: return 0
        seldom = [(site, urllib.parse.urljoin(s.q._site(owner, site)["front"], x["path"]), "seldom") for site in s.q.sites(owner) for x in s.q.desk.chances(owner, site, _today(t))["seldom"][:FIX["seldom_a_week"]] if x["path"]]   # words seen often but clicked rarely: a better title for their page
        for site, page, i in seldom + s.db.execute("select site, page, id from qy_found where owner=? and state='open' order by site, place", (owner,)).fetchall():
            if i not in parts or n >= FIX["drafts_a_week"]: continue
            if s.db.execute("select 1 from qy_fix where owner=? and page=? and part=? and (state in ('draft','approved','live') or made>?)", (owner, page, parts[i], t - FIX["refused_days"] * Q.DAY)).fetchone(): continue
            try: s._line(owner, site, page, parts[i], t); n += 1
            except Refused: continue
        s.db.commit(); return n

    def _fix_move(s, owner, d, at, now):
        """Approved, live, undone or refused, each only from the state before it; never by the one who wrote it when another person can."""
        s.q.keep._own(owner, d["site"]); r, to, me = s._last(owner, d["page"], d["check"], _today(now)), d["to"], s.q.keep.who
        if not r: raise Refused("not_found")
        if to not in FIX["moves"][r["state"]] or (to == "undone" and now - r["live_at"] > FIX["undo_days"] * Q.DAY): raise Refused("wrong_state")
        if to == "approved" and s.whose(owner, r["by"]) == s.whose(owner, me) and s.others(owner, me): raise Refused("same_person")
        a, b, today = d.get("from") or None, d.get("until") or None, _today(now)
        if (a or b) and (to != "live" or not all(x is None or _day(x) and today <= x <= _today(now + FIX["days_ahead"] * Q.DAY) for x in (a, b)) or a and b and b < a): raise Refused("not_complete")
        if a: d = {**d, "starts": int(dt.datetime.fromisoformat(a + "T00:00:00+00:00").timestamp())}
        why = " ".join(str(d.get("reason") or "").split())[:300]
        if to == "refused" and not why: raise Refused("needs_reason")
        s.db.execute("update qy_fix set state=?, approved_by=case when ?='approved' then ? else approved_by end, live_at=case when ?='live' then ? else live_at end, shows_from=coalesce(?, shows_from), shows_to=coalesce(?, shows_to), reason=? where id=?", (to, to, me, to, max(now, d.get("starts", 0)), a, b, why or None, r["id"]))
        return d["site"]

    def whose(s, owner, name):
        """The person behind a name shown on a screen, also after that person changed the name; the name itself where nobody said."""
        r = s.db.execute("select person from qy_who where owner=? and name=?", (owner, name)).fetchone(); return r[0] if r else name

    def named(s, owner, person, name, user=""):
        """The name this person goes by in this business. A name somebody else goes by here, or once did, carries the username too."""
        for n in (name, f"{name} {user}".strip(), f"{name} {person}"):
            if n: s.db.execute("insert or ignore into qy_who values(?,?,?)", (owner, n, person))
            if n and s.whose(owner, n) == person: s.db.commit(); return n

    def fixes(s, owner, site): return [dict(zip(("page", "check", "before", "after", "state", "by", "approved_by", "live_at", "reason", "from", "until"), r)) for r in s.db.execute("select page, part, was, now, state, by_who, approved_by, live_at, reason, shows_from, shows_to from qy_fix where owner=? and site=? order by id", (owner, site))]

    def fix_rows(s, owner): return [{"id": f"page {i}", "kind": k, "state": st, "made_at": t, "page": p, "was": a or None, "becomes": b} for i, k, st, t, p, a, b in s.db.execute("select id, part, state, made, page, was, now from qy_fix where owner=? order by id", (owner,))]

    def shown(s, key, now=None):
        """What the website's own script puts on its pages: only words a person approved and put live, the newest for each part (42)."""
        r = s.db.execute("select owner, site from qy_key where site_key=?", (key,)).fetchone()
        if not r: return None
        out, seen, today = {}, set(), _today(Q._now(now))
        for page, part, to, state, a, b in s.db.execute("select page, part, now, state, shows_from, shows_to from qy_fix where owner=? and site=? and state in ('live','undone') order by id desc", r):
            if part not in FIX["by_script"] or (page, part) in seen or part in ("link", "text") and state == "undone": continue
            if (a or b) and (state == "undone" or today < (a or "") or today > (b or "9")): continue      # only on its own days; before and after them stands what a person approved earlier
            seen.add((page, part))                                              # an undone fix gives the page its own words back
            if state == "live": out.setdefault(urllib.parse.urlsplit(page).path or "/", {})[part] = to
        if out and (l := s.q.check.scope(*r)["apart"]): out["?"] = l                # versions of a page the changes stay away from; no page is called "?"
        return out

    # ---- old addresses after a move (44) and listings (53): read by the same polite visitor
    def _wait(s, owner, host, address, why, now): return s.db.execute("insert or ignore into qy_wait(owner, site, address, why, tries, due) values(?,?,?,?,0,?)", (owner, host, address, why, now)).rowcount

    def day(s, owner, now=None):
        """Puts in line what is due: moved addresses for 90 days and listings, each once a week."""
        t, n = Q._now(now), 0
        for site, old in s.db.execute("select site, old from qy_moved_to where owner=? and at>? and coalesce(read_at, 0)<=?", (owner, t - MOVED["watch_days"] * Q.DAY, t - MOVED["look_days"] * Q.DAY)).fetchall(): n += s._wait(owner, site, old, "moved", t)
        for a, in s.db.execute("select distinct address from qy_listing where owner=? and coalesce(read_at, 0)<=?", (owner, t - LIST["look_days"] * Q.DAY)).fetchall(): n += s._wait(owner, s.q.host_of(a), a, "listing", t)
        s.db.commit(); return n

    def take(s, x, text, now):
        o, a = x["owner"], x["address"]
        if x["why"] == "moved":
            for site, new in s.db.execute("select site, new from qy_moved_to where owner=? and old=?", (o, a)).fetchall(): s.db.execute("update qy_moved_to set state=?, read_at=? where owner=? and site=? and old=?", (look(a, new, x["answer"]), now, o, site, a))
        elif x["why"] == "listing":
            from services.query_desk import carries
            ok = x["answer"]["status"] == 200
            for site, in s.db.execute("select site from qy_listing where owner=? and address=?", (o, a)).fetchall():
                miss = [f["name"] for f in s.q.desk.facts(o, site) if not carries(f["value"], text)] if ok else []
                s.db.execute("update qy_listing set state=?, missing=?, read_at=? where owner=? and site=? and address=?", ("read" if ok else "not_read", json.dumps(miss, ensure_ascii=False), now, o, site, a))
        elif x["why"].startswith("once:"): s._looked_at(o, x["why"][5:], x["address"], x["answer"], text, now)
        elif x["why"].startswith("door:"): s._answer(x["why"][5:], x["answer"], text)

    def closed(s, owner, address, why, now):
        """The website's robots file says no: nothing is read, and that is said."""
        if why == "moved": s.db.execute("update qy_moved_to set state='closed', read_at=? where owner=? and old=?", (now, owner, address))
        elif why == "listing": s.db.execute("update qy_listing set state='not_read', read_at=? where owner=? and address=?", (now, owner, address))
        elif why.startswith("once:"): s.db.execute("update qy_lookat_page set got='{\"state\":\"closed\"}' where owner=? and address=? and site||' '||host=?", (owner, address, why[5:]))
        elif why.startswith("door:"): s.db.execute("update qy_door set answer=? where ticket=?", ('{"state":"closed"}', why[5:]))

    def moves(s, owner, site): return [{"old": o, "new": n, "state": st, "day": _today(r) if r else None, "until": _today(at + MOVED["watch_days"] * Q.DAY)} for o, n, st, r, at in s.db.execute("select old, new, state, read_at, at from qy_moved_to where owner=? and site=? order by (state is null or state in ('right','closed')), old", (owner, site))]

    def news(s, owner):
        """Old addresses that do not lead where they should, each told once until it changes."""
        bad = s.db.execute("select site, old, state from qy_moved_to where owner=? and state in ('broken','elsewhere','still_there') and coalesce(told,'')<>state order by site, old", (owner,)).fetchall()
        s.db.execute("update qy_moved_to set told=state where owner=? and state is not null", (owner,)); s.db.commit()
        return [{"website": w, "address": o, "state": st} for w, o, st in bad]

    def listings(s, owner, site): return [{"address": a, "state": st, "missing": json.loads(m), "day": _today(r) if r else None} for a, st, m, r in s.db.execute("select address, state, missing, read_at from qy_listing where owner=? and site=? order by at, address", (owner, site))]

    # ---- any website looked at once, without adding it (catalog "once")
    def _lookat(s, owner, d, at, now):
        """Its front page now, and the pages that one leads to when it was read. Off: the result goes at once."""
        R, site, a = Q.REG["once"], s.q.keep._own(owner, d["site"]), d["address"].strip(); a = a if "://" in a[:12] else "https://" + a; h = s.q.host_of(a) if len(a) <= Q.ROBOT["address_max"] else None
        if d.get("off"):
            if not h or not s.db.execute("delete from qy_lookat where owner=? and site=? and host=?", (owner, site, h)).rowcount: raise Refused("not_found")
            s._look_out(owner, site, h); return h
        if not h or "." not in h or not a.startswith(("https://", "http://")) or re.search(r"[<>'\"\s@]|:\d", a[8:]): raise Refused("bad_address")
        if set(h.split(".")[:-1]) & set(Q.ROBOT["never_labels"]) or Q.search_engine(a): raise Refused("engine")
        if h in s.q.sites(owner): raise Refused("already_done")
        if not s.q.left(owner, now) or s.db.execute("select count(*) from qy_lookat where owner=? and site=? and host<>?", (owner, site, h)).fetchone()[0] >= R["most"]: raise Refused("plan_limit")
        s._look_out(owner, site, h); u = urllib.parse.urlsplit(a); front = f"{u.scheme}://{u.netloc}/"; s.db.execute("insert or replace into qy_lookat values(?,?,?,?)", (owner, site, h, now)); s.db.execute("insert into qy_lookat_page values(?,?,?,?,null)", (owner, site, h, front)); s._wait(owner, h, front, f"once:{site} {h}", now)
        return h

    def _look_out(s, owner, site, h): s.db.execute("delete from qy_lookat_page where owner=? and site=? and host=?", (owner, site, h)); s.db.execute("delete from qy_wait where owner=? and why=?", (owner, f"once:{site} {h}"))

    def _looked_at(s, owner, key, address, a, text, now):
        site, h = key.split(" "); me = (owner, site, h)
        if not s.db.execute("select 1 from qy_lookat_page where owner=? and site=? and host=? and address=?", (*me, address)).fetchone(): return
        got = s.q.check.reader({"do": "once", "read": {"address": a["address"], "status": a["status"], "hops": 0, "html": text, "headers": a["headers"], "ms": a["ms"]}}) if a["status"] == 200 and s.q.host_of(a["address"]) == h else None
        s.db.execute("update qy_lookat_page set got=? where owner=? and site=? and host=? and address=?", (json.dumps({"state": "read", "health": got["health"], "asked": got["asked"], "ids": got["ids"]} if got else {"state": "not_read"}), *me, address))
        if not got or s.db.execute("select count(*) from qy_lookat_page where owner=? and site=? and host=?", me).fetchone()[0] > 1: return
        more = [x for x in dict.fromkeys(got["own"]) if x != address and s.q.host_of(x) == h and "?" not in x and len(x) <= Q.ROBOT["address_max"]][:Q.REG["once"]["pages"] - 1]
        for x in more:
            if s._wait(owner, h, x, f"once:{key}", now): s.db.execute("insert or ignore into qy_lookat_page values(?,?,?,?,null)", (*me, x))

    def lookats(s, owner, site):
        """Each website looked at once: pages read, its health by the same weights as an own website, and the kinds of faults with on how many pages."""
        out = []
        for h, at in s.db.execute("select host, at from qy_lookat where owner=? and site=? order by at desc, host", (owner, site)):
            l = [json.loads(g) if g else None for g, in s.db.execute("select got from qy_lookat_page where owner=? and site=? and host=?", (owner, site, h))]; read = [x for x in l if x and x["state"] == "read" and x["health"] is not None]; ids = {}
            for x in read:
                for i in x["ids"]: ids[i] = ids.get(i, 0) + 1
            n = sum(x["asked"] for x in read)
            out.append({"host": h, "day": _today(at), "of": len(l), "read": len(read), "state": "waiting" if None in l else "done" if read else "closed" if any(x["state"] == "closed" for x in l) else "not_read", "health": sum(x["health"] * x["asked"] for x in read) // n if n else None, "found": sorted(ids.items(), key=lambda x: (-x[1], x[0]))[:20]})
        return out

    # ---- the free check on an agency's own website (69)
    def ask(s, key, origin, agent, body, now=None):
        """A visitor of the agency's website asks for one page to be read. A ticket to come back with, or why not. Each check is one page of the agency's plan."""
        t = Q._now(now); who, b = s.q._from(key, origin, agent, t), Q._small(body); s.db.commit()
        if not who or not b or set(b) != {"address", "lang"} or not isinstance(b["address"], str): return None
        a = b["address"].strip(); a = a if "://" in a[:12] else "https://" + a; h = s.q.host_of(a) if len(a) <= Q.ROBOT["address_max"] else None
        if not h or "." not in h or Q.search_engine(a) or not a.startswith(("https://", "http://")): return {"state": "bad_address"}
        if len(a) > DOOR["letters"] or re.search(r"[?#;\\<>'\"\s]|%(?![89A-Fa-f][0-9A-Fa-f])|\.\.|:\d|@", a[8:]): return {"state": "bad_address"}      # a stranger never makes us send anything but the name of a page
        day = _today(t); n = s.db.execute("select n from qy_door_day where owner=? and day=?", (who[0], day)).fetchone()
        used = s.db.execute("select coalesce(sum(n),0) from qy_door_day where owner=? and substr(day,1,7)=?", (who[0], day[:7])).fetchone()[0]
        now_on = s.db.execute("select count(*) from qy_door where owner=? and at>?", (who[0], t - 60)).fetchone()[0]
        if used >= Q.REG["plans"][s.q.tier(who[0])]["pages"] * DOOR["month_pct"] // 100 or now_on >= DOOR["a_minute"]: return {"state": "later"}          # strangers never use up the month of the business
        if (n and n[0] >= DOOR["a_day"]) or not s.q.left(who[0], t): return {"state": "later"}
        k, lang = secrets.token_urlsafe(18), b["lang"] if isinstance(b["lang"], str) else "en"
        d = lookup_digest(k)
        if not s._wait(who[0], h, a, f"door:{d}", t): return {"state": "later"}            # somebody is asking for the same page right now
        s.db.execute("insert into qy_door values(?,?,?,?,?,null)", (d, who[0], a, lang, t)); s.db.execute("insert into qy_door_day values(?,?,1) on conflict do update set n=n+1", (who[0], day)); s.db.commit()
        return {"state": "wait", "ticket": k}

    def answer(s, ticket, now=None):
        """The result once, for whoever holds the ticket. Then the address and the answer are gone."""
        d = lookup_digest(str(ticket)); r = s.db.execute("select answer, at from qy_door where ticket=?", (d,)).fetchone()
        if not r or Q._now(now) - r[1] > DOOR["ticket_s"]: return None
        if r[0] is None: return {"state": "wait"}
        s.db.execute("delete from qy_door where ticket=?", (d,)); s.db.commit()
        return json.loads(r[0])

    def _answer(s, ticket, a, text):
        r = s.db.execute("select lang from qy_door where ticket=?", (ticket,)).fetchone()
        if not r: return
        got = s.q.check.reader({"do": "front", "read": {"address": a["address"], "status": a["status"], "hops": 0, "html": text, "headers": a["headers"], "ms": a["ms"]}, "most": DOOR["shown"]}) if a["status"] == 200 else None
        w = says(r[0])
        out = {"state": "done", "health": got["health"], "asked": got["asked"], "found": got["found"], "first": [{"says": w[f"qc_{i}_s"], "fix": w[f"qc_{i}_f"]} for i in got["first"] if f"qc_{i}_s" in w]} if got else {"state": "not_read"}
        s.db.execute("update qy_door set answer=? where ticket=?", (json.dumps(out, ensure_ascii=False), ticket))

    def asked(s, owner, since, until): return s.db.execute("select coalesce(sum(n),0) from qy_door_day where owner=? and day between ? and ?", (owner, since, until)).fetchone()[0]

    def tidy(s, now=None):
        t = Q._now(now); day = _today(t - Q.REG["counter"]["keep_months"] * 31 * Q.DAY)
        n = sum(s.db.execute(f"delete from {x} where day<?", (day,)).rowcount for x in ("qy_speed", "qy_door_day"))
        for o, w, h in s.db.execute("select owner, site, host from qy_lookat where at<?", (t - Q.REG["once"]["days"] * Q.DAY,)).fetchall(): s.db.execute("delete from qy_lookat where owner=? and site=? and host=?", (o, w, h)); s._look_out(o, w, h)
        s.db.execute("delete from qy_door where at<?", (t - DOOR["ticket_s"],)); s.db.commit(); return n

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))


_SAYS = {}


def says(lang):
    """The checks' own words in the visitor's language, English where there is none."""
    l = next((x for x in (lang, lang.split("-")[0]) if x.replace("-", "").isalnum() and os.path.exists(os.path.join(WORDS, "i18n", f"{x}.json"))), "en")
    if l not in _SAYS:
        with open(os.path.join(WORDS, "strings.en.json"), encoding="utf-8") as f: w = json.load(f)
        if l != "en":
            with open(os.path.join(WORDS, "i18n", f"{l}.json"), encoding="utf-8") as f: d = json.load(f); w = {**w, **d["texts"]}
        _SAYS[l] = w
    return _SAYS[l]
