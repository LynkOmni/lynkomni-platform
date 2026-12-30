"""LynkQuery's link that always shows the newest report (owner's rule of 29 December 2026: every option of the leaders; rules: catalog/query.v1.json "shows").

A person who may approve chooses the parts of a report and makes a link for a client. Whoever holds the link sees that report with today's
figures, without signing in, until it ends by itself or the business ends it. The code stands after the # of the address and is kept only as
a digest. Only the finished lines of the chosen parts leave the cloud, drawn by the very program of the screens (ts/src/queryreport.ts) with
a viewer's rights; nothing about who looked is kept or written down. The business's own logo and colour come from its Brand look page."""
import base64
import json
import os
import re
import secrets
import time
import unicodedata

from core.secrethash import code_hash, code_matches, lookup_digest
from services import query as Q
from services.query_keep import Refused, _today

R, P = Q.REG["shows"], Q.REG["reports"]
PROGRAM = os.path.join(Q.ROOT, "services", "workers", "query_report.mjs")
PLACE = "customer_portal"                                        # where a business's own look applies (catalog/branding.v1.json)
TYPES = ((b"\x89PNG", "png"), (b"\xff\xd8", "jpeg"), (b"RIFF", "webp"))
_WORDS = {}


def words_of(lang):
    """The screens' own words in one language, English under what is missing."""
    if lang not in _WORDS:
        at = os.path.join(Q.ROOT, "web", "query")
        with open(os.path.join(at, "strings.en.json"), encoding="utf-8") as f: out = {k: v for k, v in json.load(f).items() if k.startswith(("qy_", "qc_"))}
        if lang != "en":
            with open(os.path.join(at, "i18n", f"{lang}.json"), encoding="utf-8") as f: x = json.load(f); out.update(x["texts"])
        _WORDS[lang] = out
    return _WORDS[lang]


def tongues(): return {"en"} | {f[:-5] for f in os.listdir(os.path.join(Q.ROOT, "web", "query", "i18n")) if f.endswith(".json")}


class QueryShow:
    TABLES = ("qy_show",)

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.db.execute("create table if not exists qy_show(id integer primary key, digest text unique, owner text, site text, name text, note text, parts text, lang text, by_who text, ends integer, made integer, page text, word text, tries integer not null default 0, tried integer not null default 0)")

    def make(s, owner, role, by, site, d, now=None):
        """The code of a new link, once."""
        if role not in Q.REG["roles"]["approve"]: raise PermissionError("not_allowed")
        t, parts, name, note = Q._now(now), d["parts"], d["name"], d["note"]
        if not isinstance(parts, list) or not parts or len(set(parts)) != len(parts) or not set(parts) <= set(P["parts"]) or not isinstance(name, str) or len(name) > R["name_max"] or not isinstance(note, str) or len(note) > R["note_max"] or d["lang"] not in tongues(): raise ValueError("not_complete")
        word = unicodedata.normalize("NFC", d["word"]) if isinstance(d.get("word"), str) and d["word"] else None
        if word is not None and not R["word_least"] <= len(word) <= R["word_max"]: raise ValueError("not_complete")
        s.db.execute("delete from qy_show where ends<=?", (t,))
        if s.db.execute("select count(*) from qy_show where owner=?", (owner,)).fetchone()[0] >= R["most"]: raise ValueError("too_many")
        code = secrets.token_urlsafe(32)
        s.db.execute("insert into qy_show(digest, owner, site, name, note, parts, lang, by_who, ends, made, page, word) values(?,?,?,?,?,?,?,?,?,0,null,?)", (lookup_digest(code), owner, site, name.strip(), note.strip(), json.dumps(parts), d["lang"], by, t + R["days"] * Q.DAY, word and code_hash(word)))
        s.db.execute("insert into qy_log(owner, at, who, what, about) values(?,?,?,'show',?)", (owner, t, by, site)); s.db.commit()
        return code

    # ---- a change from a device (through query_keep.apply)
    def _show_out(s, owner, d, at, now):
        if not s.db.execute("delete from qy_show where owner=? and id=?", (owner, d["id"])).rowcount: raise Refused("not_found")
        return str(d["id"])

    # ---- reading
    def list(s, owner, site, now=None):
        return [{"id": i, "name": n, "by": b, "lang": l, "ends": time.strftime("%Y-%m-%d", time.gmtime(e)), **({"locked": True} if w else {})} for i, n, b, l, e, w in s.db.execute("select id, name, by_who, lang, ends, word is not null from qy_show where owner=? and site=? and ends>? order by id", (owner, site, Q._now(now)))]

    def look(s, owner):
        """The logo and colour of the business where it has them; never a stand-in."""
        pictures = getattr(s.q.p, "images", None)
        own = s.q.own_host(owner) if s.q.own_host else None; more = {"host": own} if own else {}          # the business's own web address, once it answers there
        if pictures is None: return {"logo": None, "colour": None, **more}
        x, logo = pictures.look(owner, PLACE), None
        if x["logo"]:
            for size in R["logo_sizes"]:
                b = pictures.store.get(f"{x['logo']}/{size}"); kind = next((k for m, k in TYPES if b and b.startswith(m)), None)
                if kind and len(b) <= R["logo_bytes"]: logo = f"data:image/{kind};base64,{base64.b64encode(b).decode()}"; break
        return {"logo": logo, "colour": (x["palette"] or {}).get("colour"), **more}

    def _word(s, i, word, t):
        """Why a link with a password does not open yet: asked for, wrong, or a pause after some wrong tries; None when it opens."""
        kept, tries, tried = s.db.execute("select word, tries, tried from qy_show where id=?", (i,)).fetchone()
        if kept is None: return None
        if not isinstance(word, str) or not word: return "asked"
        if tries >= R["word_tries"] and t - tried < R["word_wait"]: return "wait"
        ok = len(word) <= R["word_max"] and code_matches(unicodedata.normalize("NFC", word), kept)
        s.db.execute("update qy_show set tries=?, tried=? where id=?", (0 if ok else 1 if tries >= R["word_tries"] else tries + 1, t, i)); s.db.commit()
        return None if ok else "wrong"

    def page(s, code, now=None, word=None):
        """What the link shows now; None once it ended, was ended, or when the business left LynkQuery. The same figures serve everybody for some hours."""
        from services.query_check import node
        from services.query_screen import screen
        t = Q._now(now)
        r = s.db.execute("select id, owner, site, name, note, parts, lang, ends, made, page from qy_show where digest=? and ends>?", (lookup_digest(code), t)).fetchone() if isinstance(code, str) and re.fullmatch(r"[\w-]{20,80}", code) else None
        if not r or not s.db.execute("select 1 from qy_site where owner=? and site=?", (r[1], r[2])).fetchone(): return None
        i, owner, site, name, note, parts, lang, ends, made, page = r
        if shut := s._word(i, word, t): return {"locked": shut, "lang": lang}
        rest = s.q.rest.at(owner, t)
        if rest and rest["position"] == "off": return {"rest": rest}
        if page is None or t - made >= R["fresh_hours"] * 3600:
            x = screen(s.q, owner, name, "viewer", site, now=t); x["kept"]["role"] = "viewer"
            new = node({"screen": x, "sheet": {"name": name, "note": note, "parts": json.loads(parts)}, "lang": lang, "words": words_of(lang), "now": t}, seconds=60, program=PROGRAM)
            if new: page = json.dumps({**new, "day": _today(t)}, ensure_ascii=False); s.db.execute("update qy_show set made=?, page=? where id=?", (t, page, i)); s.db.commit()
        if page is None: return {"later": True}
        return {**json.loads(page), "until": time.strftime("%Y-%m-%d", time.gmtime(ends)), "look": s.look(owner)}

    def tidy(s, now=None): s.db.execute("delete from qy_show where ends<=?", (Q._now(now),)); s.db.commit()
