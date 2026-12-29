"""LynkDoc in the cloud (build section 11): an open door where AI tools search and read the documentation (api.lynkomni.com/docs, the open Model
Context Protocol, no key, nothing to change), the answers LynkAssist gives about the APIs (automation docs-assistant), and what readers did
not find, only as totals. Nothing of a question is kept when the pages answer it."""
import re, time
from core import agent_door as G, devdocs as X

DAY = 86400
def _tool(name, title, what, prop, about): return {"name": name, "title": title, "description": what, "inputSchema": {"type": "object", "properties": {prop: {"type": "string", "description": about, "maxLength": X.L["question"]}}, "required": [prop], "additionalProperties": False}, "annotations": {"readOnlyHint": True, "destructiveHint": False, "idempotentHint": True, "openWorldHint": False}}
REASONS = ("wrong", "missing", "hard", "code")
TOOLS = {t["name"]: (t, None, None) for t in (_tool("docs_find", "Find in the documentation", "Search LynkOmni's developer documentation. Gives the pages that fit, best first, each with its address.", "words", "What to look for."), _tool("docs_read", "Read one page", "Read one page of the documentation as text. The names come from docs_find.", "page", "The page's name, for example start or api/pos."))}


class Docs:
    per_second = 25
    def __init__(s, core):
        s.db = core.store.db; s._sec = {}
        s.db.executescript("create table if not exists dc_lost(words text, who text, at real, primary key(words, who)); create table if not exists dc_votes(page text, who text, yes integer, primary key(page, who)); create table if not exists dc_why(page text, who text, reason text, primary key(page,who));")
    def door(s, msg, headers=None, address="", now=None):
        """One message of an AI tool. Anyone may read; only the speed is limited."""
        t = int(time.time() if now is None else now); at, n = s._sec.get(address, (t, 0)); s._sec = {k: v for k, v in s._sec.items() if v[0] == t}; n = n + 1 if at == t else 1; s._sec[address] = (t, n)
        if n > s.per_second: return 429, {"jsonrpc": "2.0", "error": {"code": 429, "message": "Too many requests in one second"}}
        h = {k.lower(): v for k, v in (headers or {}).items()}; return G.rpc(msg, lambda: TOOLS, s._call, h.get("mcp-protocol-version") in G.OLD)
    def _call(s, name, args):
        if name == "docs_find": return {"ok": True, "data": {"pages": X.find(args["words"])}}
        p = X.pages().get(args["page"]); return {"ok": True, "data": {"title": p["title"], "address": p["address"], "text": p["text"]}} if p else {"ok": False, "code": "not_found", "message": "There is no such page.", "fix": "Use docs_find to see the names."}
    def ask(s, question, who="", now=None):
        """The answer, or None: then a person helps. Only a question without an answer leaves its cleaned words behind."""
        a = X.answer(question or "")
        if not a: s.lost(question or "", who, now)
        return a or None
    def lost(s, question, who, now=None):
        w = [x for x in X.words(question) if x.isalpha() and 2 <= len(x) <= 25 and x not in X.SMALL]
        if re.search(r"@|\d{4}|lk_", question) or not w or len(w) > 12: return False
        s.db.execute("insert or ignore into dc_lost values(?,?,?)", (" ".join(sorted(set(w))), who, time.time() if now is None else now)); s.db.commit(); return True
    def vote(s, page, who, yes):
        if page not in X.pages(): raise KeyError("no such page")
        s.db.execute("insert or replace into dc_votes values(?,?,?)", (page, who, int(bool(yes)))); s.db.commit()
    def because(s, page, who, reason):
        """Why a page did not help, from the short list; one reason a reader for each page."""
        if page not in X.pages(): raise KeyError("no such page")
        if reason not in REASONS: raise ValueError("choose a reason from the list")
        s.db.execute("insert or replace into dc_why values(?,?,?)", (page, who, reason)); s.db.commit()
    def why(s, person_is_staff):
        if not person_is_staff: raise PermissionError("for LynkOmni's own writers")
        return [dict(zip(("page", "reason", "people"), r)) for r in s.db.execute("select page,reason,count(*) n from dc_why group by page,reason having n>=? order by n desc, page", (X.L["staff_from"],)).fetchall()]
    def report(s, person_is_staff, now=None):
        """For the people who write the pages: only totals from five people up, of the last 90 days."""
        if not person_is_staff: raise PermissionError("for LynkOmni's own writers")
        t = time.time() if now is None else now; s.db.execute("delete from dc_lost where at<?", (t - 90 * DAY,)); s.db.commit(); m = X.L["staff_from"]
        return {"lost": [dict(zip(("words", "people"), r)) for r in s.db.execute("select words,count(*) n from dc_lost group by words having n>=? order by n desc, words", (m,)).fetchall()],
                "pages": [dict(zip(("page", "yes", "no"), r)) for r in s.db.execute("select page,sum(yes),sum(1-yes) from dc_votes group by page having count(*)>=? order by sum(1-yes)*1.0/count(*) desc, page", (m,)).fetchall()]}


def register(flow, p):
    def docs_assistant(f, person, pl, now):
        a = p.docs.ask(pl.get("question"), person, now)
        return {"answer": a, "why": "the documentation says this, word for word"} if a else {"answer": None, "hand_over": "support", "why": "the documentation does not answer this"}
    flow.handle("docs-assistant", docs_assistant)
