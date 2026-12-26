"""Harmful links (LynkQuery improvement 35, task QRY-16; the rules: qyAttack in ts/src/querylinks.ts). When unusually many links arrive in a
few days, one page of each new linking website is read, and what speaks against it is noted: the same link words on many websites, a page
that has nothing to do with the business, links to hundreds of websites, a hidden link, or the same text as other websites. One sign alone
never makes a website harmful.

The result is only a draft of a file for search engines. A person sees every website with its reasons, may leave any out, saves the file and
uploads it. LynkOmni never sends it, and search engines ignore most such links without it."""
import json

from services import query as Q
from services.query_keep import Refused, _today, norm

L = Q.REG["links"]


class QueryHarm:
    TABLES = ("qy_arrived", "qy_linker", "qy_harm")

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.db.executescript("""
        create table if not exists qy_arrived(owner text, site text, address text, host text, day text, primary key(owner, site, address));
        create table if not exists qy_linker(owner text, site text, host text, address text, state text, seen text, primary key(owner, site, host));
        create table if not exists qy_harm(owner text, site text, since text, until text, bad integer, links integer, sites text, left_out text, state text, day text, by_who text, primary key(owner, site, since));
        create index if not exists qy_arrived_day on qy_arrived(owner, site, day);""")

    def arrived(s, owner, site, addresses, day):
        """The first list is how things were, so nothing in it has arrived. Later, a link is new on the day it is first seen."""
        first = not s.db.execute("select 1 from qy_arrived where owner=? and site=?", (owner, site)).fetchone()
        s.db.executemany("insert or ignore into qy_arrived values(?,?,?,?,?)", [(owner, site, a, s.q.host_of(a), "" if first else day) for a in addresses if s.q.host_of(a)])

    def _from_copy(s, owner, site):
        """New links of the free public copy, from the second copy on that looked for this website."""
        for a, day in s.db.execute("select l.from_address, c.day from qy_open_link l join qy_open_want w on w.host=l.to_site join qy_open_copy c on c.n=l.first where l.to_site=? and l.gone is null and l.first>w.since", (site,)).fetchall():
            s.db.execute("insert or ignore into qy_arrived values(?,?,?,?,?)", (owner, site, a, s.q.host_of(a), day))

    def day(s, owner, now=None):
        """Once a day: reads what is new where too much is new, and writes or renews the draft. [{website, since}] of drafts that are new."""
        t, out = Q._now(now), []; since = _today(t - L["look_days"] * Q.DAY)
        for site in s.q.within(owner):
            s._from_copy(owner, site)
            if s.db.execute("select count(*) from qy_arrived where owner=? and site=? and day>=?", (owner, site, since)).fetchone()[0] < L["attack_min"]: continue
            most = min(L["read_a_day"], s.q.left(owner, t) // 5)                 # never more than a fifth of what the month still holds
            for h, a in s.db.execute("select host, min(address) from qy_arrived a where owner=? and site=? and day>=? and not exists(select 1 from qy_linker k where k.owner=a.owner and k.site=a.site and k.host=a.host) group by host order by count(*) desc, host limit ?", (owner, site, since, most)).fetchall():
                s.db.execute("insert or ignore into qy_linker values(?,?,?,?,'waiting',null)", (owner, site, h, a))
                s.db.execute("insert or ignore into qy_wait(owner, site, address, why, tries, due) values(?,?,?,?,0,?)", (owner, h, a, f"linked:{site}", t))
            if s._judge(owner, site, since, t): out.append({"website": site, "since": since})
        s.db.commit()
        return out

    def take(s, x, text):
        """One linking page: only what speaks for or against it is kept, never its text."""
        site, a = x["why"][7:], x["answer"]; words = [w for w, in s.db.execute("select word from qy_word where owner=? and site=? order by at limit 200", (x["owner"], site))] + [n for n, in s.db.execute("select name from qy_name where owner=? and site=? and mine=1", (x["owner"], site))]
        got = s.q.check.reader({"do": "linked", "html": text, "address": x["address"], "to": site, "words": words}) if a["status"] == 200 else None
        s.db.execute("update qy_linker set state=?, seen=? where owner=? and site=? and host=?", ("read" if got else "not_read", json.dumps(got) if got else None, x["owner"], site, x["site"]))

    def closed(s, owner, why, host): s.db.execute("update qy_linker set state='closed' where owner=? and site=? and host=?", (owner, why[7:], host))

    def signs(s, owner, site):
        """{website: its signs} of every linking website read, a website that links no more left out."""
        seen = {h: json.loads(x) for h, x in s.db.execute("select host, seen from qy_linker where owner=? and site=? and state='read'", (owner, site))}
        own = {norm(n) for n, in s.db.execute("select name from qy_name where owner=? and site=? and mine=1", (owner, site))} | {site, site.split(".")[0]}
        many = lambda key: {v for v in {x[key] for x in seen.values() if x[key]} if sum(x[key] == v for x in seen.values()) >= L[f"{key}_websites"]}
        anchors, marks = {v for v in many("anchor") if v not in own and site not in v}, many("mark")
        return {h: [*(["same_words"] if x["anchor"] in anchors else []), *(["no_topic"] if x["topic"] is False else []), *(["links_everywhere"] if x["outside"] >= L["everywhere"] else []), *(["hidden_link"] if x["hidden"] else []), *(["copied_site"] if x["mark"] in marks else [])] for h, x in seen.items() if x["links"]}

    def _judge(s, owner, site, since, t):
        sg = s.signs(owner, site)
        if not sg: return False
        links = [{"from": a, "day": d, "signs": sg[h]} for a, h, d in s.db.execute("select address, host, day from qy_arrived where owner=? and site=? and day>=? order by address", (owner, site, since)) if h in sg]
        r = s.q.check.reader({"do": "attack", "links": links})
        if not r or not r["attack"] or not r["draft"]["sites"]: return False
        old = s.db.execute("select since, state from qy_harm where owner=? and site=? and until>=?", (owner, site, r["from"])).fetchone()
        if old and old[1] != "draft": return False                                # a person decided about these days already
        sites = [{"site": h, "signs": sg.get(h, [])} for h in r["draft"]["sites"]]; row = (r["to"], r["bad"], r["all"], json.dumps(sites), json.dumps(r["draft"]["left_out"]), _today(t))
        if old: s.db.execute("update qy_harm set until=?, bad=?, links=?, sites=?, left_out=?, day=? where owner=? and site=? and since=?", (*row, owner, site, old[0])); return False
        s.db.execute("insert into qy_harm values(?,?,?,?,?,?,?,?,'draft',?,null)", (owner, site, r["from"], *row)); return True

    def _harm(s, owner, d, at, now):
        """A person decides: the file was saved, or the links are fine."""
        site = s.q.keep._own(owner, d["site"])
        if d["answer"] not in ("saved", "fine"): raise Refused("not_complete")
        if not s.db.execute("update qy_harm set state=?, by_who=? where owner=? and site=? and since=? and state='draft'", (d["answer"], s.q.keep.who, owner, site, d["since"])).rowcount: raise Refused("wrong_state")
        return site

    def report(s, owner, site):
        r = s.db.execute("select since, min(until, day), bad, links, sites, left_out from qy_harm where owner=? and site=? and state='draft' order by since desc limit 1", (owner, site)).fetchone()
        if not r: return None
        n = dict(s.db.execute("select state, count(*) from qy_linker where owner=? and site=? group by state", (owner, site)))
        return {"since": r[0], "until": r[1], "bad": r[2], "all": r[3], "sites": json.loads(r[4])[:L["harm_shown"]], "left_out": json.loads(r[5])[:100], "read": sum(n.values()) - n.get("waiting", 0), "of": sum(n.values())}

    def forget(s, owner):
        for x in s.TABLES: s.db.execute(f"delete from {x} where owner=?", (owner,))
