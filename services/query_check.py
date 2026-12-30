"""LynkQuery's whole-website check in the cloud (owner, 25 December 2026; the checks: ts/src/querycheck.ts through ts/src/queryrun.ts).

A check begins at the front page, the robots file and the page list, follows the website's own links at the website's own pace, and ends when
nothing waits or the plan's pages are used. Every page is boiled down when it arrives and its text is not kept. The result is compared with
the one before: what is new, what is fixed, and what came back. A page that was not read this time is never called fixed.

Pages from the web are read by a separate program (services/workers/query_check.mjs) without keys or network, with a time and memory limit."""
import collections
import calendar, codecs
import datetime as dt
import hashlib
import itertools
import json
import os
import re
import secrets
import shutil
import subprocess
import urllib.parse
import zlib
import zoneinfo

from services import query as Q
from services.query_keep import Refused, _today

WORKER = os.path.join(Q.ROOT, "services", "workers", "query_check.mjs")
WHOLE = {"seconds": 900, "memory": 4096}          # the one job that looks at all pages of a website together
WEIGHT = {"high": 9, "medium": 3, "low": 1}
COSTS = {"high": 5, "medium": 2, "low": 1}                      # what a finding takes from the health: qyWeighed in ts/src/querycheck.ts
SECONDS, MEMORY_MB, LISTS, SAME_PATH = 60, 512, 10, 20


def node(job, seconds=SECONDS, memory=MEMORY_MB, program=WORKER):
    """One job for the reader. None when it broke or took too long."""
    try:
        r = subprocess.run([shutil.which("node") or "node", f"--max-old-space-size={memory}", program], input=json.dumps(job).encode("utf-8", "replace"), capture_output=True, timeout=seconds, env={"PATH": os.defpath})
        return json.loads(r.stdout) if r.returncode == 0 else None
    except (subprocess.TimeoutExpired, OSError, ValueError):
        return None


def text_of(body, headers):
    """The page's letters by what the website says they are; UTF-8 when it says nothing we know."""
    m = re.search(r"charset=[\"']?([\w.:-]{1,40})", headers.get("content-type", ""), re.I) or re.search(rb"<meta[^>]{0,200}?charset=[\"']?([\w.:-]{1,40})", body[:2048], re.I)
    name = (m.group(1).decode() if m and isinstance(m.group(1), bytes) else m.group(1)) if m else "utf-8"
    try: codecs.lookup(name)
    except LookupError: name = "utf-8"
    try: return body.decode("cp1252" if codecs.lookup(name).name == "iso8859-1" else name, "replace")
    except (LookupError, ValueError, TypeError, AttributeError): return body.decode("utf-8", "replace")


def strip(address, drop):
    """An address without the extras behind the question mark that do not matter: named ones, `utm_*` by their beginning, `*` all."""
    p, q, extra = address.partition("?")
    if not q: return address
    keep = [x for x in extra.split("&") if not any(x.partition("=")[0] == d or (d.endswith("*") and x.startswith(d[:-1])) for d in drop)]
    return p + ("?" + "&".join(keep) if keep else "")


def apart(old, new):
    """How many hundredths of a text are other words now, wherever they stand; None for a text too short to say. Scripts without blanks count letter by letter."""
    cut = lambda x: collections.Counter(re.findall(r"[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]|[^\W\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]+", x.lower())); a, b = cut(old), cut(new); n = max(a.total(), b.total())
    return None if n < Q.REG["scope"]["share_words"] else 100 - (a & b).total() * 100 // n


def outside(address, scope):
    """Whether a check leaves this address out: named to be left out, or not among the only ones to be read."""
    u = urllib.parse.urlsplit(address); path = u.path or "/"
    if scope["leave"] and path.startswith(tuple(scope["leave"])): return True
    return bool(scope["only"]) and (path + ("?" + u.query if u.query else "") not in scope["only"] and path not in scope["only"] if scope["exact"] else not path.startswith(tuple(scope["only"])))


def _one_off(a, b):
    """One letter too many, one missing, one wrong or two swapped, not at the very start; a different ending of the same word is no slip."""
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]: i += 1
    if i == 0 or i >= min(len(a), len(b)) - 1: return False
    x, y = a[i:], b[i:]
    return x[1:] == y[1:] or x[1:] == y or x == y[1:] or (x[1:2] + x[:1] + x[2:] == y and x[:1] != x[1:2])


def loose(text, kind):
    """How many bytes of a style or a script are blanks at the ends of lines, empty lines and notes. Careful: a note in the middle of a line stays, because it can be a part of a text."""
    size, out, note = len(text.encode("utf-8")), [], False
    for line in text.splitlines():
        x = line.strip()
        if note:
            if "*/" not in x: continue
            x, note = x.split("*/", 1)[1].strip(), False
        while x.startswith("/*") and not x.startswith("/*!"):
            if "*/" not in x[2:]: note, x = True, ""; break
            x = x[2:].split("*/", 1)[1].strip()
        if x and not (kind == "js" and x.startswith("//")): out.append(x)
    return max(0, size - len("\n".join(out).encode("utf-8")))


def alike_built(shapes):
    """(address, group) of pages whose frames have most parts in common (catalog "alike_build"). Each way of building is held beside the first, most used one of a group,
    so pages that differ a little more each time do not all become one."""
    B, ways = Q.REG["alike_build"], {}
    for a, sh in shapes:
        if len(sh) >= B["parts_least"]: ways.setdefault(sh, []).append(a)
    heads, out = [], []
    for sh, l in sorted(ways.items(), key=lambda x: (-len(x[1]), x[0]))[:5000]:
        mine = set(sh); g = next((i for i, h in enumerate(heads) if len(mine & h) * 100 >= len(mine | h) * B["same_pct"]), None)
        if g is None:
            if len(heads) >= 500: continue
            g = len(heads); heads.append(mine)
        out += [(a, g) for a in l]
    return out


def in_group(begins, path):
    """Whether a page belongs to an own group: its address begins in one of the ways, or it is one of the single pages (=), and nothing leaves it out (-)."""
    return any(path == b[1:] if b[0] == "=" else path.startswith(b) for b in begins if b[0] != "-") and not any(path.startswith(b[1:]) for b in begins if b[0] == "-")


class QueryCheck:
    TABLES = ("qy_run", "qy_part", "qy_part_found", "qy_listed", "qy_found", "qy_title", "qy_inside", "qy_print", "qy_own", "qy_aside", "qy_web", "qy_rule", "qy_rulehit", "qy_scope", "qy_twin", "qy_build", "qy_tongue", "qy_reach", "qy_cookie", "qy_file", "qy_uses", "qy_good", "qy_taken", "qy_slip", "qy_copy", "qy_weight", "qy_soon", "qy_phrase", "qy_counts", "qy_frame", "qy_daily", "qy_ms")

    def __init__(s, cloud, reader=node, drawer=None):
        s.q, s.db, s.reader, s.drawer = cloud, cloud.db, reader, drawer
        s.db.executescript("""
        create table if not exists qy_run(id integer primary key, owner text, site text, began integer, ended integer, most integer, facts text, health integer, asked integer, pages integer, new integer, fixed integer, back integer);
        create table if not exists qy_part(run integer, owner text, address text, page text, taps integer, primary key(run, address));
        create table if not exists qy_listed(run integer, owner text, address text, changed text, primary key(run, address)) without rowid;
        create table if not exists qy_part_found(run integer, owner text, address text, asked integer, lost integer, findings text, primary key(run, address));
        create table if not exists qy_found(owner text, site text, page text, id text, about text, level text, first_seen integer, last_seen integer, state text, times_back integer default 0, place integer, fixed_at integer, primary key(owner, site, page, id));
        create table if not exists qy_title(owner text, site text, address text, title text, primary key(owner, site, address));
        create table if not exists qy_inside(owner text, site text, address text, target text, words text, primary key(owner, site, address, target));
        create table if not exists qy_print(owner text, site text, address text, kept text, primary key(owner, site, address)) without rowid;
        create table if not exists qy_own(id integer primary key, owner text, site text, address text, path text, day text, what text, was text, now text);
        create table if not exists qy_aside(owner text, site text, id text, page text, why text, who text, at integer, until text not null default '', primary key(owner, site, id, page));
        create table if not exists qy_rule(id integer primary key, owner text, site text, part text, how text, words text, at integer, seen integer default 0, unique(owner, site, part, how, words));
        create table if not exists qy_good(owner text, site text, address text, n integer, item text, primary key(owner, site, address, n)) without rowid;
        create table if not exists qy_taken(owner text, site text, rule integer, address text, value text, primary key(owner, site, rule, address)) without rowid;
        create table if not exists qy_slip(owner text, site text, word text, near text, path text, n integer, primary key(owner, site, word)) without rowid;
        create table if not exists qy_scope(owner text, site text, leave text, most integer, every text, more text, primary key(owner, site));
        create table if not exists qy_rulehit(owner text, site text, rule integer, address text, broken integer, primary key(owner, site, rule, address)) without rowid;
        create table if not exists qy_file(id integer primary key, owner text, site text, kind text, address text, status integer, bytes integer, seen_at integer, silent integer default 0, n integer default 0, pages text, loose integer, of_bytes integer, unique(owner, site, kind, address));
        create table if not exists qy_copy(owner text, site text, address text, day text, body blob, primary key(owner, site, address)) without rowid;
        create table if not exists qy_uses(owner text, site text, address text, html integer, files text, links text, total integer, primary key(owner, site, address)) without rowid;
        create table if not exists qy_ms(owner text, site text, address text, ms integer, primary key(owner, site, address)) without rowid;
        create table if not exists qy_build(owner text, site text, address text, path text, grp integer, primary key(owner, site, address)) without rowid;
        create table if not exists qy_tongue(owner text, site text, address text, lang text, target text, primary key(owner, site, address, lang)) without rowid;
        create table if not exists qy_twin(owner text, site text, address text, path text, own integer, primary key(owner, site, address)) without rowid;
        create table if not exists qy_cookie(owner text, site text, address text, name text, days integer, safe integer, shut integer, primary key(owner, site, address, name)) without rowid;
        create table if not exists qy_reach(owner text, site text, address text, said text, primary key(owner, site, address, said)) without rowid;
        create table if not exists qy_daily(owner text, site text, path text, at integer, primary key(owner, site, path));
        create table if not exists qy_phrase(owner text, site text, phrase text, pages integer, n integer, primary key(owner, site, phrase)) without rowid;
        create table if not exists qy_counts(owner text, site text, path text, at integer, words integer, links integer, taps integer, was text, primary key(owner, site, path)) without rowid;
        create table if not exists qy_soon(owner text, site text, id text, level text, by_who text, at integer, primary key(owner, site, id));
        create table if not exists qy_frame(owner text, site text, what text, value text, at integer, primary key(owner, site, what));
        create table if not exists qy_weight(owner text, site text, path text, asked integer, counted integer, primary key(owner, site, path)) without rowid;
        create table if not exists qy_web(owner text, site text, address text, path text, links integer, taps integer, title text, about text, own_title text, own_about text, picture text, primary key(owner, site, address)) without rowid;
        create index if not exists qy_own_day on qy_own(owner, site, day, what);
        create index if not exists qy_own_path on qy_own(owner, site, path, day);
        create index if not exists qy_found_first on qy_found(owner, site, state, place, id, page);
        create index if not exists qy_found_page on qy_found(owner, page, id);
        create index if not exists qy_run_now on qy_run(owner, site, ended);""")
        cloud.check = s; s.broke = 0                          # answers that broke the reader since the start, for whoever watches the service

    def running(s, owner, site): return s.db.execute("select id, most, facts from qy_run where owner=? and site=? and ended is null", (owner, site)).fetchone()

    def start(s, owner, role, site, now=None):
        """One check at a time for a website. Nothing begins when the month's pages are used."""
        if role not in Q.REG["roles"]["research"]: raise PermissionError("not_allowed")
        t, front, r = Q._now(now), s.q._site(owner, site)["front"], s.running(owner, site)
        if r: return r[0]
        left = s.q.left(owner, t)
        s.q.must_reach(owner, site)
        if not left: raise ValueError("plan_limit")
        i = s.db.execute("insert into qy_run(owner, site, began, most, facts) values(?,?,?,?,?)", (owner, site, t, left, json.dumps({"known": True} if s.db.execute("select 1 from qy_print where owner=? and site=?", (owner, site)).fetchone() else {}))).lastrowid
        most = s.scope(owner, site)["most"]
        if most and most < left: s.db.execute("update qy_run set most=? where id=?", (most, i)); left = most
        u = urllib.parse.urlsplit(front); host, other = u.hostname, u.hostname[4:] if u.hostname.startswith("www.") else "www." + u.hostname
        s._probe(owner, site, t, robots=front + "robots.txt", llms=front + "llms.txt", unknown=f"{front}lynk-{secrets.token_hex(8)}", http=f"http://{host}/" if u.scheme == "https" else None, host=f"{u.scheme}://{other}/")
        c = s.scope(owner, site); s._add(owner, site, i, left, [front, *(urllib.parse.urljoin(front, p) for p in (c["only"] if c["exact"] else []))], t, 0); s.db.commit()
        return i

    def _probe(s, owner, site, t, **what):
        for k, a in what.items():
            if a: s.db.execute("insert or ignore into qy_wait(owner, site, address, why, tries, due) values(?,?,?,?,0,?)", (owner, site, a, f"probe:{k}", t))

    def _add(s, owner, site, run, most, addresses, t, taps=None):
        """New addresses of this website, each once in a check and never more than the plan holds. One path with endless extras is cut short."""
        n = s.db.execute("select count(*) from qy_part where run=?", (run,)).fetchone()[0]; c, front = s.scope(owner, site), s.q._site(owner, site)["front"]
        if c["deep"] is not None and (taps is None or taps > c["deep"]): return                       # deeper than the business wants; a page only the page list names has no known depth. Neither is ever called gone
        for a in addresses:
            if n >= most: return
            if c["drop"]: a = strip(a, c["drop"])
            if a != front and outside(a, c): continue
            if s.q.host_of(a) != site or len(a) > Q.ROBOT["address_max"]: continue
            p, _, extra = a.partition("?")
            if extra and s.db.execute("select count(*) from qy_part where run=? and address>=? and address<?", (run, p + "?", p + "@")).fetchone()[0] >= SAME_PATH: continue
            if s.db.execute("insert or ignore into qy_part values(?,?,?,null,?)", (run, owner, a, taps)).rowcount:
                n += 1; s.db.execute("insert into qy_wait(owner, site, address, why, tries, due) values(?,?,?,'run',0,?) on conflict(owner, address) do update set why='run' where why='prove'", (owner, site, a, t))

    def step(s, now=None, most=50):
        """The visits whose turn has come, each read and boiled down, and the checks that are done with them."""
        t, l = Q._now(now), s.q.step(now, most)
        for x in l:
            s.db.execute("savepoint taken")
            try: s._take(x, t)
            except Exception:                                  # one answer nobody foresaw never stops the others; its page counts as not read
                s.db.execute("rollback to taken"); r = s.running(x["owner"], x["site"])
                if r and x["why"] != "body" and not x["why"].startswith("file:") and not x["why"].startswith("probe:"): s.db.execute("insert into qy_part values(?,?,?,null,0) on conflict do update set page=null", (r[0], x["owner"], x["address"]))
                s.broke += 1
            s.db.execute("release taken")
        for run, owner, site in s.db.execute("select id, owner, site from qy_run r where ended is null and not exists(select 1 from qy_wait w where w.owner=r.owner and w.site=r.site and (w.why='run' or w.why like 'probe:%')) and not exists(select 1 from qy_wait w where w.owner=r.owner and w.why='file:'||r.id)").fetchall():
            if not s._rest(run, owner, site, t) and not s._look(run, owner, site, t): s._end(run, owner, site, t)
        s.db.commit()
        return l

    def _rest(s, run, owner, site, t):
        """Pages known from before that no link and no list named this time are looked at once more: gone, or only without a link."""
        most, facts = s.db.execute("select most, facts from qy_run where id=?", (run,)).fetchone(); facts = json.loads(facts)
        n = s.db.execute("select count(*) from qy_part where run=?", (run,)).fetchone()[0]
        if facts.get("rest") or n >= most or not s.q.left(owner, t) or not s.db.execute("select 1 from qy_part where run=? and page is not null", (run,)).fetchone(): return False
        l = [a for a, in s.db.execute("select address from qy_page p where owner=? and site=? and json_extract(answer,'$.status')=200 and seen_at<(select began from qy_run where id=?) and not exists(select 1 from qy_part q where q.run=? and q.address=p.address) order by address", (owner, site, run, run))]
        s.db.execute("update qy_run set facts=? where id=?", (json.dumps({**facts, "rest": True}), run)); s._add(owner, site, run, most, l, t)
        return s.db.execute("select 1 from qy_wait where owner=? and site=? and why='run'", (owner, site)).fetchone() is not None

    def _look(s, run, owner, site, t):
        """Once all pages are read, what they bring along or lead to is looked at: each picture, script, style and page of another website once, a week at most, the most used first."""
        facts = json.loads(s.db.execute("select facts from qy_run where id=?", (run,)).fetchone()[0])
        if facts.get("looked"): return False
        s.db.execute("update qy_run set facts=? where id=?", (json.dumps({**facts, "looked": True}), run)); F = Q.REG["files"]
        for a, in s.db.execute("select distinct address from qy_file where owner=? and site=? and (seen_at is null or seen_at<? or silent=1) group by address order by max(n) desc, min(id) limit ?", (owner, site, t - F["again_days"] * Q.DAY, F["a_check"])).fetchall():
            s.db.execute("insert or ignore into qy_wait(owner, site, address, why, tries, due) values(?,?,?,?,0,?)", (owner, s.q.host_of(a), a, f"file:{run}", t))
        return s.db.execute("select 1 from qy_wait where owner=? and why=?", (owner, f"file:{run}")).fetchone() is not None

    def _uses(s, owner, site, address, uses):
        """Which files a page uses, as numbers, so that a big website stays small."""
        s.db.execute("delete from qy_uses where owner=? and site=? and address=?", (owner, site, address)); ids = []
        for kind in ("out", "pic", "js", "css", "share"):
            for a in (uses or {}).get(kind, ()):
                if len(a) > Q.ROBOT["address_max"] or not s.q.host_of(a) or Q.search_engine(a): continue
                s.db.execute("insert or ignore into qy_file(owner, site, kind, address) values(?,?,?,?)", (owner, site, kind, a)); ids.append(s.db.execute("select id from qy_file where owner=? and site=? and kind=? and address=?", (owner, site, kind, a)).fetchone()[0])
        if uses: s.db.execute("insert into qy_uses values(?,?,?,?,?,?,null)", (owner, site, address, uses["html"], json.dumps(ids), json.dumps(uses.get("links") or [], ensure_ascii=False)))

    def _read_whole(s, owner, address, size, t):
        """An own style or script whose size changed since it was read is read once, to see how much of it is blanks and notes (catalog "looser")."""
        L, host = Q.REG["looser"], s.q.host_of(address)
        r = s.db.execute("select 1 from qy_file where owner=? and address=? and kind in ('js','css') and site=? and coalesce(of_bytes,-1)<>coalesce(?,-1)", (owner, address, host, size)).fetchone()
        if not r or not size or not L["least"] <= size <= L["most"]: return
        s.db.execute("update qy_file set of_bytes=? where owner=? and address=?", (size, owner, address)); s.db.execute("insert or ignore into qy_wait(owner, site, address, why, tries, due) values(?,?,?,'body',0,?)", (owner, host, address, t))

    @staticmethod
    def _bad(kind, status, silent):
        """Another website's page counts as gone only when its server says so, or was silent at two checks in a row: many websites turn robots away."""
        return status in (404, 410) or (status == 0 and silent > 1) if kind == "out" else status is not None and (status >= 400 or (status == 0 and silent > 1))

    def _filed(s, owner, site, pages):
        """What was seen of the files, page by page as facts for the checks, and file by file for the lists. A file nobody looked at yet is not counted."""
        F, at = Q.REG["files"], {i: (k, st, b, q) for i, k, st, b, q in s.db.execute("select id, kind, status, bytes, silent from qy_file where owner=? and site=?", (owner, site))}
        bad = {i for i, (k, st, b, q) in at.items() if s._bad(k, st, q)}; used, few, out = {}, {}, {}; read = {p["address"]: p for p in pages}
        for a, html, l in s.db.execute("select address, html, files from qy_uses where owner=? and site=? order by length(address), address", (owner, site)):
            p = read.get(a)
            if p is None or p["status"] != 200 or p["hops"]: continue
            l = [i for i in json.loads(l) if i in at]; size = lambda k: sum(at[i][2] or 0 for i in l if at[i][0] == k)
            for i in l:
                used[i] = used.get(i, 0) + 1
                if len(few.setdefault(i, [])) < F["pages"]: few[i].append(urllib.parse.urlsplit(a).path or "/")
            if l and all(at[i][1] is None for i in l): continue
            n = lambda k: sum(1 for i in l if i in bad and at[i][0] == k)
            out[a] = {"link_out_broken": n("out"), "img_broken": n("pic"), "og_image_broken": n("share"), "js_broken": n("js"), "css_broken": n("css"), "img_heavy": sum(1 for i in l if at[i][0] == "pic" and (at[i][2] or 0) > F["heavy"]), "bytes_js": size("js"), "bytes_css": size("css"), "bytes_total": html + size("js") + size("css") + size("pic")}
        s.db.executemany("delete from qy_file where id=?", [(i,) for i in at if i not in used]); s.db.executemany("update qy_file set n=?, pages=? where id=?", [(used[i], json.dumps(few[i]), i) for i in used])
        s.db.execute("update qy_uses set total=null where owner=? and site=?", (owner, site)); s.db.executemany("update qy_uses set total=? where owner=? and site=? and address=?", [(x["bytes_total"], owner, site, a) for a, x in out.items()])
        for p in pages:
            if p["address"] in out: p["filed"] = out[p["address"]]

    def _take(s, x, t):
        a = x["answer"]
        if x["why"].startswith("file:"):
            size = a["headers"].get("content-length", ""); size = int(size) if size.isdigit() and a["status"] == 200 else len(a["body"]) if a["status"] == 200 and len(a["body"]) > 1 else None
            s.db.execute("update qy_file set status=?, bytes=?, seen_at=?, silent=case when ?=0 then silent+1 else 0 end where owner=? and address=?", (a["status"], size, t, a["status"], x["owner"], x["address"])); s._read_whole(x["owner"], x["address"], size, t); return
        if x["why"] == "body":
            for i, kind in s.db.execute("select id, kind from qy_file where owner=? and address=? and kind in ('js','css')", (x["owner"], x["address"])).fetchall(): s.db.execute("update qy_file set loose=? where id=?", (loose(text_of(a["body"], a["headers"]), kind) if a["status"] == 200 else None, i))
            s.db.execute("delete from qy_known where owner=? and what='web'", (x["owner"],)); return
        if not x["why"].startswith("probe:"): s.q.desk.take(x, text_of(a["body"], a["headers"]))
        if x["why"] == "rival": s.q.rivals.take(x, text_of(a["body"], a["headers"]), t)
        if not x["why"].startswith("probe:"): s.q.looked(x["owner"], x["site"], x["address"], a["body"] if a["status"] == 200 and s.q.host_of(a["address"]) == x["site"] else b"")
        if x["why"] == "prove": return
        if x["why"] in ("moved", "listing") or x["why"].startswith(("door:", "once:")): s.q.site.take(x, text_of(a["body"], a["headers"]), t); return
        if x["why"].startswith("linked:"): s.q.harm.take(x, text_of(a["body"], a["headers"])); return
        if x["why"] in ("outline", "rival"): return
        if x["why"] == "daily": s._daily_seen(x, t); return
        r = s.running(x["owner"], x["site"])
        if not r: return
        run, most, facts = r[0], r[1], json.loads(r[2]); a, why = x["answer"], x["why"]
        front = s.q._site(x["owner"], x["site"])["front"]
        if why.startswith("probe:"):
            k, st, end = why[6:], a["status"], urllib.parse.urlsplit(a["address"])
            if k == "robots":
                text = a["body"].decode("utf-8", "replace")[:Q.ROBOT["robots_max_bytes"]] if 200 <= st < 300 else ""
                facts.update(robots_status=st, robots_text=text)
                if s.q.wire and front.startswith("https:"): facts.update(s.q.wire(urllib.parse.urlsplit(front).hostname, t))
                lists = [y for y in (s.reader({"do": "robots", "text": text}) or {"lists": []})["lists"] if s.q.host_of(y) == x["site"]][:LISTS] or [front + "sitemap.xml"]
                s._probe(x["owner"], x["site"], t, list=lists[0]); facts["lists"] = lists[1:]
            elif k == "list":
                body = a["body"]
                if body[:2] == b"\x1f\x8b":
                    try: body = zlib.decompressobj(47).decompress(body, Q.ROBOT["page_max_bytes"])
                    except zlib.error: body = b""
                got = s.reader({"do": "list", "xml": body.decode("utf-8", "replace")}) if 200 <= st < 300 else None
                facts.setdefault("list_status", st)
                if got and got["ok"]:
                    facts["list_status"] = st; facts["list_ok"] = True; facts["list_n"] = max(facts.get("list_n", 0), len(got["pages"]))
                    s.db.executemany("insert or replace into qy_listed values(?,?,?,?)", [(run, x["owner"], p["address"], p.get("changed")) for p in got["pages"][:r[1]]])
                    facts["lists"] = (facts.get("lists", []) + [y for y in got["lists"] if s.q.host_of(y) == x["site"]])[:LISTS - facts.get("lists_read", 0)]
                    s._add(x["owner"], x["site"], run, most, [p["address"] for p in got["pages"]], t)
                facts["lists_read"] = facts.get("lists_read", 0) + 1
                if facts.get("lists") and facts["lists_read"] < LISTS: s._probe(x["owner"], x["site"], t, list=facts["lists"].pop(0))
            elif k == "unknown": facts["unknown_status"] = st
            elif k == "llms": facts["llms_status"] = st
            elif k == "http": facts["http_open"] = 200 <= st < 300 and end.scheme == "http"
            elif k == "host": facts["two_hosts"] = 200 <= st < 300 and end.hostname == urllib.parse.urlsplit(x["address"]).hostname
            s.db.execute("update qy_run set facts=? where id=?", (json.dumps(facts), run)); return
        kind = a["headers"].get("content-type", "text/html").split(";")[0].strip().lower()
        if kind not in ("text/html", "application/xhtml+xml", "") and a["status"] < 400: s.db.execute("delete from qy_part where run=? and address=?", (run, x["address"])); return   # a picture or a file is not a page
        if a["status"] == 200 and not a["hops"]: s.q.desk.scan(x["owner"], x["site"], x["address"], text_of(a["body"], a["headers"]))
        read = {"address": x["address"], "status": a["status"], "hops": len(a["hops"]), "loop": a["loop"], "temporary": any(h["status"] in (302, 303, 307) for h in a["hops"]), "html": text_of(a["body"], a["headers"]), "headers": a["headers"], "ms": a["ms"]}; ask = {"do": "pages", "to": a["address"], "was": json.loads((s.db.execute("select kept from qy_print where owner=? and site=? and address=?", (x["owner"], x["site"], x["address"])).fetchone() or ["null"])[0]), "list": Q.REG["search_box"]["text_max"], "robots_text": facts.get("robots_text"), "reads": [read], "names": [{"to": to, "words": w} for to, w in s.db.execute("select address, title from qy_title where owner=? and site=? and address<>? order by address limit 5000", (x["owner"], x["site"], x["address"]))], "rules": s._rules_for(x["owner"], x["site"], x["address"]), "limits": s.scope(x["owner"], x["site"])["limits"]}; s._copy(x, a, t)
        got = s.reader(ask)
        seen = s._drawn(run, facts, x["address"], a, got[0] if got else None, read["html"])
        if seen is not None: read["rendered"] = seen; got = s.reader(ask) or got
        if got and got[0]: s._own(x, got[0].pop("kept", None), facts, t)
        page = got[0] if got else None
        if page: k = s.db.execute("select site_key from qy_key where owner=? and site=?", (x["owner"], x["site"])).fetchone(); page["counted"] = None if not k else k[0] in read["html"] or k[0] in (seen or "")
        if a["status"] == 200 and not a["hops"] and type(a["ms"]) in (int, float): s.db.execute("insert or replace into qy_ms values(?,?,?,?)", (x["owner"], x["site"], x["address"], int(a["ms"])))
        later = page.pop("later", []) if page else []
        s.db.execute("delete from qy_rulehit where owner=? and site=? and address=?", (x["owner"], x["site"], x["address"])); own = page.pop("rules", None) if page else None
        before = dict(s.db.execute("select rule, value from qy_taken where owner=? and site=? and address=?", (x["owner"], x["site"], x["address"])))
        s.db.execute("delete from qy_taken where owner=? and site=? and address=?", (x["owner"], x["site"], x["address"]))
        if own and facts.get("known") and before:              # what is taken from a page, such as its price, is another thing now
            path, day = urllib.parse.urlsplit(x["address"]).path or "/", Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t))
            s.db.executemany("insert into qy_own(owner, site, address, path, day, what, was, now) values(?,?,?,?,?,'taken',?,?)", [(x["owner"], x["site"], x["address"], path, day, before[i], v) for i, v in own.get("taken", []) if i in before and before[i] != v])
        if own: s.db.executemany("insert into qy_taken values(?,?,?,?,?)", [(x["owner"], x["site"], i, x["address"], v) for i, v in own.get("taken", [])])
        if own: s.db.executemany("insert into qy_rulehit values(?,?,?,?,?)", [(x["owner"], x["site"], i, x["address"], int(i in own["broken"])) for i in own["asked"]])
        own = page.pop("list", None) if page else None; was = s.db.execute("select read_at from qy_list where owner=? and address=?", (x["owner"], x["address"])).fetchone()
        s.q._keep_page(x["owner"], x["address"], page["title"] if own else "", own["heads"] if own else "", own["text"] if own else "", own is None, t); s._text_moved(x, was and _today(was[0]), t)
        s._names(x, page.pop("inside", []) if page else [], page)
        if page:
            s._uses(x["owner"], x["site"], x["address"], page.pop("uses", None)); goods = page.pop("goods", None) or []; s.db.execute("delete from qy_good where owner=? and site=? and address=?", (x["owner"], x["site"], x["address"]))
            if page["status"] == 200 and not page["hops"] and not page["hidden"]: s.db.executemany("insert into qy_good values(?,?,?,?,?)", [(x["owner"], x["site"], x["address"], i, json.dumps(g, ensure_ascii=False)) for i, g in enumerate(goods)])
            f = page.pop("found"); page.pop("facts"); page.pop("data")
            s.db.execute("insert or replace into qy_part_found values(?,?,?,?,?,?)", (run, x["owner"], x["address"], f["asked"], f["lost"], json.dumps(f["findings"])))
        s.db.execute("insert into qy_part values(?,?,?,?,null) on conflict do update set page=excluded.page", (run, x["owner"], x["address"], json.dumps(page) if page else None)); taps = s.db.execute("select taps from qy_part where run=? and address=?", (run, x["address"])).fetchone()[0]
        if a["hops"]: s._add(x["owner"], x["site"], run, most, [a["address"]], t, taps)                    # a forwarded address is the same tap
        s._add(x["owner"], x["site"], run, most, (page["own"] if page else []) + later, t, None if taps is None else taps + 1)

    def goods(s, owner, site):
        """The products of the own pages: how many can go into the list, what is missing how often, and the products with something missing first."""
        G, lacks, out, ready = Q.REG["goods"], {}, [], 0
        for a, i in s.db.execute("select address, item from qy_good where owner=? and site=? order by address, n", (owner, site)):
            g = json.loads(i); no = [k for k, v in zip(("name", "about", "price", "stock", "picture"), (g[0], g[1], g[2], g[4], g[5])) if not v]; ready += not no; no += [k for k, v in (("brand", g[6]), ("code", g[7])) if not v]
            for k in no: lacks[k] = lacks.get(k, 0) + 1
            out.append([urllib.parse.urlsplit(a).path or "/", g[0], f"{g[2]} {g[3]}".strip(), no])
        return {"all": len(out), "ready": ready, "lacks": sorted(([k, n] for k, n in lacks.items()), key=lambda x: (-x[1], x[0])), "rows": sorted(out, key=lambda x: (-len(x[3]), x[0]))[:G["shown"]]} if out else None

    def goods_file(s, owner, site):
        """The list itself: one product on a line, columns parted by tabs. Returns (how many are in it, how many there are, the text)."""
        G, n, out, had = Q.REG["goods"], 0, [], set()
        for a, k, i in s.db.execute("select address, n, item from qy_good where owner=? and site=? order by address, n", (owner, site)):
            name, about, price, money, stock, picture, brand, code, sku, cond = json.loads(i); n += 1
            if not (name and about and price and stock and picture) or len(out) >= G["file_most"]: continue
            key = sku if sku and sku not in had else "p-" + hashlib.sha256(f"{a} {k}".encode()).hexdigest()[:16]; had.add(key)
            out.append("\t".join((key, name, about, a, picture, stock, f"{price} {money}", brand, code, cond or "new")))
        return len(out), n, "\n".join(["\t".join(("id", "title", "description", "link", "image_link", "availability", "price", "brand", "gtin", "condition")), *out]) + "\n"

    def _copy(s, x, a, t):
        """The newest copy of an own page, for a business that asked for it; never of a page behind a password."""
        R, key = Q.REG["scope"], (x["owner"], x["site"], x["address"])
        if a["status"] != 200 or a["hops"] or len(a["body"]) > R["copy_bytes"] or not s.scope(*key[:2])["copy"] or s.q.gate.hidden(*key): return
        if s.db.execute("select count(*) from qy_copy where owner=? and site=? and address<>?", key).fetchone()[0] < R["copies_most"]: s.db.execute("insert or replace into qy_copy values(?,?,?,?,?)", (*key, Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t)), zlib.compress(a["body"], 9)))

    def _own(s, x, kept, facts, t):
        """What a page looked like at the check before, and what changed since. At a website's first check every page would be new, so nothing is."""
        if not kept or not kept["print"]: return
        key = (x["owner"], x["site"], x["address"]); old = s.db.execute("select kept from qy_print where owner=? and site=? and address=?", key).fetchone(); s.db.execute("insert or replace into qy_print values(?,?,?,?)", (*key, json.dumps(s._since(old, kept["print"], t))))
        path, day = urllib.parse.urlsplit(x["address"]).path or "/", Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t))
        s.db.executemany("insert into qy_own(owner, site, address, path, day, what, was, now) values(?,?,?,?,?,?,?,?)", [(*key, path, day, c["what"], c["was"], c["now"]) for c in kept["changes"] if facts.get("known") or c["what"] != "new"])

    def _text_moved(s, x, was, t):
        """More of a page's text changed at once than the owner wants to miss: told as one of the changes, with how much of it is another one now."""
        key, day = (x["owner"], x["site"], x["address"]), _today(t); least = s.scope(*key[:2])["share"]
        if not least or not was: return
        r = s.db.execute("select w.words, l.words, p.kept from qy_was w join qy_list l on l.owner=w.owner and l.address=w.address join qy_print p on p.owner=w.owner and p.address=w.address where w.owner=? and w.site=? and w.address=? and w.day=?", (*key, day)).fetchone()
        if not r or (json.loads(r[2]).get("since") or "") < was or s.db.execute("select 1 from qy_own where owner=? and site=? and address=? and day=? and what='text_much'", (*key, day)).fetchone(): return
        n = apart(r[0], r[1])
        if n is not None and n >= least: s.db.execute("insert into qy_own(owner, site, address, path, day, what, was, now) values(?,?,?,?,?,'text_much','',?)", (*key, urllib.parse.urlsplit(x["address"]).path or "/", day, f"{n}%"))

    def _since(s, old, now, t):
        """Since when a page's text is the same. Read once with its scripts and once without, the difference is ours, so the day stays."""
        old = json.loads(old[0]) if old else {}
        if now.get("sum") and (now["sum"] != old.get("sum") and (old.get("drawn") == now.get("drawn") or not old.get("since"))): return {**now, "since": _today(t)}
        return {**now, "since": old["since"]} if old.get("since") else now

    def still(s, owner, site, visits, day):
        """Own pages allowed in search whose text nobody changed for as many months as the business chose, the most visited first; before that, since when texts are compared."""
        m = s.scope(owner, site)["still"]; d = dt.date.fromisoformat(day); n = d.year * 12 + d.month - 1 - m; line = dt.date(n // 12, n % 12 + 1, min(d.day, calendar.monthrange(n // 12, n % 12 + 1)[1])).isoformat()
        l = [(urllib.parse.urlsplit(a).path or "/", k["since"]) for a, k in ((a, json.loads(k)) for a, k in s.db.execute("select address, kept from qy_print where owner=? and site=?", (owner, site))) if k.get("since") and k["status"] == 200 and not k["hops"] and not k["hidden"]]
        rows = sorted(([p, x, visits.get(p, 0)] for p, x in l if x <= line), key=lambda x: (-x[2], x[1], x[0])); return {"months": m, "from": min(x for _, x in l), "all": len(rows), "rows": rows[:20]} if l else None

    def own_changes(s, owner, site, now=None):
        """The list below, worked out once a day and again after a check that found something; a check under way is not told in pieces."""
        s.q._site(owner, site); day = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(Q._now(now))); last = s.db.execute("select coalesce(max(id),0) from qy_own where owner=? and site=?", (owner, site)).fetchone()[0]
        if not last: return []
        ask = lambda: s.q.keep.known(owner, site, "own", day, lambda: {"last": last, "rows": s._own_changes(owner, site, now)}); r = ask()
        if r["last"] != last and not s.running(owner, site): s.db.execute("delete from qy_known where owner=? and site=? and what='own'", (owner, site)); r = ask()
        return r["rows"]

    def _own_changes(s, owner, site, now=None):
        """What changed on the business's own website, one line for each kind of change and day: how many pages, a few of them, and their visits
        in as many whole days after as before. A change is one possible reason for more or fewer visits, never a proof."""
        R, t = Q.REG["own_changes"], Q._now(now); on = lambda n, d=None: (dt.date.fromisoformat(d or Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t))) + dt.timedelta(days=n)).isoformat()
        first, out = s.db.execute("select min(day) from qy_visit where owner=? and site=?", (owner, site)).fetchone()[0], []
        s.db.execute("create temp table if not exists qy_most(page text primary key, v integer) without rowid"); s.db.execute("delete from temp.qy_most")
        s.db.execute("insert into temp.qy_most select page, sum(visits) from qy_visit where owner=? and site=? and day>? and exists(select 1 from qy_own where owner=? and site=?) group by page", (owner, site, on(-28), owner, site))
        for day, what, n, last in s.db.execute("select day, what, count(distinct address), max(id) from qy_own where owner=? and site=? and day>? group by day, what order by day desc, max(id) desc limit ?", (owner, site, on(-R["days"]), R["lines"])).fetchall():
            key = (owner, site, day, what)
            pages = [dict(zip(("address", "was", "now"), r)) for r in s.db.execute("select o.address, o.was, o.now from qy_own o left join temp.qy_most q on q.page=o.path where o.owner=? and o.site=? and o.day=? and o.what=? order by coalesce(q.v,0) desc, o.address limit ?", (*key, R["pages"]))]
            span, visits = min(R["days_most"], (dt.date.fromisoformat(on(0)) - dt.date.fromisoformat(day)).days - 1), None
            if span >= R["days_least"] and first and first <= on(-span, day) and not s.q.rest.unsure(on(-span, day), on(span, day)):
                both = lambda a, b: s.db.execute("select coalesce(sum(visits),0) from qy_visit where owner=? and site=? and day between ? and ? and page in (select path from qy_own where owner=? and site=? and day=? and what=?)", (owner, site, a, b, *key)).fetchone()[0]
                visits = {"days": span, "before": both(on(-span, day), on(-1, day)), "after": both(on(1, day), on(span, day))}
            out.append({"day": day, "what": what, "n": n, "pages": pages, "visits": visits})
        return out

    # ---- what a check reads (through query_keep.apply)
    def scope(s, owner, site):
        r = s.db.execute("select leave, most, every, more from qy_scope where owner=? and site=?", (owner, site)).fetchone(); plain = {"only": [], "exact": False, "drop": [], "slow": False, "day": None, "hour": None, "zone": "", "lang": "", "limits": {}, "copy": False, "deep": None, "still": Q.REG["scope"]["still_usual"], "few": 1, "share": None, "apart": []}
        return {"leave": json.loads(r[0]), "most": r[1], "every": r[2], **plain, **json.loads(r[3] or "{}")} if r else {"leave": [], "most": None, "every": "week", **plain}

    def _scope(s, owner, d, at, now):
        site, R = s.q.keep._own(owner, d["site"]), Q.REG["scope"]; l = [str(x).strip() for x in d["leave"]] if isinstance(d["leave"], list) else None
        if l is None or len(l) > R["leave_most"] or any(not x.startswith("/") or len(x) > R["letters"] or x == "/" for x in l) or d["every"] not in R["every"] or not (d["most"] is None or Q.REG["plans"] and type(d["most"]) is int and 1 <= d["most"] <= 1_000_000): raise Refused("not_complete")
        only, drop = ([str(x).strip() for x in d.get(k) or []] if isinstance(d.get(k) or [], list) else None for k in ("only", "drop")); day, hour, zone = d.get("day"), d.get("hour"), d.get("zone") or ""
        if only is None or drop is None or len(only) > R["only_most"] or len(drop) > R["drop_most"] or any(not x.startswith("/") or len(x) > R["letters"] for x in only) or any(not re.fullmatch(r"[\w.\[\]-]{1,60}\*?|\*", x) for x in drop): raise Refused("not_complete")
        if (day is not None and (type(day) is not int or not 0 <= day <= 6)) or (hour is not None and (type(hour) is not int or not 0 <= hour <= 23)) or ((day is None) != (hour is None)) or (day is not None and zone not in zoneinfo.available_timezones()): raise Refused("not_complete")
        more = {"only": only, "exact": bool(d.get("exact")) and bool(only), "drop": drop, "slow": bool(d.get("slow")), "day": day, "hour": hour, "zone": zone if day is not None else "", "lang": d.get("lang") or "", "limits": d.get("limits") or {}, "copy": bool(d.get("copy")), "deep": d.get("deep"), "still": d.get("still", R["still_usual"]), "few": d.get("few", 1), "share": d.get("share"), "apart": d.get("apart") or []}
        if not isinstance(more["apart"], list) or len(more["apart"]) > R["drop_most"] or any(not isinstance(x, str) or not re.fullmatch(r"[\w.\[\]-]{1,60}\*?|\*", x) for x in more["apart"]): raise Refused("not_complete")
        if not isinstance(more["limits"], dict) or not set(more["limits"]) <= set(R["limits"]) or any(type(v) is not int or not 2 <= v <= R["limits_kb"].get(k, R["limit_most"]) for k, v in more["limits"].items()): raise Refused("not_complete")
        if more["deep"] is not None and (type(more["deep"]) is not int or not 0 <= more["deep"] <= R["deep_most"]): raise Refused("not_complete")
        if type(more["still"]) is not int or more["still"] not in R["still_months"] or type(more["few"]) is not int or not 1 <= more["few"] <= R["few_most"] or more["share"] not in (None, *R["share"]): raise Refused("not_complete")
        if not more["copy"]: s.db.execute("delete from qy_copy where owner=? and site=?", (owner, site))
        if not isinstance(more["lang"], str) or not re.fullmatch(r"([a-z]{2,3}(-[A-Za-z]{2,4})?)?", more["lang"]): raise Refused("not_complete")
        s.db.execute("insert or replace into qy_scope values(?,?,?,?,?,?)", (owner, site, json.dumps(l), d["most"], d["every"], json.dumps(more))); s._left_out(owner, site); return site

    def _left_out(s, owner, site):
        """Findings on pages the business leaves out go away."""
        c = s.scope(owner, site); front = s.q._site(owner, site)["front"]
        if not c["leave"] and not c["only"]: return
        gone = [p for p, in s.db.execute("select distinct page from qy_found where owner=? and site=?", (owner, site)) if p != front and outside(p, c)]
        s.db.executemany("delete from qy_found where owner=? and site=? and page=?", [(owner, site, p) for p in gone]); s.db.executemany("delete from qy_taken where owner=? and site=? and address=?", [(owner, site, p) for p in gone]); s.db.executemany("delete from qy_rulehit where owner=? and site=? and address=?", [(owner, site, p) for p in gone])

    # ---- a business's own checks (through query_keep.apply)
    def _rule(s, owner, d, at, now):
        site, R = s.q.keep._own(owner, d["site"]), Q.REG["rules"]; part, words = d["part"].strip(), " ".join(d["words"].split())
        if d["how"] not in R["ways"] or not words or (d["how"] == "take" and not all(x.strip() for x in (words.split(R["gap"]) if words.count(R["gap"]) == 1 else [""]))) or len(words) > R["letters"] or len(part) > R["letters"] or (part and not part.startswith(("/", "group:"))): raise Refused("not_complete")
        if part.startswith("group:") and not s.db.execute("select 1 from qy_bunch where owner=? and site=? and name=?", (owner, site, part[6:])).fetchone(): raise Refused("not_found")
        if s.db.execute("select count(*) from qy_rule where owner=? and site=?", (owner, site)).fetchone()[0] >= R["most"]: raise Refused("plan_limit")
        s.db.execute("insert or ignore into qy_rule(owner, site, part, how, words, at) values(?,?,?,?,?,?)", (owner, site, part, d["how"], words, now)); return site

    def _rule_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"]); r = s.db.execute("select id from qy_rule where owner=? and site=? and part=? and how=? and words=?", (owner, site, d["part"], d["how"], d["words"])).fetchone()
        if not r: raise Refused("not_found")
        s.db.execute("delete from qy_rule where id=?", r); s.db.execute("delete from qy_taken where owner=? and site=? and rule=?", (owner, site, r[0])); s.db.execute("delete from qy_rulehit where owner=? and site=? and rule=?", (owner, site, r[0])); return site

    def _rules_for(s, owner, site, address):
        """The own checks to ask of one page. A check for an own group of pages goes along only with a page of that group, then as a check for every page."""
        path, out = urllib.parse.urlsplit(address).path or "/", []
        for i, part, how, words in s.db.execute("select id, part, how, words from qy_rule where owner=? and site=? order by id", (owner, site)).fetchall():
            if part.startswith("group:"):
                g = s.db.execute("select begins from qy_bunch where owner=? and site=? and name=?", (owner, site, part[6:])).fetchone()
                if not g or not in_group(json.loads(g[0]), path): continue
                part = ""
            out.append({"id": i, "part": part, "how": how, "words": words})
        return out

    def rules(s, owner, site):
        """Each own check with how many pages it was asked of and how many break it, a few of them by name; before the next website check nothing is known."""
        out = []
        for i, part, how, words, seen in s.db.execute("select id, part, how, words, seen from qy_rule where owner=? and site=? order by id", (owner, site)).fetchall():
            n, bad = s.db.execute("select count(*), coalesce(sum(broken),0) from qy_rulehit where owner=? and site=? and rule=?", (owner, site, i)).fetchone()
            out.append({"part": part, "how": how, "words": words, "pages": n if seen else None, "broken": bad if seen else None, "shown": [urllib.parse.urlsplit(a).path or "/" for a, in s.db.execute("select address from qy_rulehit where owner=? and site=? and rule=? and broken=1 order by address limit ?", (owner, site, i, Q.REG["rules"]["shown"]))] if seen else []})
            if how == "take" and seen: out[-1]["taken"] = [[v, k, urllib.parse.urlsplit(a).path or "/"] for v, k, a in s.db.execute("select value, count(*) k, min(address) from qy_taken where owner=? and site=? and rule=? group by value order by k desc, value limit ?", (owner, site, i, Q.REG["rules"]["taken"]))]
        return out

    def web(s, owner, site, since):
        """The view below, worked out once a day and again after each check."""
        return s.q.keep.known(owner, site, "web", since, lambda: s._web(owner, site, since))

    def _web(s, owner, site, since):
        """How the own pages hang together: pages by taps from the start (the last group holds all beyond), the most linked, those far away and those
        no page links to, the most visited first. None before a first check."""
        W, one = Q.REG["web"], lambda sql, *a: s.db.execute(sql, a).fetchall()
        taps = {}
        for d, n in one("select taps, count(*) from qy_web where owner=? and site=? group by taps", owner, site): k = None if d is None else min(d, W["taps_most"]); taps[k] = taps.get(k, 0) + n
        if not taps: return None
        see = "select w.path, w.links, w.taps, coalesce(v.n,0) from qy_web w left join (select page, sum(visits) n from qy_visit where owner=? and site=? and day>=? group by page) v on v.page=w.path where w.owner=? and w.site=? and "
        rows = lambda where, order, *a: [dict(zip(("path", "links", "taps", "visits"), r)) for r in one(see + where + f" order by {order}, w.path limit ?", owner, site, since, owner, site, *a, W["shown"])]
        nice = [dict(zip(("path", "title", "text", "own_title", "own_text", "picture", "visits", "same"), (p, ot or ti, oa or ab, bool(ot), bool(oa), pic, v, one("select count(*) from qy_web where owner=? and site=? and picture=?", owner, site, pic)[0][0] if pic else 0)))
                for p, ti, ab, ot, oa, pic, v in one(see.replace("w.path, w.links, w.taps,", "w.path, w.title, w.about, w.own_title, w.own_about, w.picture,") + "1 order by coalesce(v.n,0) desc, w.path limit ?", owner, site, since, owner, site, W["shown"])]
        n, *no = one("select count(*), sum(picture=''), sum(own_title=''), sum(own_about='') from qy_web where owner=? and site=?", owner, site)[0]
        # how far the own pages get in search: open, allowed in search (the list for the search box holds only those), shown, and with a visit; the last two only when every day was read
        own = "from qy_web w where w.owner=? and w.site=?"; free = " and exists(select 1 from qy_list l where l.owner=w.owner and l.address=w.address)"; S = s.q.keep._spans(owner, site, (dt.date.fromisoformat(since) + dt.timedelta(days=28)).isoformat()).get("now")
        way = {"all": one("select count(*) " + own, owner, site)[0][0], "open": one("select count(*) " + own + free, owner, site)[0][0], "read": None, "unread": None, "shown": None, "came": None, "never": None}
        robots = s.q.logs.pages(owner, site, since)
        if robots is not None:
            left = [r for r in one("select w.path, w.links " + own + free + " order by w.links desc, w.path", owner, site) if r[0] not in robots]; way.update(read=way["open"] - len(left), unread={"all": len(left), "rows": [list(r) for r in left[:W["shown"]]]})
        if S:
            seen = " and {}exists(select 1 from qy_shown h where h.owner=w.owner and h.site=w.site and h.page=w.address and h.day between ? and ? and h.shows>0{})"; hid = one("select w.path, w.links " + own + free + seen.format("not ", "") + " order by w.links desc, w.path", owner, site, *S)
            way.update(shown=way["open"] - len(hid), came=one("select count(*) " + own + free + seen.format("", " and h.clicks>0"), owner, site, *S)[0][0], never={"all": len(hid), "rows": [list(r) for r in hid[:W["shown"]]]})
        blind = one("select path from qy_weight where owner=? and site=? and counted=0 order by path", owner, site); way["blind"] = {"all": len(blind), "rows": [p for p, in blind[:W["shown"]]]} if one("select 1 from qy_weight where owner=? and site=? and counted is not null limit 1", owner, site) else None
        near = {}
        for g, p, v in one("select w.own, w.path, coalesce(v.n,0) from qy_twin w left join (select page, sum(visits) n from qy_visit where owner=? and site=? and day>=? group by page) v on v.page=w.path where w.owner=? and w.site=?", owner, site, since, owner, site): near.setdefault(g, []).append([p, v])
        near = [sorted(l, key=lambda x: (-x[1], len(x[0]), x[0])) for l in near.values()]; near.sort(key=lambda l: (-sum(x[1] for x in l), -len(l), l[0][0]))      # the group with most visits loses most
        said, few = [], W["shown"]
        for x, k in one("select said, count(*) k from qy_reach where owner=? and site=? group by said order by k desc, said", owner, site): said.append((x, k))
        told = said if len(said) <= 2 * few else said[:few] + said[-few:]
        reach = [{"said": x, "n": k, "pages": [urllib.parse.urlsplit(a).path or "/" for a, in one("select address from qy_reach where owner=? and site=? and said=? order by length(address), address limit ?", owner, site, x, few)]} for x, k in told]
        jar = one("select name, count(*) n, max(days), sum(days is null)=count(*), min(safe), min(shut) from qy_cookie where owner=? and site=? group by name order by min(safe), n desc, name", owner, site)
        jar = {"all": len(jar), "rows": [{"name": n, "n": k, "days": None if end else d, "safe": bool(a), "shut": bool(b), "pages": [urllib.parse.urlsplit(p).path or "/" for p, in one("select address from qy_cookie where owner=? and site=? and name=? order by length(address), address limit ?", owner, site, n, few)]} for n, k, d, end, a, b in jar[:Q.REG["cookies"]["most"]]]}
        F = Q.REG["files"]; gone = [(a, st, k, json.loads(p or "[]")) for a, st, q, k, p, kind in one("select address, status, silent, n, pages, kind from qy_file where owner=? and site=? and n>0 and (status in (0, 404, 410)) and kind='out' order by n desc, address", owner, site) if s._bad(kind, st, q)]
        big = one("select address, bytes, n, pages from qy_file where owner=? and site=? and kind='pic' and n>0 and bytes>? order by bytes*n desc, address", owner, site, F["heavy"])
        far, host = {}, {i: s.q.host_of(a) or a for i, a in one("select id, address from qy_file where owner=? and site=? and n>0 and kind='out'", owner, site)}
        for a, l in s.db.execute("select address, files from qy_uses where owner=? and site=? order by length(address), address", (owner, site)) if host else ():
            for h in {host[i] for i in json.loads(l) if i in host}: x = far.setdefault(h, [0, []]); x[0] += 1; x[1] = (x[1] + [urllib.parse.urlsplit(a).path or "/"])[:F["pages"]]
        far = sorted(far.items(), key=lambda x: (-x[1][0], x[0]))
        came = dict(one("select page, sum(visits) from qy_visit where owner=? and site=? and day>=? group by page", owner, site, since)); reach_ = {}
        for i, p in one("select distinct id, page from qy_found where owner=? and site=? and state='open' and page like 'http%'", owner, site): r = reach_.setdefault(i, [0, 0]); r[0] += 1; r[1] += came.get(urllib.parse.urlsplit(p).path or "/", 0)
        risk = sorted(([i, n, v] for i, (n, v) in reach_.items() if v), key=lambda x: (-x[2], -x[1], x[0]))[:20]
        files = {"out": {"all": len(far), "rows": [{"site": h, "n": k, "pages": p} for h, (k, p) in far[:F["shown"]]]}, "gone": {"all": len(gone), "rows": [{"address": a, "status": st, "n": k, "pages": p} for a, st, k, p in gone[:F["shown"]]]}, "heavy": {"all": len(big), "rows": [{"address": a, "kb": -(-b // 1000), "n": k, "pages": json.loads(p or "[]")} for a, b, k, p in big[:F["shown"]]]}}
        every = one("select kind, address, status, bytes, silent, n from qy_file where owner=? and site=? and kind not in ('out','share') and n>0 order by coalesce(bytes,0)*n desc, n desc, address", owner, site)
        files["files"] = {"all": len(every), "rows": [[k, a, None if st is None else int(not s._bad(k, st, q)), None if b is None else -(-b // 1000), n] for k in ("pic", "js", "css") for k2, a, st, b, q, n in [x for x in every if x[0] == k][:F["listed"]] for k in (k2,)]}
        L = Q.REG["looser"]; free_ = one("select address, loose, bytes, n from qy_file where owner=? and site=? and n>0 and loose>=? and loose*100>=bytes*? order by loose*n desc, address", owner, site, L["least"], L["pct"]); said_ = one("select phrase, pages, n from qy_phrase where owner=? and site=? order by pages desc, n desc, phrase", owner, site)
        files.update(looser={"all": len(free_), "rows": [[a, -(-x // 1000), -(-b // 1000), n] for a, x, b, n in free_[:L["shown"]]]}, phrases=[list(x) for x in said_], differ=s.differ(owner, site, came))
        P = Q.REG["power"]; heavy = one("select u.address, u.total, coalesce(v.n,0) from qy_uses u left join (select page, sum(visits) n from qy_visit where owner=? and site=? and day>=? group by page) v on v.page=(select path from qy_web w where w.owner=u.owner and w.site=u.site and w.address=u.address) where u.owner=? and u.site=? and u.total is not null order by u.total*(1+coalesce(v.n,0)) desc, u.address", owner, site, since, owner, site)
        files["power"] = {"all": len(heavy), "rows": [[urllib.parse.urlsplit(a).path or "/", -(-b // 1000), n] for a, b, n in heavy[:P["shown"]]]}
        few = s.scope(owner, site)["few"]; low = one("select w.path, w.links, coalesce(v.n,0) from qy_web w left join (select page, sum(visits) n from qy_visit where owner=? and site=? and day>=? group by page) v on v.page=w.path where w.owner=? and w.site=? and w.links<? and w.taps>0 order by coalesce(v.n,0) desc, w.links, w.path", owner, site, since, owner, site, few) if few > 1 else []
        return {**s.q.alike.report(owner, site), **files, "goods": s.goods(owner, site), "still": s.still(owner, site, came, (dt.date.fromisoformat(since) + dt.timedelta(days=27)).isoformat()), "few": {"n": few, "all": len(low), "rows": [list(x) for x in low[:20]]} if few > 1 else None, "answers": s.answers(owner, site), "robot_parts": s.q.logs.parts(owner, site, since), "elsewhere": s.q.elsewhere(owner, site, since), "builds": s.builds(owner, site, came), "tongues": s.tongues(owner, site, came), "risk": risk, "way": way, "cookies": jar, "slips": s.slips(owner, site), "reach": {"all": len(said), "rows": reach}, "twins": {"all": len(near), "rows": [{"n": len(l), "pages": l[:W["shown"]]} for l in near[:W["shown"]]]}, "share": {"pages": n, "no_picture": no[0], "no_title": no[1], "no_text": no[2], "rows": nice}, "taps": sorted(([k, n] for k, n in taps.items()), key=lambda x: (x[0] is None, x[0] or 0)), "top": rows("w.links>0", "w.links desc"), "far": rows("w.taps>=?", "coalesce(v.n,0) desc, w.taps desc", W["far_from"]), "alone": rows("w.links=0 and w.taps is null", "coalesce(v.n,0) desc"),
                "far_n": one("select count(*) from qy_web where owner=? and site=? and taps>=?", owner, site, W["far_from"])[0][0], "alone_n": one("select count(*) from qy_web where owner=? and site=? and links=0 and taps is null", owner, site)[0][0]}

    def answers(s, owner, site):
        """How many pages answer within each range of milliseconds (catalog answer_times), and the slowest ones."""
        A = Q.REG["answer_times"]; l = s.db.execute("select w.path, m.ms from qy_ms m join qy_web w on w.owner=m.owner and w.site=m.site and w.address=m.address where m.owner=? and m.site=? order by m.ms desc, w.path", (owner, site)).fetchall()
        if not l: return None
        at = [0] * (len(A["steps"]) + 1)
        for _, ms in l: at[sum(ms > x for x in A["steps"])] += 1
        return {"all": len(l), "ranges": at, "slow": [list(r) for r in l[:A["shown"]] if r[1] > A["steps"][0]]}

    def builds(s, owner, site, came):
        """Groups of pages that are built alike, those with most visits first, and the faults that stand on nearly all pages of a group."""
        B, by, at = Q.REG["alike_build"], {}, {}
        for p, g in s.db.execute("select path, grp from qy_build where owner=? and site=?", (owner, site)): by.setdefault(g, []).append(p); at[p] = g
        by = {g: l for g, l in by.items() if len(l) >= B["pages_least"]}; bad = {}
        for i, a in s.db.execute("select distinct id, page from qy_found where owner=? and site=? and state='open' and page like 'http%'", (owner, site)) if by else ():
            g = at.get(urllib.parse.urlsplit(a).path or "/")
            if g in by: bad.setdefault(g, {}).setdefault(i, set()).add(a)
        rows = []
        for g, l in by.items():
            shared = sorted(((i, len(x)) for i, x in bad.get(g, {}).items() if len(x) * 100 >= len(l) * B["fault_pct"]), key=lambda x: (-x[1], x[0])); l.sort(key=lambda p: (-came.get(p, 0), len(p), p))
            rows.append({"n": len(l), "visits": sum(came.get(p, 0) for p in l), "pages": l[:5], "faults": [list(x) for x in shared[:B["faults"]]], "more": max(0, len(shared) - B["faults"])})
        rows.sort(key=lambda r: (not r["faults"], -r["visits"], -r["n"], r["pages"][0])); return {"all": len(rows), "rows": rows[:B["shown"]]}

    def tongues(s, owner, site, came):
        """One page in several languages: the versions that name each other, whether each names back all that name it, and how many pages lack a language."""
        names = {}
        for a, l, x in s.db.execute("select address, lang, target from qy_tongue where owner=? and site=? order by address, lang", (owner, site)): names.setdefault(a, {})[l] = x
        if not names: return None
        read, boss = {a for a, in s.db.execute("select address from qy_web where owner=? and site=?", (owner, site))}, {}
        def top(x):
            while boss.setdefault(x, x) != x: boss[x] = boss[boss[x]]; x = boss[x]
            return x
        for a, l in names.items():
            for x in l.values(): boss[top(x)] = top(a)
        sets = {}
        for x in list(boss): sets.setdefault(top(x), set()).add(x)
        say, rows, have = {}, [], {}
        for a, l in names.items():
            for k, x in l.items():
                if k != "x-default" or x not in say: say[x] = k
        for m in sets.values():
            if len(m) < 2: continue
            row = []
            for x in m: back = None if x not in read else all(x == a or a in names.get(x, {}).values() for a in m if x in names.get(a, {}).values()); row.append([say.get(x, ""), urllib.parse.urlsplit(x).path or "/" if s.q.host_of(x) == site else x, back])
            row.sort(key=lambda r: (r[0] == "x-default", r[0], r[1])); rows.append(row)
            for k in {r[0] for r in row} - {"x-default", ""}: have[k] = have.get(k, 0) + 1
        T = Q.REG["tongue_sets"]; rows.sort(key=lambda r: (all(x[2] is not False for x in r), len({x[0] for x in r}) >= len(have), -sum(came.get(x[1], 0) for x in r), r[0][1]))
        return {"all": len(rows), "broken": sum(any(x[2] is False for x in r) for r in rows), "langs": sorted(([k, n] for k, n in have.items()), key=lambda x: (-x[1], x[0])), "rows": rows[:T["shown"]]} if rows else None

    def _slips(s, owner, site):
        """Words that may be typed wrong: a word on one page only, one letter away from a word that stands on several pages of the same website. Small words, words
        with a capital or a number, and other endings of the same word are left out. A person decides; nothing is called wrong."""
        S, on, many, where = Q.REG["slips"], {}, {}, {}
        for a, text in s.db.execute("select l.address, l.words from qy_list l join qy_web w on w.owner=l.owner and w.site=l.site and w.address=l.address where l.owner=? and l.site=? order by length(l.address), l.address limit ?", (owner, site, S["pages"])):
            seen = {}
            for w in re.findall(r"[^\W\d_]+(?:['\u2019][^\W\d_]+)?", text): seen[w] = seen.get(w, 0) + 1
            for w, n in seen.items(): on[w] = on.get(w, 0) + 1; many[w] = many.get(w, 0) + n; where.setdefault(w, a)
        ok = lambda w: S["letters_least"] <= len(w) <= S["letters_most"] and w == w.lower() and w != w.upper()
        less = lambda w: [w, *(w[:i] + w[i + 1:] for i in range(len(w)))]
        known = {}
        for w, n in on.items():
            if n >= S["on_least"] and ok(w):
                for x in less(w): known.setdefault(x, set()).add(w)
        out = []
        for w, n in on.items():
            if n != 1 or many[w] > S["often_most"] or not ok(w): continue
            near = [k for x in less(w) for k in known.get(x, ()) if k != w and _one_off(w, k)]
            if near: k = max(near, key=lambda k: (on[k], k)); out.append((owner, site, w, k, urllib.parse.urlsplit(where[w]).path or "/", on[k]))
        s.db.execute("delete from qy_slip where owner=? and site=?", (owner, site)); s.db.executemany("insert or ignore into qy_slip values(?,?,?,?,?,?)", out)

    def _phrases(s, owner, site):
        """What the own pages say most often: groups of words, by the longest ones that stand as often as their parts (catalog "phrases")."""
        P, texts = Q.REG["phrases"], []
        for w, in s.db.execute("select l.words from qy_list l join qy_web w on w.owner=l.owner and w.site=l.site and w.address=l.address where l.owner=? and l.site=? order by length(l.address), l.address limit ?", (owner, site, P["pages"])):
            texts.append([l for l in ([x.lower() for x in re.findall(r"\w+(?:['\u2019-]\w+)*", part)] for part in re.split(r"[.!?;:|()\u00b7\u2022\u061f\u06d4\u0964\n]+", w)) if len(l) > 1])
        on = {}
        for t in texts:
            for w in {w for l in t for w in l}: on[w] = on.get(w, 0) + 1
        little = set(P["little"].split()); edge = lambda w: len(w) >= P["letters_least"] and not w.isdigit() and w not in little
        kept, last = {}, None
        for k in range(2, P["words_most"] + 1):
            now = {}
            for i, t in enumerate(texts):
                for l in t:
                    for j in range(len(l) - k + 1):
                        g = tuple(l[j:j + k])
                        if last is not None and (g[1:] not in last or g[:-1] not in last): continue
                        if last is None and (on[g[0]] < P["on_least"] or on[g[1]] < P["on_least"]): continue
                        x = now.setdefault(g, [0, 0, -1]); x[0] += 1
                        if x[2] != i: x[1] += 1; x[2] = i
            last = {g: x for g, x in now.items() if x[1] >= P["on_least"]}
            if not last: break
            kept.update(last)
        part = {p for g, x in kept.items() if edge(g[0]) and edge(g[-1]) for a in range(len(g)) for b in range(a + 2, len(g) + 1) for p in (g[a:b],) if p != g and kept[p][0] == x[0]}
        many = lambda n: len(texts) >= P["everywhere_from"] and n * 100 >= len(texts) * P["everywhere_pct"]
        l = sorted((-x[1], -x[0], " ".join(g)) for g, x in kept.items() if edge(g[0]) and edge(g[-1]) and g not in part and not many(x[1]))[:P["shown"]]
        s.db.execute("delete from qy_phrase where owner=? and site=?", (owner, site)); s.db.executemany("insert into qy_phrase values(?,?,?,?,?)", [(owner, site, g, -a, -b) for a, b, g in l])

    def _count(s, owner, site, t):
        """Words, own links and taps of every page, beside those of the check before."""
        old = {p: (w, l, d) for p, w, l, d in s.db.execute("select path, words, links, taps from qy_counts where owner=? and site=?", (owner, site))}; new = {}
        for p, l, d, kept in s.db.execute("select w.path, w.links, w.taps, r.kept from qy_web w left join qy_print r on r.owner=w.owner and r.site=w.site and r.address=w.address where w.owner=? and w.site=? order by length(w.address) desc", (owner, site)): new[p] = (json.loads(kept).get("words") if kept else None, l, d)
        s.db.execute("delete from qy_counts where owner=? and site=?", (owner, site)); s.db.executemany("insert into qy_counts values(?,?,?,?,?,?,?,?)", [(owner, site, p, t, *x, json.dumps(old[p]) if p in old else None) for p, x in new.items()])

    def differ(s, owner, site, visits):
        """Pages that differ clearly from the check before, the most visited first; None before a second check."""
        D, out, any_ = Q.REG["differ"], [], False
        for p, w, l, d, was in s.db.execute("select path, words, links, taps, was from qy_counts where owner=? and site=? and was is not null", (owner, site)):
            any_ = True; a, b, c = json.loads(was)
            words = [a, w] if a is not None and w is not None and abs(w - a) >= D["words_least"] and abs(w - a) * 100 >= a * D["words_pct"] else None
            links = [b, l] if abs(l - b) >= D["links_least"] or (l != b and 0 in (l, b)) else None; taps = [c, d] if c is not None and d is not None and c != d else None
            if words or links or taps: out.append([p, words, links, taps])
        out.sort(key=lambda x: (-visits.get(x[0], 0), x[0])); return {"all": len(out), "rows": out[:D["shown"]]} if any_ else None

    def slips(s, owner, site):
        """Without the words a person called right."""
        l = s.db.execute("select word, near, path from qy_slip where owner=? and site=? and not exists(select 1 from qy_aside a where a.owner=qy_slip.owner and a.site=qy_slip.site and a.id='word:'||word) order by n desc, word", (owner, site)).fetchall()
        return {"all": len(l), "rows": [list(r) for r in l[:Q.REG["slips"]["shown"]]]}

    def made(s, owner, site, first, last):
        """What was done from one day to another, both included: faults that went away (one line for each kind, the worst first), health before and after, approved texts
        that are live, and planned pages that were written. A fault that came back is not among them."""
        one, a, b = lambda sql, *x: s.db.execute(sql, x).fetchall(), calendar.timegm(Q.time.strptime(first, "%Y-%m-%d")), calendar.timegm(Q.time.strptime(last, "%Y-%m-%d")) + Q.DAY; few = Q.REG["web"]["shown"]
        gone = one("select min(about), count(distinct page) n from qy_found where owner=? and site=? and state='fixed' and fixed_at>=? and fixed_at<? group by id order by case min(level) when 'high' then 0 when 'medium' then 1 else 2 end, n desc, id", owner, site, a, b)
        live = one("select page, part from qy_fix where owner=? and site=? and state='live' and live_at>=? and live_at<? order by live_at desc, id desc", owner, site, a, b); new = one("select word, page from qy_writing where owner=? and site=? and done between ? and ? order by done desc, word", owner, site, first, last)
        at = lambda t: (one("select health from qy_run where owner=? and site=? and health is not null and ended<? order by ended desc, id desc limit 1", owner, site, t) or [[None]])[0][0]
        return {"gone": {"all": len(gone), "rows": [[json.loads(x), n] for x, n in gone[:few]]}, "live": {"all": len(live), "rows": [[urllib.parse.urlsplit(p).path or "/", k] for p, k in live[:few]]}, "pages": {"all": len(new), "rows": [list(r) for r in new[:few]]}, "health": [at(a), at(b)]}

    def own_rows(s, owner, site=None, one=None, after=None, most=-1):
        """For a business's own app, page by page: every change, the oldest first."""
        n = lambda x: int(x.rsplit(" ", 1)[-1]) if x and x.rsplit(" ", 1)[-1].isdecimal() else -1
        return [dict(zip(("id", "website", "page", "seen_on", "change", "was", "now"), (f"{r[1]} {r[0]}", *r[1:]))) for r in s.db.execute("select id, site, address, day, what, was, now from qy_own where owner=? and (? is null or site=?) and (? is null or id=?) and id>? order by id limit ?", (owner, site, site, one, n(one), n(after), most))]

    def _drawn(s, run, facts, address, a, page, html):
        """The page as a visitor's browser shows it after its scripts, for pages that say almost nothing without them; None when it is not drawn."""
        d = Q.REG["draw"]
        if not s.drawer or not page or a["status"] != 200 or a["hops"] or page["facts"].get("words", 0) >= d["words_below"] or "<script" not in html.lower() or facts.get("drawn", 0) >= d["a_check"]: return None
        r = s.drawer.draw(address); facts["drawn"] = facts.get("drawn", 0) + 1; s.db.execute("update qy_run set facts=? where id=?", (json.dumps(facts), run))
        return r["html"][:d["html_max"]] if r.get("ok") else None

    def _names(s, x, inside, page):
        """Which own pages this one names without a link; and its own name, so that later pages can be read for it."""
        o, w, a = x["owner"], x["site"], x["address"]
        s.db.execute("delete from qy_inside where owner=? and site=? and address=?", (o, w, a))
        s.db.executemany("insert or ignore into qy_inside values(?,?,?,?,?)", [(o, w, a, i["to"], i["words"]) for i in inside])
        name = re.split(r"\s[|–—-]\s", page["title"])[0].strip()[:120] if page and page["title"] and not page["hidden"] and page["status"] == 200 else ""
        if name and " " in name: s.db.execute("insert or replace into qy_title values(?,?,?,?)", (o, w, a, name))
        else: s.db.execute("delete from qy_title where owner=? and site=? and address=?", (o, w, a)); s.db.execute("delete from qy_inside where owner=? and site=? and target=?", (o, w, a))

    def inside(s, owner, site, today=None):
        l = [{"from": a, "to": t, "words": w} for a, t, w in s.db.execute("select address, target, words from qy_inside where owner=? and site=? order by address, target limit 200", (owner, site))]; have = {(x["from"], x["to"]) for x in l}
        return (l + [x for x in (s.q.keep.known(owner, site, "inside_search", today, lambda: s._searched(owner, site, today)) if today else ()) if (x["from"], x["to"]) not in have])[:200]

    def _searched(s, owner, site, today):
        """Own pages that say the very words another own page is found for, and do not link to it: its three best words of the last 28 days read (catalog "inside_search")."""
        from services.query_ask import names_in
        R, end = Q.REG["inside_search"], s.q.google.until(owner, site, today)
        if end is None: return []
        since = (dt.date.fromisoformat(end) - dt.timedelta(days=28)).isoformat(); best, out, own = {}, [], [n["name"] for n in s.q.asks.names(owner, site) if n["mine"]]
        for p, w, n in s.db.execute("select page, word, sum(shows) n from qy_shown where owner=? and site=? and day>=? and day<? group by page, word having n>=? order by sum(clicks) desc, n desc, word", (owner, site, since, end, R["shows_least"])):
            if " " in w and len(best.setdefault(p, [])) < R["words"] and not names_in(w, own): best[p].append(w)
        if not any(best.values()): return []
        flat = lambda x: " " + " ".join(re.findall(r"\w+", x.casefold())) + " "
        have = set(); texts = [(a, flat(" ".join((h, x)))) for a, h, x in s.db.execute("select address, heads, words from qy_list where owner=? and site=? order by address", (owner, site))]; there = {a for a, _ in texts}
        links = {a: {x[0].rstrip("/") for x in json.loads(l or "[]")} for a, l in s.db.execute("select address, links from qy_uses where owner=? and site=?", (owner, site))}
        for to, l in best.items():
            if to not in there: continue
            for w in l:
                k = flat(w)
                for a, x in texts:
                    if a != to and a in links and to.rstrip("/") not in links[a] and k in x and (a, to) not in have: have.add((a, to)); out.append({"from": a, "to": to, "words": w})
                if len(out) >= 200: return out[:200]
        return out

    def _end(s, run, owner, site, t):
        facts, front = json.loads(s.db.execute("select facts from qy_run where id=?", (run,)).fetchone()[0]), s.q._site(owner, site)["front"]
        pages = [json.loads(p) for p, in s.db.execute("select page from qy_part where run=? and page is not null order by rowid", (run,))]
        shown = {p["address"]: (p["title"][:300], p["desc"][:600], *(p.pop("share", None) or ("",) * 3)) for p in pages}
        s._filed(owner, site, pages)
        reach = [(owner, site, p["address"], x) for p in pages for x in p.pop("reach", None) or () if p["status"] == 200 and not p["hops"]]
        cookies = [(owner, site, p["address"], *x) for p in pages for x in p.pop("cookies", None) or () if p["status"] == 200 and not p["hops"]]
        visits = dict(s.db.execute("select page, sum(visits) from qy_visit where owner=? and site=? and day>=? group by page", (owner, site, Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t - 30 * Q.DAY)))))
        shapes = [(p["address"], tuple(x)) for p in pages for x in [p.pop("shape", None) or ()] if p["status"] == 200 and not p["hops"]]; tongues = [(owner, site, p["address"], h["lang"][:20], h["address"]) for p in pages if p["status"] == 200 and not p["hops"] for h in p["hl"][:Q.REG["tongue_sets"]["links"]]]
        whole = {k: facts[k] for k in ("two_hosts", "http_open", "unknown_status", "llms_status", "cert_days", "old_tls", "list_n") if k in facts}
        whole["closed"] = [a for a, in s.db.execute("select address from qy_page p where owner=? and site=? and json_extract(answer,'$.closed_by_robots') and exists(select 1 from qy_part q where q.run=? and q.address=p.address) order by address limit 1000", (owner, site, run))]
        listed = [{"address": a, "changed": c} for a, c in s.db.execute("select address, changed from qy_listed where run=?", (run,))] if facts.get("list_ok") else None
        base = dict(zip(("asked", "lost"), s.db.execute("select coalesce(sum(asked),0), coalesce(sum(lost),0) from qy_part_found where run=?", (run,)).fetchone()))
        res = s.reader({"do": "finish", "pages": pages, "front": front, "base": base, "limits": s.scope(owner, site)["limits"], "site": {**whole, "robots_status": facts.get("robots_status", 0), "robots_text": facts.get("robots_text", ""), "list_status": facts.get("list_status", 0), "list": listed, "now": t}}, **WHOLE) if pages or facts.get("robots_status", 0) >= 500 else None
        if not res:                                            # nothing could be read: the results before stay as they were
            s._clear(owner, site); s.db.execute("update qy_run set ended=?, pages=0 where id=?", (t, run)); return
        if not pages:                                          # only the robots file answered, and with a fault: that is said, everything else stays as it was
            for f in res["findings"]: s.db.execute("insert into qy_found values(?,?,?,?,?,?,?,?,'open',0,?,null) on conflict do update set state='open', fixed_at=null, last_seen=excluded.last_seen", (owner, site, f["page"], f["id"], json.dumps(f), f["level"], t, t, -WEIGHT[f["level"]] * 1000))
            s._clear(owner, site); s.db.execute("update qy_run set ended=?, pages=0 where id=?", (t, run)); return
        read, n = {p["address"] for p in pages} | {front}, {"new": 0, "fixed": 0, "back": 0}
        old = {(p, i): st for p, i, st in s.db.execute("select page, id, state from qy_found where owner=? and site=?", (owner, site))}
        s.db.execute("delete from qy_known where owner=? and site=? and what='web'", (owner, site)); s.db.execute("delete from qy_web where owner=? and site=?", (owner, site)); s.db.executemany("insert or ignore into qy_web values(?,?,?,?,?,?,?,?,?,?,?)", [(owner, site, a, urllib.parse.urlsplit(a).path or "/", n, d, *shown.get(a, ("",) * 5)) for a, n, d in res["web"]])
        asked = dict(s.db.execute("select address, asked from qy_part_found where run=?", (run,))); s.db.execute("delete from qy_weight where owner=? and site=?", (owner, site))
        s.db.executemany("insert or ignore into qy_weight values(?,?,?,?,?)", [(owner, site, urllib.parse.urlsplit(p["address"]).path or "/", asked.get(p["address"], 0), p.pop("counted", None)) for p in pages if p["status"] == 200 and not p["hops"]])
        s.db.execute("delete from qy_reach where owner=? and site=?", (owner, site)); s.db.executemany("insert or ignore into qy_reach values(?,?,?,?)", reach)
        s.db.execute("delete from qy_cookie where owner=? and site=?", (owner, site)); s.db.executemany("insert or ignore into qy_cookie values(?,?,?,?,?,?,?)", cookies)
        s.db.execute("delete from qy_twin where owner=? and site=?", (owner, site)); s.db.executemany("insert or ignore into qy_twin values(?,?,?,?,?)", [(owner, site, a, urllib.parse.urlsplit(a).path or "/", i) for i, l in enumerate(res["twins"]) for a in l])
        s.db.execute("delete from qy_build where owner=? and site=?", (owner, site)); s.db.executemany("insert or ignore into qy_build values(?,?,?,?,?)", [(owner, site, a, urllib.parse.urlsplit(a).path or "/", g) for a, g in alike_built(shapes)])
        s.db.execute("delete from qy_tongue where owner=? and site=?", (owner, site)); s.db.executemany("insert or ignore into qy_tongue values(?,?,?,?,?)", tongues)
        for y in ("qy_rulehit", "qy_good", "qy_taken", "qy_ms"): s.db.execute(f"delete from {y} where owner=? and site=? and address not in (select address from qy_web where owner=? and site=?)", (owner, site, owner, site))
        s.db.execute("update qy_rule set seen=1 where owner=? and site=? and at<=(select began from qy_run where id=?)", (owner, site, run))
        s._frames(owner, site, facts, t); s._slips(owner, site); s._phrases(owner, site); s._count(owner, site, t); s.q.see.pages_seen(owner, site, pages); s.q.site.faces(owner, site, pages)
        if not s.scope(owner, site)["only"] and s.q.left(owner, t) and s.db.execute("select count(*) from qy_part where run=?", (run,)).fetchone()[0] < s.db.execute("select most from qy_run where id=?", (run,)).fetchone()[0]:      # cut short by the plan: a page not reached is not gone
            s.db.execute("delete from qy_list where owner=? and site=? and address not in (select address from qy_part where run=?)", (owner, site, run))         # a page nobody finds any more
        s.q.desk.changed(owner, site, [(p["address"], p.get("changed")) for p in listed or []])
        here, off, soon = {}, s._off(owner, site), s.soon(owner, site); lost = base["lost"] + sum(COSTS[f["level"]] for f in res["findings"])
        def worth(f):
            """What to fix first, as qyFirst in ts/src/querycheck.ts: the level, how many visits the page brings, how often; a smaller number comes first."""
            try: v = visits.get(urllib.parse.urlsplit(f["page"]).path or "/", 0)
            except ValueError: v = 0
            return -(WEIGHT[f["level"]] * (1 + v) * 1000 + min(f["count"], 999))
        parts = (f for l, in s.db.execute("select findings from qy_part_found where run=? order by rowid", (run,)).fetchall() for f in json.loads(l))
        for f in itertools.chain(parts, res["findings"]):
            if soon.get(f["id"], f["level"]) != f["level"]: f = {**f, "level": soon[f["id"]], "usual": f["level"]}
            place = worth(f)
            key = (f["page"], f["id"]); here[key] = here.get(key, 0) + 1; was = old.get(key); state = "aside" if off(*key) else "open"
            if here[key] > 1: f = {**f, "same": here[key]}                        # the same thing twice on one page, such as two kinds of page data
            elif state == "aside": pass
            elif was is None: n["new"] += 1
            elif was == "fixed": n["back"] += 1
            s.db.execute("insert into qy_found values(?,?,?,?,?,?,?,?,?,0,?,null) on conflict do update set fixed_at=null, about=excluded.about, level=excluded.level, last_seen=excluded.last_seen, times_back=times_back+(state='fixed'), state=excluded.state, place=excluded.place", (owner, site, f["page"], f["id"], json.dumps(f), f["level"], t, t, state, place))
        for (p, i), st in old.items():
            if st != "fixed" and (p, i) not in here and p in read: n["fixed"] += st == "open"; s.db.execute("update qy_found set state='fixed', fixed_at=? where owner=? and site=? and page=? and id=?", (t, owner, site, p, i))
        s.db.execute("update qy_run set ended=?, health=?, asked=?, pages=?, new=?, fixed=?, back=?, facts=? where id=?", (t, res["health"], res["asked"], len(pages), n["new"], n["fixed"], n["back"], json.dumps({"lost": lost}), run)); s._left_out(owner, site)
        s.db.execute("update qy_run set facts=? where id=?", (json.dumps({"lost": lost, "counts": dict(s.db.execute("select id, count(*) from qy_found where owner=? and site=? and state='open' group by id", (owner, site)))}), run)); s._health(owner, site)
        s._clear(owner, site)

    def again(s, owner, role, site, path, now=None):
        """One own page once more, right after somebody mended it: what is no longer found there and what still is. What needs the whole website (the same title
        twice, links that open, files) and the health wait for the next check, so nothing is called fixed that was not looked at."""
        t = Q._now(now)
        if s.running(owner, site): raise ValueError("wait")
        address, a = s.q.share.own_page(owner, role, site, path, t)
        if a["status"] in (0, 429) or a["status"] >= 500: raise ValueError("again")
        got = s.reader({"do": "pages", "names": [], "robots_text": None, "rules": s._rules_for(owner, site, address), "limits": s.scope(owner, site)["limits"], "asked": True,
                        "reads": [{"address": address, "status": a["status"], "hops": len(a["hops"]), "loop": a["loop"], "temporary": any(h["status"] in (302, 303, 307) for h in a["hops"]), "html": text_of(a["body"], a["headers"]), "headers": a["headers"], "ms": a["ms"]}]})
        page = got and got[0]
        if not page: raise ValueError("again")
        asked, found, off = set(page["asked"]), {}, s._off(owner, site)
        soon = s.soon(owner, site)
        for f in page["found"]["findings"]:
            if soon.get(f["id"], f["level"]) != f["level"]: f = {**f, "level": soon[f["id"]], "usual": f["level"]}
            found[f["id"]] = {**f, "same": found[f["id"]].get("same", 1) + 1} if f["id"] in found else f
        old = dict(s.db.execute("select id, state from qy_found where owner=? and site=? and page=?", (owner, site, address))); gone = [i for i, st in old.items() if st == "open" and i in asked and i not in found]
        for i in gone: s.db.execute("update qy_found set state='fixed', fixed_at=? where owner=? and site=? and page=? and id=?", (t, owner, site, address, i))
        for i, f in found.items():
            s.db.execute("insert into qy_found values(?,?,?,?,?,?,?,?,?,0,?,null) on conflict do update set fixed_at=null, about=excluded.about, last_seen=excluded.last_seen, times_back=times_back+(state='fixed'), state=excluded.state", (owner, site, address, i, json.dumps(f), f["level"], t, t, "aside" if off(address, i) else "open", -WEIGHT[f["level"]] * 1000))
        own = page.get("rules")
        if own:
            s.db.execute("delete from qy_rulehit where owner=? and site=? and address=?", (owner, site, address)); s.db.executemany("insert into qy_rulehit values(?,?,?,?,?)", [(owner, site, i, address, int(i in own["broken"])) for i in own["asked"]])
        s.db.commit(); return {"path": path, "gone": len(gone), "left": s.db.execute("select count(*) from qy_found where owner=? and site=? and page=? and state='open'", (owner, site, address)).fetchone()[0]}

    # ---- set aside: a person decided to live with it
    def _off(s, owner, site):
        rules = set(s.db.execute("select id, page from qy_aside where owner=? and site=?", (owner, site))); return lambda page, i: (i, page) in rules or (i, "") in rules

    def _health(s, owner, site):
        """The health of the last check without what is set aside, by the same sum as qyHealth in ts/src/querycheck.ts."""
        r = s.db.execute("select id, asked, facts from qy_run where owner=? and site=? and ended is not null and pages>0 order by id desc limit 1", (owner, site)).fetchone(); lost = r and json.loads(r[2]).get("lost")
        if lost is None or not r[1]: return
        for a, in s.db.execute("select about from qy_found where owner=? and site=? and state in ('open','aside') and json_extract(about,'$.usual') is not null", (owner, site)): f = json.loads(a); lost += (COSTS[f["level"]] - COSTS[f["usual"]]) * f.get("same", 1)      # how soon, as the business chose it
        lost -= sum(COSTS[l] * json.loads(a).get("same", 1) for l, a in s.db.execute("select level, about from qy_found where owner=? and site=? and state='aside'", (owner, site)))
        s.db.execute("update qy_run set health=? where id=?", (max(0, (r[1] - max(0, min(r[1], lost))) * 100 // r[1]), r[0]))

    def soon(s, owner, site): return dict(s.db.execute("select id, level from qy_soon where owner=? and site=?", (owner, site)))

    def _soon(s, owner, d, at, now):
        """How soon one kind of fault is to be fixed, chosen by the business for its whole website; the health and the order follow. The usual choice takes the own one away."""
        site, i, mine = s.q.keep._own(owner, d["site"]), d["id"], d["level"]
        if not isinstance(i, str) or mine not in COSTS: raise Refused("not_complete")
        l = [(p, json.loads(a), n) for p, a, n in s.db.execute("select page, about, place from qy_found where owner=? and site=? and id=?", (owner, site, i))]
        if not l: raise Refused("not_found")
        usual = l[0][1].get("usual", l[0][1]["level"])
        s.db.execute("delete from qy_soon where owner=? and site=? and id=?", (owner, site, i))
        if mine != usual: s.db.execute("insert into qy_soon values(?,?,?,?,?,?)", (owner, site, i, mine, s.q.keep.by, at))
        for p, f, n in l:
            c = -(n or 0) % 1000; base = (-(n or 0) - c) // WEIGHT[f["level"]]; f.pop("usual", None); f.update(level=mine, **({"usual": usual} if mine != usual else {}))
            s.db.execute("update qy_found set about=?, level=?, place=? where owner=? and site=? and page=? and id=?", (json.dumps(f), mine, -(WEIGHT[mine] * base + c), owner, site, p, i))
        s._health(owner, site); return site

    # ---- the robots file and the page list: what changed in them
    def _frames(s, owner, site, facts, t):
        st = facts.get("robots_status", 0)
        if 200 <= st < 300 or st in (404, 410): s.robots_seen(owner, site, facts.get("robots_text", "") if st < 300 else "", t)
        n = facts["list_n"] if facts.get("list_ok") else 0 if facts.get("list_status") in (404, 410) else None
        if n is None: return                                    # it did not answer this time, so nothing is said
        was = s._frame(owner, site, "list", str(n), t); F = Q.REG["frames"]
        if was is not None and abs(n - int(was)) >= max(F["least"], int(was) * F["part_pct"] // 100): s._framed(owner, site, "list_changed", was, str(n), t)

    def _frame(s, owner, site, what, value, t):
        r = s.db.execute("select value from qy_frame where owner=? and site=? and what=?", (owner, site, what)).fetchone(); s.db.execute("insert or replace into qy_frame values(?,?,?,?,?)", (owner, site, what, value, t)); return r and r[0]

    def _framed(s, owner, site, what, was, now, t):
        path = "/robots.txt" if what.startswith("robots") else "/sitemap.xml"; n = Q.REG["frames"]["letters"]
        s.db.execute("insert into qy_own(owner, site, address, path, day, what, was, now) values(?,?,?,?,?,?,?,?)", (owner, site, s.q._site(owner, site)["front"].rstrip("/") + path, path, Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t)), what, was[:n], now[:n]))

    def robots_seen(s, owner, site, text, t):
        """The robots file as it stands now beside the one before, line by line; notes in it do not count. Closing the whole website is said by its own name."""
        was = s._frame(owner, site, "robots", text, t)
        if was is None or was == text: return
        lines = lambda x: list(dict.fromkeys(" ".join(y.split("#")[0].split()) for y in x.splitlines() if y.split("#")[0].strip())); a, b = lines(was), lines(text); front = s.q._site(owner, site)["front"]
        shut = lambda x: any(not Q.allowed(Q.robots(x, r), front) for r in Q.REG["frames"]["robots"]); gone, new = [x for x in a if x not in b], [x for x in b if x not in a]
        if shut(text) and not shut(was): s._framed(owner, site, "robots_closed", "", " · ".join(new), t)
        elif gone or new: s._framed(owner, site, "robots_changed", " · ".join(gone), " · ".join(new), t)

    # ---- own pages a person chose, read every day (catalog "daily")
    def _daily(s, owner, d, at, now):
        site, path = s.q.keep._own(owner, d["site"]), d["path"]
        if not isinstance(path, str) or not path.startswith("/") or path.startswith("//") or len(path) > Q.COUNTER["page_max"] or "#" in path or " " in path or type(d["on"]) is not bool: raise Refused("not_complete")
        if not d["on"]:
            if not s.db.execute("delete from qy_daily where owner=? and site=? and path=?", (owner, site, path)).rowcount: raise Refused("not_found")
            return site
        if s.db.execute("select count(*) from qy_daily where owner=? and site=? and path<>?", (owner, site, path)).fetchone()[0] >= Q.REG["daily"]["pages"]: raise Refused("plan_limit")
        s.db.execute("insert or ignore into qy_daily values(?,?,?,0)", (owner, site, path)); return site

    def dailies(s, owner, site): return [p for p, in s.db.execute("select path from qy_daily where owner=? and site=? order by path", (owner, site))]

    def daily_day(s, owner, t):
        """Puts the chosen pages in line once a day; while a website check runs, it reads them itself."""
        for site in s.q.within(owner):
            if s.running(owner, site): continue
            front = s.q._site(owner, site)["front"].rstrip("/")
            for path, in s.db.execute("select path from qy_daily where owner=? and site=? and at<=?", (owner, site, t - 20 * 3600)).fetchall():
                s.q.ask(owner, [front + path], "daily", t); s.db.execute("update qy_daily set at=? where owner=? and site=? and path=?", (t, owner, site, path))
        s.db.commit()

    def _daily_seen(s, x, t):
        """One chosen page beside what it was; a page never read before only leaves its print. Faults and health wait for the website check."""
        a, key = x["answer"], (x["owner"], x["site"], x["address"])
        if a["status"] in (0, 429) or a["status"] >= 500: return
        was = s.db.execute("select kept from qy_print where owner=? and site=? and address=?", key).fetchone()
        got = s.reader({"do": "pages", "to": a["address"], "was": json.loads(was[0]) if was else None, "list": Q.REG["search_box"]["text_max"], "robots_text": None, "names": [], "rules": s._rules_for(*key), "limits": s.scope(*key[:2])["limits"],
                        "reads": [{"address": x["address"], "status": a["status"], "hops": len(a["hops"]), "loop": a["loop"], "temporary": any(h["status"] in (302, 303, 307) for h in a["hops"]), "html": text_of(a["body"], a["headers"]), "headers": a["headers"], "ms": a["ms"]}]})
        if got and got[0]: s._own(x, got[0].get("kept"), {"known": bool(was)}, t)

    def frames_day(s, owner, t):
        """Once a day the robots file is looked at by itself, because a wrong line in it can take a whole website out of search. It costs no page of the plan."""
        for site in s.q.within(owner):
            r = s.db.execute("select at from qy_frame where owner=? and site=? and what='robots'", (owner, site)).fetchone()
            if not r or t - r[0] < Q.REG["frames"]["every_s"] or s.running(owner, site): continue
            try: a = s.q.visit(s.q._site(owner, site)["front"].rstrip("/") + "/robots.txt")
            except PermissionError: continue
            if 200 <= a["status"] < 300 or a["status"] in (404, 410): s.robots_seen(owner, site, a["body"].decode("utf-8", "replace")[:Q.ROBOT["robots_max_bytes"]] if a["status"] < 300 else "", t)
        s.db.commit()

    def _aside(s, owner, d, at, now):
        """A finding set aside with its reason, for one page or (page empty) the whole website; or counted again. Who did it comes from the session, never from the device."""
        site, i, page = s.q.keep._own(owner, d["site"]), d["id"], d["page"]; R = Q.REG["set_aside"]
        if not isinstance(i, str) or not isinstance(page, str) or (page and s.q.host_of(page) != site) or type(d["on"]) is not bool: raise Refused("not_complete")
        if d["on"]:
            if i.startswith("word:"):
                if page or not s.db.execute("select 1 from qy_slip where owner=? and site=? and word=?", (owner, site, i[5:])).fetchone(): raise Refused("not_found")
            elif not s.db.execute("select 1 from qy_found where owner=? and site=? and id=? and (?='' or page=?)", (owner, site, i, page, page)).fetchone(): raise Refused("not_found")
            why = " ".join(d["why"].split())
            if not why or len(why) > R["letters"]: raise Refused("not_complete")
            if s.db.execute("select count(*) from qy_aside where owner=? and site=? and not (id=? and page=?)", (owner, site, i, page)).fetchone()[0] >= R["most"]: raise Refused("plan_limit")
            till = d.get("until") or ""
            if till and (not re.fullmatch(r"\d{4}-\d\d-\d\d", till) or not _today(now) < till <= _today(now + R["days_most"] * Q.DAY)): raise Refused("not_complete")
            s.db.execute("insert or replace into qy_aside values(?,?,?,?,?,?,?,?)", (owner, site, i, page, why, s.q.keep.by, at, till))
        elif not s.db.execute("delete from qy_aside where owner=? and site=? and id=? and page=?", (owner, site, i, page)).rowcount: raise Refused("not_found")
        s._aside_again(owner, site, i); return site

    def _aside_again(s, owner, site, i):
        off = s._off(owner, site)
        for p, st in s.db.execute("select page, state from qy_found where owner=? and site=? and id=? and state<>'fixed'", (owner, site, i)).fetchall():
            s.db.execute("update qy_found set state=? where owner=? and site=? and page=? and id=?", ("aside" if off(p, i) else "open", owner, site, p, i))
        s._health(owner, site)

    def aside_day(s, owner, t):
        """What was set aside until a day counts again from that day on."""
        l = s.db.execute("select rowid, site, id from qy_aside where owner=? and until<>'' and until<=?", (owner, _today(t))).fetchall()
        for r, site, i in l: s.db.execute("delete from qy_aside where rowid=?", (r,)); s._aside_again(owner, site, i)
        s.db.commit()

    def asides(s, owner, site):
        """What is set aside, the newest first, and on how many pages it stands now."""
        many = lambda i, p: s.db.execute("select count(*) from qy_found where owner=? and site=? and id=? and (?='' or page=?) and state='aside'", (owner, site, i, p, p)).fetchone()[0]
        return [{"id": i, "page": p, "why": w, "who": n, "day": Q.time.strftime("%Y-%m-%d", Q.time.gmtime(at)), "n": many(i, p), "until": u} for i, p, w, n, at, u in s.db.execute("select id, page, why, who, at, until from qy_aside where owner=? and site=? order by at desc, id, page", (owner, site)).fetchall()]

    def _clear(s, owner, site):
        for x in ("qy_part", "qy_part_found", "qy_listed"): s.db.execute(f"delete from {x} where owner=? and run in (select id from qy_run where owner=? and site=? and ended is not null)", (owner, owner, site))

    # ---- reading
    def due(s, owner, site, now=None):
        """Whether the day and hour a business chose have come: once for each time, and a time missed by more than a day is not made up."""
        c = s.scope(owner, site); t = Q._now(now)
        if c["day"] is None or c["every"] == "ask": return False
        here = dt.datetime.fromtimestamp(t, zoneinfo.ZoneInfo(c["zone"])); at = (here - dt.timedelta(days=(here.weekday() - c["day"]) % 7)).replace(hour=c["hour"], minute=0, second=0, microsecond=0)
        if at > here: at -= dt.timedelta(days=7)
        at, R = int(at.timestamp()), Q.REG["scope"]; since = at if c["every"] == "week" else t - (R["month_days"] * Q.DAY - Q.DAY)
        return t - at < R["late_hours"] * 3600 and not s.db.execute("select 1 from qy_run where owner=? and site=? and began>=?", (owner, site, since)).fetchone()

    def far(s, owner, site, now=None):
        """How far the running check is: pages read, pages found so far, and the seconds left at the speed until now (None before anything is read)."""
        r = s.db.execute("select id, began, most from qy_run where owner=? and site=? and ended is null", (owner, site)).fetchone()
        if not r: return None
        found, wait = s.db.execute("select count(*) from qy_part where run=?", (r[0],)).fetchone()[0], s.db.execute("select count(*) from qy_wait where owner=? and site=? and why='run'", (owner, site)).fetchone()[0]; read = max(0, found - wait)
        return {"read": read, "found": found, "left_s": (max(1, Q._now(now) - r[1]) * wait // read) if read and wait else 0 if read else None}

    def report(s, owner, site, most=-1, now=None):
        """The last finished check for the screens: the same shape the engines give, with what changed since the one before."""
        s.q._site(owner, site)
        l = [dict(zip(("ended", "health", "asked", "pages", "new", "fixed", "back", "facts"), r)) for r in s.db.execute("select ended, health, asked, pages, new, fixed, back, facts from qy_run where owner=? and site=? and ended is not null and pages>0 order by id desc limit 53", (owner, site))]
        return {"running": bool(s.running(owner, site)), "far": s.far(owner, site, now), "last": {k: v for k, v in l[0].items() if k != "facts"} if l else None, "history": [{"at": x["ended"], "health": x["health"], **({"counts": c, "pages": x["pages"]} if (c := json.loads(x["facts"] or "{}").get("counts")) is not None and n >= len(l) - Q.REG["scope"]["checks_kept"] else {})} for n, x in enumerate(reversed(l))], "findings": [json.loads(a) for a, in s.db.execute("select about from qy_found where owner=? and site=? and state='open' order by place, id, page limit ?", (owner, site, most))], "all": s.db.execute("select count(*) from qy_found where owner=? and site=? and state='open'", (owner, site)).fetchone()[0]}

    def rows(s, owner, site=None, one=None, after=None, most=-1):
        """For a business's own app, page by page: every open or fixed finding with the day it was first seen."""
        c, p = (one or after or " ").split(" ", 1); where = "and page=? and id=?" if one else "and (page, id)>(?, ?)" if after else ""
        return [{"id": f"{i} {p}", "website": w, "page": p, "check": i, "level": lv, "times": json.loads(a)["count"], "state": "set_aside" if st == "aside" else st, "first_seen": f, "last_seen": e, "came_back": b} for w, p, i, a, lv, f, e, st, b in s.db.execute(f"select site, page, id, about, level, first_seen, last_seen, state, times_back from qy_found where owner=? and (? is null or site=?) {where} order by page, id limit ?", (owner, site, site, *((p, c) if where else ()), most))]

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))
