"""Server logs sent straight to LynkQuery (rules: catalog/query.v1.json logs): a business's own server sends the lines of its log with a key,
and only the visits of known robots are counted, by day, robot and part of the website. No visitor's address, no page a person opened and no
line of the log is kept. The rules of reading are the same as QyLogReader in ts/src/queryrank.ts."""
import datetime as dt
import hashlib
import ipaddress
import re
import secrets

from core.secrethash import lookup_digest
from services import query as Q
from services.query_keep import _today

L = Q.REG["logs"]
MONTHS = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}
LINE = re.compile(r'(\S+) [^"]*?(?:\[(\d{2})/([A-Z][a-z]{2})/(\d{4})[^\]]*\] )?"([^"]*)" (\d{3}) .*"([^"]*)"\s*$')


class QueryLogs:
    TABLES = ("qy_log_key", "qy_robot_day", "qy_log_seen")

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.db.executescript("""
        create table if not exists qy_log_key(owner text, site text, digest text unique, made integer, by_who text, primary key(owner, site));
        create table if not exists qy_robot_day(owner text, site text, day text, robot text, part text, kind text, wasted integer, n integer, primary key(owner, site, day, robot, part, kind, wasted));
        create table if not exists qy_log_seen(owner text, site text, print text, at integer, primary key(owner, site, print));""")
        cloud.logs = s

    def make_key(s, owner, role, who, site, now=None):
        """Shown once; only its digest is kept. A new key ends the old one."""
        if role not in Q.REG["roles"]["connect"] or who == "LynkAssist": raise PermissionError("not_allowed")
        if not s.q._site(owner, site)["proven"]: raise PermissionError("not_yours")
        k = "lqlog_" + secrets.token_urlsafe(32)
        s.db.execute("insert or replace into qy_log_key values(?,?,?,?,?)", (owner, site, lookup_digest(k), Q._now(now), who)); s.db.commit()
        return k

    def end_key(s, owner, role, site):
        if role not in Q.REG["roles"]["connect"]: raise PermissionError("not_allowed")
        s.db.execute("delete from qy_log_key where owner=? and site=?", (owner, site)); s.db.commit()

    def owner(s, sent):
        """Whose key this is, as it stands in the Authorization header; None when it opens nothing."""
        r = s.db.execute("select owner from qy_log_key where digest=?", (lookup_digest(sent.removeprefix("Bearer").strip()),)).fetchone() if sent.startswith("Bearer ") else None; return r and r[0]

    def receive(s, key, body, how="", now=None):
        """One batch of lines. The same batch sent twice counts once. {lines, robots} or None when the key opens nothing."""
        r = s.db.execute("select owner, site from qy_log_key where digest=?", (lookup_digest(str(key)),)).fetchone() if key else None
        if not r: return None
        if len(body) > L["batch_bytes"]: raise ValueError("too_big")
        t, text = Q._now(now), Q._unpack(body, how, L["batch_open_bytes"] + 1)
        if len(text) > L["batch_open_bytes"]: raise ValueError("too_big")
        mark = hashlib.sha256(text).hexdigest()
        if s.db.execute("select 1 from qy_log_seen where owner=? and site=? and print=?", (*r, mark)).fetchone(): return {"lines": 0, "robots": 0}
        nets = {n: [ipaddress.ip_network(x) for x in l] for n, l in s.q.see.robots(t).items()}
        today, known, sums, lines = dt.date.fromisoformat(_today(t)), {}, {}, 0
        for raw in text.decode("utf-8", "replace").splitlines():
            m = LINE.match(raw[:L["line_letters"]]) if raw else None
            if not m: continue
            lines += 1
            ip, d, mon, y, ask, status, who = m.groups()
            robot = next((n for n in L["names"] if n in who), None)
            if not robot: continue
            if (robot, ip) not in known: known[robot, ip] = _kind(ip, nets.get(robot))
            try: day = dt.date(int(y), MONTHS[mon], int(d)) if d else today
            except (KeyError, ValueError): day = today
            if not today - dt.timedelta(days=L["days_back"]) <= day <= today + dt.timedelta(days=1): continue           # an old log is a file for the screen, not a live line
            path = (ask.split(" ") + [""])[1]
            k = (min(day, today).isoformat(), robot, "/" + "/".join(path.split("?")[0].split("/")[1:2])[:100], known[robot, ip], int(int(status) in L["waste_status"] or "?" in path))
            sums[k] = sums.get(k, 0) + 1
        for (day, robot, part, kind, waste), n in sums.items():
            have = {p for p, in s.db.execute("select distinct part from qy_robot_day where owner=? and site=? and day=? and robot=?", (*r, day, robot))}
            if part not in have and len(have) >= L["parts_most"]: part = "/*"
            s.db.execute("insert into qy_robot_day values(?,?,?,?,?,?,?,?) on conflict do update set n=n+excluded.n", (*r, day, robot, part, kind, waste, n))
        s.db.execute("insert into qy_log_seen values(?,?,?,?)", (*r, mark, t)); s.db.execute("delete from qy_log_seen where at<?", (t - (L["days_back"] + 1) * Q.DAY,)); s.db.commit()
        return {"lines": lines, "robots": sum(sums.values())}

    def result(s, owner, site, now=None, days=28):
        """Robots of the last days. When not one visit is real, a server in between hides the addresses, and nothing is called false."""
        s.q._site(owner, site); since = _today(Q._now(now) - days * Q.DAY); out = {}
        for robot, kind, waste, n in s.db.execute("select robot, kind, wasted, sum(n) from qy_robot_day where owner=? and site=? and day>=? group by robot, kind, wasted", (owner, site, since)):
            x = out.setdefault(robot, {"name": robot, "real": 0, "fake": 0, "unchecked": 0, "wasted": 0, "fake_wasted": 0}); x[kind] += n
            if waste: x["fake_wasted" if kind == "fake" else "wasted"] += n
        hidden = not any(x["real"] for x in out.values())
        for x in out.values():
            fw = x.pop("fake_wasted")
            if hidden: x["unchecked"] += x["fake"]; x["wasted"] += fw; x["fake"] = 0
        return sorted(out.values(), key=lambda x: (-x["real"] - x["unchecked"], x["name"]))

    def tidy(s, now=None):
        day = _today(Q._now(now) - Q.REG["counter"]["keep_months"] * 31 * Q.DAY); n = s.db.execute("delete from qy_robot_day where day<?", (day,)).rowcount; s.db.commit(); return n

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))


def _kind(ip, nets):
    if not nets: return "unchecked"
    try: a = ipaddress.ip_address(ip)
    except ValueError: return "fake"
    return "real" if any(a in n for n in nets if n.version == a.version) else "fake"
