"""Two things LynkQuery does for a business in the cloud (rules: catalog/query.v1.json writing, reports): a first draft of a text by
LynkAssist, and the business's own composed reports, prepared every month for a person to send.

A draft is made only from a page plan and the business's own facts. Every sentence with a number, a web address or a contact that none of
those facts holds is taken out and shown apart, so nothing is claimed that the business did not say. A draft is never published here."""
import json
import re
import time

from services import query as Q
from services.query_desk import plain
from services.query_keep import Refused, _today

W, B = Q.REG["writing"], Q.REG["reports"]
ENDS = re.compile(r"(?<=[!?\u0964\u061f\u06d4\u3002\uff01\uff1f\u1362])\s*|(?<=\.)(?=\s)|\n")      # a point inside 3.500 ends no sentence
NUMBER = re.compile(r"\d+(?:[.,:]\d+)*")


def honest(text, facts, word):
    """(what may stay, what is taken out): a number, an address or a contact stays only when one of the business's own facts holds it."""
    own = " ".join(plain(f["value"]) + " " + plain(f["name"]) for f in facts) + " " + plain(word)
    have, keep, out = set(NUMBER.findall(own)), [], []
    for line in text.split("\n"):
        good = []
        for s in (x.strip() for x in ENDS.split(line)):
            if not s: continue
            bad = any(n not in have for n in NUMBER.findall(plain(s))) or any(x.lower().rstrip(".,;") not in own for x in re.findall(r"\S+@\S+|https?://\S+|www\.\S+", s))
            (out if bad else good).append(s)
        keep.append(" ".join(good))
    return re.sub(r"\n{3,}", "\n\n", "\n".join(keep)).strip(), out


LATE = 3          # a report whose day was missed, because the service stood still, is made up for on the two days after

class QueryWrite:
    TABLES = ("qy_text", "qy_sheet")

    def __init__(s, cloud, writer=None):
        s.q, s.db, s.writer = cloud, cloud.db, writer
        s.db.executescript("""
        create table if not exists qy_text(id integer primary key, owner text, site text, word text, at integer, text text, out text);
        create table if not exists qy_sheet(owner text, site text, name text, note text, parts text, monthly integer, day integer, primary key(owner, site, name));""")
        cloud.write = s

    # ---- a first draft
    def draft(s, owner, role, site, plan, now=None):
        """plan: what the screen's page plan holds. The facts are read here again from the business's own list; what the device sent of them is not trusted."""
        if role not in Q.REG["roles"]["draft"]: raise PermissionError("not_allowed")
        s.q._site(owner, site); t = Q._now(now)
        word, parts = " ".join(str(plan["word"]).split()), [" ".join(str(p).split())[:200] for p in plan["parts"]][:W["parts_most"]]
        if not word or not parts: raise ValueError("no_plan")
        if not s.writer: raise LookupError("no_door")
        s.q.room_for_report(owner, t)
        facts = [{"name": f["name"], "value": f["value"]} for f in s.q.desk.facts(owner, site) if f["source"]]
        low, high = (max(1, min(W["words_most"], int(plan[k]))) for k in ("words_low", "words_high"))
        r = s.writer.write({"word": word, "lang": str(plan["lang"])[:20], "parts": parts, "facts": facts, "words_low": low, "words_high": max(low, high)})
        if not r["ok"]: raise RuntimeError(r["why"])
        text, out = honest(r["text"][:W["letters_most"]], facts, word)
        i = s.db.execute("insert into qy_text(owner, site, word, at, text, out) values(?,?,?,?,?,?)", (owner, site, word, t, text, json.dumps(out))).lastrowid; (s.q._report(owner, t) if text else None); s.db.commit()          # a draft of which nothing may stay costs no report
        return {"id": i, "word": word, "text": text, "out": out, "by": "LynkAssist"}

    # ---- the business's own reports (through query_keep.apply)
    def _sheet(s, owner, d, at, now):
        site, name, note = s.q.keep._own(owner, d["site"]), " ".join(d["name"].split()), d["note"].strip()
        if not 0 < len(name) <= B["name_letters"] or len(note) > B["note_letters"] or type(d["monthly"]) is not bool or type(d.get("weekly", False)) is not bool or (d["monthly"] and d.get("weekly")) or not d["parts"] or len(set(d["parts"])) != len(d["parts"]) or set(d["parts"]) - set(B["parts"]): raise Refused("not_complete")
        if s.db.execute("select count(*) from qy_sheet where owner=? and site=? and name<>?", (owner, site, name)).fetchone()[0] >= B["most"]: raise Refused("plan_limit")
        low, high = (0, 6) if d.get("weekly") else (1, 28); day = d.get("day", low); day = low if day is None else day                 # Monday is 0; no month is without a 28th
        if type(day) is not int or not low <= day <= high: raise Refused("not_complete")
        s.db.execute("insert or replace into qy_sheet values(?,?,?,?,?,?,?)", (owner, site, name, note, json.dumps(d["parts"]), 2 if d.get("weekly") else int(d["monthly"]), day))          # 1: every month, 2: every week
        return site

    def _sheet_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_sheet where owner=? and site=? and name=?", (owner, site, d["name"])).rowcount: raise Refused("not_found")
        return site

    def sheets(s, owner, site=None): return [{"site": a, "name": b, "note": c, "parts": json.loads(p), "monthly": m == 1, "weekly": m == 2, "day": n if m else None} for a, b, c, p, m, n in s.db.execute("select site, name, note, parts, monthly, day from qy_sheet where owner=? and (? is null or site=?) order by site, name", (owner, site, site))]

    def month(s, owner, now=None):
        """On its day (the 1st when nobody chose one), each monthly report of the month that ended, once, as a draft for a person to open, read and send."""
        return s._due(owner, "monthly", _today(Q._now(now) - int(_today(Q._now(now))[8:]) * Q.DAY)[:7], now, lambda d: 0 <= int(_today(Q._now(now))[8:]) - d < LATE)

    def week(s, owner, now=None):
        """The same for the week that ended last Sunday, named by its last day; on Monday when nobody chose a day."""
        t = Q._now(now); return s._due(owner, "weekly", _today(t - (time.gmtime(t).tm_wday + 1) * Q.DAY), now, lambda d: 0 <= time.gmtime(t).tm_wday - d < LATE)

    def _due(s, owner, how, span, now, today):
        have = {(a["website"], a["name"], a["month"]) for a, in ((json.loads(x),) for x, in s.db.execute("select about from qy_draft where owner=? and kind='own_report'", (owner,)))}; out = []
        for x in s.sheets(owner):
            if x[how] and today(x["day"]) and (x["site"], x["name"], span) not in have: out.append(s.q.draft(owner, "own_report", {"website": x["site"], "name": x["name"], "month": span, "parts": x["parts"], "figs": {x["site"]: s.q.keep.month_figures(owner, x["site"], span)}}, now))
        return out

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))
