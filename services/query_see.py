"""LynkQuery's whole picture in the cloud (rules: catalog/query.v1.json see, logs, news): all websites of a business at a glance, notes on
days, the words by which a business judges how assistants speak of it, the robots' own published addresses, and telling search engines that
a page changed. Every figure is a total; no data is None, never 0."""
import datetime as dt
import html
import hashlib
import ipaddress
import collections
import json
import re
import secrets
import urllib.parse

from services import query as Q
from services.query_check import COSTS, in_group
from services.query_keep import Refused, _day, _today, fault, norm

# a page that answers by itself, as query.py keeps its answer
PAGE = "coalesce(json_extract(answer,'$.closed_by_robots'),0)=0 and coalesce(json_extract(answer,'$.file'),0)=0"
OPEN = PAGE + " and json_extract(answer,'$.status')=200 and coalesce(json_extract(answer,'$.hops'),0)=0"
SEE, LISTS = Q.REG["see"], Q.REG["logs"]["lists"]

class QuerySee:
    TABLES = ("qy_view", "qy_view_seen", "qy_bunch", "qy_apart", "qy_aim", "qy_mark", "qy_writing", "qy_tone", "qy_way", "qy_tell", "qy_told_page", "qy_tell_wait", "qy_ad_result", "qy_half", "qy_watched", "qy_round", "qy_matter")

    def __init__(s, cloud, engines=None):
        s.q, s.db, s.engines = cloud, cloud.db, engines
        s.db.executescript("""
        create table if not exists qy_mark(owner text, site text, day text, text text, primary key(owner, site, day, text));
        create table if not exists qy_bunch(owner text, site text, name text, begins text, primary key(owner, site, name));
        create table if not exists qy_matter(owner text, site text, word text, level text, primary key(owner, site, word)) without rowid;
        create table if not exists qy_round(owner text, site text, what text, reached integer, day text, first integer, primary key(owner, site, what, reached)) without rowid;
        create table if not exists qy_watched(owner text, site text, what text, way text, least integer, value integer, since text, primary key(owner, site, what, way)) without rowid;
        create table if not exists qy_half(owner text, site text, name text, day text, change text, leave text, answer text, low integer, high integer, primary key(owner, site, name));
        create table if not exists qy_view(owner text, site text, list text, name text, chosen text, primary key(owner, site, list, name)) without rowid;
        create table if not exists qy_view_seen(owner text, site text, list text, name text, day text, was text, keys text, came text, gone text, came_n integer, gone_n integer, primary key(owner, site, list, name)) without rowid;
        create table if not exists qy_aim(owner text, site text, word text, page text, primary key(owner, site, word)) without rowid;
        create table if not exists qy_apart(owner text, site text, term text, primary key(owner, site, term));
        create table if not exists qy_writing(owner text, site text, word text, month text, page text, who text, done text, note text not null default '', primary key(owner, site, word));
        create table if not exists qy_tone(owner text, site text, word text, good integer, primary key(owner, site, word));
        create table if not exists qy_ad_result(id integer primary key, owner text, site text, day text, clicks integer, cost integer, orders integer, expected integer);
        create table if not exists qy_way(owner text, site text, day text, came text, page text, n integer, primary key(owner, site, day, came, page));
        create table if not exists qy_robot(name text, read_at integer, ranges text, primary key(name));
        create table if not exists qy_tell(owner text, site text, key text, on_now integer, state text, told_at integer, primary key(owner, site));
        create table if not exists qy_told_page(owner text, site text, address text, print text, primary key(owner, site, address));
        create table if not exists qy_tell_wait(owner text, site text, address text, primary key(owner, site, address));""")
        cloud.see = s

    # ---- changes from a device (through query_keep.apply)
    def _mark(s, owner, d, at, now):
        site, text = s.q.keep._own(owner, d["site"]), " ".join(d["text"].split())
        if not text or len(text) > SEE["note_letters"] or not _day(d["day"]) or d["day"] > _today(now): raise Refused("not_complete")
        if s.db.execute("select count(*) from qy_mark where owner=? and site=?", (owner, site)).fetchone()[0] >= SEE["notes_most"]: raise Refused("plan_limit")
        s.db.execute("insert or ignore into qy_mark values(?,?,?,?)", (owner, site, d["day"], text))
        return site

    def _mark_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_mark where owner=? and site=? and day=? and text=?", (owner, site, d["day"], d["text"])).rowcount: raise Refused("not_found")
        return site

    def _writing(s, owner, d, at, now):
        """A page to write for a word, in a month; page: its path once it is written, else empty."""
        W, site, word, month, page = Q.REG["to_write"], s.q.keep._own(owner, d["site"]), norm(d["word"]) if isinstance(d["word"], str) and not fault(d["word"]) else "", d["month"], d["page"]; old = s.db.execute("select month from qy_writing where owner=? and site=? and word=?", (owner, site, word)).fetchone()
        n = lambda m: int(m[:4]) * 12 + int(m[5:7]); today = _today(now)
        if not word or not isinstance(month, str) or not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month) or (not (old and old[0] == month) and not 0 <= n(month) - n(today) <= W["months"]) or not isinstance(page, str) or (page and not page.startswith("/")) or len(page) > Q.COUNTER["page_max"] or not isinstance(note := d.get("note", ""), str) or len(note) > W["note_max"]: raise Refused("not_complete")
        if not old and s.db.execute("select count(*) from qy_writing where owner=? and site=?", (owner, site)).fetchone()[0] >= W["most"]: raise Refused("plan_limit")
        s.db.execute("insert into qy_writing values(?,?,?,?,?,?,?,?) on conflict do update set month=excluded.month, note=excluded.note, done=case when excluded.page='' then null when page=excluded.page then done else excluded.done end, page=excluded.page", (owner, site, word, month, page, s.q.keep.by, Q.time.strftime("%Y-%m-%d", Q.time.gmtime(at)) if page else None, " ".join(note.split()))); return site

    def _writing_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_writing where owner=? and site=? and word=?", (owner, site, d["word"])).rowcount: raise Refused("not_found")
        return site

    def writing(s, owner, site): return [dict(zip(("word", "month", "page", "who", "note"), r)) for r in s.db.execute("select word, month, page, who, note from qy_writing where owner=? and site=? order by month, word", (owner, site))]

    # ---- a business's own groups of pages (catalog "page_groups")
    def _bunch(s, owner, d, at, now):
        G, site = Q.REG["page_groups"], s.q.keep._own(owner, d["site"]); name = " ".join(d["name"].split()); l = list(dict.fromkeys(b.strip() for b in d["begins"])) if isinstance(d["begins"], list) else []
        if not name or len(name) > Q.REG["hard"]["tag_letters"] or not l or len(l) > G["begins_most"] or any(not b.removeprefix("=").removeprefix("-" if b[:1] != "=" else "").startswith("/") or len(b) > G["letters"] or " " in b for b in l) or not any(b[0] != "-" for b in l): raise Refused("not_complete")
        if s.db.execute("select count(*) from qy_bunch where owner=? and site=? and name<>?", (owner, site, name)).fetchone()[0] >= G["most"]: raise Refused("plan_limit")
        s.db.execute("insert or replace into qy_bunch values(?,?,?,?)", (owner, site, name, json.dumps(l))); s.q.keep.anew(owner, site); return site

    def _view(s, owner, d, at, now):
        """The filters of one list under a name (catalog "views"): only what a person chose, never what the list showed."""
        R, site = Q.REG["views"], s.q.keep._own(owner, d["site"]); name = " ".join(d["name"].split()); ids, v = R["lists"].get(d["list"]), d["set"]
        if not ids or not name or len(name) > R["name_letters"] or not isinstance(v, dict) or not v or any(k not in ids or not isinstance(x, str) or not x.strip() or len(x) > R["value_letters"] for k, x in v.items()): raise Refused("not_complete")
        if s.db.execute("select count(*) from qy_view where owner=? and site=? and not (list=? and name=?)", (owner, site, d["list"], name)).fetchone()[0] >= R["most"]: raise Refused("plan_limit")
        old = s.db.execute("select chosen from qy_view where owner=? and site=? and list=? and name=?", (owner, site, d["list"], name)).fetchone()
        if old and json.loads(old[0]) != v: s._view_unseen(owner, site, d["list"], name)                           # other filters: what fitted before says nothing now
        s.db.execute("insert or replace into qy_view values(?,?,?,?,?)", (owner, site, d["list"], name, json.dumps(v))); return site

    def _view_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_view where owner=? and site=? and list=? and name=?", (owner, site, d["list"], d["name"])).rowcount: raise Refused("not_found")
        s._view_unseen(owner, site, d["list"], d["name"])
        return site

    def _view_unseen(s, owner, site, l, name): s.db.execute("delete from qy_view_seen where owner=? and site=? and list=? and name=?", (owner, site, l, name))

    def _view_tell(s, owner, d, at, now):
        """Being told each week what newly fits a kept filter: a person switches it on or off. The first count is no news."""
        site = s.q.keep._own(owner, d["site"])
        if not isinstance(d["on"], bool): raise Refused("not_complete")
        if not s.db.execute("select 1 from qy_view where owner=? and site=? and list=? and name=?", (owner, site, d["list"], d["name"])).fetchone(): raise Refused("not_found")
        if not d["on"]: s._view_unseen(owner, site, d["list"], d["name"]); return site
        keys = s._view_keys(d["keys"]); s.db.execute("insert or ignore into qy_view_seen values(?,?,?,?,?,'',?,'[]','[]',0,0)", (owner, site, d["list"], d["name"], _today(now), json.dumps(keys))); return site

    def _view_keys(s, l):
        T = Q.REG["views"]["told"]
        if not isinstance(l, list) or any(not isinstance(x, str) or not x.strip() or len(x) > T["key_letters"] for x in l): raise Refused("not_complete")
        if len(l) > T["keys"]: raise Refused("too_many")
        return sorted(set(l))

    def _view_seen(s, owner, d, at, now):
        """What fits now, from the first device of the team that opens after a week. A second device in the same week changes nothing."""
        T, site, today, key = Q.REG["views"]["told"], s.q.keep._own(owner, d["site"]), _today(now), (owner, d["site"], d["list"], d["name"]); keys = s._view_keys(d["keys"])
        old = s.db.execute("select day, keys from qy_view_seen where owner=? and site=? and list=? and name=?", (owner, site, d["list"], d["name"])).fetchone()
        if not old: raise Refused("not_found")
        if (dt.date.fromisoformat(today) - dt.date.fromisoformat(old[0])).days < T["days"]: return site
        had = json.loads(old[1]); came, gone = [x for x in keys if x not in set(had)], [x for x in had if x not in set(keys)]
        s.db.execute("update qy_view_seen set day=?, was=?, keys=?, came=?, gone=?, came_n=?, gone_n=? where owner=? and site=? and list=? and name=?", (today, old[0], json.dumps(keys), json.dumps(came[:T["names"]]), json.dumps(gone[:T["names"]]), len(came), len(gone), owner, site, d["list"], d["name"])); return site

    def views(s, owner, site):
        seen = {(a, b): {"day": day, "was": was, "came": json.loads(c), "gone": json.loads(g), "came_n": cn, "gone_n": gn} for a, b, day, was, c, g, cn, gn in s.db.execute("select list, name, day, was, came, gone, came_n, gone_n from qy_view_seen where owner=? and site=?", (owner, site))}
        return [{"list": a, "name": b, "set": json.loads(c), **({"seen": seen[(a, b)]} if (a, b) in seen else {})} for a, b, c in s.db.execute("select list, name, chosen from qy_view where owner=? and site=? order by name, list", (owner, site))]

    def _aim(s, owner, d, at, now):
        """The own page a followed word should lead to; an empty page takes the wish back."""
        site, word, page = s.q.keep._own(owner, d["site"]), norm(d["word"]), d["page"]
        if not s.db.execute("select 1 from qy_word where owner=? and site=? and word=?", (owner, site, word)).fetchone(): raise Refused("not_found")
        if not isinstance(page, str) or (page and not page.startswith("/")) or len(page) > Q.COUNTER["page_max"]: raise Refused("not_complete")
        if page: s.db.execute("insert or replace into qy_aim values(?,?,?,?)", (owner, site, word, page))
        else: s.db.execute("delete from qy_aim where owner=? and site=? and word=?", (owner, site, word))
        s.q.keep.anew(owner, site); return site

    # ---- figures a business wants to be told about (catalog "watches")
    def _figure(s, owner, site, what, t):
        one = lambda sql, *a: s.db.execute(sql, a).fetchone(); day = lambda n: Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t - n * Q.DAY))
        if what == "health": return (one("select health from qy_run where owner=? and site=? and health is not null order by ended desc, id desc limit 1", owner, site) or [None])[0]
        if what == "faults": return one("select count(*) from qy_found where owner=? and site=? and state='open'", owner, site)[0] if one("select 1 from qy_run where owner=? and site=? and health is not null", owner, site) else None
        if what == "visits": return one("select coalesce(sum(visits),0) from qy_visit where owner=? and site=? and day between ? and ?", owner, site, day(28), day(1))[0] if one("select 1 from qy_visit where owner=? and site=? and day<=?", owner, site, day(28)) else None
        return (one("select sites from qy_linkline where owner=? and site=? and of='' order by day desc limit 1", owner, site) or [None])[0]

    def _watching(s, owner, d, at, now):
        site, W, n = s.q.keep._own(owner, d["site"]), Q.REG["watches"], d["least"]
        if d["what"] not in W["figures"] or d["way"] not in W["ways"]: raise Refused("not_complete")
        if n is None:
            if not s.db.execute("delete from qy_watched where owner=? and site=? and what=? and way=?", (owner, site, d["what"], d["way"])).rowcount: raise Refused("not_found")
            return site
        if type(n) is not int or not 0 <= n <= W["highest"]: raise Refused("not_complete")
        if s.db.execute("select count(*) from qy_watched where owner=? and site=? and not (what=? and way=?)", (owner, site, d["what"], d["way"])).fetchone()[0] >= W["most"]: raise Refused("plan_limit")
        s.db.execute("insert or replace into qy_watched values(?,?,?,?,?,null,null)", (owner, site, d["what"], d["way"], n)); s._watched(owner, site, now); return site

    def _watched(s, owner, site, t):
        today = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t))
        for what, way, n, since in s.db.execute("select what, way, least, since from qy_watched where owner=? and site=?", (owner, site)).fetchall():
            v = s._figure(owner, site, what, t); over = v is not None and (v < n if way == "below" else v > n)
            s.db.execute("update qy_watched set value=?, since=? where owner=? and site=? and what=? and way=?", (v, (since or today) if over else since if v is None else None, owner, site, what, way))

    def _round_day(s, owner, site, t):
        """The highest round number of visits this website reached, once each (catalog "rounds")."""
        L = Q.REG["rounds"]; day = lambda n: Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t - n * Q.DAY)); one = lambda sql, *a: s.db.execute(sql, a).fetchone()
        if not one("select 1 from qy_visit where owner=? and site=? and day<=?", owner, site, day(28)): return
        for what in L["figures"]:
            n = one("select coalesce(sum(visits),0) from qy_visit where owner=? and site=? and day between ? and ?" + (" and source='search'" if what == "search" else ""), owner, site, day(28), day(1))[0]; top = max((x for x in L["steps"] if x <= n), default=None)
            had = one("select max(reached) from qy_round where owner=? and site=? and what=?", owner, site, what)[0]
            if had is None: s.db.execute("insert into qy_round values(?,?,?,?,?,1)", (owner, site, what, top or 0, day(1)))
            elif top and top > had: s.db.execute("insert into qy_round values(?,?,?,?,?,0)", (owner, site, what, top, day(1)))

    def rounds(s, owner, site): return [list(r) for r in s.db.execute("select what, reached, day, first from qy_round where owner=? and site=? and reached>0 order by day desc, reached desc, what limit ?", (owner, site, Q.REG["rounds"]["shown"]))]

    def watch_day(s, owner, t):
        for site, in s.db.execute("select site from qy_site where owner=?", (owner,)).fetchall(): s._round_day(owner, site, t)
        for site, in s.db.execute("select distinct site from qy_watched where owner=?", (owner,)).fetchall(): s._watched(owner, site, t)
        s.db.commit()

    def watched(s, owner, site): return [dict(zip(("what", "way", "least", "value", "since"), r)) for r in s.db.execute("select what, way, least, value, since from qy_watched where owner=? and site=? order by what, way", (owner, site))]

    def _matter(s, owner, d, at, now):
        """How important a followed word is, by the business's own word; the usual takes it back."""
        site, word, level = s.q.keep._own(owner, d["site"]), norm(d["word"]), d["level"]
        if not s.db.execute("select 1 from qy_word where owner=? and site=? and word=?", (owner, site, word)).fetchone(): raise Refused("not_found")
        if level not in Q.REG["matter"]["levels"]: raise Refused("not_complete")
        if level == "usual": s.db.execute("delete from qy_matter where owner=? and site=? and word=?", (owner, site, word))
        else: s.db.execute("insert or replace into qy_matter values(?,?,?,?)", (owner, site, word, level))
        return site

    def matters(s, owner, site): return dict(s.db.execute("select word, level from qy_matter where owner=? and site=? order by word", (owner, site)))

    def aims(s, owner, site): return dict(s.db.execute("select word, page from qy_aim where owner=? and site=? order by word", (owner, site)))

    def _apart(s, owner, d, at, now):
        """A group of words hidden from the list, or brought back; the words themselves stay as they are."""
        site, term = s.q.keep._own(owner, d["site"]), norm(d["term"])
        if not term or len(term) > 80 or type(d["on"]) is not bool: raise Refused("not_complete")
        if d["on"] and s.db.execute("select count(*) from qy_apart where owner=? and site=?", (owner, site)).fetchone()[0] >= 200: raise Refused("plan_limit")
        s.db.execute("insert or ignore into qy_apart values(?,?,?)" if d["on"] else "delete from qy_apart where owner=? and site=? and term=?", (owner, site, term)); return site

    # ---- a change tried on half of the alike pages (catalog "halves")
    def _half(s, owner, d, at, now):
        """A person changed one half of a group today; the other half stays as it is. No pages: not followed any more."""
        site, name, a, b = s.q.keep._own(owner, d["site"]), d["name"], d["change"], d["leave"]; least, most = Q.REG["proof"]["min_pages"], Q.REG["halves"]["pages_most"]
        r = s.db.execute("select begins from qy_bunch where owner=? and site=? and name=?", (owner, site, name if isinstance(name, str) else "")).fetchone(); had = s.db.execute("select answer from qy_half where owner=? and site=? and name=?", (owner, site, name if isinstance(name, str) else "")).fetchone()
        if a == b == []:
            if not had: raise Refused("not_found")
            s.db.execute("delete from qy_half where owner=? and site=? and name=?", (owner, site, name)); return site
        if not r: raise Refused("not_found")
        if had and had[0] is None: raise Refused("already_done")
        begins = json.loads(r[0])
        if any(not isinstance(l, list) or not least <= len(l) <= most or any(not isinstance(p, str) or not in_group(begins, p) or len(p) > Q.COUNTER["page_max"] for p in l) for l in (a, b)) or len({*a, *b}) != len(a) + len(b): raise Refused("not_complete")
        s.db.execute("insert or replace into qy_half values(?,?,?,?,?,?,null,null,null)", (owner, site, name, _today(at), json.dumps(a), json.dumps(b))); return site

    def tries(s, owner, site):
        return [{"name": n, "day": d, "change": json.loads(a), "leave": json.loads(b), "answer": x, "low": lo, "high": hi} for n, d, a, b, x, lo, hi in s.db.execute("select name, day, change, leave, answer, low, high from qy_half where owner=? and site=? order by day desc, name", (owner, site))]

    def halves(s, owner, site, today):
        """The pages of each own group with their visits in the 28 days before today, most visited first; only groups big enough to be shared in two."""
        def count():
            H, l = Q.REG["halves"], [(n, json.loads(b)) for n, b in s.db.execute("select name, begins from qy_bunch where owner=? and site=? order by name", (owner, site))]; out = {}
            if not l: return out
            d = dt.date.fromisoformat(today); day = lambda n: (d - dt.timedelta(days=n)).isoformat()
            for p, v in s.db.execute("select page, sum(visits) v from qy_visit where owner=? and site=? and day between ? and ? group by page having v>0 order by v desc, page", (owner, site, day(H["days"]), day(1))):
                for n, b in l:
                    if in_group(b, p) and len(out.setdefault(n, [])) < 2 * H["pages_most"]: out[n].append([p, v])
            return {n: x for n, x in out.items() if len(x) >= 2 * Q.REG["proof"]["min_pages"]}
        return s.q.keep.known(owner, site, "halves", today, count)

    def prove_halves(s, owner, site, now):
        """28 days after the change: both halves before and after, by the same rule as every other proof."""
        n, W = 0, Q.REG["halves"]["days"]; today = _today(now)
        for x in s.tries(owner, site):
            d = dt.date.fromisoformat(x["day"]); day = lambda k: (d + dt.timedelta(days=k)).isoformat()
            if x["answer"] or today < day(W): continue
            sums = lambda a, b: dict(s.db.execute("select page, sum(visits) from qy_visit where owner=? and site=? and day>=? and day<? group by page", (owner, site, a, b))); was, then = sums(day(-W), x["day"]), sums(x["day"], day(W))
            pairs = lambda l: [{"before": was[p], "after": then.get(p, 0)} for p in l if was.get(p)]
            r = s.q.check.reader({"do": "proof", "changed": pairs(x["change"]), "same": pairs(x["leave"])})
            if r: s.db.execute("update qy_half set answer=?, low=?, high=? where owner=? and site=? and name=?", ("few" if r.get("why") == "too_few_pages" else r["answer"], r["low_pct"], r["high_pct"], owner, site, x["name"])); n += 1
        s.db.commit(); return n

    def _bunch_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_bunch where owner=? and site=? and name=?", (owner, site, d["name"])).rowcount: raise Refused("not_found")
        s.db.execute("delete from qy_half where owner=? and site=? and name=?", (owner, site, d["name"]))
        s.db.execute("update qy_limit set part='' where owner=? and site=? and part=?", (owner, site, d["name"]))
        s.db.execute("update qy_goal set gone=1, at=? where owner=? and site=? and kind='group' and word=?", (at, owner, site, d["name"]))
        for r in s.db.execute("select id from qy_rule where owner=? and site=? and part=?", (owner, site, "group:" + d["name"])).fetchall(): s.db.execute("delete from qy_taken where owner=? and site=? and rule=?", (owner, site, r[0])); s.db.execute("delete from qy_rule where id=?", r); s.db.execute("delete from qy_rulehit where owner=? and site=? and rule=?", (owner, site, r[0]))
        s.q.keep.anew(owner, site); return site

    def bunches(s, owner, site, today, hour=None):
        """Each own group with its pages, visits in 28 days and in the 28 before, visits from search and things to fix. before, search: None when it is not known.
        hour: for a screen that asks again and again; the visits of a big website are then added up once an hour."""
        l = [(n, json.loads(b)) for n, b in s.db.execute("select name, begins from qy_bunch where owner=? and site=? order by name", (owner, site))]
        if not l: return []
        me, of = (owner, site), lambda a: urllib.parse.urlsplit(a).path or "/"
        got = {n: {"name": n, "begins": b, "pages": 0, "visits": 0, "before": 0, "search": 0, "faults": 0, "month": 0, "asked": 0, "lost": 0} for n, b in l}
        def add(path, **f):
            for n, b in l:
                if in_group(b, path):
                    for k, v in f.items(): got[n][k] += v
        all_pages = s.db.execute("select address from qy_page where owner=? and site=? and json_extract(answer,'$.status')=200", me).fetchall()
        for a, in all_pages: add(of(a), pages=1)
        for p, n in s.db.execute("select page, count(*) from qy_found where owner=? and site=? and state='open' and page like 'http%' group by page", me): add(of(p), faults=n)
        for p, n in s.db.execute("select path, asked from qy_weight where owner=? and site=?", me): add(p, asked=n)
        for p, v, a in s.db.execute("select page, level, about from qy_found where owner=? and site=? and state='open' and page like 'http%'", me): add(of(p), lost=COSTS[v] * json.loads(a).get("same", 1))
        for x in got.values(): n, lost = x.pop("asked"), x.pop("lost"); x["health"] = (n - min(n, lost)) * 100 // n if n else None      # the same sum as the health of the whole website
        count = lambda: s._bunch_visits(owner, site, today, l); big = hour is not None and len(all_pages) > Q.REG["screen"]["pages_shown"]
        for n, v in (s.q.keep.known(owner, site, "bunches", f"{today} {hour}", count) if big else count()).items(): got[n].update(v)
        return list(got.values())

    def fading(s, owner, site, today):
        """Own pages that lose visits stretch after stretch (catalog "fading"), worked out once a day: {"all": n, "rows": [[path, [visits of each stretch, the oldest first], {"links": own pages that name it without a link, "words": words that brought fewer visits: [word, now, before]}]]}. None: not every day was counted."""
        return s.q.keep.known(owner, site, "fading", today, lambda: s._fading(owner, site, today))

    def _fading(s, owner, site, today):
        F, d = Q.REG["fading"], dt.date.fromisoformat(today); day = lambda n: (d - dt.timedelta(days=n)).isoformat(); n, k = F["days"], F["times"]      # whole days: up to yesterday
        first = s.db.execute("select min(day) from qy_visit where owner=? and site=?", (owner, site)).fetchone()[0]
        if first is None or first > day(n * k) or s.q.rest.unsure(day(n * k), day(1)): return None
        def steps(back):
            spans = [(day(back + n * (i + 1)), day(back + n * i + 1)) for i in reversed(range(k))]
            return {r[0]: list(r[1:]) for r in s.db.execute("select page, " + ", ".join("sum(case when day between ? and ? then visits else 0 end)" for _ in spans) + " from qy_visit where owner=? and site=? and day between ? and ? group by page", (*[x for p in spans for x in p], owner, site, spans[0][0], spans[-1][1]))}
        falls = lambda v: all(a > b for a, b in zip(v, v[1:]))
        l = [(p, v) for p, v in steps(0).items() if v[0] >= F["least"] and falls(v) and (v[0] - v[-1]) * 100 >= F["fall_pct"] * v[0]]
        if l and first <= day(F["year"] + n * k): old = steps(F["year"]); l = [(p, v) for p, v in l if not (p in old and falls(old[p]))]
        shut = {urllib.parse.urlsplit(a).path or "/" for a, in s.db.execute("select address from qy_page where owner=? and site=? and json_extract(answer,'$.status')<>200", (owner, site))}
        l = sorted((x for x in l if x[0] not in shut), key=lambda x: (x[1][-1] - x[1][0], x[0])); 
        front, many = s.q._site(owner, site)["front"].rstrip("/"), lambda sql, *a: [list(r) for r in s.db.execute(sql, a)]
        help = lambda p: {"links": [[urllib.parse.urlsplit(a).path or "/", w] for a, w in many("select address, words from qy_inside where owner=? and site=? and target=? order by address limit ?", owner, site, front + p, F["help"])],
                          "words": many("select word, sum(case when day>=? then clicks else 0 end) n, sum(case when day<? then clicks else 0 end) o from qy_shown where owner=? and site=? and page=? and day between ? and ? group by word having o-n>=? order by o-n desc, word limit ?", day(n), day(n), owner, site, front + p, day(2 * n), day(1), F["word_least"], F["help"])}
        return {"all": len(l), "rows": [[p, v, help(p)] for p, v in l[:F["shown"]]]}

    def _bunch_visits(s, owner, site, today, l):
        me, d = (owner, site), dt.date.fromisoformat(today); day = lambda n: (d - dt.timedelta(days=n)).isoformat(); got = {n: {"visits": 0, "before": 0, "search": 0, "month": 0} for n, _ in l}
        def add(path, **f):
            for n, b in l:
                if in_group(b, path):
                    for k, v in f.items(): got[n][k] += v
        for p, month, new, old in s.db.execute("select page, sum(case when day>=? then visits else 0 end), sum(case when day>=? then visits else 0 end), sum(case when day<? then visits else 0 end) from qy_visit where owner=? and site=? and day between ? and ? group by page", (today[:8] + "01", day(27), day(27), *me, day(55), today)): add(p, visits=new, before=old, month=month)
        S = s.q.keep._spans(owner, site, today); first = s.db.execute("select min(day) from qy_visit where owner=? and site=?", me).fetchone()[0]
        for p, n in s.db.execute("select page, sum(clicks) from qy_shown where owner=? and site=? and day between ? and ? group by page", (*me, *S["now"])) if "now" in S else (): add(urllib.parse.urlsplit(p).path or "/", search=n)
        for x in got.values():
            if first is None: x["month"] = None
            if first is None or first > day(55): x["before"] = None
            if "now" not in S: x["search"] = None
        return got

    def _tone(s, owner, d, at, now):
        site, w = s.q.keep._own(owner, d["site"]), " ".join(d["word"].split())
        if not w or len(w) > SEE["tone_letters"] or type(d["good"]) is not bool: raise Refused("not_complete")
        if s.db.execute("select count(*) from qy_tone where owner=? and site=? and word<>?", (owner, site, w)).fetchone()[0] >= SEE["tone_most"]: raise Refused("plan_limit")
        s.db.execute("insert or replace into qy_tone values(?,?,?,?)", (owner, site, w, int(d["good"])))
        return site

    def _tone_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_tone where owner=? and site=? and word=?", (owner, site, d["word"])).rowcount: raise Refused("not_found")
        return site

    def _announce(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if type(d["on"]) is not bool: raise Refused("not_complete")
        s.key(owner, site); s.db.execute("update qy_tell set on_now=?, state='' where owner=? and site=?", (int(d["on"]), owner, site))
        if not d["on"]: s.db.execute("delete from qy_tell_wait where owner=? and site=?", (owner, site))
        return site

    def _ad_result(s, owner, d, at, now):
        """What a finished ad really did: whole numbers, money in minor units, for this business's own next forecast only."""
        site, c, m, o, e = s.q.keep._own(owner, d["site"]), d["clicks"], d["cost"], d["orders"], d["expected"]
        if any(type(x) is not int or x < 0 for x in (c, m, o)) or not c or o > c or not (e is None or type(e) is int and e >= 0) or not _day(d["day"]) or d["day"] > _today(now): raise Refused("not_complete")
        if s.db.execute("select count(*) from qy_ad_result where owner=? and site=?", (owner, site)).fetchone()[0] >= Q.REG["more"]["results_most"]: raise Refused("plan_limit")
        s.db.execute("insert into qy_ad_result(owner, site, day, clicks, cost, orders, expected) values(?,?,?,?,?,?,?)", (owner, site, d["day"], c, m, o, e))
        return site

    # ---- reading
    def ad_results(s, owner, site): return [dict(zip(("day", "clicks", "cost", "orders", "expected"), r)) for r in s.db.execute("select day, clicks, cost, orders, expected from qy_ad_result where owner=? and site=? order by day, id", (owner, site))]

    def link_facts(s, owner, site):
        """Of each website that links here, as far as the public copy shows it: whether it is a popular one, whether a page title of it holds a
        word the business follows, and whether at least one of its links counts for search engines."""
        s.q._site(owner, site); words = [w for w, in s.db.execute("select word from qy_word where owner=? and site=?", (owner, site))]
        topic = {a for w in words for a, in s.db.execute("select site from qy_open_title where word=?", (w,))}
        return [{"site": a, "popular": bool((b := s.q.rivals.band(a)) and b["band"]), "topic": a in topic, "counts": bool(c)} for a, c in s.db.execute("select from_site, max(counts) from qy_open_link where to_site=? and gone is null group by from_site order by from_site limit 1000", (site,))]

    def marks(s, owner, site): return [{"day": a, "text": b} for a, b in s.db.execute("select day, text from qy_mark where owner=? and site=? order by day desc, text", (owner, site))]
    def tones(s, owner, site): return [{"word": a, "good": bool(b)} for a, b in s.db.execute("select word, good from qy_tone where owner=? and site=? order by good desc, word", (owner, site))]

    def ways(s, owner, site, since, until):
        """Steps from page to page, from the smallest group up; nobody's own walk is ever put together."""
        return [{"from": a, "to": b, "n": n} for a, b, n in s.db.execute("select came, page, sum(n) from qy_way where owner=? and site=? and day between ? and ? group by came, page having sum(n)>=? order by sum(n) desc, came, page", (owner, site, since, until, Q.REG["privacy"]["min_group"]))]

    def flow(s, owner, site, since, until):
        """Pages opened, visits that began on each, and steps from it to another own page, as totals; None where nothing was counted."""
        pages = {p: [p, v, b, 0] for p, v, b in s.db.execute("select page, sum(views), sum(visits) from qy_visit where owner=? and site=? and day between ? and ? group by page", (owner, site, since, until))}
        if not pages: return None
        for p, n in s.db.execute("select came, sum(n) from qy_way where owner=? and site=? and day between ? and ? group by came", (owner, site, since, until)):
            if p in pages: pages[p][3] = n
        l = sorted((x for x in pages.values() if x[0] != "/*"), key=lambda x: (-x[1], x[0]))
        return {"views": sum(x[1] for x in pages.values()), "visits": sum(x[2] for x in pages.values()), "pages": l[:Q.REG["table"]["flow_pages"]]}

    def overview(s, owner, now=None):
        """Every website in one row: health of the last check, visits of the last 28 days beside the 28 before, and followed words that moved by the business's limit."""
        today = dt.date.fromisoformat(_today(Q._now(now))); day = lambda n: (today - dt.timedelta(days=n)).isoformat()
        limits, out = dict(s.db.execute("select site, places from qy_limit where owner=?", (owner,))), []
        for site in sorted(s.q.sites(owner)):
            r = s.db.execute("select health from qy_run where owner=? and site=? and ended is not null and pages>0 order by id desc limit 1", (owner, site)).fetchone()
            seen = lambda a, b: s.db.execute("select sum(visits) from qy_visit where owner=? and site=? and day between ? and ?", (owner, site, a, b)).fetchone()[0]
            up, down = s.q.keep.known(owner, site, "updown", today.isoformat(), lambda: s._updown(owner, site, limits.get(site, Q.REG["news"]["limit"]) * 10, day(28)))
            out.append({"site": site, "health": r[0] if r else None, "visits": seen(day(27), day(0)), "before": seen(day(55), day(28)), "up": up, "down": down})
        return out

    def across(s, owner, names, today):
        """The followed words of all own websites a person may see in one list, those with most visits first, with the totals of each website, and
        the words for which two or more own websites are shown, so they stand in each other's way. None with one website."""
        W, K = Q.REG["across"], s.q.keep; names = sorted(names); by = {}
        if len(names) < 2: return None
        for x, w in K.followed(owner, still=True):
            if x in names: by.setdefault(x, []).append(w)
        def one(site, words):
            had = {w: b or 0 for w, _, b in K.shown(owner, site, today)}; back = (dt.date.fromisoformat(today) - dt.timedelta(days=28)).isoformat(); a, b = K.standing(owner, site, words, today), K.standing(owner, site, words, back)
            return [[w, a.get(w), b.get(w), had.get(w, 0)] for w in words]
        sites, rows, stand = [], [], {}
        for x in names:
            mine = by.get(x, []); kept = {r[0]: r for r in K.known(owner, x, "across", today, lambda: one(x, mine))}; kept |= {r[0]: r for r in one(x, [w for w in mine if w not in kept])}          # a word followed since this morning
            l = [kept[w] for w in mine]; at = [r[1] for r in l if r[1]]
            sites.append({"site": x, "words": len(l), "placed": len(at), "place": (2 * sum(at) + len(at)) // (2 * len(at)) if at else None, "visits": sum(r[3] for r in l)})
            for w, a, b, n in l:
                rows.append([x, w, a, b, n])
                if a: stand.setdefault(w, []).append([x, a])
        rows.sort(key=lambda r: (-r[4], r[2] or 10 ** 6, r[1], r[0])); twice = sorted(([w, sorted(l, key=lambda y: (y[1], y[0]))] for w, l in stand.items() if len(l) > 1), key=lambda y: (y[1][1][1], y[0]))
        return {"sites": sites, "all": len(rows), "rows": rows[:W["rows"]], "twice": {"all": len(twice), "rows": twice[:W["twice"]]}}

    def ad_value(s, owner, site, today):
        """What the visits of the last 28 days from search would cost as clicks on ads: only words whose price of a click the business's own file
        holds, from the lowest to the highest price there. None without a price or without own figures; how many visits it covers is always said."""
        cost = {w: (min(x for x in (a, b) if x), max(a or 0, b or 0)) for w, a, b in s.db.execute("select word, min(nullif(low, 0)), max(cents) from qy_price where owner=? group by word", (owner,)) if a or b}
        had = [(w, n) for w, _, n in s.q.keep.shown(owner, site, today) if w and n]; l = sorted(([w, n, n * cost[w][0], n * cost[w][1]] for w, n in had if w in cost), key=lambda r: (-r[3], r[0]))
        return {"visits": sum(r[1] for r in l), "of": sum(n for _, n in had), "low": sum(r[2] for r in l), "high": sum(r[3] for r in l), "words": len(l), "rows": l[:Q.REG["across"]["value_rows"]]} if l else None

    def kin(s, owner, site, names, today):
        """A website with its subdomains (shop.example.com beside example.com): the business's own ones with their figures, and those its pages
        link to that nobody added yet. Each stays a website of its own, so /menu on two of them is never mixed up. None when there are none."""
        mine = sorted(names); base = min((x for x in mine if x == site or site.endswith("." + x)), key=len, default=site); one = lambda sql, *a: s.db.execute(sql, a).fetchone()[0]
        l = [x for x in mine if x == base or x.endswith("." + base)]; day = lambda n: (dt.date.fromisoformat(today) - dt.timedelta(days=n)).isoformat(); found = {}
        for x in l:
            for a, n in s.db.execute("select address, n from qy_file where owner=? and site=? and kind='out' and n>0", (owner, x)):
                h = s.q.host_of(a)
                if h and h.endswith("." + base) and h not in s.q.sites(owner): found[h] = max(found.get(h, 0), n)
        if len(l) < 2 and not found: return None
        out = []
        for x in sorted(l, key=lambda x: (x != base, x)):
            read = one("select count(*) from qy_page where owner=? and site=? and json_extract(answer,'$.status')=200", owner, x)
            out.append({"site": x, "pages": read or None, "visits": one("select sum(visits) from qy_visit where owner=? and site=? and day between ? and ?", owner, x, day(27), day(0)), "fix": one("select count(*) from qy_found where owner=? and site=? and state='open'", owner, x) if read else None})
        return {"base": base, "sites": out, "found": [{"host": h, "pages": n} for h, n in sorted(found.items(), key=lambda x: (-x[1], x[0]))[:20]]}

    def _updown(s, owner, site, limit, before):
        up = down = 0
        for w, in s.db.execute("select word from qy_word where owner=? and site=?", (owner, site)).fetchall():
            a = s.q.keep._place(owner, site, w); b = None if a is None else s.q.keep._place(owner, site, w, before)
            if b is not None and abs(a - b) >= limit: up += a < b; down += a > b
        return up, down

    # ---- the robots' own addresses, as their owners publish them
    def robot_lists(s, now=None):
        """Reads each published list. One that cannot be read or holds no address leaves the older one as it was."""
        t, n = Q._now(now), 0
        for name, url in LISTS.items():
            try: a = s.q.visit(url); body = json.loads(a["body"]) if a and a["status"] == 200 else {}
            except (PermissionError, ValueError, TypeError): continue
            l = []
            for p in (body.get("prefixes") if isinstance(body, dict) else None) or []:
                x = isinstance(p, dict) and (p.get("ipv4Prefix") or p.get("ipv6Prefix"))
                try: l.append(str(ipaddress.ip_network(x, strict=False)))
                except ValueError: continue
            wide = any(ipaddress.ip_network(x).prefixlen < (8 if "." in x else 19) for x in l)      # a list that holds half the world proves nothing
            if l and not wide and len(l) <= SEE["ranges_most"]: s.db.execute("insert or replace into qy_robot values(?,?,?)", (name, t, json.dumps(sorted(set(l))))); n += 1
        s.db.commit()
        return n

    def robots(s, now=None):
        """{robot: its addresses}. An old list is not used: calling a real robot false would be worse than not knowing."""
        return {n: json.loads(r) for n, r in s.db.execute("select name, ranges from qy_robot where read_at>=? order by name", (Q._now(now) - SEE["ranges_days"] * Q.DAY,))}

    # ---- telling search engines
    def key(s, owner, site):
        """The public word that proves to search engines that a message comes from this website. It is no secret: it stands on the website."""
        s.db.execute("insert or ignore into qy_tell values(?,?,?,0,'',null)", (owner, site, secrets.token_hex(16)))
        return s.db.execute("select key from qy_tell where owner=? and site=?", (owner, site)).fetchone()[0]

    def table(s, owner, role, site, lines, now=None):
        """Many pages or words side by side, each in the order asked and once, from what is known already. A line with a dot or a slash and no space is an address."""
        T = Q.REG["table"]; s.q._site(owner, site)
        if role not in Q.REG["roles"]["read"] or role == "client": raise PermissionError("not_allowed")
        if not isinstance(lines, list) or not all(isinstance(x, str) and len(x) <= T["letters"] for x in lines): raise ValueError("not_complete")
        l = list(dict.fromkeys(y for x in lines if (y := " ".join(x.split()))))
        if not l: raise ValueError("too_few")
        if len(l) > T["lines"]: raise ValueError("too_many")
        t, one = Q._now(now), lambda sql, *a: s.db.execute(sql, a).fetchone(); d = dt.date.fromisoformat(_today(t)); day = lambda n: (d - dt.timedelta(days=n)).isoformat()
        front, counted, shown = s.q._site(owner, site)["front"].rstrip("/"), one("select 1 from qy_visit where owner=? and site=? limit 1", owner, site), one("select 1 from qy_shown where owner=? and site=? limit 1", owner, site); out = []
        for x in l:
            if x.startswith("text:"): out.append(s.q.share.whole(owner, site, x[5:], x)); continue
            if x in ("plain:short", "plain:full"): out.append(s.plain(owner, site, x)); continue
            if x == "goods": n, of, text = s.q.check.goods_file(owner, site); out.append({"line": x, "kind": "plain", "n": n, "of": of, "text": text}); continue
            if x.startswith("answers:"): out.append(s.q.asks.whole(owner, site, x[8:], x)); continue
            if x.startswith("near:"): out.append(s.q.near.who(owner, site, x[5:], x, now)); continue
            if x.startswith("ai:"): out.append(s.q.asks.between(owner, site, x)); continue
            if x.startswith("beside:"): out.append(s._beside(owner, site, x[7:], x)); continue
            if x.startswith("group:") and (g := one("select begins from qy_bunch where owner=? and site=? and name=?", owner, site, x[6:])): out.append({"line": x, "kind": "group", "name": x[6:], "begins": json.loads(g[0]), "more": s._group(owner, site, front, json.loads(g[0]), day, counted, shown) if len(l) == 1 else None}); continue
            if " " not in x and ("/" in x or "." in x):
                full = front + x if x.startswith("/") else x if "://" in x else "https://" + x
                if (h := s.q.host_of(full)) != site:
                    if x.rstrip("/").split("://")[-1].lower().removeprefix("www.") != h: out.append({"line": x, "kind": "other"}); continue            # one page of another website is not looked up
                    out.append({"line": x, "kind": "site", "site": h}); continue
                u = urllib.parse.urlsplit(full); path = u.path or "/"; address = front + path + ("?" + u.query if u.query else ""); r = one("select address, answer from qy_page where owner=? and site=? and address in (?,?) limit 1", owner, site, address, full); a = json.loads(r[1]) if r else {}; at = r[0] if r else address
                sums = lambda table, what, f, e, p: s.db.execute(f"select {what} from {table} where owner=? and site=? and page=? and day between ? and ?", (owner, site, p, f, e)).fetchone()
                seen = lambda f, e: sums("qy_visit", "coalesce(sum(visits),0)", f, e, path)[0] if counted else None; g = sums("qy_shown", "coalesce(sum(shows),0), coalesce(sum(clicks),0)", day(27), day(0), at) if shown else None
                out.append({"line": x, "kind": "page", "path": path, "status": a.get("status"), "hops": a.get("hops", 0), "hidden": bool(one("select 1 from qy_found where owner=? and site=? and page=? and id='hidden_from_search' and state<>'fixed'", owner, site, at)), "title": (one("select title from qy_face where owner=? and site=? and page=?", owner, site, at) or [""])[0],
                            "visits": seen(day(27), day(0)), "before": seen(day(55), day(28)), "fix": one("select count(*) from qy_found where owner=? and site=? and page=? and state='open'", owner, site, at)[0] if r else None, "shows": g and g[0], "clicks": g and g[1]})
            elif fault(x): out.append({"line": x, "kind": "no"})
            else:
                w = norm(x); g = one("select sum(shows), sum(clicks) from qy_place where owner=? and site=? and word=? and day>?", owner, site, w, day(28))
                out.append({"line": x, "kind": "word", "word": w, "figs": s.q.keep.figures(owner, w), "now": s.q.keep._place(owner, site, w), "before": s.q.keep._place(owner, site, w, day(28)), "shows": g[0], "clicks": g[1]})
        if (others := [r for r in out if r["kind"] == "site"]):          # other websites: how popular, and how many links they give, from what is known; none of their pages is read
            bands = s.q.rivals.known([r["site"] for r in others], t); mine = one("select 1 from qy_linklist where owner=? and site=? and of=''", owner, site)
            count = collections.Counter(s.q.host_of(a) for a, in s.db.execute("select address from qy_link where owner=? and site=? and of=''", (owner, site))) if mine else {}
            for r in others: r.update(band=bands.get(r["site"]), links=count.get(r["site"], 0) if mine else None)
        if len(out) == 1 and out[0]["kind"] == "page" and out[0]["status"] is not None: out[0]["more"] = s._page(owner, site, at, path, day, shown)
        if len(out) == 1 and out[0]["kind"] == "word": out[0]["more"] = s._word(owner, site, out[0]["word"], day)
        return out

    def _word(s, owner, site, w, day):
        """What the business's own figures say of one word, when it is asked for alone: [month, place, shown, clicked] of the last 12 months, the own pages found for it, and its place on each kind of device."""
        many = lambda sql, *a: s.db.execute(sql, a).fetchall(); half = lambda a, n: (2 * a + n) // (2 * n) if n else None
        months = many("select substr(day,1,7) m, sum(case when place_x10 is not null then place_x10*shows end), sum(case when place_x10 is not null then shows end), sum(shows), sum(clicks) from qy_place where owner=? and site=? and word=? group by m order by m desc limit 12", owner, site, w)
        pages = many("select page, sum(case when day>=? then shows else 0 end) n, sum(case when day>=? then clicks else 0 end) c, sum(case when day<? then clicks else 0 end) b from qy_shown where owner=? and site=? and word=? and day between ? and ? group by page order by max(c, b) desc, n desc, page limit ?", *[day(27)] * 3, owner, site, w, day(55), day(0), Q.REG["table"]["words"])
        return {"months": [[m, half(a, n) if n else None, x or 0, y or 0] for m, a, n, x, y in reversed(months)], "pages": [{"path": urllib.parse.urlsplit(p).path or "/", "shows": a, "clicks": b, "before": c} for p, a, b, c in pages],
                "devices": {k: half(a, n) for k, a, n in many("select device, sum(place_x10*shows), sum(shows) from qy_place where owner=? and site=? and word=? and day>=? and place_x10 is not null and shows>0 group by device order by device", owner, site, w, day(27))}}

    def _group(s, owner, site, front, begins, day, counted, shown):
        """Everything known about one own group of pages, when it is asked for alone; null where nothing was counted or read."""
        T, me = Q.REG["table"], (owner, site); many = lambda sql, *a: s.db.execute(sql, a).fetchall()
        def of(col, full):
            at, one = front if full else "", f"substr({col},1,?)=?"; some = {k: [at + b.lstrip("=-") for b in begins if (b[0] if b[0] in "=-" else "") == k] for k in ("", "=", "-")}
            sql = "((" + " or ".join([one] * len(some[""]) + [f"{col}=?"] * len(some["="])) + ")" + f" and not {one}" * len(some["-"]) + ")"; pair = lambda l: [v for b in l for v in (len(b), b)]
            return sql, pair(some[""]) + some["="] + pair(some["-"])
        (vis, a), (url, b), (path, c), (adr, d) = of("page", False), of("page", True), of("path", False), of("address", True)
        pages = many(f"select page, sum(case when day>=? then visits else 0 end) n, sum(case when day<? then visits else 0 end) o from qy_visit where owner=? and site=? and day between ? and ? and {vis} group by page having n+o>0 order by max(n, o) desc, page limit ?", day(27), day(27), *me, day(55), day(0), *a, T["group_pages"]) if counted else None
        words = many(f"select word, sum(case when day>=? then shows else 0 end) n, sum(case when day>=? then clicks else 0 end) c, sum(case when day<? then clicks else 0 end) b from qy_shown where owner=? and site=? and day between ? and ? and {url} group by word order by max(c, b) desc, n desc, word limit ?", *[day(27)] * 3, *me, day(55), day(0), *b, T["words"]) if shown else None
        whole = counted and many("select min(day) from qy_visit where owner=? and site=?", *me)[0][0] <= day(55)
        return {"pages": None if pages is None else [[p, n, o if whole else None] for p, n, o in pages], "words": None if words is None else [list(r) for r in words],
                "months": [list(r) for r in reversed(many(f"select substr(day,1,7) m, sum(visits) from qy_visit where owner=? and site=? and {vis} group by m order by m desc limit 12", *me, *a))],
                "sources": [list(r) for r in many(f"select source, sum(visits) from qy_visit where owner=? and site=? and day between ? and ? and {vis} group by source having sum(visits)>0 order by 2 desc, 1", *me, day(27), day(0), *a)],
                "found": [{**f, "count": n} for x, n in many(f"select about, count(*) from qy_found where owner=? and site=? and state='open' and {url} group by id order by min(place), id limit ?", *me, *b, T["words"]) if "id" in (f := json.loads(x))],
                "changes": [dict(zip(("day", "path", "what", "was", "now"), r)) for r in many(f"select day, path, what, was, now from qy_own where owner=? and site=? and {path} order by id desc limit ?", *me, *c, T["changes"])]}

    def pair(s, owner, role, site, mine, other):
        """Two pages side by side: one of the business's own, and another own page, a rival's page it watches, or a page read for a page plan.
        Only from what was read already: title, headings, length and the day."""
        s.q._site(owner, site)
        if role not in Q.REG["roles"]["read"] or role == "client": raise PermissionError("not_allowed")
        if not all(isinstance(x, str) and 0 < len(x) <= Q.ROBOT["address_max"] for x in (mine, other)) or mine == other: raise ValueError("not_complete")
        one = lambda sql, *a: s.db.execute(sql, a).fetchone(); front = s.q._site(owner, site)["front"].rstrip("/")
        def own(path):
            r = one("select page, title, h1 from qy_face where owner=? and site=? and page in (?,?) limit 1", owner, site, front + path, path)
            if not r: raise LookupError("not_found")
            l = one("select heads from qy_list where owner=? and address=?", owner, r[0]); k = json.loads((one("select kept from qy_print where owner=? and site=? and address=?", owner, site, r[0]) or ["{}"])[0])
            heads = l[0].split(" · ") if l and l[0] else [r[2]] if r[2] else []
            if l and len(l[0]) >= 1000: heads = heads[:-1]                                    # the last one was cut off
            return {"address": r[0], "own": True, "title": r[1], "heads": heads, "words": k.get("words"), "day": None, "per": k.get("per"), "video": k.get("video")}
        def theirs(a):
            r = one("select x.day, x.page from qy_seen x join qy_watch w on w.owner=x.owner and w.address=x.address where w.owner=? and w.site=? and w.address=?", owner, site, a)
            if r: p = json.loads(r[1]); return {"address": a, "own": False, "title": p.get("title", ""), "heads": p.get("heads", []), "words": p.get("words"), "day": r[0], "per": p.get("per"), "video": p.get("video")}
            r = one("select heads, words, asked from qy_outline where owner=? and site=? and address=? and state='read' order by asked desc limit 1", owner, site, a)
            if not r: raise LookupError("not_found")
            return {"address": a, "own": False, "title": None, "heads": json.loads(r[0] or "[]"), "words": r[1], "day": _today(r[2])}
        return {"mine": own(mine), "other": own(other) if other.startswith("/") else theirs(other)}

    def _beside(s, owner, site, other, line):
        """A test website beside the live one, page by page as both were at their last check. Both belong to the business."""
        if other == site: raise ValueError("same_page")
        s.q._site(owner, other); T = Q.REG["table"]
        def read(w):
            out = {}
            for a, k in s.db.execute("select address, kept from qy_print where owner=? and site=?", (owner, w)):
                p = json.loads(k)
                if p["status"] < 400 and not p["hops"]: u = urllib.parse.urlsplit(a); out[(u.path.rstrip("/") or "/") + ("?" + u.query if u.query else "")] = p
            return out
        a, b = read(site), read(other); both = sorted(a.keys() & b.keys()); differ = []
        for p in both:
            x, y = a[p], b[p]; d = [[k, x[k], y[k]] for k in ("title", "desc", "h1") if x[k] != y[k]]
            if abs(x["words"] - y["words"]) * 100 > T["beside_words_pct"] * max(x["words"], y["words"]): d.append(["words", str(x["words"]), str(y["words"])])
            if d: differ.append([p, d])
        few = T["beside_shown"]; live, test = sorted(a.keys() - b.keys()), sorted(b.keys() - a.keys())
        return {"line": line, "kind": "beside", "site": other, "pages": [len(a), len(b)], "live": [len(live), live[:few]], "test": [len(test), test[:few]], "differ": [len(differ), differ[:few]], "open": sum(not p["hidden"] for p in b.values())}

    def _page(s, owner, site, address, path, day, shown):
        """Everything known about one page, when it is asked for alone (catalog "table")."""
        many = lambda sql, *a: s.db.execute(sql, a).fetchall(); one_ = lambda sql, *a: s.db.execute(sql, a).fetchone(); me = (owner, site); T = Q.REG["table"]
        w = many("select title, about, own_title, own_about, picture, links, taps from qy_web where owner=? and site=? and address=?", *me, address)
        words = many("select word, sum(case when day>=? then shows else 0 end) n, sum(case when day>=? then clicks else 0 end) c, sum(case when day<? then clicks else 0 end) b from qy_shown where owner=? and site=? and page=? and day between ? and ? group by word order by max(c, b) desc, n desc, word limit ?", *[day(27)] * 3, *me, address, day(55), day(0), T["words"])
        own = many("select distinct 1 from qy_linklist where owner=? and site=? and of=''", *me); out = many("select address from qy_link where owner=? and site=? and of='' and target=? and last_day=(select day from qy_linklist where owner=? and site=? and of='')", *me, address, *me)
        return {"desc": w[0][1] if w else "", "links": w[0][5] if w else None, "taps": w[0][6] if w else None,
                "share": {"path": path, "title": w[0][2] or w[0][0], "text": w[0][3] or w[0][1], "own_title": bool(w[0][2]), "own_text": bool(w[0][3]), "picture": w[0][4], "visits": 0, "same": many("select count(*) from qy_web where owner=? and site=? and picture=?", *me, w[0][4])[0][0] if w[0][4] else 0} if w else None,
                "words": [{"word": a, "shows": b, "clicks": c, "before": d, "place_x10": s.q.keep._place(owner, site, a)} for a, b, c, d in words] if shown else None,
                "sources": [list(r) for r in many("select source, sum(visits) from qy_visit where owner=? and site=? and page=? and day between ? and ? group by source having sum(visits)>0 order by 2 desc, 1", *me, path, day(27), day(0))],
                "acts": [list(r) for r in many("select kind, sum(n) from qy_done where owner=? and site=? and page=? and day between ? and ? group by kind order by 2 desc, 1", *me, path, day(27), day(0))],
                "found": [f for a, in many("select about from qy_found where owner=? and site=? and page=? and state='open' order by place, id limit ?", *me, address, T["found"]) if "id" in (f := json.loads(a))],
                "changes": [dict(zip(("day", "what", "was", "now"), r)) for r in many("select day, what, was, now from qy_own where owner=? and site=? and address=? order by id desc limit ?", *me, address, T["changes"])],
                "rules": [dict(zip(("how", "words"), r)) for r in many("select r.how, r.words from qy_rulehit h join qy_rule r on r.id=h.rule where h.owner=? and h.site=? and h.address=? and h.broken=1 order by r.id", *me, address)],
                "named": [urllib.parse.urlsplit(a).path or "/" for a, in many("select address from qy_inside where owner=? and site=? and target=? order by address limit ?", *me, address, T["changes"])],
                "twins": [p for p, in many("select path from qy_twin where owner=? and site=? and address<>? and own=(select own from qy_twin where owner=? and site=? and address=?) order by path limit ?", *me, address, *me, address, T["changes"])],
                "out": s._links_of(owner, site, address),
                "text": dict(zip(("day", "was", "now"), tw)) if (tw := one_("select w.day, w.words, l.words from qy_was w join qy_list l on l.owner=w.owner and l.address=w.address where w.owner=? and w.address=?", owner, address)) else None,
                "outside": len({s.q.host_of(a) for a, in out}) if own else None}

    def _links_of(s, owner, site, address):
        """Links on an own page: where to, their words, how that page answered last, and where on the page they stand."""
        r = s.db.execute("select links from qy_uses where owner=? and site=? and address=?", (owner, site, address)).fetchone(); out = []
        for to, words, zone in json.loads((r and r[0]) or "[]"):
            ans = s.db.execute("select json_extract(answer,'$.status') from qy_page where owner=? and site=? and address=? union all select status from qy_file where owner=? and site=? and kind='out' and address=?", (owner, site, to, owner, site, to)).fetchone()
            out.append([urllib.parse.urlsplit(to).path or "/" if s.q.host_of(to) == site else to, words, ans[0] if ans else None, zone])
        return out

    def plain(s, owner, site, line):
        """The own pages open in search as plain text for AI assistants, the most visited first: a short list (llms.txt), or with their texts."""
        T, front = Q.REG["table"], s.q._site(owner, site)["front"]; out, n, size = [], 0, 0; one = lambda x: " ".join(x.split())
        l = s.db.execute("select l.address, l.title, l.words, coalesce(json_extract(p.answer,'$.share[1]'), '') from qy_list l left join qy_page p on p.owner=l.owner and p.address=l.address left join (select page, sum(visits) n from qy_visit where owner=? and site=? group by page) v on v.page='/'||substr(l.address, length(?)+1) where l.owner=? and l.site=? order by coalesce(v.n, 0) desc, l.address", (owner, site, front, owner, site)).fetchall()
        about = lambda words, share: one(share) or (one(words) if len(one(words)) <= T["plain_about"] else one(words)[:T["plain_about"]].rsplit(" ", 1)[0] + " …")
        for a, title, words, share in l:
            x = f"# {one(title)}\n\n{a}\n\n{words.strip()}\n" if line == "plain:full" else f"- [{one(title).replace('[', '(').replace(']', ')')}]({a}): {about(words, share)}".rstrip(": ") + "\n"
            if size + len(x) > T["plain_letters"]: break
            out.append(x); n += 1; size += len(x)
        home = next((about(w, d) for a, _, w, d in l if a.rstrip("/") == front.rstrip("/")), ""); head = f"# {next(iter(s.q.asks.mine(owner, site)), site)}\n\n" + (f"> {home}\n\n" if home else "")
        return {"line": line, "kind": "plain", "n": n, "of": len(l), "text": head + ("\n---\n\n".join(out) if line == "plain:full" else "## Pages\n\n" + "".join(out)) if n else ""}

    def page_list(s, owner, site):
        """The page list search engines read (sitemap), when a website has more pages than its screen shows. The same as qySiteList in ts/src/querysee.ts."""
        s.q._site(owner, site); shut = {p for p, in s.db.execute("select page from qy_found where owner=? and site=? and id='hidden_from_search' and state<>'fixed'", (owner, site))}
        l = [a for a, in s.db.execute(f"select address from qy_page where owner=? and site=? and {OPEN} order by address limit ?", (owner, site, Q.REG["see"]["list_most"] + len(shut))) if a not in shut][:Q.REG["see"]["list_most"]]
        return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{html.escape(a)}</loc></url>\n" for a in l) + "</urlset>\n"

    def tell_state(s, owner, site):
        k = s.key(owner, site); s.db.commit()
        on, state, at = s.db.execute("select on_now, state, told_at from qy_tell where owner=? and site=?", (owner, site)).fetchone()
        return {"key": k, "on": bool(on), "state": state, "told_at": at, "waiting": s.db.execute("select count(*) from qy_tell_wait where owner=? and site=?", (owner, site)).fetchone()[0]}

    def pages_seen(s, owner, site, pages):
        """After a whole check: what is new, changed or gone waits to be told. The first check only learns how the pages are."""
        old = dict(s.db.execute("select address, print from qy_told_page where owner=? and site=?", (owner, site)))
        on = s.db.execute("select 1 from qy_tell where owner=? and site=? and on_now=1", (owner, site)).fetchone()
        for p in pages:
            if p.get("hops"): continue
            live = p["status"] == 200 and not p["hidden"]
            if not live and not (p["address"] in old and (p["status"] in (404, 410) or p["hidden"])): continue                 # a website that is only down has changed nothing
            now = hashlib.sha256("\n".join((p["title"], p["desc"], p["h1"], p["mark"])).encode()).hexdigest()[:32] if live else "gone"
            if old.get(p["address"]) == now: continue
            s.db.execute("insert or replace into qy_told_page values(?,?,?,?)", (owner, site, p["address"], now))
            if old and on: s.db.execute("insert or ignore into qy_tell_wait values(?,?,?)", (owner, site, p["address"]))

    def tell(s, owner, now=None):
        """Once a day, only for websites whose owner or manager switched it on and whose key file is in its place."""
        out = {}
        if not s.engines: return out
        for site, key in s.db.execute("select site, key from qy_tell where owner=? and on_now=1", (owner,)).fetchall():
            l = [a for a, in s.db.execute("select address from qy_tell_wait where owner=? and site=? order by address limit ?", (owner, site, SEE["tell_most"]))]
            if not l: continue
            front = s.q._site(owner, site)["front"]
            try: a = s.q.visit(f"{front}{key}.txt")
            except PermissionError: a = None
            state = s.engines.tell(site, key, l) if a and a["status"] == 200 and a["body"].decode("utf-8", "replace").strip() == key else "no_file"
            if state == "told": s.db.executemany("delete from qy_tell_wait where owner=? and site=? and address=?", [(owner, site, x) for x in l]); s.db.execute("update qy_tell set told_at=? where owner=? and site=?", (Q._now(now), owner, site)); out[site] = len(l)
            s.db.execute("update qy_tell set state=? where owner=? and site=?", ("" if state == "told" else state, owner, site))
        s.db.commit()
        return out

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))
