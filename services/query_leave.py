"""Taking everything along, and leaving LynkQuery (rules: catalog/query.v1.json leave). A business downloads all it has as one file with a
table for each part. A website is removed by the owner alone, a few days after it was asked for, so a mistake can be taken back; then
everything about it goes, in every table. What was used of the month's plan stays counted, and the log keeps that it was removed.

Every table of LynkQuery that belongs to a business is found by itself, so a new one is never forgotten; tests/test_query_leave.py asks of
each whether it is given along (FILES) or why not (INSIDE)."""
import csv
import io
import json
import re
import secrets
import time
import urllib.parse
import zipfile
import zlib

from core.secrethash import lookup_digest
from services import query as Q
from services.query_keep import Refused, _today

R = Q.REG["leave"]
FILES = {"qy_near_was": "branches in LynkMap, earlier days", "qy_round": "round numbers of visits reached", "qy_good": "products of the own pages", "qy_was": "texts of own pages before the last change", "qy_airobot_page": "own pages and the robots of AI assistants", "qy_cites": "own pages in the AI answers of Microsoft and Google", "qy_ms": "how fast pages answer", "qy_elsewhere": "other addresses your counter runs at", "qy_cap": "words a website may take", "qy_build": "pages that are built alike", "qy_tongue": "pages in other languages", "qy_wordday": "words added and removed, by day", "qy_letgo": "words removed lately", "qy_askwho": "which AI assistants get a question", "qy_tagrule": "rules for labels", "qy_watched": "figures you are told about", "qy_phrase": "what your pages say most often", "qy_counts": "words and links of pages", "qy_matter": "how important words are", "qy_daily": "pages looked at every day", "qy_wish": "links you would like to have", "qy_linkline": "links over time", "qy_board": "boards of the team", "qy_lookat": "websites looked at once", "qy_half": "changes tried on half of the pages", "qy_soon": "how soon, chosen by the business", "qy_alike": "addresses that look like yours", "qy_robot_page": "own pages search robots read, by week", "qy_server": "servers of linking websites", "qy_taken": "taken from pages", "qy_slip": "words that may be typed wrong", "qy_site": "websites", "qy_page": "pages", "qy_face": "page titles", "qy_found": "things to fix", "qy_run": "checks", "qy_fix": "fixes", "qy_visit": "visits", "qy_way": "ways through the website", "qy_find": "searches on the website", "qy_camp": "visits from shared links", "qy_done": "what visitors did", "qy_land": "countries and languages of visits", "qy_speed": "page speed", "qy_word": "followed words", "qy_tag": "labels",
         "qy_scope": "what a check reads", "qy_rule": "own checks", "qy_rulehit": "pages and own checks", "qy_home": "Home as each person arranged it", "qy_pin": "parts each person keeps at hand", "qy_fig": "search numbers", "qy_price": "click prices", "qy_place": "places", "qy_shown": "pages in search", "qy_history": "figures from other tools", "qy_goal": "goals", "qy_client": "clients", "qy_limit": "news limits", "qy_fact": "facts", "qy_noted": "noted answers", "qy_question": "questions for assistants", "qy_name": "names",
         "qy_answer": "answers of assistants", "qy_ai": "connected assistants", "qy_law": "pages kept by law", "qy_outline": "pages read for a word", "qy_meaning": "meanings of words", "qy_linklist": "link lists", "qy_link": "links", "qy_changed": "days pages changed", "qy_aside": "set aside", "qy_web": "links between pages", "qy_twin": "pages nearly the same", "qy_reach": "ways to reach you on pages", "qy_cookie": "cookies your pages set", "qy_file": "pictures, scripts and links to other websites", "qy_uses": "what each page uses", "qy_own": "changes on own pages", "qy_harm": "harmful links", "qy_near": "branches in LynkMap", "qy_rival": "rivals", "qy_watch": "watched pages",
         "qy_moved": "changes at rivals", "qy_hand": "places of rivals", "qy_rivalword": "words of rivals", "qy_advertiser": "names of rivals as advertisers", "qy_rivalwas": "words of rivals before", "qy_club": "Fair Compare", "qy_mark": "notes on days", "qy_writing": "pages to write", "qy_bunch": "own groups of pages", "qy_view": "kept filters", "qy_view_seen": "what fitted kept filters", "qy_apart": "hidden groups of words", "qy_aim": "pages wanted for words", "qy_fact_old": "old answers of facts", "qy_tone": "good and bad words", "qy_ad_result": "finished ads", "qy_robot_day": "robots", "qy_moved_to": "moved addresses", "qy_listing": "listings", "qy_text": "drafts of texts",
         "qy_sheet": "reports", "qy_stall": "figures from Amazon", "qy_cover": "parts each page covers", "qy_draft": "drafts", "qy_said_no": "websites that said no", "qy_rise": "rising words", "qy_inside": "pages named without a link", "qy_door_day": "free checks", "qy_used": "used of the plan", "qy_log": "who changed what"}
INSIDE = {"qy_lookat_page": "the pages of a website looked at once; the result is given along", "qy_frame": "the robots file and page list as last seen", "qy_weight": "how much a check asked of each page", "qy_resting": "that a website rests, shown on the Website page", "qy_reported": "used of the plan", "qy_google": "a connection, not a figure", "qy_gday": "which days were read", "qy_rivallist": "days of lists", "qy_gate": "a login, kept in the safe", "qy_guest": "other people's sign-ins", "qy_invite": "codes that wait", "qy_show": "links that end by themselves", "qy_copy": "in the folder website, page by page", "qy_passed": "links that end by themselves", "qy_remark": "links that end by themselves", "qy_who": "which name belongs to whom", "qy_prove": "a look that waits", "qy_once": "what was told already", "qy_proof": "worked out again each day", "qy_wait": "pages that wait", "qy_key": "a code, shown on the Visitors page", "qy_list": "pages seen for word ideas, not the business's own", "qy_known": "worked out again each day", "qy_seat": "where news begins", "qy_last": "when each thing was last changed",
          "qy_change": "numbers of a device's changes", "qy_asked": "numbers of a device's requests", "qy_part": "a check that runs", "qy_part_found": "a check that runs", "qy_listed": "a check that runs", "qy_title": "the same as page titles", "qy_print": "the same as page titles", "qy_where": "worked out by a check", "qy_log_key": "a secret", "qy_log_seen": "prints of files",
          "qy_tell": "a code, shown on the Website page", "qy_told_page": "prints of pages", "qy_tell_wait": "what waits to be told", "qy_door": "one visitor's question, gone in minutes", "qy_arrived": "links that wait to be looked at", "qy_linker": "pages read for harmful links", "qy_seen": "other people's pages", "qy_gone": "a removal that waits", "qy_ticket": "a code"}
HIDDEN = {"owner", "secret_ref", "google_ref", "digest", "run"}
WHEN = {"at", "made", "since", "asked", "seen_at", "read_at", "first_seen", "last_seen", "began", "ended", "live_at", "told_at"}


def _cell(name, v):
    """Seconds become a day and time; a cell that a spreadsheet would run as a formula stays text."""
    if name in WHEN and type(v) is int and v > 1_000_000_000: return time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime(v))
    return "'" + v if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r") else "" if v is None else v


class QueryLeave:
    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.db.executescript("""
        create table if not exists qy_resting(owner text, site text, at integer, primary key(owner, site));
        create table if not exists qy_gone(owner text, site text, at integer, by_who text, primary key(owner, site));
        create table if not exists qy_ticket(digest text primary key, owner text, site text, ends integer);""")

    def tables(s):
        """Every table that holds something of a business, with its columns."""
        out = {}
        for t, in s.db.execute("select name from sqlite_master where type='table' and name like 'qy\\_%' escape '\\' order by name").fetchall():
            c = [r[1] for r in s.db.execute(f"pragma table_info({t})")]
            if "owner" in c: out[t] = c
        return out

    # ---- taking everything along
    def ticket(s, owner, role, site, now=None):
        """A code for one download, once and for a few minutes. Only the owner takes everything along; it holds all figures of the business."""
        if role != "owner": raise PermissionError("not_allowed")
        if site not in s.q.sites(owner): raise LookupError("not_found")
        t, code = Q._now(now), secrets.token_urlsafe(32); s.db.execute("delete from qy_ticket where ends<=? or owner=?", (t, owner))
        s.db.execute("insert into qy_ticket values(?,?,?,?)", (lookup_digest(code), owner, site, t + R["ticket_minutes"] * 60)); s.db.commit()
        return code

    def take(s, code, out, now=None):
        """What the public address does with a code: writes the file and gives its name, or None for a code that is used, old or unknown."""
        t, d = Q._now(now), lookup_digest(str(code)); r = s.db.execute("select owner, site from qy_ticket where digest=? and ends>?", (d, t)).fetchone()
        if not r: return None
        s.db.execute("delete from qy_ticket where digest=?", (d,)); s.db.commit(); s.write(*r, out); return f"lynkquery {r[1]} {_today(t)}.zip"

    def write(s, owner, site, out):
        """One website's whole record, and what the business keeps for all its websites, a row at a time, so its size never matters."""
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            s._pages(z, owner, site)
            for t, cols in s.tables().items():
                if t not in FILES: continue
                show = [c for c in cols if c not in HIDDEN]; where, a = ("owner=? and site=?", (owner, site)) if "site" in cols else ("owner=?", (owner,)); cur = s.db.cursor()
                cur.execute(f"select {', '.join(show)} from {t} where {where}", a); first = cur.fetchone()
                if first is None: continue
                if t == "qy_draft" and not any(True for _ in s._drafts(owner, site)): continue
                with z.open(f"{FILES[t]}.csv", "w", force_zip64=True) as raw, io.TextIOWrapper(raw, "utf-8-sig", newline="") as f:
                    w = csv.writer(f); w.writerow([c.replace("_", " ") for c in show])
                    for r in ([x for x in s._drafts(owner, site)] if t == "qy_draft" else _on(first, cur)): w.writerow([_cell(c, v) for c, v in zip(show, r)])

    def _pages(s, z, owner, site):
        """The kept copy of the own website: each page as it came, in one folder, with a list of which file is which address."""
        rows = []
        for i, (a, day, body) in enumerate(s.db.execute("select address, day, body from qy_copy where owner=? and site=? order by address", (owner, site)), 1):
            name = f"website/{i:05d} {re.sub(r'[^0-9A-Za-z._-]+', '-', urllib.parse.urlsplit(a).path).strip('-.')[:80] or 'start'}.html"; z.writestr(name, zlib.decompress(body)); rows.append((name, a, day))
        if rows: f = io.StringIO(newline=""); w = csv.writer(f); w.writerow(("file", "address", "day")); w.writerows([[_cell("", v) for v in r] for r in rows]); z.writestr("website/pages.csv", "\ufeff" + f.getvalue())

    def _drafts(s, owner, site):
        c = [x for x in s.tables()["qy_draft"] if x not in HIDDEN]
        for r in s.db.execute(f"select {', '.join(c)} from qy_draft where owner=? order by id", (owner,)).fetchall():
            if _site_of(r[c.index("about")]) in (site, None): yield r

    # ---- removing a website
    def _cut(s, owner, d, at, now):
        """The owner ends a connection: an AI assistant's account, Google's figures of a website, the key a server sends its log with, or a login for its pages."""
        what = d["what"]
        if what == "ai": ok, about = s.q.asks._end(owner, d["assistant"]), d["assistant"]
        else:
            about = site = s.q.keep._own(owner, d["site"])
            if what == "google": ok = s.q._site(owner, site)["google_ref"] is not None; s.q._end_google(owner, site)
            elif what == "gate": ok = s.q.gate._end(owner, site)
            elif what == "log": ok = s.db.execute("delete from qy_log_key where owner=? and site=?", (owner, site)).rowcount
            else: raise Refused("not_complete")
        if not ok: raise Refused("already_done")
        return about

    def _site_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if type(d["on"]) is not bool: raise Refused("not_complete")
        if d["on"]: s.db.execute("insert or ignore into qy_gone values(?,?,?,?)", (owner, site, now, s.q.keep.who))
        elif not s.db.execute("delete from qy_gone where owner=? and site=?", (owner, site)).rowcount: raise Refused("already_done")
        return site

    def _site_rest(s, owner, d, at, now):
        """A website rests, or wakes up: the owner alone. Nothing of it is deleted, and it keeps its place in the plan."""
        site = s.q.keep._own(owner, d["site"])
        if type(d["on"]) is not bool: raise Refused("not_complete")
        s.db.execute("insert or ignore into qy_resting values(?,?,?)" if d["on"] else "delete from qy_resting where owner=? and site=?", (owner, site, now) if d["on"] else (owner, site)); return site

    def resting(s, owner): return {x for x, in s.db.execute("select site from qy_resting where owner=?", (owner,))}

    def waits(s, owner): return {a: _today(t + R["days"] * Q.DAY) for a, t in s.db.execute("select site, at from qy_gone where owner=?", (owner,))}

    def day(s, owner, now=None):
        """Removes what has waited long enough. Gives the websites that went."""
        t = Q._now(now); l = [a for a, in s.db.execute("select site from qy_gone where owner=? and at<=? order by site", (owner, t - R["days"] * Q.DAY))]
        for a in l: s.remove(owner, a, t)
        return l

    def remove(s, owner, site, now=None):
        t = s.tables(); one = (owner, site); ref = s.db.execute("select google_ref from qy_site where owner=? and site=?", one).fetchone()
        if ref and ref[0]: s.q.let_go(ref[0])
        s.q.gate._end(owner, site)
        s.db.execute("delete from qy_minute where site_key in (select site_key from qy_key where owner=? and site=?)", one)
        for x in ("qy_part", "qy_part_found", "qy_listed"): s.db.execute(f"delete from {x} where owner=? and run in (select id from qy_run where owner=? and site=?)", (owner, *one))
        for i, a in s.db.execute("select id, about from qy_draft where owner=?", (owner,)).fetchall():
            if _site_of(a) == site: s.db.execute("delete from qy_draft where id=?", (i,)); continue
            x = json.loads(a); l = x.get("websites") if isinstance(x, dict) else None                         # a client's report over several websites
            if isinstance(l, dict) and site in l:
                rest = {k: v for k, v in l.items() if k != site}
                s.db.execute("update qy_draft set about=? where id=?", (json.dumps({**x, "websites": rest}), i)) if rest else s.db.execute("delete from qy_draft where id=?", (i,))
        for x, c in t.items():
            if "site" in c: s.db.execute(f"delete from {x} where owner=? and site=?", one)
        s.db.execute("delete from qy_seen where owner=? and address not in (select address from qy_watch where owner=?)", (owner, owner))
        s.db.execute("insert into qy_log(owner, at, who, what, about) values(?,?,'','site_gone',?)", (owner, Q._now(now), site)); s.q.begin.unwanted(); s.db.commit()


def _on(first, cur):
    yield first
    yield from cur


def _site_of(about):
    try: x = json.loads(about)
    except ValueError: return None
    v = x.get("website") or x.get("site") or x.get("from") if isinstance(x, dict) else None
    return (Q.QueryCloud.host_of(v) if "://" in v else v) if isinstance(v, str) else None
