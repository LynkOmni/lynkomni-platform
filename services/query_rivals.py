"""LynkQuery's view of rivals (owner, 25 December 2026; improvements 23 to 31): how popular they are, their visits as a range, what they
changed on pages a person asked to watch, and places a person checked by hand.

Popularity comes from a free public list of the most visited websites, as wide steps (among the 10,000 most visited). A range of visits
comes only from businesses that joined Fair Compare, needs enough of them, and is widened to round numbers, so nobody's own figure can
be read out of it. Rivals' pages are read by the same crawler, by their own robots files, and only their title, headings and length are kept."""
import re, json

from services import query as Q
from services.query_keep import Refused, _day, _today, _whole, norm

R = Q.REG["rivals"]


def out_wide(low, high):
    """Both ends to one leading digit, away from each other: 1,234 to 8,765 is 1,000 to 9,000."""
    a, b = 10 ** (len(str(max(1, low))) - 1), 10 ** (len(str(max(1, high))) - 1)
    return low // a * a, -(-high // b) * b


class QueryRivals:
    TABLES = ("qy_rival", "qy_watch", "qy_seen", "qy_moved", "qy_club", "qy_hand", "qy_rivalword", "qy_advertiser", "qy_rivalwas", "qy_rivallist")

    def __init__(s, cloud, bands=None):
        s.q, s.db, s.bands = cloud, cloud.db, bands; s.records = None; s.updates = None                    # services/query_partners.py SearchUpdates; None: nobody reads it here
        s.db.executescript("""
        create table if not exists qy_rival(owner text, site text, rival text, at integer, primary key(owner, site, rival));
        create table if not exists qy_watch(owner text, site text, rival text, address text, primary key(owner, site, address));
        create table if not exists qy_seen(owner text, address text, day text, page text, primary key(owner, address));
        create table if not exists qy_moved(id integer primary key, owner text, address text, day text, what text, was text, now text);
        create table if not exists qy_club(owner text, site text, since text, primary key(owner, site));
        create table if not exists qy_hand(owner text, site text, word text, who text, place integer, day text, primary key(owner, site, word, who, day));
        create table if not exists qy_rivalword(owner text, site text, rival text, word text, value integer, place integer, page text, primary key(owner, site, rival, word));
        -- the list of a rival's words before the newest one, to say what moved between the two
        create table if not exists qy_rivalwas(owner text, site text, rival text, word text, value integer, place integer, page text, primary key(owner, site, rival, word));
        create table if not exists qy_rivallist(owner text, site text, rival text, day text, was text, primary key(owner, site, rival));
        create table if not exists qy_advertiser(owner text, site text, rival text, name text, primary key(owner, site, rival));
        -- the public record of ads, once for everybody who asks for a name; nothing here belongs to a business
        create table if not exists qy_ad_seen(name text, id text, link text, kind text, first text, last text, lands text, low integer, high integer, primary key(name, id)) without rowid;
        create table if not exists qy_ad_read(name text primary key, day text);
        create table if not exists qy_engine(id text primary key, name text, begin text, until text);
        create table if not exists qy_band(host text, month text, band integer, primary key(host, month));""")
        cloud.rivals = s

    # ---- changes from a device (through query_keep.apply)
    def _rival(s, owner, d, at, now):
        site, h = s.q.keep._own(owner, d["site"]), s.q.host_of(d["address"])
        if not h or "." not in h or Q.search_engine(d["address"]): raise Refused("bad_address")
        if h == site: raise Refused("not_yours")
        if s.db.execute("select count(*) from qy_rival where owner=? and site=? and rival<>?", (owner, site, h)).fetchone()[0] >= R["most"]: raise Refused("plan_limit")
        s.db.execute("insert or ignore into qy_rival values(?,?,?,?)", (owner, site, h, at))
        s.db.execute("insert or ignore into qy_watch values(?,?,?,?)", (owner, site, h, f"https://{h}/"))
        return site

    def _have(s, owner, site, rival):
        if not s.db.execute("select 1 from qy_rival where owner=? and site=? and rival=?", (owner, site, rival)).fetchone(): raise Refused("not_found")

    def _rival_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"]); s._have(owner, site, d["rival"])
        for t in ("qy_rival", "qy_watch", "qy_rivalword", "qy_rivalwas", "qy_rivallist", "qy_advertiser"): s.db.execute(f"delete from {t} where owner=? and site=? and rival=?", (owner, site, d["rival"]))
        return site

    def _advertiser(s, owner, d, at, now):
        """Under which name a rival advertises, typed by a person; an empty name takes it away."""
        site = s.q.keep._own(owner, d["site"]); s._have(owner, site, d["rival"]); name = " ".join(d["name"].split())
        if len(name) > 120 or "@" in name: raise Refused("not_complete")
        if name: s.db.execute("insert or replace into qy_advertiser values(?,?,?,?)", (owner, site, d["rival"], name))
        elif not s.db.execute("delete from qy_advertiser where owner=? and site=? and rival=?", (owner, site, d["rival"])).rowcount: raise Refused("already_done")
        return d["rival"]

    def _watch(s, owner, d, at, now):
        site, h = s.q.keep._own(owner, d["site"]), s.q.host_of(d["address"]); s._have(owner, site, h)
        if len(d["address"]) > Q.ROBOT["address_max"]: raise Refused("bad_address")
        if s.db.execute("select count(*) from qy_watch where owner=? and site=? and rival=? and address<>?", (owner, site, h, d["address"])).fetchone()[0] >= R["pages"]: raise Refused("plan_limit")
        s.db.execute("insert or ignore into qy_watch values(?,?,?,?)", (owner, site, h, d["address"]))
        return site

    def _club(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if d["on"]: s.db.execute("insert or ignore into qy_club values(?,?,?)", (owner, site, _today(now)))
        else: s.db.execute("delete from qy_club where owner=? and site=?", (owner, site))
        return site

    def _hand(s, owner, d, at, now):
        site, w = s.q.keep._own(owner, d["site"]), norm(d["word"])
        if d["who"] != "": s._have(owner, site, d["who"])
        if not w or not _whole(d["place"], 1, 100) or not _day(d["day"]) or d["day"] > _today(now): raise Refused("fields")
        s.db.execute("insert or replace into qy_hand values(?,?,?,?,?,?)", (owner, site, w, d["who"], d["place"], d["day"]))
        return site

    def _rival_words(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"]); s._have(owner, site, d["rival"]); rows = d["rows"]
        if not isinstance(rows, list) or not 0 < len(rows) <= R["words"] or any(not isinstance(r, list) or not 2 <= len(r) <= 4 or not norm(r[0]) or not _whole(r[1]) or (len(r) > 2 and r[2] is not None and not _whole(r[2], 1, 1000)) or (len(r) > 3 and not re.fullmatch(r"/[^\s@]{0,300}", str(r[3]))) for r in rows): raise Refused("not_complete")
        one, day = (owner, site, d["rival"]), _today(at); last = s.db.execute("select day, was from qy_rivallist where owner=? and site=? and rival=?", one).fetchone()
        if not last or last[0] < day:            # a list brought in again on the same day mends the first; an older one never counts as newer
            s.db.execute("delete from qy_rivalwas where owner=? and site=? and rival=?", one); s.db.execute("insert into qy_rivalwas select * from qy_rivalword where owner=? and site=? and rival=?", one)
            s.db.execute("insert or replace into qy_rivallist values(?,?,?,?,?)", (*one, day, last[0] if last else None))
        s.db.execute("delete from qy_rivalword where owner=? and site=? and rival=?", one)
        s.db.executemany("insert or replace into qy_rivalword values(?,?,?,?,?,?,?)", [(owner, site, d["rival"], norm(r[0]), r[1], *(*r[2:], None, None)[:2]) for r in rows])
        return site

    # ---- by itself
    def week(s, owner, now=None):
        """Puts every watched page in line; the crawler reads each by its own website's rules and pace, from the plan's pages."""
        t, n = Q._now(now), 0
        for a, h in s.db.execute("select distinct address, rival from qy_watch where owner=? order by rival, address", (owner,)).fetchall():
            n += s.db.execute("insert or ignore into qy_wait(owner, site, address, why, tries, due) values(?,?,?,'rival',0,?)", (owner, h, a, t)).rowcount
        s.db.commit()
        return n

    def take(s, x, text, t):
        a, day = x["answer"], _today(t)
        old = s.db.execute("select page from qy_seen where owner=? and address=?", (x["owner"], x["address"])).fetchone()
        r = s.q.check.reader({"do": "seen", "address": x["address"], "status": a["status"], "hops": len(a["hops"]), "html": text if a["status"] == 200 else "", "old": json.loads(old[0]) if old else None})
        if not r: return
        was = json.loads(old[0]) if old else {}
        for c in r["changes"]: s.db.execute("insert into qy_moved(owner, address, day, what, was, now) values(?,?,?,?,?,?)", (x["owner"], x["address"], day, c, was.get("title"), r["page"]["title"]))
        s.db.execute("insert or replace into qy_seen values(?,?,?,?)", (x["owner"], x["address"], day, json.dumps(r["page"])))

    def month(s, now=None):
        """The new month's popularity steps for every website somebody follows here. A website that is not in the list says so."""
        if not s.bands: return 0
        m = s.bands.month(); hosts = {h for h, in s.db.execute("select rival from qy_rival union select site from qy_site")} | {s.q.host_of(a) for a, in s.db.execute("select distinct address from qy_outline where state='read'")}
        hosts = sorted(h for h in hosts if h)
        hosts = [h for h in hosts if not s.db.execute("select 1 from qy_band where host=? and month=?", (h, m)).fetchone()]
        if not hosts: return 0
        got = s.bands.bands(hosts)
        s.db.executemany("insert into qy_band values(?,?,?)", [(h, m, got.get(h)) for h in hosts]); s.db.commit()
        return len(hosts)

    def ads(s, now=None):
        """The public record of ads, read once a week for every name at once. A name that is asked for no more leaves with its ads."""
        if not s.records: return 0
        t = Q._now(now); today, names = _today(t), {n.lower() for n, in s.db.execute("select name from qy_advertiser")}
        for t_ in ("qy_ad_seen", "qy_ad_read"): s.db.execute(f"delete from {t_} where name not in (select lower(name) from qy_advertiser)")
        old = {n: d for n, d in s.db.execute("select name, day from qy_ad_read")}; due = _today(t - R["ads_every"] * Q.DAY); s.db.commit()
        if not names or not any(old.get(n, "") <= due for n in names) or not s.q.once("", "", "ads_try", today, t): return 0                 # a record that does not answer is asked again tomorrow
        got = s.records.ads(names, _today(t - R["ads_days"] * Q.DAY))
        for n in names:
            s.db.execute("delete from qy_ad_seen where name=?", (n,)); s.db.execute("insert or replace into qy_ad_read values(?,?)", (n, today))
            for x in sorted(got.get(n, []), key=lambda x: (x["last"], x["first"], x["id"]), reverse=True)[:R["ads_most"]]:
                if x["kind"] in ("text", "picture", "video") and _day(x["first"]) and _day(x["last"]) and str(x["link"]).startswith("https://"): s.db.execute("insert or replace into qy_ad_seen values(?,?,?,?,?,?,?,?,?)", (n, x["id"], x["link"], x["kind"], min(x["first"], x["last"]), x["last"], ",".join(x["lands"]), x["low"], x["high"]))
        s.db.commit(); return len(names)

    def word_moves(s, owner, site, rival):
        """What moved between a rival's last two lists: new words, gone ones, and places; None with one list, or when no word stands in both."""
        one = (owner, site, rival); d = s.db.execute("select day, was from qy_rivallist where owner=? and site=? and rival=?", one).fetchone()
        if not d or not d[1]: return None
        now, was = ({w: (v, p) for w, v, p in s.db.execute(f"select word, value, place from {t} where owner=? and site=? and rival=?", one)} for t in ("qy_rivalword", "qy_rivalwas"))
        if not now.keys() & was.keys(): return None                                  # two lists of different things say nothing
        most = lambda l: sorted(([w, *l[w]] for w in l), key=lambda x: (-x[1], x[0]))[:20]
        moved = [[w, p, was[w][1]] for w, (v, p) in now.items() if w in was and p and was[w][1] and p != was[w][1]]
        return {"from": d[1], "to": d[0], "new": most({w: x for w, x in now.items() if w not in was}), "gone": most({w: x for w, x in was.items() if w not in now}), "moved": sorted(moved, key=lambda x: (-abs(x[1] - x[2]), x[0]))[:20]}

    def ads_of(s, owner, site, rival, now):
        """What the record says of a rival: {name, read, all, now, new, kinds, rows}, or None while nobody typed its name as an advertiser."""
        r = s.db.execute("select name from qy_advertiser where owner=? and site=? and rival=?", (owner, site, rival)).fetchone()
        if not r: return None
        n, since = r[0].lower(), _today(Q._now(now) - 28 * Q.DAY); d = s.db.execute("select day from qy_ad_read where name=?", (n,)).fetchone(); c = lambda more="", *a: s.db.execute(f"select count(*) from qy_ad_seen where name=? {more}", (n, *a)).fetchone()[0]
        return {"name": r[0], "read": d[0] if d else None, "all": c(), "now": c("and last>=?", since), "new": c("and first>=?", since), "kinds": dict(s.db.execute("select kind, count(*) from qy_ad_seen where name=? group by kind order by kind", (n,))),
                "rows": [{"kind": k, "link": a, "first": f, "last": l, "lands": z.split(",") if z else [], "low": lo, "high": hi} for k, a, f, l, z, lo, hi in s.db.execute("select kind, link, first, last, lands, low, high from qy_ad_seen where name=? order by last desc, first desc, id limit 30", (n,))]}

    def engine(s, now=None):
        """Once a day for everybody: the days on which the search engine changed its own order. When nothing can be read, what is known stays."""
        t = Q._now(now); today = _today(t)
        if not s.updates or s.db.execute("select 1 from qy_once where owner='' and kind='engine' and about=?", (today,)).fetchone(): return None
        if not s.q.once("", "", "engine_try", Q.time.strftime("%Y-%m-%dT%H", Q.time.gmtime(t)), t): return None                       # a page that does not answer is asked once an hour, however many businesses there are
        l = s.updates.since(_today(t - R["engine_days"] * Q.DAY))
        if l is None: return None
        s.q.once("", "", "engine", today, t)
        s.db.execute("delete from qy_engine where until is null or until>=?", (_today(t - R["engine_days"] * Q.DAY),))                # one that was named by mistake goes again
        s.db.executemany("insert or replace into qy_engine values(?,?,?,?)", [(x["id"], x["name"], x["begin"], x["end"]) for x in l]); s.db.commit()
        return len(l)

    def engine_days(s, now=None):
        """The changes that touch the last weeks: a fall in visits is compared over 28 days, and a change works for a few days after it."""
        t = Q._now(now); return [dict(zip(("name", "begin", "end"), r)) for r in s.db.execute("select name, begin, until from qy_engine where begin<=? and (until is null or until>=?) order by begin desc, id", (_today(t), _today(t - R["engine_near"] * Q.DAY)))]

    # ---- reading
    def band(s, host):
        r = s.db.execute("select month, band from qy_band where host=? order by month desc limit 2", (host,)).fetchall()
        return {"month": r[0][0], "band": r[0][1], "before": r[1][1] if len(r) > 1 else None} if r else None

    def known(s, hosts, now=None):
        """{host: step} for any websites a person lists; the free public list is looked in once a month for each."""
        out = {h: b["band"] for h in hosts if (b := s.band(h)) and (not s.bands or b["month"] == s.bands.month())}; new = sorted({h for h in hosts if h not in out})
        if s.bands and new:
            m, got = s.bands.month(), s.bands.bands(new)
            s.db.executemany("insert or replace into qy_band values(?,?,?)", [(h, m, got.get(h)) for h in new]); s.db.commit(); out |= {h: got.get(h) for h in new}
        return out

    def visits(s, host, now=None):
        """A range for a website from Fair Compare members in the same step, or None. Round numbers only, never a member's own figure."""
        b = s.band(host)
        if not b or b["band"] is None: return None
        month = _today(Q._now(now))[:7]; y, m = int(month[:4]), int(month[5:]); last = f"{y - (m == 1)}-{(m - 2) % 12 + 1:02d}"
        per = {}                                                       # a member with several websites counts once
        for o, n in s.db.execute("select c.owner, sum(v.visits) from qy_club c join qy_visit v on v.owner=c.owner and v.site=c.site and substr(v.day,1,7)=? where c.since<=? and (select band from qy_band k where k.host=c.site order by month desc limit 1)=? group by c.owner, c.site order by 2", (last, last + "-01", b["band"])): per[o] = n
        v = sorted(per.values())
        if len(v) < R["club_min"]: return None
        low, high = out_wide(v[len(v) // 10], v[min(len(v) - 1, len(v) * 9 // 10)])
        return {"low": low, "high": high, "owners": len(v)}

    def report(s, owner, site, now=None):
        s.q._site(owner, site); out = []
        for h, in s.db.execute("select rival from qy_rival where owner=? and site=? order by rival", (owner, site)).fetchall():
            pages = [{"address": a, "read": d, **json.loads(p)} if p else {"address": a, "read": None} for a, d, p in s.db.execute("select w.address, x.day, x.page from qy_watch w left join qy_seen x on x.owner=w.owner and x.address=w.address where w.owner=? and w.site=? and w.rival=? order by w.address", (owner, site, h))]
            moved = [dict(zip(("address", "day", "what", "was", "now"), r)) for r in s.db.execute("select m.address, m.day, m.what, m.was, m.now from qy_moved m join qy_watch w on w.owner=m.owner and w.address=m.address where m.owner=? and w.site=? and w.rival=? and m.what<>'new' order by m.day desc, m.id desc limit 20", (owner, site, h))]
            out.append({"rival": h, "band": s.band(h), "visits": s.visits(h, now), "pages": pages, "changes": moved, "ads": s.ads_of(owner, site, h, now), "moves": s.word_moves(owner, site, h)})
        return {"rivals": out, "mine": s.band(site), "club": bool(s.db.execute("select 1 from qy_club where owner=? and site=?", (owner, site)).fetchone()), "places": [dict(zip(("word", "who", "place", "day"), r)) for r in s.db.execute("select word, who, place, day from qy_hand where owner=? and site=? order by day desc, word, place limit 500", (owner, site))], "words": [{k: v for k, v in zip(("rival", "word", "value", "place", "page"), r) if v is not None} for r in s.db.execute("select rival, word, value, place, page from qy_rivalword where owner=? and site=? order by value desc, word", (owner, site))]}

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))
