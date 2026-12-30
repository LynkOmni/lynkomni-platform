"""LynkQuery's desk in the cloud (owner, 25 December 2026; rules: catalog/query.v1.json, screens: ts/src/querydesk.ts and querycontent.ts):
the facts of a business, what a person noted of AI assistants' answers, the pages the law asks for, the pages read for a page plan, and the
figures of old pages. A plan reads only the pages a person listed, by their robots files, and keeps their headings and length, never their text."""
import bisect
import calendar
import datetime as dt
import itertools
import json
import re
import time
import unicodedata
import urllib.parse

from services import query as Q
from services.query_see import OPEN
from services.query_keep import Refused, _day, _today, _whole, fault, norm

R, L = Q.REG["answers"], Q.REG["links"]


def plain(v):
    """One form of a value: 3,500 and 3500 are the same (qdPlain in ts/src/querydesk.ts)."""
    t = re.sub(r"(\d)[\s,.'\u066c\u202f]+(?=\d{3}(?!\d))", r"\1", unicodedata.normalize("NFKC", v).lower(), flags=re.A)
    return " ".join(t.split())


def carries(value, text):
    v, t = plain(value), plain(text)
    if not v: return False
    return bool(re.search(rf"(?<![\d.,]){v}(?!\d)", t, re.A)) if re.fullmatch(r"\d+", v, re.A) else v in t


def _ago(day): return calendar.timegm(time.strptime(day, "%Y-%m-%d"))


def _line(x):
    x = " ".join(x.split()) if isinstance(x, str) else ""
    if not 0 < len(x) <= 200: raise Refused("fields")
    return x


def _beside(x, before):
    """The text on one side of a link as it is kept: the letters nearest to it, never cut inside a word and never somebody's contact ("": nothing kept). The same as qyBesideLink in ts/src/queryown.ts."""
    x, n = " ".join(unicodedata.normalize("NFC", re.sub(r"[\x00-\x1f\ufffd]", " ", x)).split()), L["around_letters"]
    if re.search(r"[^\s@]+@[^\s@]+|\+?\d(?:[\s().-]?\d){8,}", x): return ""
    if len(x) <= n: return x
    if before: return (x[-n:] if x[-n - 1] == " " else re.sub(r"^\S+\s", "", x[-n:])).strip()
    return (x[:n] if x[n] == " " else re.sub(r"\s\S+$", "", x[:n])).strip()


def _said(x):
    """The words of a link as they are kept: never somebody's contact (None: not kept). The same as qyLinkText in ts/src/queryown.ts."""
    if not isinstance(x, str): return None
    x = " ".join(unicodedata.normalize("NFC", re.sub(r"[\x00-\x1f\ufffd]", " ", x)).split())[:L["words_max"]].strip()
    return None if re.search(r"[^\s@]+@[^\s@]+|\+?\d(?:[\s().-]?\d){8,}", x) else x


def _bare(x): return "".join(c for c in unicodedata.normalize("NFKD", x.casefold()) if not unicodedata.combining(c))


def unsaid(word, text):
    """The parts of a searched word that a page's own text does not say. "cakes" is said by "cake"; words that only ask or mean "near me" are left out. Scripts without spaces are looked up as written."""
    R, text = Q.REG["chances"], _bare(text); skip = {_bare(x) for l in Q.REG["asked"]["start"].values() for x in l} | {_bare(x) for x in R["skip"]}
    said, out = set(re.findall(r"\w+", text)), []
    def near(a, b):                     # one begins the other, or two long words differ only at the end
        k = min(len(a), len(b)); n = next((i for i in range(k) if a[i] != b[i]), k); return k >= 3 and abs(len(a) - len(b)) <= 3 and (n == k or (k > 6 and n >= k - 2))
    for shown in dict.fromkeys(re.findall(r"\w+", word)):
        t = _bare(shown)
        if t in skip or t in said or (len(t) < R["letters"] and t.isascii()) or (t in text and re.search(r"[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]", t)) or any(near(t, u) for u in said): continue
        out.append(shown)
    return out


class QueryDesk:
    TABLES = ("qy_fact", "qy_fact_old", "qy_noted", "qy_law", "qy_where", "qy_outline", "qy_meaning", "qy_shown", "qy_changed", "qy_linklist", "qy_link", "qy_cover", "qy_wish", "qy_linkline")

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.db.executescript("""
        create table if not exists qy_fact(owner text, site text, name text, value text, source text, at integer, primary key(owner, site, name));
        create table if not exists qy_noted(id integer primary key, owner text, site text, kind text, assistant text, question text, day text, named integer, fact text, said text, told integer default 0);
        create table if not exists qy_law(owner text, site text, page text, primary key(owner, site, page));
        create table if not exists qy_fact_old(owner text, site text, name text, value text, at integer, primary key(owner, site, name, value));
        create table if not exists qy_where(owner text, site text, page text, said text, primary key(owner, site, page, said));
        create table if not exists qy_cover(owner text, site text, word text, day text, path text, done integer, parts integer, primary key(owner, site, word, day));
        create table if not exists qy_outline(owner text, site text, word text, place integer, address text, asked integer, state text, lang text, heads text, words integer, kinds text, country text default '', primary key(owner, site, word, country, address));
        create table if not exists qy_meaning(owner text, site text, word text, lines text, primary key(owner, site, word));
        create index if not exists qy_outline_at on qy_outline(owner, address, state);
        create table if not exists qy_wish(owner text, site text, host text, day text, came text, primary key(owner, site, host));
        create table if not exists qy_linkline(owner text, site text, of text, day text, links integer, sites integer, primary key(owner, site, of, day));
        create table if not exists qy_linklist(owner text, site text, of text, day text, at integer, was text, primary key(owner, site, of));
        create table if not exists qy_link(owner text, site text, of text, address text, target text, last_day text, words text, way text, pic integer, since text, around text, primary key(owner, site, of, address, target));
        create table if not exists qy_shown(owner text, site text, page text, word text, day text, shows integer, clicks integer, primary key(owner, site, page, word, day));
        create table if not exists qy_changed(owner text, site text, page text, day text, primary key(owner, site, page));""")
        cloud.desk = s

    # ---- changes from a device (called by query_keep.apply, which checks the person's right)
    def _fact(s, owner, d, at, now):
        site, name, value, src = s.q.keep._own(owner, d["site"]), _line(d["name"]), _line(d["value"]), d.get("source")
        if src is not None and s.q.host_of(src) != site: raise Refused("not_yours")
        if s.db.execute("select count(*) from qy_fact where owner=? and site=? and name<>?", (owner, site, name)).fetchone()[0] >= R["facts_max"]: raise Refused("plan_limit")
        s._newest("select at from qy_fact where owner=? and site=? and name=?", (owner, site, name), at)
        was = s.db.execute("select value from qy_fact where owner=? and site=? and name=?", (owner, site, name)).fetchone()
        s.db.execute("insert or replace into qy_fact values(?,?,?,?,?,?)", (owner, site, name, value, src, at)); s._replaced(owner, site, name, was and was[0], value, at)
        return site

    def _replaced(s, owner, site, name, was, value, at):
        """A changed fact leaves its old answer behind, so the own pages that still show it can be named: at once from the texts kept for the search box, then with each website check. The newest three; never one that the new answer holds itself."""
        key = (owner, site, name)
        for old, in s.db.execute("select value from qy_fact_old where owner=? and site=? and name=?", key).fetchall():
            if carries(old, value): s.db.execute("delete from qy_fact_old where owner=? and site=? and name=? and value=?", (*key, old))
        if was is None or carries(was, value): return
        s.db.execute("insert or replace into qy_fact_old values(?,?,?,?,?)", (*key, was, at)); s.db.execute("delete from qy_fact_old where owner=? and site=? and name=? and value not in (select value from qy_fact_old where owner=? and site=? and name=? order by at desc, rowid desc limit ?)", (*key, *key, R["old_facts"]))
        for a, *t in s.db.execute("select address, title, heads, words from qy_list where owner=? and site=?", (owner, site)).fetchall():
            if carries(was, " ".join(t)): s.db.execute("insert or ignore into qy_where values(?,?,?,?)", (owner, site, a, plain(was)))

    def _newest(s, sql, key, at):
        r = s.db.execute(sql, key).fetchone()
        if r and r[0] > at: raise Refused("newer_kept")

    def _fact_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"]); key = (owner, site, d["name"])
        s._newest("select at from qy_fact where owner=? and site=? and name=?", key, at)
        if not s.db.execute("delete from qy_fact where owner=? and site=? and name=?", key).rowcount: raise Refused("not_found")
        s.db.execute("delete from qy_fact_old where owner=? and site=? and name=?", key); return site

    def _answer(s, owner, d, at, now):
        site, fact = s.q.keep._own(owner, d["site"]), d["fact"]
        if not _day(d["day"]) or d["day"] > _today(now) or type(d["named"]) is not bool: raise Refused("fields")
        if fact is not None and not s.db.execute("select 1 from qy_fact where owner=? and site=? and name=?", (owner, site, fact)).fetchone(): raise Refused("not_found")
        if s.db.execute("select count(*) from qy_noted where owner=? and site=?", (owner, site)).fetchone()[0] >= R["noted_max"]: raise Refused("plan_limit")
        s.db.execute("insert into qy_noted(owner, site, kind, assistant, question, day, named, fact, said) values(?,?,'answer',?,?,?,?,?,?)", (owner, site, _line(d["assistant"]), _line(d["question"]), d["day"], int(d["named"]), fact, None if fact is None else _line(d["said"])))
        return site

    def _corrected(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not _day(d["day"]) or d["day"] > _today(now): raise Refused("fields")
        if not any(r["assistant"] == d["assistant"] and r["fact"] == d["fact"] and r["state"] in ("draft", "still_wrong") for r in s.wrong(owner, site)): raise Refused("wrong_state")
        s.db.execute("insert into qy_noted(owner, site, kind, assistant, day, fact) values(?,?,'corrected',?,?,?)", (owner, site, d["assistant"], d["day"], d["fact"]))
        return site

    def _law(s, owner, d, at, now):
        site, page = s.q.keep._own(owner, d["site"]), d["page"]
        if s.q.host_of(page) != site or len(page) > Q.ROBOT["address_max"]: raise Refused("not_yours")
        s.db.execute("insert or ignore into qy_law values(?,?,?)" if d["on"] else "delete from qy_law where owner=? and site=? and page=?", (owner, site, page))
        return site

    def _links(s, owner, d, at, now):
        """A whole list replaces the one before; what is in it no more stays with its last day, so what was lost can be told."""
        site, of, rows, day = s.q.keep._own(owner, d["site"]), d["of"], d["rows"], d["day"]
        if of != "": of = _line(of)
        if not _day(day) or day > _today(now) or not isinstance(rows, list) or not 0 < len(rows) <= L["list_max"]: raise Refused("fields")
        if of and not s.db.execute("select 1 from qy_linklist where owner=? and site=? and of=?", (owner, site, of)).fetchone() and s.db.execute("select count(*) from qy_linklist where owner=? and site=? and of<>''", (owner, site)).fetchone()[0] >= L["rivals_max"]: raise Refused("plan_limit")
        s._newest("select at from qy_linklist where owner=? and site=? and of=?", (owner, site, of), at)
        if not all(isinstance(r, list) and 2 <= len(r) <= 7 for r in rows): raise Refused("fields")
        rows = [(*r, *[None] * (7 - len(r))) for r in rows]
        if not all((w is None or isinstance(w, str)) and (way is None or way in L["ways"]) and pic in (None, 0, 1) and (since is None or (isinstance(since, str) and _day(since))) and (near is None or (isinstance(near, list) and len(near) == 3 and all(isinstance(v, str) and len(v) <= 4 * L["around_letters"] for v in near))) for _, _, w, way, pic, since, near in rows) or sum(r[6] is not None for r in rows) > L["around_most"]: raise Refused("fields")
        for a, to, *_ in rows:
            if not s.q.host_of(a) or len(a) > Q.ROBOT["address_max"] or (to is not None and (of or s.q.host_of(to) != site or len(to) > Q.ROBOT["address_max"])): raise Refused("fields")
        old = s.db.execute("select day, was from qy_linklist where owner=? and site=? and of=?", (owner, site, of)).fetchone()
        s.db.execute("delete from qy_link where owner=? and site=? and of=? and last_day<?", (owner, site, of, _today(now - L["keep_lost_days"] * Q.DAY)))
        was = None if not old else old[1] if old[0] == day else old[0]; known = {(a, b): x for a, b, x in s.db.execute("select address, target, since from qy_link where owner=? and site=? and of=? and last_day>=?", (owner, site, of, was or day))}
        if old and old[0] == day:                                           # the same day again: the new list alone counts, and what stood in the one before goes back there
            s.db.execute("delete from qy_link where owner=? and site=? and of=? and last_day=? and (? is null or since=?)", (owner, site, of, day, was, day)); s.db.execute("update qy_link set last_day=? where owner=? and site=? and of=? and last_day=?", (was, owner, site, of, day))
        s.db.execute("insert or replace into qy_linklist values(?,?,?,?,?,?)", (owner, site, of, day, at, was))
        s.db.executemany("insert or replace into qy_link values(?,?,?,?,?,?,?,?,?,?,?)", [(owner, site, of, a, to or "", day, None if w is None else _said(w), way, pic, since if since and since <= day else known[(a, to or "")] if (a, to or "") in known else day if was else None, None if near is None or not any(kept := [_beside(near[0], True), _beside(near[1], False), _beside(near[2], False)]) else json.dumps(kept, ensure_ascii=False)) for a, to, w, way, pic, since, near in rows])
        s.db.execute("insert or replace into qy_linkline values(?,?,?,?,?,?)", (owner, site, of, day, len({(a, to or "") for a, to, *_ in rows}), len({s.q.host_of(r[0]) for r in rows})))
        s.db.execute("delete from qy_linkline where owner=? and site=? and of=? and day not in (select day from qy_linkline where owner=? and site=? and of=? order by day desc limit ?)", (owner, site, of, owner, site, of, L["line_most"]))
        if not of: s.q.harm.arrived(owner, site, [r[0] for r in rows], day); s._wishes(owner, site)
        return site

    # ---- links a business would like to have, and how many there are over time
    def _wishes(s, owner, site):
        """Which wished websites link now, by the own newest list, with the first day; one that links no more is a wish again."""
        want = s.db.execute("select host, came from qy_wish where owner=? and site=?", (owner, site)).fetchall()
        if not want: return
        r = s.db.execute("select day from qy_linklist where owner=? and site=? and of=''", (owner, site)).fetchone(); here = {}
        for a, since in s.db.execute("select address, since from qy_link where owner=? and site=? and of='' and last_day=?", (owner, site, r[0])) if r else (): h = s.q.host_of(a); here[h] = min(here.get(h, "9"), since or r[0])
        s.db.executemany("update qy_wish set came=? where owner=? and site=? and host=?", [((came or here[h]) if h in here else None, owner, site, h) for h, came in want])

    def _wish(s, owner, d, at, now):
        site, h = s.q.keep._own(owner, d["site"]), s.q.host_of(d["address"])
        if not h or "." not in h or Q.search_engine(d["address"]): raise Refused("bad_address")
        if h == site: raise Refused("not_yours")
        if s.db.execute("select count(*) from qy_wish where owner=? and site=? and host<>?", (owner, site, h)).fetchone()[0] >= L["wants_most"]: raise Refused("plan_limit")
        s.db.execute("insert or ignore into qy_wish values(?,?,?,?,null)", (owner, site, h, _today(at))); s._wishes(owner, site); return site

    def _wish_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_wish where owner=? and site=? and host=?", (owner, site, d["host"])).rowcount: raise Refused("not_found")
        return site

    def wishes(s, owner, site): return [{"host": h, "day": d, "came": c} for h, d, c in s.db.execute("select host, day, came from qy_wish where owner=? and site=? order by came is null, came desc, host", (owner, site))]

    def link_line(s, owner, site):
        out = {}
        for of, *x in s.db.execute("select of, day, links, sites from qy_linkline where owner=? and site=? order by of, day", (owner, site)): out.setdefault(of, []).append(x)
        return out

    def both_ways(s, owner, site):
        """Websites that link here, by the own newest list, and that own pages link to: [website, their links, own pages], most first."""
        r = s.db.execute("select day from qy_linklist where owner=? and site=? and of=''", (owner, site)).fetchone()
        if not r: return []
        come, host, go = {}, {i: s.q.host_of(a) for i, a in s.db.execute("select id, address from qy_file where owner=? and site=? and n>0 and kind='out'", (owner, site))}, {}
        for a, in s.db.execute("select address from qy_link where owner=? and site=? and of='' and last_day=?", (owner, site, r[0])): h = s.q.host_of(a); come[h] = come.get(h, 0) + 1
        for l, in s.db.execute("select files from qy_uses where owner=? and site=?", (owner, site)) if host else ():
            for h in {host[i] for i in json.loads(l) if i in host} & come.keys(): go[h] = go.get(h, 0) + 1
        return sorted(([h, come[h], n] for h, n in go.items()), key=lambda x: (-x[1] - x[2], x[0]))[:L["wants_most"]]

    def _links_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_linklist where owner=? and site=? and of=?", (owner, site, d["of"])).rowcount: raise Refused("not_found")
        for x in ("qy_link", "qy_linkline"): s.db.execute(f"delete from {x} where owner=? and site=? and of=?", (owner, site, d["of"]))
        s._wishes(owner, site)
        return site

    def links(s, owner, site):
        """Each list with its links and those of the list before, in the shape the screens use."""
        out, one = {}, lambda a, t, x, w, way, pic, since, near: {"from": a, "to": t or None, **({} if w is None else {"words": w}), **({"way": way} if way else {}), **({"pic": bool(pic)} if pic is not None else {}), **({"since": since} if since else {}), **({"around": json.loads(near)} if near else {})}
        for of, day, was in s.db.execute("select of, day, was from qy_linklist where owner=? and site=? order by of", (owner, site)).fetchall():
            l = s.db.execute("select address, target, last_day, words, way, pic, since, around from qy_link where owner=? and site=? and of=? order by address, target", (owner, site, of)).fetchall()
            out[of] = {"day": day, "links": [one(*x) for x in l if x[2] == day], "gone": [one(*x) for x in l if x[2] == was != day],
                       **({} if of else {"lost": [{**one(*x), "last": x[2]} for x in sorted((x for x in l if x[2] != day), key=lambda x: x[2], reverse=True)[:L["lost_shown"]]]})}
        return out

    # ---- answers of AI assistants
    def facts(s, owner, site):
        """Each fact; was: old answers that still stand on own pages, with a few of the pages."""
        old = {}
        for n, v in s.db.execute("select name, value from qy_fact_old where owner=? and site=? order by at desc, rowid desc", (owner, site)).fetchall():
            l = [urllib.parse.urlsplit(p).path or "/" for p, in s.db.execute("select page from qy_where where owner=? and site=? and said=? order by page", (owner, site, plain(v)))]
            if l: old.setdefault(n, []).append({"value": v, "pages": l[:R["old_pages"]], "n": len(l)})
        return [{"name": n, "value": v, "source": a, **({"was": old[n]} if n in old else {})} for n, v, a in s.db.execute("select name, value, source from qy_fact where owner=? and site=? order by name", (owner, site)).fetchall()]

    def noted(s, owner, site):
        """In the order they were noted, in the shape the screens use."""
        return [{"kind": k, "assistant": a, "question": q, "day": d, "named": bool(n), "fact": f, "said": x} if k == "answer" else {"kind": k, "assistant": a, "fact": f, "day": d} for k, a, q, d, n, f, x in s.db.execute("select kind, assistant, question, day, named, fact, said from qy_noted where owner=? and site=? order by id", (owner, site))]

    def wrong(s, owner, site):
        """The same as qyWrongDesk: each assistant and fact once, with the own pages that carried the wrong value at the last check."""
        right, at = {f["name"]: f["value"] for f in s.facts(owner, site)}, {}
        for x in s.noted(owner, site):
            k = (x["assistant"].lower(), x["fact"]); was = at.get(k)
            if x["kind"] == "corrected":
                if was and was["state"] != "right_now": was.update(state="sent", again=_today(_ago(x["day"]) + R["again_days"] * Q.DAY))
                continue
            r = right.get(x["fact"])
            if r is None or x["said"] is None: continue
            if plain(x["said"]) == plain(r):
                if was: was.update(right=r, state="right_now", again=None)
            else: at[k] = {"assistant": x["assistant"], "fact": x["fact"], "question": x["question"], "said": x["said"], "right": r, "state": "still_wrong" if was and was["state"] in ("sent", "still_wrong") else "draft", "again": None}
        order = ("still_wrong", "draft", "sent", "right_now")
        return [{**r, "found_on": [p for p, in s.db.execute("select page from qy_where where owner=? and site=? and said=? order by page", (owner, site, plain(r["said"])))]} for r in sorted(at.values(), key=lambda r: order.index(r["state"]))]

    def scan(s, owner, site, page, text):
        """While the website is checked: does this page carry a value an assistant got wrong? Only the page's address is kept."""
        s.db.execute("delete from qy_where where owner=? and site=? and page=?", (owner, site, page))
        for said in [r["said"] for r in s.wrong(owner, site) if r["state"] != "right_now"] + [v for v, in s.db.execute("select value from qy_fact_old where owner=? and site=?", (owner, site)).fetchall()]:
            if carries(said, text): s.db.execute("insert or ignore into qy_where values(?,?,?,?)", (owner, site, page, plain(said)))

    def ask_again(s, owner, now=None):
        """Corrected answers whose two weeks are over, each told once."""
        today, out = _today(Q._now(now)), []
        for site in s.q.sites(owner):
            for r in s.wrong(owner, site):
                if r["state"] != "sent" or r["again"] > today: continue
                i = s.db.execute("select max(id) from qy_noted where owner=? and site=? and kind='corrected' and lower(assistant)=lower(?) and fact=?", (owner, site, r["assistant"], r["fact"])).fetchone()[0]
                if s.db.execute("update qy_noted set told=1 where id=? and told=0", (i,)).rowcount: out.append({"id": str(i), "website": site, "fact": r["fact"]})
        s.db.commit()
        return out

    # ---- page plans: pages a person listed, read by their own rules
    def outline(s, owner, role, site, word, addresses, now=None, country=""):
        """With a country: what search shows for the word there, to tell what it means there. Without: the pages of a page plan."""
        if role not in Q.REG["roles"]["research"]: raise PermissionError("not_allowed")
        t, w, l = Q._now(now), norm(word), list(dict.fromkeys(addresses)); s.q._site(owner, site)
        if not w or not 3 <= len(l) <= R["outline_max"]: raise ValueError("too_few")
        if any(not isinstance(a, str) or len(a) > Q.ROBOT["address_max"] or "." not in (s.q.host_of(a) or "") or Q.search_engine(a) for a in l): raise ValueError("bad_address")
        if not re.fullmatch(r"([A-Z]{2})?", country): raise ValueError("not_complete")
        if country and s.db.execute("select count(*) from (select 1 from qy_outline where owner=? and site=? and country<>'' and not (word=? and country=?) group by word, country)", (owner, site, w, country)).fetchone()[0] >= R["lands_most"]: raise ValueError("plan_limit")
        s.q.must_reach(owner, site)
        if s.q.left(owner, t) < len(l): raise ValueError("plan_limit")
        s.q.room_for_report(owner, t); s.q._report(owner, t)
        s.db.execute("delete from qy_outline where owner=? and site=? and word=? and country=?", (owner, site, w, country))
        for i, a in enumerate(l):
            s.db.execute("insert into qy_outline values(?,?,?,?,?,?,'waiting',null,null,null,null,?)", (owner, site, w, i, a, t, country))
            s.db.execute("insert or ignore into qy_wait(owner, site, address, why, tries, due) values(?,?,?,'outline',0,?)", (owner, s.q.host_of(a), a, t))
        s.db.commit()

    def closed(s, owner, address): s.db.execute("update qy_outline set state='closed' where owner=? and address=? and state='waiting'", (owner, address))

    def take(s, x, text):
        """One read page. Its headings and length are kept, never its text."""
        if not s.db.execute("select 1 from qy_outline where owner=? and address=? and state='waiting'", (x["owner"], x["address"])).fetchone(): return
        got = s.q.check.reader({"do": "outline", "html": text}) if x["answer"]["status"] == 200 else None
        s.db.execute("update qy_outline set state=?, lang=?, heads=?, words=?, kinds=? where owner=? and address=? and state='waiting'", ("read" if got else "not_read", got and got["lang"], json.dumps(got["headings"]) if got else None, got and got["words"], json.dumps({k: got[k] for k in ("kinds", "pics", "paras")}) if got else None, x["owner"], x["address"]))

    def outlines(s, owner, site):
        out = {}
        for w, a, st, lang, heads, n, kinds in s.db.execute("select word, address, state, lang, heads, words, kinds from qy_outline where owner=? and site=? and country='' order by asked desc, word, place", (owner, site)):
            o = out.setdefault(w, {"word": w, "waiting": 0, "closed": 0, "results": []})
            if st == "waiting": o["waiting"] += 1
            elif st == "read": o["results"].append({"address": a, "lang": lang, "headings": json.loads(heads), "words": n, **(k if isinstance(k := json.loads(kinds or "[]"), dict) else {"kinds": k}), **({"band": b["band"]} if (b := s.q.rivals.band(s.q.host_of(a))) else {})})
            else: o["closed"] += 1
        return list(out.values())

    def cover(s, owner, site, today):
        """How much of its topic each own page covers (catalog "cover"): {"word", "path", "parts": [[heading, said]], "was": how many of how many a month ago}."""
        C, out = Q.REG["cover"], []; since = (dt.date.fromisoformat(today) - dt.timedelta(days=C["month_days"])).isoformat(); planned = {x["word"]: x["page"] for x in s.q.see.writing(owner, site) if x["page"]}; front = s.q._site(owner, site)["front"].rstrip("/")
        for o in s.outlines(owner, site):
            if len(out) == C["words"]: break
            r = s.db.execute("select page from qy_shown where owner=? and site=? and word=? and day>=? group by page order by sum(shows) desc, page limit 1", (owner, site, norm(o["word"]), since)).fetchone(); a = r[0] if r else planned.get(o["word"]); a = front + a if a and a.startswith("/") else a
            x = a and s.db.execute("select title, heads, words, json_extract(p.answer, '$.lang') from qy_list l left join qy_page p on p.owner=l.owner and p.address=l.address where l.owner=? and l.address=?", (owner, a)).fetchone()
            if not x or len(x[2]) >= Q.REG["search_box"]["text_max"]: continue
            pages = [p for p in o["results"] if not x[3] or not p["lang"] or p["lang"][:2].lower() == x[3][:2].lower()]; on = {}
            if len(pages) < C["pages"]: continue
            for p in pages:
                for h in {norm(h) for h in p["headings"]} - {""}: on[h] = on.get(h, 0) + 1
            text = " ".join(x[:3]); parts = [[h, len(unsaid(h, text)) * 10 <= len(set(re.findall(r"\w+", h))) * 4] for h, n in sorted(on.items(), key=lambda y: (-y[1], y[0])) if n >= C["on"]][:20]
            if not parts: continue
            was = s.db.execute("select done, parts from qy_cover where owner=? and site=? and word=? and path=? and day<=? order by day desc limit 1", (owner, site, o["word"], urllib.parse.urlsplit(a).path or "/", since)).fetchone()
            out.append({"word": o["word"], "path": urllib.parse.urlsplit(a).path or "/", "parts": parts, "was": list(was) if was else None})
        return sorted(out, key=lambda y: (sum(b for _, b in y["parts"]) / len(y["parts"]), y["word"]))

    def cover_keep(s, owner, site, today):
        """Once a week, so a person sees whether a page came to say more or less of its topic."""
        for x in s.cover(owner, site, today): s.db.execute("insert or replace into qy_cover values(?,?,?,?,?,?,?)", (owner, site, x["word"], today, x["path"], sum(b for _, b in x["parts"]), len(x["parts"])))
        s.db.commit()

    # ---- what a word means in each country: from the headings of the pages search shows there, and the business's own list of meanings
    def _meaning(s, owner, d, at, now):
        site, w, l = s.q.keep._own(owner, d["site"]), norm(d["word"]), d["lines"]
        if not w or not isinstance(l, list) or not 0 < len(l) <= R["meanings_most"]: raise Refused("fields")
        l = [[_line(n)[:60], [norm(x) for x in signs if norm(x)][:R["signs_most"]]] for n, signs in l]
        if any(not n or not x for n, x in l): raise Refused("fields")
        s.db.execute("insert or replace into qy_meaning values(?,?,?,?)", (owner, site, w, json.dumps(l)))
        return site

    def meanings(s, owner, site): return [{"word": w, "lines": json.loads(l)} for w, l in s.db.execute("select word, lines from qy_meaning where owner=? and site=? order by word", (owner, site))]

    def lands(s, owner, site):
        out = {}
        for w, c, a, st, heads in s.db.execute("select word, country, address, state, heads from qy_outline where owner=? and site=? and country<>'' order by word, country, place", (owner, site)):
            o = out.setdefault((w, c), {"word": w, "country": c, "waiting": 0, "results": []})
            if st == "waiting": o["waiting"] += 1
            elif st == "read": o["results"].append({"address": a, "heads": " \n ".join(json.loads(heads))[:4000]})
        return list(out.values())

    # ---- old pages
    def shown(s, owner, site, rows):
        """How often each page was shown and opened in search, from the business's own connected account; a second reading of a day replaces the first."""
        if not s.q._site(owner, site)["google_ref"]: raise PermissionError("no_consent")
        s._shown(owner, site, rows); s.db.commit()

    def _shown(s, owner, site, rows):
        s.db.executemany("insert or replace into qy_shown values(?,?,?,?,?,?,?)", [(owner, site, p, norm(w), day, a, b) for p, w, day, a, b in rows if s.q.host_of(p) == site and _day(day) and _whole(a) and _whole(b) and fault(w) is None])

    def old_pages(s, owner, site, now=None, most=None):
        """Every page that answers, in the shape of QyOldPage. Sales are not known here, and links only from the business's own list; what is not known is null.
        With `most`: those that matter first, a page kept by law, then the ones left alone longest."""
        t = Q._now(now); since = _today(t - 365 * Q.DAY); s.q._site(owner, site)
        seen = dict(s.db.execute("select page, sum(visits) from qy_visit where owner=? and site=? and day>=? group by page", (owner, site, since)))
        changed, law, out = dict(s.db.execute("select page, day from qy_changed where owner=? and site=?", (owner, site))), {p for p, in s.db.execute("select page from qy_law where owner=? and site=?", (owner, site))}, []
        mine = s.links(owner, site).get(""); to = {}
        for x in (mine or {"links": []})["links"]: to.setdefault(x["to"], set()).add(s.q.host_of(x["from"]))
        whole = bool(mine) and all(x["to"] for x in mine["links"])          # a list without target pages says nothing about one page
        for a, ans in s.db.execute("select address, answer from qy_page p where owner=? and site=? order by address" if most is None else f"select address, answer from qy_page p left join qy_changed c on c.owner=p.owner and c.site=p.site and c.page=p.address left join qy_law w on w.owner=p.owner and w.site=p.site and w.page=p.address where p.owner=? and p.site=? and {OPEN} order by w.page is null, c.day is null, c.day, address limit {int(most)}", (owner, site)).fetchall():
            x = json.loads(ans)
            if x.get("status") != 200 or x.get("hops") or x.get("file"): continue
            w = s.db.execute("select word, sum(shows), sum(clicks) from qy_shown where owner=? and site=? and page=? and day>=? group by word order by 3 desc, 2 desc, 1", (owner, site, a, since)).fetchall()
            out.append({"address": a, "word": w[0][0] if w else "", "clicks": max(seen.get(urllib.parse.urlsplit(a).path or "/", 0), sum(r[2] for r in w)), "shows": sum(r[1] for r in w), "sales": None, "linking": len(to[a]) if a in to else 0 if whole else None, "changed_days": (t // Q.DAY - _ago(changed[a]) // Q.DAY) if a in changed else None, "law": a in law})
        return out

    def changed(s, owner, site, rows):
        s.db.executemany("insert or replace into qy_changed values(?,?,?,?)", [(owner, site, a, d[:10]) for a, d in rows if d and _day(d[:10])])

    def chances(s, owner, site, today):
        """Own pages that compete for one word, and words shown often but seldom clicked: worked out once a day (catalog "chances")."""
        return s.q.keep.known(owner, site, "chances", today, lambda: s._chances(owner, site, today))

    def _chances(s, owner, site, today):
        from services.query_ask import names_in
        R, end, out = Q.REG["chances"], s.q.google.until(owner, site, today), {"clash": [], "seldom": [], "devices": [], "unsaid": [], "swapped": [], "aim": [], "front": []}
        if end is None: return out
        back = lambda n: (dt.date.fromisoformat(end) - dt.timedelta(days=n)).isoformat(); span = (owner, site, back(R["days"]), back(1)); own = [n["name"] for n in s.q.asks.names(owner, site) if n["mine"]]; path = lambda a: urllib.parse.urlsplit(a).path or "/"
        most = {}                                            # one pass over the figures: {word: [(page, shows, clicks)]}, only for words shown often enough
        for w, l in itertools.groupby(s.db.execute("select word, page, sum(shows), sum(clicks) from qy_shown where owner=? and site=? and day between ? and ? group by word, page order by word, 3 desc, page", span), key=lambda r: r[0]):
            l = [r[1:] for r in l]
            if sum(r[1] for r in l) >= R["shows_least"]: most[w] = l[:10], sum(r[1] for r in l)
        for w, (l, n) in sorted(most.items(), key=lambda x: (-x[1][1], x[0])):
            p = [x for x in l if x[1] * 10_000 >= n * R["part_bp"]]
            if len(p) > 1 and not names_in(w, own): out["clash"].append({"word": w, "shows": n, "pages": [{"path": path(a), "shows": b, "clicks": c} for a, b, c in p]})
            if len(out["clash"]) == R["shown"]: break
        step = lambda x: next((i for i, m in enumerate(R["steps_x10"]) if x < m), None); near = {}
        for w, n, c, x in s.db.execute("select word, sum(shows), sum(clicks), cast(round(sum(1.0*place_x10*shows)/sum(shows)) as integer) from qy_place where owner=? and site=? and day between ? and ? and clicks is not null and shows>0 group by word having sum(shows)>=?", (*span, R["shows_least"])).fetchall():
            if step(x) is not None and not names_in(w, own): near.setdefault(step(x), []).append((w, n, c * 10_000 // n, x))
        for l in near.values():
            all_of, m = sorted(r for _, _, r, _ in l), len(l) - 1
            if m < R["others_least"]: continue
            for w, n, rate, x in l:
                k = bisect.bisect_left(all_of, rate); at = lambda i: all_of[i if i < k else i + 1]; mid = (at((m - 1) // 2) + at(m // 2)) // 2          # the middle of the others, without this word
                if rate * 10_000 < mid * R["less_than_bp"]: out["seldom"].append({"word": w, "place_x10": x, "shows": n, "rate_bp": rate, "usual_bp": mid, "missed": n * (mid - rate) // 10_000})
        for w, p, a, c, b in s.db.execute("""select word, cast(round(sum(case when device='phone' then 1.0*place_x10*shows end)/sum(case when device='phone' then shows end)) as integer), sum(case when device='phone' then shows end) a,
                cast(round(sum(case when device='computer' then 1.0*place_x10*shows end)/sum(case when device='computer' then shows end)) as integer), sum(case when device='computer' then shows end) b
                from qy_place where owner=? and site=? and day between ? and ? and shows>0 and place_x10 is not null group by word having a>=? and b>=?""", (*span, R["device_shows"], R["device_shows"])).fetchall():
            if abs(p - c) >= R["device_apart_x10"]: out["devices"].append({"word": w, "phone_x10": p, "computer_x10": c, "shows": a + b})
        out["devices"] = sorted(out["devices"], key=lambda r: (-abs(r["phone_x10"] - r["computer_x10"]) * r["shows"], r["word"]))[:R["shown"]]
        out["seldom"] = sorted(out["seldom"], key=lambda r: (-r["missed"], r["word"]))[:R["shown"]]
        for w, (l, n) in sorted(most.items(), key=lambda x: (-x[1][1], x[0])):
            if len(out["unsaid"]) == R["shown"]: break
            a, shows, _ = l[0]; x = s.db.execute("select title, heads, words from qy_list where owner=? and address=?", (owner, a)).fetchone()
            if shows * 10_000 < n * R["part_bp"] or names_in(w, own) or not x or len(x[2]) >= Q.REG["search_box"]["text_max"]: continue          # a text that was cut says nothing about what is missing
            gone = unsaid(w, " ".join(x))
            if gone: out["unsaid"].append({"word": w, "path": path(a), "shows": shows, "missing": gone})
        out["front"] = sorted(w for w, (l, n) in most.items() if path(l[0][0]) == "/" and l[0][1] * 10_000 >= n * R["part_bp"])[:R["front_most"]]      # words for which search mostly shows the front page
        for w, want in s.q.see.aims(owner, site).items():       # the page a person wants for a word, where search shows another one most
            if w in most and path(most[w][0][0][0]) != want: out["aim"].append({"word": w, "want": want, "path": path(most[w][0][0][0]), "shows": most[w][1]})
        out["aim"] = sorted(out["aim"], key=lambda r: (-r["shows"], r["word"]))[:R["shown"]]
        out["named"] = s.q.keep.name_visits(owner, site, today, own + [site, site.split(".")[0].replace("-", " ")])
        S = s.q.keep._spans(owner, site, today)
        if "now" in S and "before" in S:                       # another own page is shown for most of a word's searches than in the stretch before; only when every day of both was read
            def tops(a, b):
                for w, l in itertools.groupby(s.db.execute("select word, page, sum(shows) n from qy_shown where owner=? and site=? and day between ? and ? group by word, page order by word, n desc, page", (owner, site, a, b)), key=lambda r: r[0]):
                    l = [r[1:] for r in l]; n = sum(r[1] for r in l)
                    if n >= R["shows_least"] and l[0][1] * 2 > n: yield w, (l[0][0], n)
            now = dict(tops(*S["now"]))
            out["swapped"] = sorted(({"word": w, "now": path(now[w][0]), "before": path(a), "shows": now[w][1]} for w, (a, _) in tops(*S["before"]) if w in now and now[w][0] != a and not names_in(w, own)), key=lambda r: (-r["shows"], r["word"]))[:R["shown"]]
        for r in out["seldom"]: r["path"] = path(most[r["word"]][0][0][0]) if r["word"] in most else None
        return out

    def end_google(s, owner, site): s.db.execute("delete from qy_shown where owner=? and site=?", (owner, site))

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))
