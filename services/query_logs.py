"""Server logs sent straight to LynkQuery (rules: catalog/query.v1.json logs): a business's own server sends the lines of its log with a key,
and only the visits of known robots are counted, by day, robot and part of the website. No visitor's address, no page a person opened and no
line of the log is kept. The rules of reading are the same as QyLogReader in ts/src/queryrank.ts."""
import datetime as dt
import hashlib
import ipaddress
import json
import re
import secrets
import urllib.parse
import zlib

from core.secrethash import lookup_digest
from services import query as Q
from services.query_keep import _today

L = Q.REG["logs"]
MONTHS = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}
QUOTED = re.compile(r'"((?:[^"\\]|\\.)*)"')
WHEN = re.compile(r"\[?(\d{2})/([A-Z][a-z]{2})/(\d{4})")
BALANCER = re.compile(r"(?:(?:https?|h2|grpcs|wss?) )?(\d{4}-\d{2}-\d{2})T\S+ \S+ (\S+) ")
V4, V6 = re.compile(r"\d{1,3}(?:\.\d{1,3}){3}\Z"), re.compile(r"(?=(?:[^:]*:){2})[0-9A-Fa-f:.]+\Z")


class LogForm:
    """One line of a server's log in the forms servers write, recognised by themselves: Apache and nginx (combined, with or without more fields
    behind it, and with the host in front), W3C with its #Fields line (IIS, CloudFront), AWS load balancers, and one JSON object on a line
    (Cloudflare and others). The same reading as ts/src/queryrank.ts qyLogLine; both are held to contract/vectors/query-logs.v1.json."""
    def __init__(s): s.fields, s.day = None, None

    def read(s, raw):
        """{ip, day, path, extra, status, agent}; None when it cannot be read, False for a line that is no visit."""
        raw = raw.strip("\r\n ")
        if raw.startswith("#"):
            k, _, v = raw[1:].partition(":")
            if k == "Fields": s.fields = v.lower().split()
            elif k == "Date": s.day = v.strip()[:10]
            return False
        if raw.lstrip("[, ").startswith("{"): return s._json(raw.lstrip("[, ").rstrip("], "))
        if s.fields: return s._w3c(raw)
        q = [m for m in QUOTED.finditer(raw)]
        if len(q) < 2: return None
        head, m = raw[:q[0].start()], BALANCER.match(raw)
        if m and m.end() <= len(head):
            t = head.split(); return _visit(re.sub(r":\d+$", "", m[2]).strip("[]"), m[1], q[0][1], None, t[-4] if len(t) > 8 else "", q[1][1])
        t = head.split(); w = WHEN.search(head); after = raw[q[0].end():].split(None, 1)
        if not t: return None
        ip = t[1] if len(t) > 1 and not _is_ip(t[0]) and _is_ip(t[1]) else t[0]
        return _visit(ip, _month(w), q[0][1], None, after[0] if after else "", (q[2] if len(q) > 2 else q[1])[1])

    def _w3c(s, raw):
        v = raw.split("\t") if "\t" in raw else raw.split(" ")
        if len(v) < len(s.fields): return None
        x = dict(zip(s.fields, v)); path = x.get("cs-uri-stem", x.get("cs-uri"))
        if path is None or "cs(user-agent)" not in x: return None
        return _visit(x.get("c-ip", ""), x.get("date", s.day), path, x.get("cs-uri-query"), x.get("sc-status", ""), x["cs(user-agent)"].replace("+", " "))

    def _json(s, raw):
        try: x = json.loads(raw)
        except ValueError: return None
        flat, todo = {}, [x]
        for _ in range(4):
            nxt = []
            for d in todo:
                for k, v in d.items() if isinstance(d, dict) else ():
                    if isinstance(v, list) and v: v = v[0]
                    if isinstance(v, dict): nxt.append(v)
                    elif isinstance(v, (str, int, float)) and not isinstance(v, bool): flat.setdefault(k.lower(), v)
            todo = nxt
        g = {k: next((flat[n] for n in l if n in flat), None) for k, l in L["json"].items()}
        if g["agent"] is None or g["path"] is None or g["status"] is None: return None
        return _visit(str(g["ip"] or ""), _json_day(g["time"]), str(g["path"]), g["query"], str(g["status"]), str(g["agent"]))


def _is_ip(x): return bool(V4.match(x) or V6.match(x))


def _month(m):
    if not m or m[2] not in MONTHS: return None
    return f"{m[3]}-{MONTHS[m[2]]:02d}-{m[1]}"


def _json_day(v):
    if v is None: return None
    v = str(v)
    if re.fullmatch(r"\d{9,19}(\.\d+)?", v):
        n = int(v.split(".")[0]); n //= 10 ** 9 if n > 10 ** 17 else 10 ** 6 if n > 10 ** 14 else 1000 if n > 10 ** 11 else 1
        return dt.datetime.fromtimestamp(n, dt.timezone.utc).date().isoformat()
    return v[:10] if re.match(r"\d{4}-\d{2}-\d{2}", v) else _month(WHEN.match(v))


def _visit(ip, day, ask, query, status, agent):
    """ask: a path, an address, or the whole first line of a request."""
    if not re.fullmatch(r"\d{3}", status): return None
    p = ask.split(" "); path = p[1] if len(p) > 1 and re.fullmatch(r"[A-Z]{3,20}", p[0]) else p[0]
    path = re.sub(r"^[a-zA-Z][a-zA-Z0-9+.-]*://[^/?#]*", "", path) or "/"
    if not path.startswith("/"): path = "/" + path                                     # Akamai writes the path without its first stroke
    ip = re.sub(r"^(\d{1,3}(?:\.\d{1,3}){3}):\d+$", r"\1", ip)
    for _ in range(2): agent = urllib.parse.unquote(agent) if "%" in agent else agent             # CloudFront writes it encoded, in older files twice
    return {"ip": ip[7:] if ip.lower().startswith("::ffff:") and "." in ip else ip, "day": day, "path": path.split("?")[0], "extra": "?" in path or query not in (None, "", "-"), "status": int(status), "agent": agent}


def _open(body, how, most):
    """Unpacked up to the limit, also when a packed file comes without saying so, and when several were put behind one another."""
    if how not in ("gzip", "x-gzip") and body[:2] != b"\x1f\x8b": return Q._unpack(body, how, most)
    out = b""
    while body[:2] == b"\x1f\x8b" and len(out) < most:
        d = zlib.decompressobj(31)
        try: out += d.decompress(body, most - len(out))
        except zlib.error: break
        body = d.unused_data.lstrip(b"\0")
    return out


class QueryLogs:
    TABLES = ("qy_log_key", "qy_robot_page", "qy_airobot_page", "qy_robot_day", "qy_log_seen")

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.db.executescript("""
        create table if not exists qy_log_key(owner text, site text, digest text unique, made integer, by_who text, primary key(owner, site));
        create table if not exists qy_robot_day(owner text, site text, day text, robot text, part text, kind text, wasted integer, n integer, primary key(owner, site, day, robot, part, kind, wasted));
        create table if not exists qy_airobot_page(owner text, site text, path text, week text, n integer, primary key(owner, site, path, week)) without rowid;
        create table if not exists qy_robot_page(owner text, site text, path text, week text, n integer, primary key(owner, site, path, week)) without rowid;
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
        t, text = Q._now(now), _open(body, how, L["batch_open_bytes"] + 1)
        if len(text) > L["batch_open_bytes"]: raise ValueError("too_big")
        mark = hashlib.sha256(text).hexdigest()
        if s.db.execute("select 1 from qy_log_seen where owner=? and site=? and print=?", (*r, mark)).fetchone(): return {"lines": 0, "robots": 0}
        nets = {n: [ipaddress.ip_network(x) for x in l] for n, l in s.q.see.robots(t).items()}
        today, known, sums, lines, read = dt.date.fromisoformat(_today(t)), {}, {}, 0, {}
        form = LogForm()
        for raw in text.decode("utf-8", "replace").split("\n"):
            x = form.read(raw[:L["line_letters"]]) if raw.strip() else False
            if not x: continue
            lines += 1; ip, path = x["ip"], x["path"]
            robot = next((n for n in L["names"] if n in x["agent"]), None)
            if not robot: continue
            if (robot, ip) not in known: known[robot, ip] = _kind(ip, nets.get(robot))
            try: day = dt.date.fromisoformat(x["day"]) if x["day"] else today
            except ValueError: day = today
            if not today - dt.timedelta(days=L["days_back"]) <= day <= today + dt.timedelta(days=1): continue           # an old log is a file for the screen, not a live line
            k = (min(day, today).isoformat(), robot, "/" + "/".join(path.split("/")[1:2])[:100], known[robot, ip], int(x["status"] in L["waste_status"] or x["extra"]))
            sums[k] = sums.get(k, 0) + 1
            if (robot in L["search"] or robot in L["assistant"]) and known[robot, ip] != "fake" and int(x["status"]) in (200, 304) and not x["extra"]: w = ("qy_robot_page" if robot in L["search"] else "qy_airobot_page", path, _week(min(day, today))); read[w] = read.get(w, 0) + 1
        for (day, robot, part, kind, waste), n in sums.items():
            have = {p for p, in s.db.execute("select distinct part from qy_robot_day where owner=? and site=? and day=? and robot=?", (*r, day, robot))}
            if part not in have and len(have) >= L["parts_most"]: part = "/*"
            s.db.execute("insert into qy_robot_day values(?,?,?,?,?,?,?,?) on conflict do update set n=n+excluded.n", (*r, day, robot, part, kind, waste, n))
        for (table, path, week), n in read.items():                    # only pages the website check knows, so strange addresses never fill the table
            s.db.execute(f"insert into {table} select ?,?,?,?,? where exists(select 1 from qy_web where owner=? and site=? and path=?) on conflict do update set n=n+excluded.n", (*r, path, week, n, *r, path))
        s.db.execute("insert into qy_log_seen values(?,?,?,?)", (*r, mark, t)); s.db.execute("delete from qy_log_seen where at<?", (t - (L["days_back"] + 1) * Q.DAY,)); s.db.commit()
        return {"lines": lines, "robots": sum(sums.values())}

    def parts(s, owner, site, since):
        """The parts of the website search robots read most: [part, visits, of these to gone or moved pages, own pages there]."""
        L, own = Q.REG["logs"]["search"], {}
        for p, in s.db.execute("select path from qy_web where owner=? and site=?", (owner, site)): k = "/" + p.split("/")[1][:100] if p.count("/") else "/"; own[k] = own.get(k, 0) + 1
        l = s.db.execute(f"select part, sum(n), sum(wasted*n) from qy_robot_day where owner=? and site=? and day>=? and kind<>'fake' and robot in ({','.join('?' * len(L))}) group by part order by sum(n) desc, part", (owner, site, since, *L)).fetchall()
        return {"all": len(l), "rows": [[p, n, w, own.get(p, 0)] for p, n, w in l[:Q.REG["robot_parts"]["shown"]]]} if l else None

    def by_assistants(s, owner, site, since):
        """{path: visits} of the robots of AI assistants in the four weeks from `since` on; None when the log does not reach back that far."""
        first = s.db.execute("select min(day) from qy_robot_day where owner=? and site=?", (owner, site)).fetchone()[0]
        return dict(s.db.execute("select path, sum(n) from qy_airobot_page where owner=? and site=? and week>=? group by path", (owner, site, _week(dt.date.fromisoformat(since))))) if first and first <= since else None

    def pages(s, owner, site, since):
        """Paths of own pages search robots read in the four weeks from `since` on; None when the log does not reach back that far."""
        week = _week(dt.date.fromisoformat(since)); first = s.db.execute("select min(day) from qy_robot_day where owner=? and site=?", (owner, site)).fetchone()[0]
        if not first or first > since: return None
        end = (dt.date.fromisoformat(since) + dt.timedelta(days=28)).isoformat(); return {p for p, in s.db.execute("select distinct path from qy_robot_page where owner=? and site=? and week>=? and week<=?", (owner, site, week, end))}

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
        day = _today(Q._now(now) - Q.REG["counter"]["keep_months"] * 31 * Q.DAY); n = s.db.execute("delete from qy_robot_day where day<?", (day,)).rowcount; [s.db.execute(f"delete from {x} where week<?", (_today(Q._now(now) - L["page_weeks"] * 7 * Q.DAY),)) for x in ("qy_robot_page", "qy_airobot_page")]; s.db.commit(); return n

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))


def _week(d): return (d - dt.timedelta(days=d.weekday())).isoformat()


def _kind(ip, nets):
    if not nets: return "unchecked"
    try: a = ipaddress.ip_address(ip)
    except ValueError: return "fake"
    return "real" if any(a in n for n in nets if n.version == a.version) else "fake"
