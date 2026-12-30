"""LynkQuery's own data at the start (owner, 25 December 2026; improvements 32, 70): old figures a business brings from the tool it used
before, and links found in a free public copy of the web, so a new business does not begin with an empty page.

The public copy is read file by file as a stream. Kept are only links to websites that somebody follows here, and titles that hold a followed
word. A link is called gone only when the very page that held it was read again without it; a page that is not in the newer copy says
nothing. A website that joined after a copy was begun waits for the next one and is told so. No copy holds the whole web, and the screens say it."""
import datetime as dt
import gzip
import json
import re
import urllib.parse
import zlib

from services import query as Q
from services.query_ask import names_in
from services.query_keep import LAND, Refused, _day, _today, _whole, fault, norm

K = Q.REG["keywords"]
H, O, GAP = Q.REG["history"], Q.REG["open"], Q.REG["links"]["gap_rivals"]
HOST = re.compile(rb'"https?:\\?/\\?/([^/"\\:?#@\s]+)', re.I)
TITLE = re.compile(rb'"Title"\s*:\s*("(?:[^"\\]|\\.)*")')
WORDS = re.compile(r"[^\W_]+", re.U)


def records(f):
    """(address, body) of each page record; the stream is squeezed record by record. A record beyond the limit is passed over unread."""
    z = gzip.GzipFile(fileobj=f)
    while True:
        line = z.readline(1000)
        if not line: return
        if not line.strip(): continue
        if not line.startswith(b"WARC/"): raise ValueError("not a web copy")
        head = {}
        while (line := z.readline(100_000)).strip():
            k, _, v = line.partition(b":"); head[k.strip().lower()] = v.strip()
        n = int(head[b"content-length"])
        if n < 0: raise ValueError("length")
        if head.get(b"warc-type") != b"metadata" or n > O["record_max_bytes"] or b"warc-target-uri" not in head:
            while n > 0:
                got = len(z.read(min(n, 1 << 20)))
                if not got: raise EOFError
                n -= got
            continue
        body = z.read(n)
        if len(body) != n: raise EOFError
        yield head[b"warc-target-uri"].decode("utf-8", "replace"), body


def bare(h): return h.lower().removeprefix("www.").rstrip(".")


def page(address, body, want):
    """The page's links to wanted websites as {address: counts}, or None when it was not an open page."""
    try: m = json.loads(body)["Envelope"]["Payload-Metadata"]["HTTP-Response-Metadata"]
    except (ValueError, KeyError, TypeError): return None
    if not isinstance(m, dict) or str((m.get("Response-Message") or {}).get("Status")) != "200": return None
    html, out = m.get("HTML-Metadata") or {}, {}
    base = str((html.get("Head") or {}).get("Base") or "") or address
    for l in html.get("Links") or []:
        if not isinstance(l, dict) or not str(l.get("path", "")).upper().startswith("A@/HREF"): continue
        try: to = urllib.parse.urldefrag(urllib.parse.urljoin(base, str(l.get("url", "")).strip()))[0]; host = bare(urllib.parse.urlsplit(to).hostname or "")
        except ValueError: continue
        if host in want and len(to) <= Q.ROBOT["address_max"]: out[to] = out.get(to, False) or not re.search(r"\b(nofollow|ugc|sponsored)\b", str(l.get("rel", "")), re.I)
    return out


def rising(weeks):
    """[{source, ratio_pct}] when enough sources rise, or []: the last weeks against all the weeks before, each late week above the usual."""
    n, up = K["rise_weeks"], []
    for src, w in weeks.items():
        if len(w) < n + 4: continue
        late, old = w[-n:], w[:-n]; b = sum(old); usual = max(1, b); d = n * usual; r = (2 * sum(late) * len(old) * 100 + d) // (2 * d)
        if r >= K["rise_ratio_pct"] and all(x * len(old) > b for x in late): up.append({"source": src, "ratio_pct": r})
    return up if len(up) >= K["rise_sources"] else []


class QueryStart:
    def __init__(s, cloud, copy=None, topics=None):
        s.q, s.db, s.copy, s.topics = cloud, cloud.db, copy, topics
        s.db.executescript("""
        create table if not exists qy_history(owner text, site text, tool text, kind text, word text, country text, day text, value integer, primary key(owner, site, kind, word, tool, country, day));
        create table if not exists qy_open_copy(n integer primary key, id text unique, day text, ended integer);
        create table if not exists qy_open_file(copy integer, name text, state text, tries integer, at integer, pages integer, primary key(copy, name));
        create table if not exists qy_open_want(host text primary key, since integer);
        create table if not exists qy_open_link(to_site text, from_site text, from_address text, to_address text, counts integer, first integer, last integer, gone integer, primary key(to_site, from_site, from_address, to_address));
        create index if not exists qy_open_from on qy_open_link(from_address);
        create table if not exists qy_open_title(word text, site text, title text, address text, primary key(word, site));
        create table if not exists qy_rise(owner text, site text, word text, day text, sources text, primary key(owner, site, word));
        create table if not exists qy_cites(owner text, site text, kind text, day text, rows text, primary key(owner, site, kind, day));
        create table if not exists qy_stall(owner text, site text, day text, rows text, primary key(owner, site, day));
        create table if not exists qy_said_no(owner text, host text, at integer, primary key(owner, host));""")
        cloud.begin = s

    # ---- old figures (through query_keep.apply)
    def _history(s, owner, d, at, now):
        site, tool, kind, rows = s.q.keep._own(owner, d["site"]), " ".join(d["tool"].split()), d["kind"], d["rows"]
        if not tool or len(tool) > 60 or kind not in ("place", "searches", "visits") or not isinstance(rows, list) or not 0 < len(rows) <= H["send_rows"]: raise Refused("not_complete")
        name = (lambda w: w) if kind == "visits" else norm
        if any((not isinstance(w, str) or not w.startswith("/") or Q.clean_page(w) != w if kind == "visits" else fault(w)) or not re.fullmatch(LAND, c) or not _day(day) or day > _today(now) or not _whole(v, 10 if kind == "place" else 0, *((H["place_max"] * 10,) if kind == "place" else ())) for w, c, day, v in rows): raise Refused("not_complete")
        tools = {t for t, in s.db.execute("select distinct tool from qy_history where owner=? and site=?", (owner, site))}
        if len(tools | {tool}) > H["tools_max"]: raise Refused("plan_limit")
        s.db.executemany("insert or replace into qy_history values(?,?,?,?,?,?,?,?)", [(owner, site, tool, kind, name(w), c, day, v) for w, c, day, v in rows])
        if s.db.execute("select count(*) from qy_history where owner=? and site=?", (owner, site)).fetchone()[0] > H["rows_max"]: raise Refused("plan_limit")
        return site

    def _stall(s, owner, d, at, now):
        """What a seller's own file from Amazon says for one week, month or quarter: [word, searches, own goods shown, clicked, bought, all bought]. It stays apart from every other figure."""
        site, rows, S = s.q.keep._own(owner, d["site"]), d["rows"], Q.REG["stall"]
        if not _day(d["day"]) or d["day"] > _today(now) or not isinstance(rows, list) or not 0 < len(rows) <= S["rows"] or any(not isinstance(r, list) or len(r) != 6 or not isinstance(r[0], str) or fault(r[0]) or not all(_whole(x) for x in r[1:]) or r[4] > r[5] for r in rows) or len({norm(r[0]) for r in rows}) != len(rows): raise Refused("not_complete")
        s.db.execute("insert or replace into qy_stall values(?,?,?,?)", (owner, site, d["day"], json.dumps([[norm(r[0]), *r[1:]] for r in rows], ensure_ascii=False)))
        s.db.execute("delete from qy_stall where owner=? and site=? and day not in (select day from qy_stall where owner=? and site=? order by day desc limit ?)", (owner, site, owner, site, S["kept"])); return site

    def _stall_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_stall where owner=? and site=? and day=?", (owner, site, d["day"])).rowcount: raise Refused("not_found")
        return site

    def _cites(s, owner, d, at, now):
        """How often own pages were named as a source in Microsoft's AI answers, from the owner's own file: [search, path or day, times, own part or None]; Google's (gpage, gday, gland, gdev) hold [path, day, country or device, times shown, clicks or None]. It stays apart from every other figure."""
        site, kind, rows, C = s.q.keep._own(owner, d["site"]), d["kind"], d["rows"], Q.REG["cites"]; most, days, google = C["days" if kind in ("day", "gday") else "rows"], kind in ("day", "gday"), kind in ("gpage", "gday", "gland", "gdev")
        good = {"search": lambda k: not fault(k), "page": lambda k: k.startswith("/") and len(k) <= Q.ROBOT["address_max"] and "?" not in k and "#" not in k, "day": lambda k: _day(k) and k <= _today(now), "land": lambda k: k == k.strip() and re.fullmatch(r"[^/\\@\d]{1,60}", k), "chat": lambda k: k == "*" or (k == k.strip() and re.fullmatch(r"[^/\\@]{1,60}", k)), "dev": lambda k: k == k.strip() and re.fullmatch(r"[^/\\@\d]{1,60}", k)}.get(kind[1:] if google else kind)
        if not good or not _day(d["day"]) or d["day"] > _today(now) or not isinstance(rows, list) or not 0 < len(rows) <= most or any(not isinstance(r, list) or len(r) != 3 or not isinstance(r[0], str) or not good(r[0]) or not _whole(r[1]) or not (r[2] is None or _whole(r[2], 0, r[1] if google else 10**9 if kind == "chat" else 10000)) for r in rows): raise Refused("not_complete")
        rows = [[norm(r[0]) if kind == "search" else r[0], r[1], r[2]] for r in rows]
        if len({r[0] for r in rows}) != len(rows): raise Refused("not_complete")
        if kind == "chat" and (len(rows) > C["topics"] + 1 or any((r[0] == "*") != (r[2] is not None) for r in rows) or not any(r[0] == "*" for r in rows)): raise Refused("not_complete")      # what ChatGPT's own page about the business says: all mentions and clicks, then its topics
        if days:
            old = s.db.execute("select rows from qy_cites where owner=? and site=? and kind=?", (owner, site, kind)).fetchone(); rows = sorted({**({r[0]: r for r in json.loads(old[0])} if old else {}), **{r[0]: r for r in rows}}.values(), key=lambda r: r[0], reverse=True)[:most]
            s.db.execute("delete from qy_cites where owner=? and site=? and kind=?", (owner, site, kind)); d = {**d, "day": rows[0][0]}
        s.db.execute("insert or replace into qy_cites values(?,?,?,?,?)", (owner, site, kind, d["day"], json.dumps(rows, ensure_ascii=False)))
        s.db.execute("delete from qy_cites where owner=? and site=? and kind=? and day not in (select day from qy_cites where owner=? and site=? and kind=? order by day desc limit ?)", (owner, site, kind, owner, site, kind, C["kept"])); return site

    def _cites_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_cites where owner=? and site=? and kind=? and day=?", (owner, site, d["kind"], d["day"])).rowcount: raise Refused("not_found")
        return site

    def cites(s, owner, site): return [{"kind": k, "day": a, "rows": json.loads(b)} for k, a, b in s.db.execute("select kind, day, rows from qy_cites where owner=? and site=? order by kind, day desc", (owner, site))]

    def stall(s, owner, site): return [{"day": a, "rows": json.loads(b)} for a, b in s.db.execute("select day, rows from qy_stall where owner=? and site=? order by day desc", (owner, site))]

    def _history_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_history where owner=? and site=? and tool=? and kind=?", (owner, site, d["tool"], d["kind"])).rowcount: raise Refused("not_found")
        return site

    def trail(s, owner, site, order, words, rows, today):
        """The same for the screens, kept small: for each list its whole size, and the days of the words that matter most (order puts the
        most used first; words with a label come before them, so a label is never worked out from a part of its words)."""
        tagged = {w for w, in s.db.execute("select distinct word from qy_tag where owner=? and site=?", (owner, site))}
        named = [n["name"] for n in s.q.asks.names(owner, site)] + [x.removeprefix("www.").split(".")[0].replace("-", " ") for x in (site, *(r for r, in s.db.execute("select rival from qy_rival where owner=? and site=?", (owner, site))))]          # so are words with a name, for the searches of each name
        def one(tool, kind, table, land, value, where, args):
            whole = lambda: (*s.db.execute(f"select count(*), count(distinct word), min(day), max(day) from (select distinct word, day{land and ', country'} from {table} where {where})", args).fetchone(), [w for w, in s.db.execute(f"select distinct word from {table} where {where}", args)])
            n, m, a, b, have = s.q.keep.known(owner, site, "places", today, whole) if table == "qy_place" else whole()
            if not n: return None
            l, room = [], rows
            for w in sorted(have, key=lambda w: (w not in tagged and not (kind == "searches" and named and names_in(w, named)), order.get(w, len(order)), w))[:words]:
                by = {}
                for c, day, v in s.db.execute(f"select {land or 'null'}, day, {value} from {table} where {where} and word=? {'' if land else 'group by day'} order by 1, day", (*args, w)): by.setdefault(c or "", []).append((dt.date.fromisoformat(day).toordinal(), v))
                size = sum(map(len, by.values()))
                if l and size > room: break
                room -= size; l += [[w, c, dt.date.fromordinal(p[0][0]).isoformat(), [x for d, v in p for x in (d - p[0][0], v)]] for c, p in by.items()]
            return {"tool": tool, "kind": kind, "rows": n, "words": m, "first": a, "last": b, "list": l}
        s.q._site(owner, site); lists = s.db.execute("select distinct tool, kind from qy_history where owner=? and site=? order by tool, kind", (owner, site)).fetchall()
        out = [one("", "place", "qy_place", "", "(2*sum(place_x10*shows)+sum(shows))/(2*sum(shows))", "owner=? and site=? and place_x10 is not null and shows>0", (owner, site))]
        return [x for x in out + [one(t, k, "qy_history", "country", "value", "owner=? and site=? and tool=? and kind=?", (owner, site, t, k)) for t, k in lists] if x]

    def history(s, owner, site):
        """What was brought in, and first, under no tool name, each day's place from the business's own connected account."""
        s.q._site(owner, site); out = {}
        for t, k, w, c, day, v in s.db.execute("select tool, kind, word, country, day, value from qy_history where owner=? and site=? order by tool, kind, word, country, day", (owner, site)): out.setdefault((t, k), []).append({"word": w, "country": c, "day": day, "value": v})
        own = [{"word": w, "country": "", "day": day, "value": v} for w, day, v in s.db.execute("select word, day, (2*sum(place_x10*shows)+sum(shows))/(2*sum(shows)) from qy_place where owner=? and site=? and place_x10 is not null and shows>0 group by word, day order by word, day", (owner, site))]
        return ([{"tool": "", "kind": "place", "rows": own}] if own else []) + [{"tool": t, "kind": k, "rows": r} for (t, k), r in out.items()]

    def months(s, owner, word):
        """How often a word was searched, month by month, one list for each tool and country; tools are never mixed."""
        out = {}
        for site, t, c, day, v in s.db.execute("select site, tool, country, day, value from qy_history where owner=? and kind='searches' and word=? order by site, tool, country, day", (owner, norm(word))): out.setdefault((site, t, c), {})[day[:7]] = v
        return list(out.values())

    # ---- the public copy
    def _follow(s, n):
        """Websites followed here now. One that is new is looked for from this copy on; one nobody follows any more goes with its links."""
        now = {h for h, in s.db.execute("select site from qy_site union select rival from qy_rival")}; old = {h for h, in s.db.execute("select host from qy_open_want")}
        s.db.executemany("insert into qy_open_want values(?,?)", [(h, n) for h in now - old]); s._drop(old - now)

    def _drop(s, hosts):
        for h in hosts: s.db.execute("delete from qy_open_want where host=?", (h,)); s.db.execute("delete from qy_open_link where to_site=?", (h,))

    def step(s, now=None, most=1):
        """Reads the next files. A file is joined whole or not at all; one that cannot be read is tried again, then named as broken."""
        if not s.copy: return 0
        t, done = Q._now(now), 0
        run = s.db.execute("select n, id from qy_open_copy where ended is null").fetchone()
        if not run:
            new = s.copy.latest()
            if s.db.execute("select 1 from qy_open_copy where id=?", (new["id"],)).fetchone() or not s.db.execute("select 1 from qy_site").fetchone(): return 0
            n = s.db.execute("insert into qy_open_copy(id, day) values(?,?)", (new["id"], new["day"])).lastrowid
            s.db.executemany("insert or ignore into qy_open_file values(?,?,'waiting',0,0,0)", [(n, f) for f in s.copy.files(new["id"])]); s._follow(n); s.db.commit(); run = (n, new["id"])
        n, copy = run
        want = {h for h, in s.db.execute("select host from qy_open_want")}; words = {w for w, in s.db.execute("select distinct word from qy_word")} | {norm(y) for w, a in s.db.execute("select distinct name, also from qy_name where mine=1") for y in [w, *json.loads(a)]}
        for _ in range(most):
            f = s.db.execute("select name from qy_open_file where copy=? and (state='waiting' or (state='reading' and at<?)) order by tries, name limit 1", (n, t - O["claim_s"])).fetchone()
            if not f: break
            s.db.execute("update qy_open_file set state='reading', at=?, tries=tries+1 where copy=? and name=?", (t, n, f[0])); s.db.commit()
            try:
                with s.copy.open(copy, f[0]) as stream: pages = s._file(n, stream, want, words)
                s.db.execute("update qy_open_file set state='read', pages=? where copy=? and name=?", (pages, n, f[0]))
            except (OSError, EOFError, ValueError, KeyError, zlib.error):
                s.db.rollback(); s.db.execute("update qy_open_file set state=case when tries>=? then 'broken' else 'waiting' end where copy=? and name=?", (O["tries"], n, f[0]))
            s.db.commit(); done += 1
        if not s.db.execute("select 1 from qy_open_file where copy=? and state in ('waiting','reading')", (n,)).fetchone(): s.db.execute("update qy_open_copy set ended=? where n=?", (t, n)); s.db.commit()
        return done

    def _file(s, n, stream, want, words):
        pages, longest = 0, min(5, max((w.count(" ") + 1 for w in words), default=0))
        for address, body in records(stream):
            pages += 1; try_host = urllib.parse.urlsplit(address).hostname if "[" not in address else None
            if not try_host or len(address) > Q.ROBOT["address_max"]: continue
            site = bare(try_host); near = any(bare(h.decode("ascii", "replace")) in want for h in set(HOST.findall(body)))
            had = s.db.execute("select to_site, to_address from qy_open_link where from_address=?", (address,)).fetchall()
            if near or had:
                got = page(address, body, want)
                if got is not None:
                    got = {a: c for a, c in got.items() if bare(urllib.parse.urlsplit(a).hostname) != site}
                    for to_site, to in had:
                        if to not in got: s.db.execute("update qy_open_link set gone=? where from_address=? and to_address=? and gone is null", (n, address, to))
                    for to, c in got.items():
                        h = bare(urllib.parse.urlsplit(to).hostname)
                        if (h, to) not in had and s.db.execute("select count(*) from (select 1 from qy_open_link where to_site=? and from_site=? limit ?)", (h, site, O["pages_a_website"])).fetchone()[0] >= O["pages_a_website"]: continue
                        s.db.execute("insert into qy_open_link values(?,?,?,?,?,?,?,null) on conflict do update set counts=excluded.counts, last=excluded.last, gone=null", (h, site, address, to, int(c), n, n))
            m = TITLE.search(body) if longest else None
            if m:
                try: title = json.loads(m.group(1))
                except ValueError: continue
                w = WORDS.findall(norm(title[:300]))
                for hit in {" ".join(w[i:i + k]) for k in range(1, longest + 1) for i in range(len(w) - k + 1)} & words:
                    if s.db.execute("select count(*) from qy_open_title where word=?", (hit,)).fetchone()[0] < O["titles_a_word"]: s.db.execute("insert or ignore into qy_open_title values(?,?,?,?)", (hit, site, " ".join(title.split())[:300], address))
        return pages

    # ---- reading
    def _sites(s, host): return {a: {"links": k, "gone": g} for a, k, g in s.db.execute("select from_site, sum(gone is null), sum(gone is not null) from qy_open_link where to_site=? group by from_site", (host,))}

    def report(s, owner, site):
        """In the shape the screens use, or None before a first copy was read."""
        s.q._site(owner, site); c = s.db.execute("select n, day from qy_open_copy where ended is not null order by n desc limit 1").fetchone()
        if not c: return None
        read = lambda h: bool(s.db.execute("select 1 from qy_open_want where host=? and since<=?", (h, c[0])).fetchone())
        mine, rivals = s._sites(site), {r: s._sites(r) if read(r) else None for r, in s.db.execute("select rival from qy_rival where owner=? and site=? order by rival", (owner, site)).fetchall()}
        seen, here = {r: {a for a, x in l.items() if x["links"]} for r, l in rivals.items() if l is not None}, {a for a, x in mine.items() if x["links"]}
        least = min(len(seen), GAP); by = {}
        for r, l in seen.items():
            for a in l - here - {site} - set(rivals): by.setdefault(a, []).append(r)
        words = [w for w, in s.db.execute("select word from qy_word where owner=? and site=? order by word", (owner, site))]
        titles = {(a, t) for w in words[:200] for a, t in s.db.execute("select site, title from qy_open_title where word=? order by site limit 50", (w,))}
        return {"day": c[1], "wait": not read(site), "sites": [{"site": a, "links": x["links"], "more": x["links"] + x["gone"] >= O["pages_a_website"]} for a, x in sorted(mine.items(), key=lambda i: (-i[1]["links"], i[0])) if x["links"]][:O["shown"]],
                "lost": sorted(a for a, x in mine.items() if not x["links"])[:O["shown"]], "rivals": [{"rival": r, "sites": None if l is None else len(seen[r])} for r, l in rivals.items()], "least": least,
                "gap": [{"site": a, "rivals": sorted(l)} for a, l in sorted(by.items(), key=lambda i: (-len(i[1]), i[0])) if len(l) >= least][:O["shown"]] if least > 1 else [], "mentions": s.mentions(owner, site, here), "titles": [{"site": a, "text": t} for a, t in sorted(titles)][:1000]}

    def mentions(s, owner, site, here):
        """Pages of the copy whose title names the business and whose website does not link to it."""
        out = {}
        for n in s.q.asks.mine(owner, site):
            for a, t, x in s.db.execute("select site, title, address from qy_open_title where word=? order by site", (norm(n),)):
                if a not in here and a != site and not a.endswith("." + site): out.setdefault(a, {"site": a, "title": t, "address": x})
        return list(out.values())[:O["shown"]]

    # ---- rising before the monthly figures know (the same rule as qyRising in ts/src/querywords.ts)
    def week(s, owner, now=None):
        """Followed words that rise in two sources at least: the business's own search box and a free topic list. Looked at once a week."""
        t, out = Q._now(now), []
        ends = [_today(t - i * 7 * Q.DAY) for i in range(12, -1, -1)]
        for site, w in s.db.execute("select site, word from qy_word where owner=? order by site, word limit ?", (owner, O["rise_words"])).fetchall():
            box = [s.db.execute("select coalesce(sum(n),0) from qy_find where owner=? and site=? and word=? and day>=? and day<?", (owner, site, w, a, b)).fetchone()[0] for a, b in zip(ends, ends[1:])]
            up = rising({"search_box": box if any(box) else [], "wikipedia": (s.topics.weeks(w, 12) if s.topics else None) or []})
            s.db.execute("delete from qy_rise where owner=? and site=? and word=?", (owner, site, w))
            if up: s.db.execute("insert into qy_rise values(?,?,?,?,?)", (owner, site, w, _today(t), json.dumps(up))); out.append(w)
        s.db.commit()
        return out

    def risen(s, owner, site): return [{"word": w, "day": d, "sources": json.loads(x)} for w, d, x in s.db.execute("select word, day, sources from qy_rise where owner=? and site=? order by word", (owner, site))]

    # ---- who asked not to be written to: kept for good, for every website of this business
    def _no_letter(s, owner, d, at, now):
        h = bare(d["host"])
        if not re.fullmatch(r"[^\s/@:]+\.[^\s/@:.]+", h) or len(h) > 253: raise Refused("bad_address")
        s.db.execute("insert or ignore into qy_said_no values(?,?,?)", (owner, h, at))
        return h

    def said_no(s, owner): return [h for h, in s.db.execute("select host from qy_said_no where owner=? order by host", (owner,))]

    def forget(s, owner):
        for t in ("qy_history", "qy_cites", "qy_stall", "qy_rise", "qy_said_no"): s.db.execute(f"delete from {t} where owner=?", (owner,))
        s.unwanted()

    def unwanted(s):
        """Links to websites that no business has or watches any more."""
        s._drop({h for h, in s.db.execute("select host from qy_open_want where host not in (select site from qy_site union select rival from qy_rival)")})
