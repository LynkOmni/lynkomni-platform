"""Texts from and for others. 1. A text that others read and comment on through a link (owner's rule of 29 December 2026: every option of the leaders; rules: catalog/query.v1.json "passing").

A person of the team passes a text on. Whoever holds the link reads it and may write a comment on the whole text or on one paragraph, without
signing in, until the link ends by itself or the team ends it; then the text and its comments are gone. Nobody is asked for a name, nothing
about who reads or writes is kept, and a comment with an email address or a phone number is refused before it is kept. The code stands after
the # of the address and is kept only as a digest. 2. The text of one own page, read now for the text check; it goes to who asked and is not kept."""
import re
import secrets
from html.parser import HTMLParser

from core.secrethash import lookup_digest
from services import query as Q
from services.query_check import text_of
from services.query_keep import Refused, _today
from services.query_show import tongues

R = Q.REG["passing"]


def paragraphs(text): return [y for x in text.replace("\r", "").split("\n") if (y := " ".join(x.split()))]


def private(text): return "@" in text or bool(re.search(r"\d{7,}", re.sub(r"[\s().+/-]", "", text)))


class _Own(HTMLParser):
    """The page's own paragraphs, headings and lines of lists; not its menu, head, foot and what stands beside."""
    OUT, LINE = {"nav", "aside", "footer", "script", "style", "template", "noscript", "svg", "select", "button", "form", "title"}, {"p", "div", "section", "article", "main", "li", "ul", "ol", "table", "tr", "br", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "figcaption", "dt", "dd", "pre", "header"}

    def __init__(s): super().__init__(); s.shut, s.got = [], [""]

    def handle_starttag(s, tag, attrs):
        if s.shut: s.shut += [tag] if tag == s.shut[0] else []
        elif tag in s.OUT: s.shut = [tag]
        elif tag in s.LINE: s.got.append("")

    def handle_endtag(s, tag):
        if s.shut: s.shut = s.shut[:-1] if tag == s.shut[0] else s.shut
        elif tag in s.LINE: s.got.append("")

    def handle_data(s, data):
        if not s.shut: s.got[-1] += data


def own_text(html):
    p = _Own(); p.feed(html); p.close(); return "\n".join(paragraphs("\n".join(" ".join(x.split()) for x in p.got)))


class QueryShare:
    TABLES = ("qy_passed", "qy_remark")

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.db.executescript("""
        create table if not exists qy_passed(id integer primary key, digest text unique, owner text, site text, title text, text text, lang text, by_who text, ends integer);
        create table if not exists qy_remark(id integer primary key, owner text, passed integer, part integer, text text, at integer, state text);""")

    def make(s, owner, role, by, site, d, now=None):
        """The code of a new link, once."""
        if role not in Q.REG["roles"]["research"]: raise PermissionError("not_allowed")
        t, title, text = Q._now(now), d["title"], d["text"]
        if not isinstance(title, str) or not isinstance(text, str) or not 0 < len(" ".join(title.split())) <= R["title_max"] or len(text) > R["text_max"] or not paragraphs(text) or d["lang"] not in tongues(): raise ValueError("not_complete")
        s.tidy(t)
        if s.db.execute("select count(*) from qy_passed where owner=?", (owner,)).fetchone()[0] >= R["most"]: raise ValueError("too_many")
        code = "t" + secrets.token_urlsafe(32)
        s.db.execute("insert into qy_passed(digest, owner, site, title, text, lang, by_who, ends) values(?,?,?,?,?,?,?,?)", (lookup_digest(code), owner, site, " ".join(title.split()), "\n".join(paragraphs(text)), d["lang"], by, t + R["days"] * Q.DAY)); s.db.commit()
        return code

    def own_page(s, owner, role, site, path, t):
        """One own page, asked for by a person: read now by its robots file and at its pace; it counts as one page of the month."""
        if role not in Q.REG["roles"]["research"]: raise PermissionError("not_allowed")
        x = s.q._site(owner, site)
        if not isinstance(path, str) or not path.startswith("/") or path.startswith("//") or len(path) > Q.COUNTER["page_max"]: raise ValueError("fields")
        address = x["front"].rstrip("/") + path
        if s.q.host_of(address) != site: raise ValueError("fields")
        s.q.must_reach(owner, site)
        if not s.q.left(owner, t): raise ValueError("plan_limit")
        pace = s.db.execute("select next_at, pace_ms from qy_pace where site=?", (site,)).fetchone(); rules = s.q._robots(address, t) or s.q._robots(address, t)
        if rules == "closed" or not Q.allowed(rules, address): raise ValueError("closed")
        if pace and pace[0] > t: raise ValueError("wait")
        ms = pace[1] if pace else Q.ROBOT["pace_ms"]; s.db.execute("insert or replace into qy_pace values(?,?,?)", (site, t + -(-ms // 1000), ms))
        sign = s.q.gate.sign(owner, site, address); a = s.q.visit(address, **({"sign": sign} if sign else {})); s.q._use(owner, t); s.db.commit(); return address, a

    def page_text(s, owner, role, site, path, now=None):
        """The own text of one own page, for the text check; it is not kept."""
        address, a = s.own_page(owner, role, site, path, Q._now(now)); text = own_text(text_of(a["body"], a["headers"])) if a["status"] == 200 else ""
        if not text: raise LookupError("not_found")
        return {"path": path, "text": text[:R["text_max"]]}

    # ---- a change from a device (through query_keep.apply)
    def _pass_out(s, owner, d, at, now):
        if not s.db.execute("delete from qy_passed where owner=? and id=?", (owner, d["id"])).rowcount: raise Refused("not_found")
        s.db.execute("delete from qy_remark where owner=? and passed=?", (owner, d["id"])); return str(d["id"])

    def _wording(s, owner, d, at, now):
        """Somebody of the business takes a proposed wording into the text, or leaves it."""
        r = s.db.execute("select m.part, m.text, p.text from qy_remark m join qy_passed p on p.id=m.passed where m.owner=? and m.passed=? and m.id=? and m.state='new'", (owner, d["id"], d["remark"])).fetchone()
        if not r or type(d["use"]) is not bool: raise Refused("not_found")
        if d["use"]: l = r[2].split("\n"); l[r[0] - 1] = r[1]; s.db.execute("update qy_passed set text=? where owner=? and id=?", ("\n".join(l), owner, d["id"]))
        s.db.execute("update qy_remark set state=? where id=?", ("taken" if d["use"] else "left", d["remark"])); return str(d["id"])

    def whole(s, owner, site, passed, line):
        r = s.db.execute("select text from qy_passed where owner=? and site=? and id=?", (owner, site, int(passed) if passed.isdigit() and len(passed) < 16 else -1)).fetchone(); return {"line": line, "kind": "text", "text": r[0] if r else ""}

    # ---- reading
    def _remarks(s, i): return [[p, x, _today(at), n, st or ""] for n, p, x, at, st in s.db.execute("select id, part, text, at, state from qy_remark where passed=? order by id", (i,))]

    def list(s, owner, site, now=None):
        return [{"id": i, "title": n, "by": b, "ends": _today(e), "parts": [p[:80] for p in x.split("\n")], "remarks": s._remarks(i)} for i, n, x, b, e in s.db.execute("select id, title, text, by_who, ends from qy_passed where owner=? and site=? and ends>? order by id", (owner, site, Q._now(now))).fetchall()]

    def _at(s, code, t): return s.db.execute("select id, owner, title, text, lang, ends from qy_passed where digest=? and ends>?", (lookup_digest(code), t)).fetchone() if isinstance(code, str) and re.fullmatch(r"t[\w-]{20,80}", code) else None

    def page(s, code, now=None):
        """The text with its comments; None once the link has ended."""
        t = Q._now(now); r = s._at(code, t)
        return r and {"title": r[2], "parts": r[3].split("\n"), "lang": r[4], "until": _today(r[5]), "remarks": s._remarks(r[0]), "look": s.q.show.look(r[1])}

    def remark(s, code, part, text, now=None, wording=False):
        """One comment, on one paragraph (from 1) or on the whole text (0), or another wording for one paragraph. The answer is why it was not taken, or None."""
        t = Q._now(now); r = s._at(code, t)
        if not r: return "not_found"
        if not isinstance(text, str) or type(part) is not int or not 0 <= part <= r[3].count("\n") + 1 or not (text := " ".join(text.split())) or len(text) > R["wording_max" if wording else "remark_max"]: return "fields"
        old = r[3].split("\n")[part - 1] if part else ""
        if wording and (not part or text == old): return "fields"
        if private(text) and not (wording and private(old)): return "private"          # a paragraph that names the business's own number may keep it
        n, new = s.db.execute("select count(*), coalesce(sum(at>?),0) from qy_remark where passed=?", (t - 60, r[0])).fetchone()
        if n >= R["remarks_most"]: return "full"
        if new >= R["a_minute"]: return "wait"
        s.db.execute("insert into qy_remark(owner, passed, part, text, at, state) values(?,?,?,?,?,?)", (r[1], r[0], part, text, t, "new" if wording else None)); s.db.commit(); return None

    def tidy(s, now=None):
        s.db.execute("delete from qy_remark where passed in (select id from qy_passed where ends<=?)", (Q._now(now),)); s.db.execute("delete from qy_passed where ends<=?", (Q._now(now),)); s.db.commit()
