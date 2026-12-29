"""Addresses beside a business's own (owner's rule of 29 December 2026: every option of the leaders; rules: catalog/query.v1.json "alike").

1. Addresses that differ from the own one by very little and that exist. 2. Websites that link here and stand on the same server. Both ask only
the public address book of the internet (DNS); no page is opened, nothing is kept about anybody, and nothing here is an accusation."""
import json
import secrets
from concurrent.futures import ThreadPoolExecutor, wait

from services import query as Q
from services.query_keep import _today

R = Q.REG["alike"]


def split(host):
    """The name a business chose, and the ending behind it; co.rw and the like count as one ending."""
    l = host.split("."); n = 2 if len(l) > 2 and l[-2] in R["second"] and len(l[-1]) == 2 else 1; return (l[-1 - n], ".".join(l[-n:])) if len(l) > n else ("", host)


def near(host):
    """Names one slip away, then the same name with other endings; the own one is never among them."""
    name, end = split(host); out = []
    if len(name) < R["letters_least"]: slips = []
    else:
        slips = [name[:i] + name[i + 1:] for i in range(len(name))] + [name[:i] + name[i + 1] + name[i] + name[i + 2:] for i in range(len(name) - 1)] + [name[:i] + name[i] + name[i:] for i in range(len(name))]
        slips += [name[:i] + b + name[i + len(a):] for a, b in R["looks"] for i in range(len(name)) if name.startswith(a, i)] + ([name.replace("-", "")] if "-" in name else [])
    for x in [f"{s}.{end}" for s in slips] + [f"{name}.{e}" for e in R["endings"]]:
        label = x.split(".")[0]
        if x != f"{name}.{end}" and x not in out and label and not label.startswith("-") and not label.endswith("-"): out.append(x)
    return out[:R["most"]]


class QueryAlike:
    TABLES = ("qy_alike", "qy_server")

    def __init__(s, cloud):
        s.q, s.db, s.resolve = cloud, cloud.db, None              # name -> address or None; set on the online server (services/query_join.py)
        s.db.executescript("""
        create table if not exists qy_alike(owner text, site text, day text, names text, primary key(owner, site));
        create table if not exists qy_server(owner text, site text, linker text, place text, primary key(owner, site, linker));""")

    def _ask(s, names):
        """{name: address} of those that exist, a few at once, and never longer than a fixed time in all."""
        def one(n):
            try: return s.resolve(n)
            except (OSError, UnicodeError, ValueError): return None
        pool = ThreadPoolExecutor(R["at_once"]); jobs = {pool.submit(one, n): n for n in names}
        done = wait(jobs, timeout=R["seconds"])[0]; pool.shutdown(wait=False, cancel_futures=True)
        return {jobs[j]: j.result() for j in done if j.result()}

    def look(s, owner, site, now=None):
        """Every four weeks for each website; nothing where there is no address book to ask."""
        t = Q._now(now); old = s.db.execute("select day from qy_alike where owner=? and site=?", (owner, site)).fetchone()
        if s.resolve is None or (old and old[0] > _today(t - R["days"] * Q.DAY)): return False
        l = near(site); ends = {x.split(".", 1)[1] for x in l}; void = {e: f"{secrets.token_hex(12)}.{e}" for e in ends}   # an ending that answers for any name says nothing
        links = [a for a, in s.db.execute("select distinct site_from from (select address site_from from qy_link where owner=? and site=? and of='' and last_day=(select day from qy_linklist where owner=? and site=? and of='')) limit ?", (owner, site, owner, site, R["linkers"] * 20))]
        links = list(dict.fromkeys(h for a in links if (h := s.q.host_of(a) or (a if "." in a and "/" not in a else None))))[:R["linkers"]]
        got = s._ask([*l, *void.values(), *links]); any_name = {e for e, v in void.items() if v in got}
        found = [x for x in l if x in got and x.split(".", 1)[1] not in any_name]
        s.db.execute("insert or replace into qy_alike values(?,?,?,?)", (owner, site, _today(t), json.dumps(found))); s.db.execute("delete from qy_server where owner=? and site=?", (owner, site))
        s.db.executemany("insert into qy_server values(?,?,?,?)", [(owner, site, h, got[h]) for h in links if h in got]); s.db.commit(); return True

    def report(s, owner, site):
        r = s.db.execute("select day, names from qy_alike where owner=? and site=?", (owner, site)).fetchone(); l = json.loads(r[1]) if r else []; by = {}
        for h, p in s.db.execute("select linker, place from qy_server where owner=? and site=? order by linker", (owner, site)): by.setdefault(p, []).append(h)
        same = sorted((x for x in by.values() if len(x) >= R["together"]), key=lambda x: (-len(x), x[0]))
        return {"alike": {"day": r[0], "all": len(l), "rows": l[:R["shown"]]} if r else None, "servers": {"all": len(same), "rows": [[len(x), x[:R["named"]]] for x in same[:R["shown"]]]}}
