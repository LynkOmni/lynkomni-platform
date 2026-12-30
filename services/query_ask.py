"""LynkQuery asks AI assistants by itself (owner, 25 December 2026; improvements 47 to 51): the business's own questions go to each
assistant the owner connected, through the business's own account, once every few days and never above the number the owner set for a month.

Every answer is read by plain rules: is the business named, which rivals are named, which websites are cited, and does it state one of the
business's facts. What the rules cannot read for certain is handed to a person, never guessed. The answer's text is kept only for that
person and goes after 90 days."""
import datetime as dt
import json
import re
import urllib.parse

from services import query as Q
from services.query_check import in_group
from services.query_desk import _line, plain, unsaid
from services.query_keep import Refused, _today

R = Q.REG["answers"]
TOKEN = re.compile(r"\d{1,2}[:h.]\d{2}(?:\s*(?:[–-]|to)\s*\d{1,2}[:h.]\d{2})?|\d+(?:[ ,.'\u202f\u066c]\d{3})*(?:[.,]\d+)?")


JOINED = "\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3005-\u30ff\u3400-\u9fff\uf900-\ufaff"      # writing without spaces between words: Thai, Lao, Burmese, Khmer, Japanese, Chinese


def names_in(text, names):
    """Which names stand in the text as whole words, whatever the capitals. Where a language writes its words together, a neighbour letter does not count."""
    t = f" {plain(text)} "
    return [n for n in names if (x := plain(n)) and re.search(rf"(?:(?<!\w)|(?<=[{JOINED}])|(?=[{JOINED}])){re.escape(x)}(?:(?!\w)|(?=[{JOINED}])|(?<=[{JOINED}]))", t)]


def said_as(text, spelled):
    """The names a text holds, whichever of their spellings it uses, each once. spelled: {name: [name, other spellings]}."""
    hit = set(names_in(text, [x for l in spelled.values() for x in l]))
    return [n for n, l in spelled.items() if hit.intersection(l)]


def tone(text, mine, good, bad):
    """How an answer speaks of the business, by the business's own words, in the sentences that name it: good, bad, both or none."""
    l = [x for x in re.split(r"[.!?\n\u0964\u061f\u06d4\u3002\uff01\uff1f\u1362]+", text) if names_in(x, mine)]
    g, b = any(names_in(x, good) for x in l), any(names_in(x, bad) for x in l)
    return "both" if g and b else "good" if g else "bad" if b else "none"


def states(text, value):
    """What an answer says about a fact: ("right", value), ("other", what it said) or ("unsure", None)."""
    if re.search(rf"(?<![\w.,]){re.escape(plain(value))}(?![\w]|[.,]\d)", plain(text)): return "right", value
    if not TOKEN.fullmatch(value.strip()): return "unsure", None
    clock = bool(re.search(r"\d[:h]\d{2}", value))
    seen = list(dict.fromkeys(m.group().strip() for m in TOKEN.finditer(text) if bool(re.search(r"\d[:h]\d{2}", m.group())) == clock))
    return ("other", seen[0]) if len(seen) == 1 else ("unsure", None)   # none or several numbers: a person looks


def sentences(text): return [x.strip() for x in re.split(r"(?<=[.!?\u061f\u06d4])(?=\s)|(?<=[\n\u0964\u3002\uff01\uff1f\u1362])", text) if x.strip()]


def tells(text, mine, others, good, bad):
    # "words": which own good or bad words stand in a sentence with which name; "" is the business
    """What an answer says with the own words: sentences that name the business, and how it speaks of each other name, by the very same words."""
    out, words = [], {}
    for x in sentences(text):
        l = names_in(x, [*good, *bad])
        for n in ([""] if names_in(x, mine) else []) + said_as(x, others) if l else []: words.setdefault(n, []).extend(w for w in l if w not in words.get(n, []))
        if names_in(x, mine):
            g, b = bool(names_in(x, good)), bool(names_in(x, bad))
            if g or b: out.append(["both" if g and b else "good" if g else "bad", x[:R["quote_letters"]]])
    return {"said": out[:3], "words": words, "of": {n: tone(text, others[n], good, bad) for n in said_as(text, others)}}


def turn(text, names):
    """The names of the list in the order the text first says them; an own name counts as "" and once."""
    t, seen = plain(text), {}
    for n, mine, y in ((n, mine, y) for n, mine, l in names for y in l):
        x = plain(y); m = x and names_in(text, [y]) and re.search(re.escape(x), t)
        if m: k = "" if mine else n; seen[k] = min(seen.get(k, len(t)), m.start())
    return sorted(seen, key=lambda k: (seen[k], k))


def groups(text):
    """The groups a question belongs to: up to five names with a comma between them, in the comma of any script; each once."""
    return list(dict.fromkeys(n for x in re.split(r"[,\u060c\u3001\uff0c]", str(text or "")) if (n := " ".join(x.split())[:40].strip())))[:5]


class QueryAsk:
    TABLES = ("qy_ai", "qy_question", "qy_askwho", "qy_name", "qy_answer")

    def __init__(s, cloud, source=None):
        s.q, s.db, s.source = cloud, cloud.db, source
        s.db.executescript("""
        create table if not exists qy_ai(owner text, assistant text, name text, secret_ref text, by_who text, since integer, most integer, state text, primary key(owner, assistant));
        create table if not exists qy_question(owner text, site text, question text, fact text, at integer, primary key(owner, site, question));
        create table if not exists qy_askwho(owner text, site text, question text, assistants text, country text not null default '', grp text not null default '', every integer not null default 7, primary key(owner, site, question)) without rowid;
        create table if not exists qy_name(owner text, site text, name text, mine integer, also text not null default '[]', near text not null default '', grp text not null default '', primary key(owner, site, name));
        create table if not exists qy_answer(id integer primary key, owner text, site text, assistant text, question text, day text, named integer, rivals text, cited text, fact text, said text, how text, text text, tone text, own text not null default '[]', lead integer, pages text not null default '[]', turn text not null default '[]', tells text not null default '{}', searches text not null default '[]', land text not null default '', opened text not null default '[]', stale integer not null default 0, unique(owner, site, assistant, question, day));""")
        cloud.asks = s

    # ---- the account: online, by the owner alone
    def connect(s, owner, role, who, assistant, secret_ref, most, consent, now=None):
        if role != "owner": raise PermissionError("only the owner connects")
        if not consent: raise PermissionError("no_consent")
        if not s.source: raise LookupError("no_door")
        name = {a["id"]: a["name"] for a in s.source.assistants()}.get(assistant)
        if not name: raise LookupError("not_found")
        if not str(secret_ref).startswith("secret://"): raise ValueError("a key is only a reference to the secret store")
        if type(most) is not int or not 1 <= most <= R["asks_max"]: raise ValueError("fields")
        s.db.execute("insert or replace into qy_ai values(?,?,?,?,?,?,?,'on')", (owner, assistant, name, secret_ref, who, Q._now(now), most)); s.db.commit()

    def end(s, owner, role, assistant):
        if role != "owner": raise PermissionError("only the owner ends it")
        s._end(owner, assistant); s.db.commit()

    def _end(s, owner, assistant):
        r = s.db.execute("select secret_ref from qy_ai where owner=? and assistant=?", (owner, assistant)).fetchone()
        if r: s.db.execute("delete from qy_ai where owner=? and assistant=?", (owner, assistant)); s.q.let_go(r[0])
        return r is not None

    def accounts(s, owner, now=None, site=None):
        """site: also how many questions of the other websites go to each, so the month's need is known on this one."""
        far_ok = {x["id"] for x in s.source.assistants() if x.get("lands")} if s.source else set(); month = _today(Q._now(now))[:7]; far = [(json.loads(w) if w else None, R["every"][-1] // (e or R["every_days"])) for w, e in s.db.execute("select w.assistants, w.every from qy_question q left join qy_askwho w on w.owner=q.owner and w.site=q.site and w.question=q.question where q.owner=? and q.site<>?", (owner, site))] if site else []
        return [{**({"elsewhere": sum(k for w, k in far if w is None or a in w)} if site else {}), "assistant": a, "name": n, "lands": a in far_ok, "most": m, "state": st, "used": s.db.execute("select count(*) from qy_answer where owner=? and assistant=? and substr(day,1,7)=?", (owner, a, month)).fetchone()[0]} for a, n, m, st in s.db.execute("select assistant, name, most, state from qy_ai where owner=? order by name", (owner,)).fetchall()]

    # ---- changes from a device (through query_keep.apply)
    def _looked(s, owner, d, at, now):
        """A person read an answer the rules could not: what it says about the fact, or None when it says nothing about it. It is not shown again."""
        site = s.q.keep._own(owner, d["site"]); s._read(owner, d["id"], d["said"], site)
        return site

    def _question(s, owner, d, at, now):
        site, q, fact = s.q.keep._own(owner, d["site"]), _line(d["question"]), d["fact"]
        if fact is not None and not s.db.execute("select 1 from qy_fact where owner=? and site=? and name=?", (owner, site, fact)).fetchone(): raise Refused("not_found")
        if s.db.execute("select count(*) from qy_question where owner=? and question<>?", (owner, q)).fetchone()[0] >= R["questions_max"]: raise Refused("plan_limit")
        s.db.execute("insert or replace into qy_question values(?,?,?,?,?)", (owner, site, q, fact, at))
        return site

    def _question_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_question where owner=? and site=? and question=?", (owner, site, d["question"])).rowcount: raise Refused("not_found")
        s.db.execute("delete from qy_askwho where owner=? and site=? and question=?", (owner, site, d["question"]))
        return site

    def _askwho(s, owner, d, at, now):
        """Which assistants get this question: ids of connected ones, or None for every one that is connected, also later ones."""
        site, l, land = s.q.keep._own(owner, d["site"]), d["assistants"], d.get("country") or ""; of = groups(d.get("group")); group = ", ".join(of); every = d.get("every") or R["every_days"]
        if type(every) is not int or every not in (*R["every"], R["paused"]): raise Refused("not_complete")
        if not s.db.execute("select 1 from qy_question where owner=? and site=? and question=?", (owner, site, d["question"])).fetchone(): raise Refused("not_found")
        s.db.execute("delete from qy_askwho where owner=? and site=? and question=?", (owner, site, d["question"]))
        if land and (land not in Q.LANDS or not any(a["lands"] and (l is None or a["assistant"] in l) for a in s.accounts(owner, now))): raise Refused("not_complete")
        old = {x for g, in s.db.execute("select distinct grp from qy_askwho where owner=? and site=? and grp<>''", (owner, site)) for x in groups(g)}
        if not set(of) <= old and len(old | set(of)) > R["groups_max"]: raise Refused("plan_limit")
        if l is not None or land or group or every != R["every_days"]:
            if l is not None and (not isinstance(l, list) or not l or len(set(map(str, l))) != len(l) or not set(l) <= {a["assistant"] for a in s.accounts(owner, now)}): raise Refused("not_complete")
            s.db.execute("insert into qy_askwho values(?,?,?,?,?,?,?)", (owner, site, d["question"], None if l is None else json.dumps(sorted(l)), land, group, every))
        return site

    def _name(s, owner, d, at, now):
        site, n = s.q.keep._own(owner, d["site"]), _line(d["name"])
        if type(d["mine"]) is not bool: raise Refused("fields")
        if s.db.execute("select count(*) from qy_name where owner=? and site=? and name<>?", (owner, site, n)).fetchone()[0] >= R["names_max"]: raise Refused("plan_limit")
        also, near = d.get("also") or [], d.get("near") or ""; group = " ".join(str(d.get("group") or "").split())[:40]
        if not isinstance(also, list) or len(also) > R["also_max"] or any(not isinstance(x, str) or not _line(x) for x in also) or not isinstance(near, str) or near and not _line(near): raise Refused("fields")
        s.db.execute("insert or replace into qy_name values(?,?,?,?,?,?,?)", (owner, site, n, int(d["mine"]), json.dumps([x for x in dict.fromkeys(_line(x) for x in also) if x != n], ensure_ascii=False), _line(near) if near else "", "" if d["mine"] else group))
        s._again(owner, site); return site

    def _name_out(s, owner, d, at, now):
        site = s.q.keep._own(owner, d["site"])
        if not s.db.execute("delete from qy_name where owner=? and site=? and name=?", (owner, site, d["name"])).rowcount: raise Refused("not_found")
        s._again(owner, site); return site

    def _again(s, owner, site):
        """The names changed: the answers whose text is still kept are counted anew, the newest at once and the rest with the next round of asking."""
        s.db.execute("update qy_answer set stale=1 where owner=? and site=? and text<>'' and length(text)<?", (owner, site, R["text_max"])); s._recount(owner, R["recount"], site)

    def _recount(s, owner, most, site=None):
        for i, w, text, cited in s.db.execute("select id, site, text, cited from qy_answer where owner=? and stale=1 and (? is null or site=?) order by day desc, id desc limit ?", (owner, site, site, most)).fetchall():
            s.db.execute("update qy_answer set named=?, rivals=?, tone=?, turn=?, tells=?, stale=0 where id=?", (*s._count(owner, w, text, json.loads(cited)), i))

    def spelled(s, owner, site, text=None):
        """The names of the list with their other spellings: [(name, mine, [spellings])]. With a text, a name that also means something else is left out unless its own word stands there too."""
        return [(n, m, [n, *json.loads(a)]) for n, m, a, near in s.db.execute("select name, mine, also, near from qy_name where owner=? and site=? order by mine desc, name", (owner, site)) if text is None or not near or names_in(text, [near])]

    def mine(s, owner, site): return [y for _, m, l in s.spelled(owner, site) if m for y in l]

    def _count(s, owner, site, text, cited):
        """What one answer says of the names: named, the others, the tone, their order and the sentences."""
        names, tw = s.spelled(owner, site, text), s.q.see.tones(owner, site); mine, others = [y for _, m, l in names if m for y in l], {n: l for n, m, l in names if not m}
        named = bool(names_in(text, mine)) or site in cited or bool(re.search(rf"(?<![\w.-]){re.escape(site)}(?![\w-])", text.lower())); good, bad = ([w["word"] for w in tw if w["good"] is g] for g in (True, False))
        return int(named), json.dumps(sorted(said_as(text, others))), tone(text, [*mine, site], good, bad) if named and tw else None, json.dumps(turn(text, names)), json.dumps(tells(text, [*mine, site], others, good, bad) if tw else {})

    # ---- asking
    def step(s, owner, now=None, most=20):
        """The questions whose turn has come, oldest answer first. A refused key stops that account and says so; a busy one is asked again later."""
        if not s.source: return 0
        t = Q._now(now); today, n = _today(t), 0; s._recount(owner, 10 * R["recount"])
        for a in s.accounts(owner, t):
            if a["state"] != "on": continue
            ref, left = s.db.execute("select secret_ref from qy_ai where owner=? and assistant=?", (owner, a["assistant"])).fetchone()[0], a["most"] - a["used"]
            who = {(x, q): json.loads(l) for x, q, l in s.db.execute("select site, question, assistants from qy_askwho where owner=? and assistants is not null", (owner,))}; land = {(x, q): c for x, q, c in s.db.execute("select site, question, country from qy_askwho where owner=? and country<>''", (owner,))}; pause = {(x, q): _today(t - e * Q.DAY) for x, q, e in s.db.execute("select site, question, every from qy_askwho where owner=? and every<>?", (owner, R["every_days"]))}
            due = s.db.execute("select q.site, q.question, q.fact, max(x.day) from qy_question q left join qy_answer x on x.owner=q.owner and x.site=q.site and x.question=q.question and x.assistant=? where q.owner=? group by q.site, q.question having max(x.day) is null or max(x.day)<=? order by max(x.day), q.at", (a["assistant"], owner, _today(t - R["every"][0] * Q.DAY))).fetchall(); usual = _today(t - R["every_days"] * Q.DAY); rests = {tuple(z) for z in s.db.execute("select site, question from qy_askwho where owner=? and every=?", (owner, R["paused"]))}          # not asked for now; its answers stay
            due = [r for r in due if a["assistant"] in who.get((r[0], r[1]), [a["assistant"]]) and (a["lands"] or (r[0], r[1]) not in land) and (r[3] is None or r[3] <= pause.get((r[0], r[1]), usual)) and (r[0], r[1]) not in rests]          # an assistant that cannot answer as from that country is not asked, because its answer would be another one
            for site, question, fact, _ in due[:max(0, min(left, most - n))]:
                c = land.get((site, question), ""); r = s.source.ask(a["assistant"], ref, question, **({"country": c} if c else {}))
                if not r["ok"]:
                    if r["why"] in ("key", "limit"): s.db.execute("update qy_ai set state=? where owner=? and assistant=?", (r["why"], owner, a["assistant"]))
                    break
                s._keep(owner, site, a, question, fact, r, today, c); n += 1
        s.db.execute("update qy_answer set text='', tells='{}' where owner=? and day<?", (owner, _today(t - R["text_days"] * Q.DAY))); s.db.commit()
        return n

    def _keep(s, owner, site, a, question, fact, r, today, land=""):
        cited = sorted({h for h in map(s.q.host_of, r.get("cited", [])) if h})[:20]
        named, rivals, spoken, order_, words = s._count(owner, site, r["text"], cited)
        own = sorted({urllib.parse.urlsplit(x).path or "/" for x in r.get("cited", []) if s.q.host_of(x) == site})[:20]          # the address without what follows "?", which may say who asked
        whole = list(dict.fromkeys(f"{h}{urllib.parse.urlsplit(x).path or '/'}"[:300] for x in r.get("cited", []) if (h := s.q.host_of(x))))[:20]          # single pages, again without what follows "?"
        passed = list(dict.fromkeys(z for y in map(str, r.get("read") or []) if (h := s.q.host_of(y)) and (z := f"{h}{urllib.parse.urlsplit(y).path or '/'}"[:300]) not in whole))[:20]          # opened, and not named as a source
        order = list(dict.fromkeys(h for h in map(s.q.host_of, r.get("cited", [])) if h)); lead = order.index(site) + 1 if site in order else None          # the own website's place among the sources, as the assistant lists them
        how, said = None, None
        if fact is not None:
            v = s.db.execute("select value from qy_fact where owner=? and site=? and name=?", (owner, site, fact)).fetchone()
            if v: how, said = states(r["text"], v[0])
        s.db.execute("insert or ignore into qy_answer(owner, site, assistant, question, day, named, rivals, cited, fact, said, how, text, tone, own, lead, pages, turn, tells, searches, land, opened) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (owner, site, a["assistant"], question, today, named, rivals, json.dumps(cited), fact, said, how, r["text"][:R["text_max"]], spoken, json.dumps(own), lead, json.dumps(whole), order_, words, json.dumps(list(dict.fromkeys(x for x in (" ".join(str(y).split())[:200] for y in r.get("searches") or []) if x))[:R["searches_most"]]), land, json.dumps(passed)))
        if how in ("right", "other"): s._note(owner, site, a["name"], question, fact, said, named, today)

    def _note(s, owner, site, name, question, fact, said, named, today):
        """The answers desk learns only what changes something: a new wrong value, or an answer after a correction."""
        was = next((x for x in reversed(s.q.desk.noted(owner, site)) if x["assistant"].lower() == name.lower() and x["fact"] == fact), None)
        if was and was["kind"] == "answer" and plain(was["said"]) == plain(said): return
        if not was and plain(said) == plain(s.db.execute("select value from qy_fact where owner=? and site=? and name=?", (owner, site, fact)).fetchone()[0]): return
        s.db.execute("insert into qy_noted(owner, site, kind, assistant, question, day, named, fact, said) values(?,?,'answer',?,?,?,?,?,?)", (owner, site, name, question, today, int(named), fact, said))

    def check(s, owner, who, role, answer_id, said, now=None):
        """A person read an answer the rules could not: what it says about the fact, or None when it says nothing about it."""
        if role not in Q.REG["roles"]["research"] or who == "LynkAssist": raise PermissionError("not_allowed")
        s._read(owner, answer_id, said); s.db.commit()

    def _read(s, owner, answer_id, said, site=None):
        r = s.db.execute("select site, assistant, question, day, fact, named from qy_answer where id=? and owner=? and (? is null or site=?) and how='unsure'", (answer_id, owner, site, site)).fetchone()
        if not r: raise Refused("already_done")
        if said is not None and not _line(said): raise Refused("fields")
        s.db.execute("update qy_answer set how='by_hand', said=? where id=?", (said, answer_id))
        if said is not None: s._note(owner, r[0], s._title(owner, r[1]), r[2], r[4], _line(said), bool(r[5]), r[3])

    def _sum(s, owner, site, since, what):
        """In how many answers each page of that list stands."""
        out = {}
        for l, in s.db.execute(f"select {what} from qy_answer where owner=? and site=? and day>=? and {what}<>'[]'", (owner, site, since)):
            for p in json.loads(l): out[p] = out.get(p, 0) + 1
        return out

    def whole(s, owner, site, question, line):
        """The newest answer of each assistant to one question, as it was given, for as long as texts are kept."""
        seen, out = set(), []
        for a, day, text, pages, land in s.db.execute("select assistant, day, text, pages, land from qy_answer where owner=? and site=? and question=? and text<>'' order by day desc, id desc", (owner, site, question)):
            if a not in seen: seen.add(a); out.append([s._title(owner, a), day, text, json.loads(pages), land])
        return {"line": line, "kind": "answers", "question": question, "list": sorted(out), "words": s._used(owner, site, question)}

    def _used(s, owner, site, question):
        """The words and pairs of words that at least two answers to one question use, the most used first, and which of them the own page that says most of them holds. Small words, the question's own words and names on the business's list are left out; silent under three answers and in scripts without blanks."""
        P, I = Q.REG["phrases"], Q.REG["page_ideas"]["small"]; l = [t for t, in s.db.execute("select text from qy_answer where owner=? and site=? and question=? and text<>''", (owner, site, question))]
        if len(l) < R["words_from"]: return None
        parts = lambda t: [[w for w in re.findall(r"\w+(?:['\u2019-]\w+)*", p.casefold())] for p in re.split(r"[.!?;:,()\u060c\u061f\u06d4\u0964\n]+", t)]
        names = {w for n, a in s.db.execute("select name, also from qy_name where owner=? and site=?", (owner, site)) for x in [n, *json.loads(a)] for w in re.findall(r"\w+", x.casefold())}
        no = set(P["little"].split()) | {w for x in I.values() for w in x.split()} | names; good = lambda w: len(w) >= P["letters_least"] and not w.isdigit() and w not in no and bool(unsaid(w, question))
        on = {}
        for t in l:
            for g in {(w,) for x in parts(t) for w in x if good(w)} | {(a, b) for x in parts(t) for a, b in zip(x, x[1:]) if good(a) and good(b)}: on[g] = on.get(g, 0) + 1
        two = {w for g, n in on.items() if len(g) == 2 and n > 1 for w in g if on[(w,)] == n}; rows = sorted((-n, -len(g), " ".join(g)) for g, n in on.items() if n > 1 and not (len(g) == 1 and g[0] in two))[:R["words_shown"]]
        if not rows: return None
        best, at = [], None
        for a, x in s.db.execute("select address, title||' '||words from qy_list where owner=? and site=? order by length(address), address limit ?", (owner, site, R["words_pages"])):
            has = [w for _, _, w in rows if not unsaid(w, x)]
            if len(has) > len(best): best, at = has, urllib.parse.urlsplit(a).path or "/"
        return {"of": len(l), "page": at, "rows": [[w, -n, w in best] for n, _, w in rows]}

    def _title(s, owner, assistant):
        r = s.db.execute("select name from qy_ai where owner=? and assistant=?", (owner, assistant)).fetchone()
        return r[0] if r else assistant

    # ---- reading
    def result(s, owner, site, now=None, days=90):
        """All answers together, and, where two assistants or more answered, each one alone by the same sums."""
        out = s._result(owner, site, now, days); since = _today(Q._now(now) - days * Q.DAY); l = [a for a, in s.db.execute("select distinct assistant from qy_answer where owner=? and site=? and day>=? order by assistant", (owner, site, since))]; out["one"] = []; out["paths"] = s.paths(owner, site, now); out.update(s._inside(owner, site, now)); out["cites"] = s._sourced(owner, site, now); out["roles"] = s._stands(owner, site, since)
        if len(l) < 2: return out
        for a in l:
            # the sums below read qy_answer; for one assistant they read a small copy of that name instead
            s.db.execute("create temp table qy_answer as select * from main.qy_answer where owner=? and site=? and assistant=? and day>=?", (owner, site, a, since))
            try: x = s._result(owner, site, now, days)
            finally: s.db.execute("drop table temp.qy_answer")
            out["one"].append({"name": s._title(owner, a), **{k: v for k, v in x.items() if k not in ("look", "each")}})
        return out

    def paths(s, owner, site, now=None):
        """The own pages in the last 28 days: how often robots of AI assistants read each (None: the log does not say), in how many answers it is a source, and the visits assistants sent to it."""
        since, till = (_today(Q._now(now) - n * Q.DAY) for n in (27, 0)); read = s.q.logs.by_assistants(owner, site, since); used = s._sum(owner, site, since, "own")
        came = dict(s.db.execute("select page, sum(visits) from qy_visit where owner=? and site=? and source='assistant' and day between ? and ? group by page having sum(visits)>0", (owner, site, since, till)))
        l = [[p, None if read is None else read.get(p, 0), used.get(p, 0), came.get(p, 0)] for p in {*(read or {}), *used, *came}]
        return {"all": len(l), "rows": sorted(l, key=lambda x: (-x[2], -x[3], -(x[1] or 0), x[0]))[:R["paths_shown"]]} if l else None

    def _inside(s, owner, site, now=None):
        """Among the answers of 28 days that show sources: in how many a page of each own group is one, and own pages high in search that none of them uses. Silent under five answers. four: own pages in both, high in search only, a source only, neither."""
        since = _today(Q._now(now) - 27 * Q.DAY); l = [json.loads(o) for o, in s.db.execute("select own from qy_answer where owner=? and site=? and day>=? and cited<>'[]'", (owner, site, since))]; out = {"inside": [], "unused": None, "four": None}
        if len(l) < Q.REG["privacy"]["min_group"]: return out
        out["inside"] = [[n, sum(any(in_group(json.loads(b), p) for p in x) for x in l), len(l)] for n, b in s.db.execute("select name, begins from qy_bunch where owner=? and site=? order by name", (owner, site))]
        used, best, tops = {}, {}, set(); [used.__setitem__(p, used.get(p, 0) + 1) for x in l for p in set(x)]; at = s.q.keep.standing(owner, site, [w for w, in s.db.execute("select word from qy_word where owner=? and site=?", (owner, site))])
        high = sorted(((n, w) for w, n in at.items() if n <= R["unused_place"]))
        for n, w in high:
            r = s.db.execute("select page, sum(shows) from qy_shown where owner=? and site=? and word=? and day>=? group by page order by sum(shows) desc, page limit 1", (owner, site, w, since)).fetchone(); p = r and (urllib.parse.urlsplit(r[0]).path or "/"); tops.add(p)
            if p and p not in used and p not in best: best[p] = [p, w, n]
        out["unused"] = {"all": len(best), "rows": list(best.values())[:R["paths_shown"]], "high": len(high)}
        seen = {}
        for a, w in s.db.execute("select page, word from qy_shown where owner=? and site=? and day>=? group by page, word having sum(shows)>0 order by page, sum(shows) desc, word", (owner, site, since)): seen.setdefault(urllib.parse.urlsplit(a).path or "/", w)
        tops.discard(None); low = sorted((p for p in used if p not in tops), key=lambda p: (-used[p], p))
        if seen or low: out["four"] = {"n": [len(tops & set(used)), len(tops - set(used)), len(low), len(set(seen) - tops - set(used))], "rows": [[p, used[p], seen.get(p, ""), at.get(seen.get(p, ""))] for p in low[:R["paths_shown"]]]}
        return out

    def _stands(s, owner, site, since):
        """How each name stands in the answers of 90 days: the only one of the list, the first of several, one of several, with one of the business's own negative words and no positive one, or not at all; by order and own words, never by meaning. The business first, under an empty name; silent under five answers. Answers kept before the order was kept count nowhere."""
        least = Q.REG["privacy"]["min_group"]; l = []
        for named, rv, tn, tone_, tl in s.db.execute("select named, rivals, turn, tone, tells from qy_answer where owner=? and site=? and day>=?", (owner, site, since)):
            tn = json.loads(tn or "[]")
            if tn or not named and rv == "[]": l.append((tn, {"": tone_, **json.loads(tl or "{}").get("of", {})}))
        if len(l) < least: return None
        def row(name):
            n = [0] * 5
            for tn, how in l: n[4 if name not in tn else 3 if how.get(name) == "bad" else 0 if len(tn) == 1 else 1 if tn[0] == name else 2] += 1
            return [name, *n]
        rows = [row(n) for n in sorted({x for tn, _ in l for x in tn} - {""})]
        return {"of": len(l), "rows": [row(""), *sorted(rows, key=lambda x: (-x[1] - x[2], -x[3], x[0]))[:R["window_shown"]]]}

    def _sourced(s, owner, site, now=None):
        """Among the answers of 28 days that show sources: in how many each name stands, in how many its own website is a source, and the websites used most when it is named. The business first, under an empty name; silent under five answers. A rival's website is known by its address on the list, or because a part of it is spelled like one of the rival's names."""
        since = _today(Q._now(now) - 27 * Q.DAY); l = [(n, json.loads(r), json.loads(c)) for n, r, c in s.db.execute("select named, rivals, cited from qy_answer where owner=? and site=? and day>=? and cited<>'[]'", (owner, site, since))]
        if len(l) < Q.REG["privacy"]["min_group"]: return None
        flat = lambda x: re.sub(r"[\W_]+", "", x.lower()); under = lambda h, x: h == x or h.endswith("." + x); them = [r for r, in s.db.execute("select rival from qy_rival where owner=? and site=?", (owner, site))]; rows = []
        for name, mine, spelled in s.spelled(owner, site):
            if mine: continue
            say = {flat(y) for y in spelled} - {""}; hosts = [x for x in them if any(flat(p) in say for p in x.split(".")[:-1])]
            rows.append((name, lambda h, say=say, hosts=hosts: any(under(h, x) for x in hosts) or any(flat(p) in say for p in h.split(".")[:-1])))
        out = []
        for name, its in [("", lambda h: under(h, site)), *rows]:
            named = [c for n, r, c in l if (n if name == "" else name in r)]; used, own = {}, sum(any(its(h) for h in c) for _, _, c in l)
            for c in named:
                for h in {x for x in c if not its(x)}: used[h] = used.get(h, 0) + 1
            if name == "" or named or own: out.append([name, len(named), own, [[h, n] for h, n in sorted(used.items(), key=lambda x: (-x[1], x[0]))[:3]]])
        return {"of": len(l), "rows": out[:1] + sorted(out[1:], key=lambda x: (-x[1], -x[2], x[0]))[:R["window_shown"]]}

    def _clubs(s, owner, site, since, least):
        """The own part beside each group of names a business made: [group, own name, own name and the group's names together]."""
        club = dict(s.db.execute("select name, grp from qy_name where owner=? and site=? and mine=0 and grp<>''", (owner, site))); mine, of = 0, {g: 0 for g in club.values()}
        for named, rv in s.db.execute("select named, rivals from qy_answer where owner=? and site=? and day>=?", (owner, site, since)):
            mine += named
            for x in json.loads(rv):
                if x in club: of[club[x]] += 1
        return [[g, mine, mine + n] for g, n in sorted(of.items()) if mine + n >= least]

    def _parts(s, owner, site, since):
        """Parts of other websites behind the answers, such as one group of a forum: the first part of the address, or the first two where the first has one or two letters. [part, answers, pages]; two pages at least."""
        l = {}
        for i, pages in s.db.execute("select id, pages from qy_answer where owner=? and site=? and day>=? and pages<>'[]'", (owner, site, since)):
            for p in json.loads(pages):
                h, *w = p.rstrip("/").split("/")
                if h == site or len(w) < 2: continue
                n = 2 if len(w[0]) < 3 else 1
                if len(w) > n: x = l.setdefault("/".join([h, *w[:n]]), (set(), set())); x[0].add(i); x[1].add(p)
        return sorted(([k, len(a), len(b)] for k, (a, b) in l.items() if len(b) > 1), key=lambda x: (-x[1], x[0]))[:R["both_shown"]]

    def between(s, owner, site, line):
        """Answers of days a person chose, all of them or only those with one website among their sources, beside as many days before and the same days a year ago. line: "ai:first day:last day:website:own group of questions"."""
        a, b, host, grp = (line[3:].split(":", 3) + ["", "", "", ""])[:4]; host = s.q.host_of(host if "://" in host else f"https://{host}") if host else ""
        try: a, b = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
        except ValueError: return {"line": line, "kind": "no"}
        n = (b - a).days + 1; mine = {q for q, g in s.db.execute("select question, grp from qy_askwho where owner=? and site=? and grp<>''", (owner, site)) if grp in groups(g)}
        if not 1 <= n <= R["window_most"]: return {"line": line, "kind": "no"}
        def sums(x, y):
            l = [r for r in s.db.execute("select assistant, named, rivals, cited, question from qy_answer where owner=? and site=? and day between ? and ?", (owner, site, x.isoformat(), y.isoformat())) if (not grp or r[4] in mine) and (not host or any(h == host or h.endswith("." + host) for h in json.loads(r[3])))]
            return l, [len(l), sum(r[1] for r in l)]
        l, now = sums(a, b); by, names, src = {}, {}, {}
        for who, named, rv, ct, _ in l:
            g = by.setdefault(who, [0, 0]); g[0] += 1; g[1] += named
            for x in json.loads(rv): names[x] = names.get(x, 0) + 1
            for x in json.loads(ct): src[x] = src.get(x, 0) + 1
        top = lambda m: [[k, v] for k, v in sorted(m.items(), key=lambda x: (-x[1], x[0]))[:R["window_shown"]]]; year = lambda x: x - dt.timedelta(days=364)          # 52 weeks, so the same days of the week stand beside each other
        return {"line": line, "kind": "ai", "from": a.isoformat(), "to": b.isoformat(), "site": host, "group": grp, "now": now, "before": sums(a - dt.timedelta(days=n), a - dt.timedelta(days=1))[1], "year": sums(year(a), year(b))[1], "by": [[s._title(owner, k), *v] for k, v in sorted(by.items())], "names": top(names), "sources": top(src)}

    def _facts(s, owner, site, end, since):
        """Answers that state one of the business's facts for certain: how many say it right, by week and by fact. What nobody could read counts nowhere."""
        true = dict(s.db.execute("select name, value from qy_fact where owner=? and site=?", (owner, site))); now, by, weeks, least = [0, 0], {}, {}, Q.REG["privacy"]["min_group"]
        for day, fact, how, said in s.db.execute("select day, fact, how, said from qy_answer where owner=? and site=? and day>=? and (how in ('right','other') or how='by_hand' and said is not null)", (owner, site, since)):
            ok = how == "right" or how == "by_hand" and fact in true and plain(said) == plain(true[fact]); i = (dt.date.fromisoformat(_today(end)) - dt.date.fromisoformat(day)).days // 7
            for x in (now, by.setdefault(fact, [0, 0]), weeks.setdefault(i, [0, 0])): x[0] += ok; x[1] += 1
        return {"now": now, "weeks": [[_today(end - (7 * i + 6) * Q.DAY), *weeks[i]] for i in sorted(weeks, reverse=True) if i < R["weeks"] and weeks[i][1] >= least], "by": sorted([[f, *v] for f, v in by.items()], key=lambda x: (x[1] / x[2], x[0]))} if now[1] >= least else None

    def _result(s, owner, site, now, days):
        """For the screens: how often each assistant names the business (lowest and highest day, only from enough days), who is named
        instead, which websites are cited, and the answers a person should read."""
        s.q._site(owner, site); since = _today(Q._now(now) - days * Q.DAY)
        by, rivals, cited, total, each, asked = {}, {}, {}, 0, {}, {}
        for a, day, named, rv, ct, ask in s.db.execute("select assistant, day, named, rivals, cited, question from qy_answer where owner=? and site=? and day>=?", (owner, site, since)):
            d = by.setdefault(a, {}).setdefault(day, [0, 0]); d[0] += 1; d[1] += named; total += 1
            one = each.setdefault(a, [0, 0, {}]); one[0] += 1; one[1] += named; q = asked.setdefault(ask, [0, 0]); q[0] += 1; q[1] += named
            for x in json.loads(rv): rivals[x] = rivals.get(x, 0) + 1; one[2][x] = one[2].get(x, 0) + 1
            for x in json.loads(ct): cited[x] = cited.get(x, 0) + 1
        out = []
        for a, d in sorted(by.items()):
            bp = [(2 * y * 10_000 + n) // (2 * n) for n, y in d.values()]; ok = len(bp) >= R["repeat_min"]
            out.append({"assistant": s._title(owner, a), "asked": sum(n for n, _ in d.values()), "low_bp": min(bp) if ok else None, "high_bp": max(bp) if ok else None})
        said = dict(s.db.execute("select tone, count(*) from qy_answer where owner=? and site=? and day>=? and tone is not null group by tone", (owner, site, since)))
        heard = {}
        for ask, k, n in s.db.execute("select question, tone, count(*) from qy_answer where owner=? and site=? and day>=? and tone is not null group by question, tone", (owner, site, since)): heard.setdefault(ask, {})[k] = n
        heard = {a: [v.get("good", 0) + v.get("both", 0), v.get("bad", 0) + v.get("both", 0), sum(v.values())] for a, v in heard.items() if sum(v.values()) >= Q.REG["privacy"]["min_group"]}
        own = {}
        for ask, l in s.db.execute("select question, own from qy_answer where owner=? and site=? and day>=? and own<>'[]' order by day desc, id", (owner, site, since)):
            for p in json.loads(l): o = own.setdefault(p, [0, []]); o[0] += 1; o[1] += [ask] if ask not in o[1] else []
        used = {}
        for ask, l in s.db.execute("select question, pages from qy_answer where owner=? and site=? and day>=? and pages<>'[]' order by day desc, id", (owner, site, since)):
            for p in json.loads(l): o = used.setdefault(p, [0, []]); o[0] += 1; o[1] += [ask] if ask not in o[1] else []
        mine = s.mine(owner, site) + [site]; apart = [[0, 0], [0, 0]]
        for ask, (n, m) in asked.items(): g = apart[0 if names_in(ask, mine) else 1]; g[0] += n; g[1] += m
        end, W = Q._now(now), R["weeks"]; weeks = []
        for i in range(W - 1, -1, -1):
            a, b = _today(end - (7 * i + 6) * Q.DAY), _today(end - 7 * i * Q.DAY); n, m = s.db.execute("select count(*), coalesce(sum(named), 0) from qy_answer where owner=? and site=? and day between ? and ?", (owner, site, a, b)).fetchone()
            if n >= R["repeat_min"]: weeks.append([a, n, m])
        part, place, both, turns = [0, 0], [0, 0, 0], {}, 0
        for named, rv, tn in s.db.execute("select named, rivals, turn from qy_answer where owner=? and site=? and day>=?", (owner, site, since)):
            part[0] += named; part[1] += named + len(json.loads(rv)); l = json.loads(tn or "[]")
            if "" not in l: continue
            turns += 1; i = l.index(""); place[min(i, 2)] += 1
            for x in l:
                if x: b = both.setdefault(x, [0, 0]); b[0] += l.index(x) > i; b[1] += 1
        least = Q.REG["privacy"]["min_group"]; parts = []
        for i in range(W - 1, -1, -1):
            a, b = _today(end - (7 * i + 6) * Q.DAY), _today(end - 7 * i * Q.DAY); l = s.db.execute("select named, rivals from qy_answer where owner=? and site=? and day between ? and ?", (owner, site, a, b)).fetchall(); m = sum(x for x, _ in l); n = m + sum(len(json.loads(x)) for _, x in l)
            if n >= least: parts.append([a, m, n])
        lost, quotes, of, looked, tied, held = {}, {"good": [], "bad": []}, {}, {}, {}, {}; under = {q: groups(g) for q, g in s.db.execute("select question, grp from qy_askwho where owner=? and site=? and grp<>''", (owner, site))}; near = _today(end - R["lost_days"] * Q.DAY); far, month = _today(end - 2 * R["lost_days"] * Q.DAY), {}; led = {}
        for a, ask, day, named, rv, tl, se in s.db.execute("select assistant, question, day, named, rivals, tells, searches from qy_answer where owner=? and site=? and day>=? order by day desc, id desc", (owner, site, since)):
            if day > near: x = lost.setdefault(ask, [0, 0, 0, {}]); rv = json.loads(rv); x[0] += 1; x[1] += named; x[2] += bool(rv and not named); [x[3].__setitem__(k, x[3].get(k, 0) + 1) for k in rv]
            for u in under.get(ask, ()): g = held.setdefault(u, {}).setdefault(a, [0, 0]); g[0] += 1; g[1] += named; o = led.setdefault(u, {}); [o.__setitem__(z, o.get(z, 0) + 1) for z in [*([""] if named else []), *(rv if isinstance(rv, list) else json.loads(rv))]]
            k = 0 if day > near else 1 if day > far else None
            for u in under.get(ask, ()) if k is not None else (): g = month.setdefault(u, [[0, 0], [0, 0]])[k]; g[0] += 1; g[1] += named
            t_ = json.loads(tl)
            for k, l in t_.get("words", {}).items():
                for w in l: x = tied.setdefault(w, {}); x[k] = x.get(k, 0) + 1
            for k, text in t_.get("said", []):
                for kind in ("good", "bad"):
                    if k in (kind, "both") and len(quotes[kind]) < R["quotes_shown"] and all(text != q["text"] for q in quotes[kind]): quotes[kind].append({"text": text, "assistant": s._title(owner, a), "question": ask, "day": day})
            for k, how in t_.get("of", {}).items(): x = of.setdefault(k, [0, 0, 0]); x[0] += how in ("good", "both"); x[1] += how in ("bad", "both"); x[2] += 1
            for q in json.loads(se): x = looked.setdefault(q, [0, []]); x[0] += 1; x[1] += [ask] if ask not in x[1] else []
        bare, shut_out, past = [0, 0], {}, {}
        for ask, ld in s.db.execute("select question, lead from qy_answer where owner=? and site=? and day>=? and named=1 and cited<>'[]' order by id", (owner, site, since)):          # named, and sources shown: is the own website one of them?
            bare[1] += 1
            if ld is None: bare[0] += 1; shut_out[ask] = shut_out.get(ask, 0) + 1
        a, b = _today(end - 27 * Q.DAY), _today(end - 55 * Q.DAY); held_ = [0, 0]
        for day, own_ in s.db.execute("select day, own from qy_answer where owner=? and site=? and day>=?", (owner, site, b)):
            k = int(day < a); held_[k] += 1
            for p in json.loads(own_): past.setdefault(p, [0, 0])[k] += 1
        na, nb = held_; fades = [[p, n, m] for p, (n, m) in past.items() if na and nb and (d := m * na - n * nb) >= R["fade_least"] * nb and d * d > 4 * (m * na + n * nb) * nb]          # fewer than the same share would give, and by more than chance usually explains
        with_src, first = s.db.execute("select count(*), coalesce(sum(lead<=3), 0) from qy_answer where owner=? and site=? and day>=? and cited<>'[]'", (owner, site, since)).fetchone()
        gap, ours, with_, begun = {}, set(), {}, s.db.execute("select min(day) from qy_answer where owner=? and site=?", (owner, site)).fetchone()[0]; new = _today(end - 28 * Q.DAY)
        for day, named, rv, ct in s.db.execute("select day, named, rivals, cited from qy_answer where owner=? and site=? and day>=? and cited<>'[]' order by day", (owner, site, since)):
            for h in json.loads(ct):
                if named:
                    ours.add(h)
                    if h != site: g = with_.setdefault(h, [0, 0]); g[rv != "[]"] += 1
                elif rv != "[]" and h != site: g = gap.setdefault(h, [0, set(), day]); g[0] += 1; g[1] |= set(json.loads(rv))
        # whose websites stand behind the answers: the own with its subdomains, a rival's, or another; a rival by its address, or because its first part is spelled like one of its names
        flat = lambda x: re.sub(r"[\W_]+", "", x.lower()); them = [r for r, in s.db.execute("select rival from qy_rival where owner=? and site=?", (owner, site))]; called = {flat(y) for _, m, l in s.spelled(owner, site) if not m for y in l} - {""}
        part_of = lambda h, x: h == x or h.endswith("." + x); kind = lambda h: 0 if part_of(h, site) else 1 if any(part_of(h, x) for x in them) or flat(h.split(".")[0]) in called else 2
        whose, by_week = [0, 0, 0], {}
        for day, ct in s.db.execute("select day, cited from qy_answer where owner=? and site=? and day>=? and cited<>'[]'", (owner, site, since)):
            i = (dt.date.fromisoformat(_today(end)) - dt.date.fromisoformat(day)).days // 7
            for h in json.loads(ct):
                whose[kind(h)] += 1
                if i < W: by_week.setdefault(i, [0, 0, 0])[kind(h)] += 1
        wweeks = [[_today(end - (7 * i + 6) * Q.DAY), *by_week[i]] for i in sorted(by_week, reverse=True) if sum(by_week[i]) >= least]
        shut = {urllib.parse.urlsplit(a).path or "/" for a, in s.db.execute("select address from qy_page where owner=? and site=? and json_extract(answer,'$.status')>=400", (owner, site))}
        top = lambda m: [{"name": k, "n": v} for k, v in sorted(m.items(), key=lambda x: (-x[1], x[0]))[:20]]
        return {"clubs": s._clubs(owner, site, since, least), "parts": s._parts(owner, site, since), "facts": s._facts(owner, site, end, since), "whose": {"now": whose, "weeks": wweeks} if sum(whose) >= least else None, "tone": {k: said.get(k, 0) for k in ("good", "bad", "both", "none")} if sum(said.values()) >= Q.REG["privacy"]["min_group"] else None, "asked": total, "assistants": out, "each": [{"assistant": s._title(owner, a), "asked": n, "mine": m, "names": [{"name": k, "n": v} for k, v in sorted(o.items(), key=lambda x: (-x[1], x[0]))[:20]]} for a, (n, m, o) in sorted(each.items())], "by": [{"question": k, "asked": n, "mine": m, **({"tone": heard[k]} if k in heard else {})} for k, (n, m) in sorted(asked.items(), key=lambda x: (-x[1][0], x[0]))[:200]], "rivals": top(rivals), "weeks": weeks if len(weeks) > 1 else [], "lost": [{"question": q, "asked": n, "n": k, "rivals": [r for r, _ in sorted(v.items(), key=lambda x: (-x[1], x[0]))[:5]]} for q, (n, m, k, v) in sorted(lost.items(), key=lambda x: (-x[1][2], x[0])) if k and not m][:50], "bare": {"n": bare[0], "of": bare[1], "by": [[q, n] for q, n in sorted(shut_out.items(), key=lambda x: (-x[1], x[0]))[:20]]} if bare[0] else None, "fades": {"asked": [na, nb], "rows": sorted(fades, key=lambda x: (x[1] - x[2], x[0]))[:20]} if fades else None, "opened": [[p, n] for p, n in sorted(s._sum(owner, site, since, "opened").items(), key=lambda x: (not x[0].startswith(site + "/"), -x[1], x[0]))[:20]], "behind": [{"question": q, "mine": m, "asked": n, "ahead": x} for q, (n, m, _, v) in sorted(lost.items(), key=lambda x: (x[1][1] - max(x[1][3].values(), default=0), x[0])) if m and (x := [[r, c] for r, c in sorted(v.items(), key=lambda y: (-y[1], y[0])) if c > m][:5])][:50], "tied": [{"word": w["word"], "good": bool(w["good"]), "mine": t.get("", 0), "names": [[k, v] for k, v in sorted(t.items(), key=lambda x: (-x[1], x[0])) if k][:5]} for w in s.q.see.tones(owner, site) if (t := tied.get(w["word"]))], "groups": [{"name": g, "each": [[s._title(owner, a), *v] for a, v in sorted(l.items())], "names": sorted(([k, v] for k, v in led[g].items()), key=lambda x: (-x[1], x[0]))[:5] if sum(v[0] for v in l.values()) >= least else [], **({"month": month[g]} if g in month and all(x[0] >= least for x in month[g]) else {})} for g, l in sorted(held.items())], "beside": [[h, *v] for h, v in sorted(with_.items(), key=lambda x: (-sum(x[1]), x[0]))[:R["both_shown"]]], "quotes": quotes, "of": [[k, *v] for k, v in sorted(of.items(), key=lambda x: (-x[1][2], x[0])) if v[2] >= Q.REG["privacy"]["min_group"]], "searches": [{"text": q, "n": n, "questions": l[:3]} for q, (n, l) in sorted(looked.items(), key=lambda x: (-x[1][0], x[0]))[:R["searches_shown"]]], "part": {"now": part, "weeks": parts if len(parts) > 1 else []} if part[1] > part[0] and part[1] >= least else None, "place": {"of": turns, "at": place, "before": [[k, *v] for k, v in sorted(both.items(), key=lambda x: (-x[1][1], x[0]))[:10]]} if turns >= least and both else None, "lead": {"first": first, "of": with_src} if with_src else None, "gap": [{"name": h, "n": n, "rivals": sorted(r)[:5], "fresh": bool(begun and begun < new <= d)} for h, (n, r, d) in sorted(gap.items(), key=lambda x: (-x[1][0], x[0])) if h not in ours][:20], "cited": top(cited), "pages": [{"page": p, "n": n, "questions": q[:3]} for p, (n, q) in sorted(used.items(), key=lambda x: (-x[1][0], x[0]))[:Q.REG["months_together"]["pages"]]], "apart": apart if all(g[0] for g in apart) else None, "own": [{"path": p, "n": n, "questions": q[:3], "shut": p in shut} for p, (n, q) in sorted(own.items(), key=lambda x: (-x[1][0], x[0]))[:200]], "look": [{"id": i, "assistant": s._title(owner, a), "question": q, "fact": f, "text": x[:R["look_text"]]} for i, a, q, f, x in s.db.execute("select id, assistant, question, fact, text from qy_answer where owner=? and site=? and how='unsure' and text<>'' order by day desc, id limit 50", (owner, site)).fetchall()]}

    def questions(s, owner, site): return [{"question": q, "fact": f, **({"who": json.loads(w)} if w else {}), **({"country": c} if c else {}), **({"group": g} if g else {}), **({"every": e} if e and e != R["every_days"] else {})} for q, f, w, c, g, e in s.db.execute("select q.question, q.fact, w.assistants, w.country, w.grp, w.every from qy_question q left join qy_askwho w on w.owner=q.owner and w.site=q.site and w.question=q.question where q.owner=? and q.site=? order by q.at, q.question", (owner, site))]
    def names(s, owner, site): return [{"name": n, "mine": bool(m), **({"also": json.loads(a)} if a != "[]" else {}), **({"near": w} if w else {}), **({"group": g} if g else {})} for n, m, a, w, g in s.db.execute("select name, mine, also, near, grp from qy_name where owner=? and site=? order by mine desc, name", (owner, site))]

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))
