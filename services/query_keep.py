"""What LynkQuery keeps for a business (owner, 25 December 2026; rules: catalog/query.v1.json): followed words, the figures of its own
files, its places in search, goals, an agency's clients, and who changed what.

A device may work offline. It sends its changes in order, each with its own number; the cloud checks every one again and answers accepted
or failed with the reason, and a change sent twice counts once. When two devices changed the same goal, the later change stays, and a
device's clock can never be ahead of the cloud's. Figures of a business's own files and of its own connected account serve that business
only: nothing here is ever read for anybody else."""
import calendar
import datetime as dt
import json
import re
import time
import unicodedata
import urllib.parse

from services import query as Q

REG = Q.REG
WORDS = REG["keywords"]
OWN = tuple(k for k, v in REG["sources"].items() if not v["pool"])      # these figures never leave their owner
MOST_ROWS, MOST_CHANGES, MOST_VALUE = 50_000, 500, 10 ** 12
LAND = r"([A-Z]{2}(:[^\W_][^:\n@<>]{0,39})?)?"                  # a country, or a city or region in it: "RW:Kigali"
KINDS = {"rename": "research", "tags": "research", "wording": "research", "pins": "read", "cites": "research", "cites_out": "research", "cap": "approve", "refollow": "research", "home": "read", "scope": "approve", "rule": "research", "rule_out": "research", "bunch": "research", "bunch_out": "research", "view": "research", "view_out": "research", "view_tell": "research", "view_seen": "research", "aim": "research", "site_rest": "connect", "soon": "approve", "half": "draft", "matter": "research", "daily": "draft", "watching": "research", "askwho": "research", "tagrule": "research", "carry": "research", "wish": "research", "wish_out": "research", "lookat": "research", "board": "research", "board_out": "research", "apart": "research", "aside": "approve", "cut": "connect", "looked": "research", "client_send": "clients", "client_out": "clients", "guest_out": "clients", "show_out": "approve", "pass_out": "research", "decided": "approve", "site": "draft", "follow": "research", "unfollow": "research", "figures": "research", "goal": "research", "goal_out": "research", "client": "clients", "fact": "draft", "fact_out": "draft", "answer": "research", "corrected": "draft", "law": "approve", "links": "research", "links_out": "research", "question": "research", "question_out": "research", "name": "research", "name_out": "research", "rival": "research", "advertiser": "research", "near": "research", "rival_out": "research", "watch": "research", "club": "approve", "hand": "research", "rival_words": "research", "history": "research", "history_out": "research", "stall": "research", "stall_out": "research", "no_letter": "draft", "tag": "research", "limit": "research", "mark": "research", "mark_out": "research", "writing": "research", "writing_out": "research", "tone": "research", "tone_out": "research", "announce": "approve", "sheet": "research", "sheet_out": "research", "ad_result": "research", "moved": "draft", "listing": "research", "listing_out": "research", "fix": "draft", "fix_move": "approve", "fix_ask": "draft", "prove": "connect", "counter": "connect", "harm": "approve", "meaning": "research", "site_out": "connect"}

# One thing that two people may change while one of them is offline: the later change stays, whatever arrives last. Each kind names what makes
# it one thing; taking away and adding are changes of the same thing. Facts, goals and fixes keep their own day or state.
ONE = {"cites": ("cites", "kind", "day"), "cites_out": ("cites", "kind", "day"), "cap": ("cap",), "refollow": ("follow", "word"), "askwho": ("askwho", "question"), "tagrule": ("tagrule", "tag"), "watching": ("watching", "what", "way"), "scope": ("scope",), "rule": ("rule", "part", "how", "words"), "rule_out": ("rule", "part", "how", "words"), "bunch": ("bunch", "name"), "bunch_out": ("bunch", "name"), "view": ("view", "list", "name"), "view_out": ("view", "list", "name"), "view_tell": ("view_tell", "list", "name"), "aim": ("aim", "word"), "site_rest": ("site_rest",), "soon": ("soon", "id"), "half": ("half", "name"), "matter": ("matter", "word"), "daily": ("daily", "path"), "board": ("board", "name"), "board_out": ("board", "name"), "aside": ("aside", "id", "page"), "apart": ("apart", "term"), "near": ("near", "word"), "advertiser": ("advertiser", "rival"), "meaning": ("meaning", "word"), "sheet": ("sheet", "name"), "stall": ("stall", "day"), "stall_out": ("stall", "day"), "sheet_out": ("sheet", "name"), "tone": ("tone", "word"), "tone_out": ("tone", "word"), "announce": ("announce",), "limit": ("limit",), "tag": ("tag", "word", "tag"), "links": ("links", "of"), "links_out": ("links", "of"), "site_out": ("site_out",), "club": ("club",), "counter": ("counter",),
       "name": ("name", "name"), "name_out": ("name", "name"), "question": ("question", "question"), "question_out": ("question", "question"), "law": ("law", "page"), "unfollow": ("follow", "word"), "writing": ("writing", "word"), "writing_out": ("writing", "word"), "mark": ("mark", "day", "text"), "mark_out": ("mark", "day", "text"), "listing": ("listing", "address"), "listing_out": ("listing", "address")}


def norm(raw):
    """One form of a search word, the same as qyNorm in ts/src/querywords.ts."""
    t = " ".join("".join(" " if unicodedata.category(c)[0] == "Z" else c for c in unicodedata.normalize("NFKC", raw).lower()).split())
    a = 0
    while a < len(t) and unicodedata.category(t[a])[0] not in "LN": a += 1
    b = len(t)
    while b > a and unicodedata.category(t[b - 1])[0] not in "LNM" and t[b - 1] not in "+#%": b -= 1
    return t[a:b].strip()


def fault(raw):
    """Why a word cannot be followed, the same as qyFault; None when it can."""
    if not raw.strip(): return "empty"
    if re.search(r"[\u0000-\u0008\u000b-\u001f\ufffd]", raw): return "broken"
    if re.search(r"[^\s@]+@[^\s@]+\.[^\s@]+", raw) or re.fullmatch(r"\+?[0-9\s().-]{9,}", raw.strip()): return "private"
    if re.match(r"(https?://|www\.)", raw.strip(), re.I): return "an_address"
    w = norm(raw)
    if not any(unicodedata.category(c)[0] in "LN" for c in w): return "no_letters"
    if len(w) > WORDS["max_letters"]: return "too_long"
    return "too_many_words" if len(w.split(" ")) > WORDS["max_words"] else None


def goal_state(kind, target, by_day, now, today):
    """The same as qyGoalState: a real figure or no data, never a guess."""
    if now is not None and (now <= target if kind == "place" else now >= target): return "reached"
    return "missed" if today > by_day else "no_data" if now is None else "going"


def season(months):
    """The same as qySeason: the months a word is at its highest and when to prepare, from two whole years."""
    n = [[] for _ in range(12)]
    for m, v in months.items(): n[int(m[5:7]) - 1].append(v)
    total = sum(months.values())
    if len(months) < WORDS["season_months"] or not total or not all(n): return None
    index = [(2 * sum(l) * len(months) * 100 + len(l) * total) // (2 * len(l) * total) for l in n]
    top = max(index)
    peaks = [i + 1 for i, x in enumerate(index) if x == top] if top >= WORDS["season_peak_pct"] else []
    return {"peaks": peaks, "prepare": [(p + 9) % 12 + 1 for p in peaks]}


def _day(x): return isinstance(x, str) and bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", x)) and _real(x)


def _real(x):
    try: return bool(dt.date.fromisoformat(x))
    except ValueError: return False


def _whole(x, least=0, most=MOST_VALUE): return type(x) is int and least <= x <= most


class Refused(ValueError): pass


_back = lambda day, n: (dt.date.fromisoformat(day) - dt.timedelta(days=n)).isoformat()


class QueryKeep:
    TABLES = ("qy_cap", "qy_word", "qy_wordday", "qy_letgo", "qy_tag", "qy_tagrule", "qy_limit", "qy_home", "qy_pin", "qy_board", "qy_seat", "qy_fig", "qy_price", "qy_place", "qy_client", "qy_goal", "qy_change", "qy_log", "qy_known", "qy_last")

    def __init__(s, cloud):
        s.q, s.db = cloud, cloud.db
        s.db.executescript("""
        create table if not exists qy_cap(owner text, site text, most integer, primary key(owner, site)) without rowid;
        create table if not exists qy_word(owner text, site text, word text, at integer, primary key(owner, site, word));
        create table if not exists qy_fig(owner text, word text, source text, day text, value integer, country text, primary key(owner, word, source, day, country));
        create table if not exists qy_price(owner text, word text, country text, day text, cents integer, low integer, comp integer, primary key(owner, word, country));
        create table if not exists qy_place(owner text, site text, word text, device text, day text, place_x10 integer, shows integer, clicks integer, primary key(owner, site, word, device, day));
        -- for the newest day alone: only a question that says word<>'' may use it, so questions about words go by the word
        create index if not exists qy_place_day on qy_place(owner, site, day) where word<>'';
        create table if not exists qy_last(owner text, site text, thing text, at integer, primary key(owner, site, thing)) without rowid;
        create table if not exists qy_known(owner text, site text, what text, day text, value text, primary key(owner, site, what));
        create table if not exists qy_wordday(owner text, site text, day text, added integer, gone integer, primary key(owner, site, day)) without rowid;
        create table if not exists qy_letgo(owner text, site text, word text, at integer, tags text, aim text, primary key(owner, site, word)) without rowid;
        create table if not exists qy_tagrule(owner text, site text, tag text, rule text, n integer, primary key(owner, site, tag)) without rowid;
        create table if not exists qy_tag(owner text, site text, word text, tag text, primary key(owner, site, word, tag));
        create table if not exists qy_board(owner text, name text, cards text, by_who text, at integer, primary key(owner, name));
        create table if not exists qy_pin(owner text, person text, parts text, at integer, primary key(owner, person));
        create table if not exists qy_home(owner text, person text, cards text, at integer, primary key(owner, person));
        create table if not exists qy_limit(owner text, site text, places integer, part text default '', least integer default 0, primary key(owner, site));
        create table if not exists qy_seat(owner text, site text, word text, place_x10 integer, primary key(owner, site, word));
        create table if not exists qy_client(owner text, id text, name text, send integer, primary key(owner, id));
        create table if not exists qy_goal(owner text, site text, kind text, word text, target integer, by_day text, at integer, state text, gone integer default 0, primary key(owner, site, kind, word));
        create table if not exists qy_change(owner text, device text, seq integer, state text, why text, primary key(owner, device, seq));
        create table if not exists qy_log(id integer primary key, owner text, at integer, who text, what text, about text);""")
        cloud.keep = s

    # ---- changes from a device
    def apply(s, owner, who, role, device, changes, now=None):
        """Each change once, in the device's own order. Answers what happened to each: accepted, or failed with its reason."""
        t, out, s.who = Q._now(now), [], who
        if not isinstance(changes, list) or len(changes) > MOST_CHANGES: raise ValueError(f"at most {MOST_CHANGES} changes at once")
        for c in sorted(changes, key=lambda c: c["seq"]):
            old = s.db.execute("select state, why from qy_change where owner=? and device=? and seq=?", (owner, device, c["seq"])).fetchone()
            if old: out.append({"seq": c["seq"], "state": old[0], "why": old[1]}); continue
            state, why = "accepted", None
            s.db.execute("savepoint one")
            try:
                if c["kind"] not in KINDS: raise Refused("not_known")
                if who == "LynkAssist" or role not in REG["roles"][KINDS[c["kind"]]]: raise Refused("not_allowed")
                s.by = who; when = min(t, c["at"]) if _whole(c.get("at")) else t; s._one(owner, c["kind"], c["data"], when)
                about = getattr(next(x for x in (s, s.q.desk, s.q.asks, s.q.rivals, s.q.near, s.q.check, s.q.begin, s.q.see, s.q.write, s.q.site, s.q.harm, s.q.leave, s.q.guests, s.q.show, s.q.share) if hasattr(x, "_" + c["kind"])), "_" + c["kind"])(owner, c["data"], when, t)
                if c["kind"] not in ("home", "pins"): s.db.execute("insert into qy_log(owner, at, who, what, about) values(?,?,?,?,?)", (owner, t, who, "site_kept" if c["kind"] == "site_out" and not c["data"]["on"] else c["kind"], about))
            except (Refused, KeyError, TypeError, AttributeError) as e:
                s.db.execute("rollback to one")
                state, why = "failed", str(e) if isinstance(e, Refused) else "not_complete"
            s.db.execute("release one")
            s.db.execute("insert into qy_change values(?,?,?,?,?)", (owner, device, c["seq"], state, why)); s.db.commit()
            out.append({"seq": c["seq"], "state": state, "why": why})
        return out

    def next_seq(s, owner, device): return (s.db.execute("select max(seq) from qy_change where owner=? and device=?", (owner, device)).fetchone()[0] or 0) + 1

    # ---- a person's own Home: which cards, in which order; nobody else sees it, and it is no change of the business
    def _home(s, owner, d, at, now):
        c, H = d["cards"], REG["home"]
        if not isinstance(c, list) or len({*c}) != len(c) or not {*c} <= {*H["usual"], *H["more"]}: raise Refused("not_complete")
        last = s.db.execute("select at from qy_home where owner=? and person=?", (owner, s.who)).fetchone()
        if last and last[0] > at: raise Refused("newer_kept")
        s.db.execute("insert or replace into qy_home values(?,?,?,?)", (owner, s.who, json.dumps(c), at)); return ""

    def _pins(s, owner, d, at, now):
        """Parts of the service a person keeps at hand, by page and title key; for that person alone."""
        c = d["parts"]
        if not isinstance(c, list) or len(c) > REG["pins"]["most"] or not all(isinstance(x, str) and re.fullmatch(r"[a-z]{1,10}:qy_[a-z0-9_]{1,20}", x) for x in c) or len({*c}) != len(c): raise Refused("not_complete")
        last = s.db.execute("select at from qy_pin where owner=? and person=?", (owner, s.who)).fetchone()
        if last and last[0] > at: raise Refused("newer_kept")
        s.db.execute("insert or replace into qy_pin values(?,?,?,?)", (owner, s.who, json.dumps(c), at)); return ""

    def pins(s, owner, who): r = s.db.execute("select parts from qy_pin where owner=? and person=?", (owner, who)).fetchone(); return json.loads(r[0]) if r else []

    def home(s, owner, who): r = s.db.execute("select cards from qy_home where owner=? and person=?", (owner, who)).fetchone(); return json.loads(r[0]) if r else []

    # ---- boards: a Home with chosen cards under a name, for everybody in the business; the person's own Home stays their own
    def _board(s, owner, d, at, now):
        c, H, name = d["cards"], REG["home"], " ".join(d["name"].split())
        if not name or len(name) > REG["hard"]["tag_letters"] or not isinstance(c, list) or not c or len({*c}) != len(c) or not {*c} <= {*H["usual"], *H["more"]}: raise Refused("not_complete")
        if s.db.execute("select count(*) from qy_board where owner=? and name<>?", (owner, name)).fetchone()[0] >= H["boards_most"]: raise Refused("plan_limit")
        s.db.execute("insert or replace into qy_board values(?,?,?,?,?)", (owner, name, json.dumps(c), s.by, at)); return name

    def _board_out(s, owner, d, at, now):
        if not s.db.execute("delete from qy_board where owner=? and name=?", (owner, d["name"])).rowcount: raise Refused("not_found")
        return d["name"]

    def boards(s, owner): return [{"name": n, "cards": json.loads(c), "by": w} for n, c, w in s.db.execute("select name, cards, by_who from qy_board where owner=? order by name", (owner,))]

    # ---- what is worked out from every word of a website is worked out once a day, and again when its places, words or limit change
    def known(s, owner, site, what, day, work):
        r = s.db.execute("select value from qy_known where owner=? and site=? and what=? and day=?", (owner, site, what, day)).fetchone()
        if r: return json.loads(r[0])
        v = json.dumps(work(), ensure_ascii=False); s.db.execute("insert or replace into qy_known values(?,?,?,?,?)", (owner, site, what, day, v)); s.db.commit()
        return json.loads(v)

    def label_visits(s, owner, site, today):
        """{label: visits from search for its words}: the last 28 days whose figures are read beside the 28 before, and whole months. Always
        the words that carry the label now, on both sides; a stretch with a day that was not read says nothing (None), never less."""
        if not s.db.execute("select 1 from qy_tag where owner=? and site=?", (owner, site)).fetchone(): return {}
        return s.known(owner, site, "labels", today, lambda: s._label_visits(owner, site, today))

    def _spans(s, owner, site, today, months=0):
        """{now, before, 2026-11...: (first day, last day)}: the last 28 days whose figures are read, the 28 before, and whole months; only stretches of which every day was read."""
        end = s.q.google.until(owner, site, today); a, b = s.db.execute("select min(day), max(day) from qy_place where owner=? and site=? and clicks is not null", (owner, site)).fetchone()
        if end is None or not a: return {}
        read, d = {x for x, in s.db.execute("select day from qy_gday where owner=? and site=?", (owner, site))}, dt.date.fromisoformat
        whole = lambda f, t: all((f + dt.timedelta(days=i)).isoformat() in read for i in range((t - f).days + 1)) if read else a <= f.isoformat() and t.isoformat() <= max(b, (d(end) - dt.timedelta(days=1)).isoformat())
        last = d(end) - dt.timedelta(days=1); spans = {"now": (last - dt.timedelta(days=27), last), "before": (last - dt.timedelta(days=55), last - dt.timedelta(days=28))}; m = d(end).replace(day=1)
        for _ in range(months): t = m - dt.timedelta(days=1); m = t.replace(day=1); spans[m.isoformat()[:7]] = (m, t)
        return {k: (f.isoformat(), t.isoformat()) for k, (f, t) in spans.items() if whole(f, t)}

    def arrivals(s, owner, site, today): return s.known(owner, site, "arrivals", today, lambda: s._arrivals(owner, site, today))

    def _arrivals(s, owner, site, today):
        """Words that are new in search, and words that showed the website no more (catalog "arrivals"): [word, shown, clicked]. None: a day of the two stretches was not read."""
        A, S = REG["arrivals"], s._spans(owner, site, today)
        if "now" not in S or "before" not in S: return None
        q = "select word, sum(shows) n, sum(clicks) c from qy_place p where owner=? and site=? and day between ? and ? and shows>0 group by word having n>=? order by c desc, n desc, word"; out = {}
        here = {k: {w for w, in s.db.execute("select distinct word from qy_place where owner=? and site=? and day between ? and ? and shows>0", (owner, site, *S[k]))} for k in ("now", "before")}
        for k, a, b in (("new", "now", "before"), ("lost", "before", "now")):
            l = [[w, n, c or 0] for w, n, c in s.db.execute(q, (owner, site, *S[a], A["shows_least"])) if w not in here[b]]; out[k] = {"all": len(l), "rows": l[:A["shown"]]}
        return out

    def page_search(s, owner, site, today): return s.known(owner, site, "page_search", today, lambda: s._page_search(owner, site, today))

    def _page_search(s, owner, site, today):
        """What each own page brings from search (catalog "page_search"): [path, visits, visits before, shown, words, the word that brings most]. None: a day was not read."""
        P, S, at = REG["page_search"], s._spans(owner, site, today), {}
        if "now" not in S or "before" not in S: return None
        q = "select page, word, sum(case when day>=? then clicks else 0 end), sum(case when day<? then clicks else 0 end), sum(case when day>=? then shows else 0 end) from qy_shown where owner=? and site=? and day between ? and ? group by page, word"; first = S["now"][0]
        for page, word, new, old, shows in s.db.execute(q, (first, first, first, owner, site, S["before"][0], S["now"][1])):
            u = urllib.parse.urlsplit(page); x = at.setdefault((u.path or "/") + ("?" + u.query if u.query else ""), [0, 0, 0, 0, (0, 0, "")]); x[0] += new; x[1] += old; x[2] += shows; x[3] += shows > 0
            if shows and (new, shows) > x[4][:2]: x[4] = (new, shows, word)
        if not at: return None
        rows = [[p, a, b, n, w, best[2]] for p, (a, b, n, w, best) in at.items()]; real = lambda r: abs(r[1] - r[2]) >= P["least"] and (r[1] - r[2]) ** 2 > 4 * (r[1] + r[2])
        cut = lambda l, key: {"all": len(l), "rows": sorted(l, key=lambda r: (key(r), r[0]))[:P["shown"]]}
        return {"shown": sum(r[3] for r in rows), "up": cut([r for r in rows if real(r) and r[1] > r[2]], lambda r: r[2] - r[1]), "down": cut([r for r in rows if real(r) and r[1] < r[2]], lambda r: r[1] - r[2]), "top": cut([r for r in rows if r[1]], lambda r: -r[1])}

    def _label_visits(s, owner, site, today):
        spans = s._spans(owner, site, today, REG["see"]["label_months"])
        if not s.db.execute("select 1 from qy_place where owner=? and site=? and clicks is not null limit 1", (owner, site)).fetchone() or s.q.google.until(owner, site, today) is None: return {}
        out = {t: {"now": None, "before": None, "months": []} for t, in s.db.execute("select distinct tag from qy_tag where owner=? and site=?", (owner, site))}
        for k in sorted(spans):
            got = dict(s.db.execute("select g.tag, sum(p.clicks) from qy_tag g join qy_place p on p.owner=g.owner and p.site=g.site and p.word=g.word where g.owner=? and g.site=? and p.day between ? and ? group by g.tag", (owner, site, *spans[k])))
            for t, x in out.items():
                if k in ("now", "before"): x[k] = got.get(t) or 0
                else: x["months"].append([k, got.get(t) or 0])
        return out

    def name_visits(s, owner, site, today, mine):
        """Visits from searches that hold the own name and from all others, [with, without]: the last 28 days beside the 28 before, and whole months; a stretch with a day that was not read says nothing."""
        from services.query_ask import names_in
        spans = s._spans(owner, site, today, REG["see"]["label_months"]); out, is_ = {"now": None, "before": None, "months": []}, {}
        for k in sorted(spans):
            n = [0, 0]
            for w, c in s.db.execute("select word, sum(clicks) from qy_place where owner=? and site=? and day between ? and ? and clicks>0 group by word", (owner, site, *spans[k])):
                if w not in is_: is_[w] = 0 if names_in(w, mine) else 1
                n[is_[w]] += c
            if k in ("now", "before"): out[k] = n
            else: out["months"].append([k, *n])
        return out if out["now"] or out["months"] else None

    def anew(s, owner, site): s.db.execute("delete from qy_known where owner=? and site=?", (owner, site))

    def _one(s, owner, kind, d, at):
        """Refuses a change that is older than the last one of the same thing. Nothing is lost in silence: the device says what was not taken."""
        if kind not in ONE: return
        thing, *by = ONE[kind]; site = d.get("site", ""); key = json.dumps([thing, *(norm(str(d[k])) for k in by)], ensure_ascii=False); r = s._last_of(owner, site, key)
        if r is not None and r > at: raise Refused("newer_kept")
        s.db.execute("insert or replace into qy_last values(?,?,?,?)", (owner, site, key, at))

    def _last_of(s, owner, site, key): return (s.db.execute("select at from qy_last where owner=? and site=? and thing=?", (owner, site, key)).fetchone() or (None,))[0]

    def _own(s, owner, site):
        if site not in s.q.sites(owner): raise Refused("not_found")
        return site

    def _site(s, owner, d, at, now):
        a = d["address"].strip(); client = d.get("client")
        if client is not None and not s.db.execute("select 1 from qy_client where owner=? and id=?", (owner, client)).fetchone(): raise Refused("not_found")
        a = a if re.match(r"[a-z][a-z0-9+.-]*:", a, re.I) else "https://" + a
        if s.q.host_of(a) in s.q.sites(owner): raise Refused("already_done")
        try: return s.q.add_site(owner, a, client, commit=False)
        except ValueError as e: raise Refused(str(e) if str(e) in ("bad_address", "plan_limit") else "bad_address") from None

    def _prove(s, owner, d, at, now):
        """Asks for a look at the front page; the answer comes with the crawler, never from the device."""
        site = s._own(owner, d["site"]); x = s.q._site(owner, site)
        if x["proven"]: raise Refused("already_done")
        s.db.execute("insert or replace into qy_prove values(?,?,?,'waiting')", (owner, site, now))
        s.db.execute("insert into qy_wait(owner, site, address, why, tries, due) values(?,?,?,'prove',0,?) on conflict(owner, address) do update set due=excluded.due", (owner, site, x["front"], now))
        return site

    def _counter(s, owner, d, at, now):
        site = s._own(owner, d["site"])
        if type(d["on"]) is not bool: raise Refused("not_complete")
        if d["on"] and not s.q._site(owner, site)["proven"]: raise Refused("prove_first")
        (s.q.switch_on(owner, site, "owner", now, False) if d["on"] else s.q.switch_off(owner, site, "owner", False))
        return site

    def _room(s, owner, site):
        """How many words may still be added here, and what stands in the way: the plan, or what the business allows this website."""
        n = lambda more="", *a: s.db.execute("select count(*) from qy_word where owner=?" + more, (owner, *a)).fetchone()[0]; plan, cap = REG["plans"][s.q.tier(owner)]["keywords"] - n(), s.cap(owner, site)
        here = plan if cap is None else cap - n(" and site=?", site); return (plan, "plan_limit") if plan <= here else (here, "site_full")

    def cap(s, owner, site): r = s.db.execute("select most from qy_cap where owner=? and site=?", (owner, site)).fetchone(); return r and r[0]

    def _cap(s, owner, d, at, now):
        """How many words of the plan one website may take; none takes the own limit away. Words already followed stay."""
        site, most = s._own(owner, d["site"]), d["most"]
        if most is None: s.db.execute("delete from qy_cap where owner=? and site=?", (owner, site)); return site
        if not _whole(most, 1): raise Refused("not_complete")
        s.db.execute("insert or replace into qy_cap values(?,?,?)", (owner, site, most)); return site

    def _follow(s, owner, d, at, now):
        """As many as the plan still holds, in the order given; nothing of the rest is kept."""
        site = s._own(owner, d["site"]); room, why = s._room(owner, site)
        words = list(dict.fromkeys(norm(w) for w in d["words"] if fault(w) is None))
        new = [w for w in words if not s.db.execute("select 1 from qy_word where owner=? and site=? and word=?", (owner, site, w)).fetchone()]
        if not words: raise Refused("empty")
        new = [w for w in new if (s._last_of(owner, site, json.dumps(["follow", w], ensure_ascii=False)) or 0) <= at]                 # let go by somebody since
        if new and room <= 0: raise Refused(why)
        s.db.executemany("insert into qy_word values(?,?,?,?)", [(owner, site, w, at) for w in new[:room]]); s._wordday(owner, site, at, len(new[:room]), 0); s.db.executemany("delete from qy_letgo where owner=? and site=? and word=?", [(owner, site, w) for w in new[:room]]); s.anew(owner, site)
        return site

    def _tag(s, owner, d, at, now):
        """A person's own label on a followed word."""
        site, w, tag = s._own(owner, d["site"]), norm(d["word"]), " ".join(d["tag"].split())
        if not tag or len(tag) > REG["hard"]["tag_letters"]: raise Refused("not_complete")
        if not s.db.execute("select 1 from qy_word where owner=? and site=? and word=?", (owner, site, w)).fetchone(): raise Refused("not_found")
        if s.db.execute("select 1 from qy_tagrule where owner=? and site=? and tag=?", (owner, site, tag)).fetchone(): raise Refused("by_rule")
        if not d["on"]: s.db.execute("delete from qy_tag where owner=? and site=? and word=? and tag=?", (owner, site, w, tag)); s.anew(owner, site); return site
        have = {t for t, in s.db.execute("select distinct tag from qy_tag where owner=? and site=?", (owner, site))}
        if len(have | {tag}) > REG["hard"]["tags_most"]: raise Refused("plan_limit")
        s.db.execute("insert or ignore into qy_tag values(?,?,?,?)", (owner, site, w, tag)); s.anew(owner, site)
        return site

    def _tags(s, owner, d, at, now):
        """Labels that came with the words of a file, for words that are followed: [[word, [label]]]."""
        site, H, rows = s._own(owner, d["site"]), REG["hard"], d["rows"]
        if not isinstance(rows, list) or not 0 < len(rows) <= REG["label_rules"]["carry_most"] or any(not isinstance(r, list) or len(r) != 2 or not isinstance(r[0], str) or not isinstance(r[1], list) or any(not isinstance(t, str) or not 0 < len(" ".join(t.split())) <= H["tag_letters"] for t in r[1]) for r in rows): raise Refused("not_complete")
        mine = {w for w, in s.db.execute("select word from qy_word where owner=? and site=?", (owner, site))}; ruled = {t for t, in s.db.execute("select tag from qy_tagrule where owner=? and site=?", (owner, site))}
        have = ruled | {t for t, in s.db.execute("select distinct tag from qy_tag where owner=? and site=?", (owner, site))}
        new = [(w, t) for r in rows if (w := norm(r[0])) in mine for t in (" ".join(x.split()) for x in r[1]) if t not in ruled]
        if len(have | {t for _, t in new}) > H["tags_most"]: raise Refused("plan_limit")
        s.db.executemany("insert or ignore into qy_tag values(?,?,?,?)", [(owner, site, w, t) for w, t in new]); s.anew(owner, site); return site

    def _rename(s, owner, d, at, now):
        """A label or an own group of pages gets a new name; its goals, checks, kept filters, trials and past go with it."""
        site, old, new, tag = s._own(owner, d["site"]), d["from"], " ".join(str(d["to"]).split()), d["what"] == "tag"
        if d["what"] not in ("tag", "bunch") or not new or len(new) > REG["hard"]["tag_letters"]: raise Refused("not_complete")
        there = lambda n: any(s.db.execute(f"select 1 from {t} where owner=? and site=? and {c}=?", (owner, site, n)).fetchone() for t, c in ((("qy_tag", "tag"), ("qy_tagrule", "tag")) if tag else (("qy_bunch", "name"),)))
        if not isinstance(old, str) or not there(old): raise Refused("not_found")
        if there(new): raise Refused("already_done")
        put = lambda t, c, a=old, b=new, more="": s.db.execute(f"update {t} set {c}=? where owner=? and site=? and {c}=?{more}", (b, owner, site, a))
        if tag:
            put("qy_tag", "tag"); put("qy_tagrule", "tag")
            for l, n, v in s.db.execute("select list, name, chosen from qy_view where owner=? and site=?", (owner, site)).fetchall():
                v = json.loads(v); w = {k: new if k in REG["views"]["label_keys"] and x == old else x for k, x in v.items()}
                if w != v: s.db.execute("update qy_view set chosen=? where owner=? and site=? and list=? and name=?", (json.dumps(w), owner, site, l, n))
        else:
            put("qy_bunch", "name"); put("qy_half", "name"); put("qy_limit", "part"); put("qy_goal", "word", more=" and kind='group'"); put("qy_rule", "part", "group:" + old, "group:" + new)
        s.anew(owner, site); return site

    # ---- labels that fill themselves (catalog "label_rules")
    def _tagrule(s, owner, d, at, now):
        site, L, tag = s._own(owner, d["site"]), REG["label_rules"], " ".join(d["tag"].split()); r = d["rule"]
        if not tag or len(tag) > REG["hard"]["tag_letters"]: raise Refused("not_complete")
        if r is None:
            if not s.db.execute("delete from qy_tagrule where owner=? and site=? and tag=?", (owner, site, tag)).rowcount: raise Refused("not_found")
            s.db.execute("delete from qy_tag where owner=? and site=? and tag=?", (owner, site, tag)); s.anew(owner, site); return site
        if not isinstance(r, dict) or set(r) != {"has", "least", "first", "begins"} or not isinstance(r["has"], list) or len(r["has"]) > L["words_most"] or any(not isinstance(x, str) or not x.strip() or len(x) > L["letters"] for x in r["has"]): raise Refused("not_complete")
        if r["least"] is not None and not _whole(r["least"], 1, 10 ** 12) or r["first"] is not None and r["first"] not in L["firsts"] or not isinstance(r["begins"], str) or len(r["begins"]) > L["letters"] or r["begins"] and not r["begins"].startswith("/") or not (r["has"] or r["least"] or r["first"] or r["begins"]): raise Refused("not_complete")
        if s.db.execute("select count(*) from qy_tagrule where owner=? and site=? and tag<>?", (owner, site, tag)).fetchone()[0] >= L["most"] or len({t for t, in s.db.execute("select distinct tag from qy_tag where owner=? and site=?", (owner, site))} | {t for t, in s.db.execute("select tag from qy_tagrule where owner=? and site=?", (owner, site))} | {tag}) > REG["hard"]["tags_most"]: raise Refused("plan_limit")
        s.db.execute("insert or replace into qy_tagrule values(?,?,?,?,null)", (owner, site, tag, json.dumps({**r, "has": [norm(x) for x in r["has"]]}, ensure_ascii=False))); s._fill(owner, site); return site

    def _fill(s, owner, site):
        """Gives and takes away the labels that have a rule, by the figures known now. A condition whose figure is not known does not hold."""
        from services.query_ask import names_in
        rules = [(t, json.loads(r)) for t, r in s.db.execute("select tag, rule from qy_tagrule where owner=? and site=? order by tag", (owner, site))]
        if not rules: return
        words = [w for w, in s.db.execute("select word from qy_word where owner=? and site=?", (owner, site))]; most = dict(s.db.execute("select word, max(value) from (select word, value, max(day) from qy_fig where owner=? group by word, source, country) group by word", (owner,))) if any(r["least"] for _, r in rules) else {}
        place = s.standing(owner, site, words) if any(r["first"] for _, r in rules) else {}; page = {}
        top = s._newest(owner, site) if any(r["begins"] for _, r in rules) else None
        for w, p, _ in s.db.execute("select word, page, sum(shows) n from qy_shown where owner=? and site=? and day>=? group by word, page order by n, page desc", (owner, site, _back(top, REG["steps"]["days_apart"] - 1))) if top else (): page[w] = urllib.parse.urlsplit(p).path or "/"
        for tag, r in rules:
            l = [w for w in words if (not r["has"] or names_in(w, r["has"])) and (not r["least"] or most.get(w, 0) >= r["least"]) and (not r["first"] or 0 < (place.get(w) or 0) <= r["first"] * 10) and (not r["begins"] or page.get(w, "").startswith(r["begins"]))]
            s.db.execute("delete from qy_tag where owner=? and site=? and tag=?", (owner, site, tag)); s.db.executemany("insert into qy_tag values(?,?,?,?)", [(owner, site, w, tag) for w in l]); s.db.execute("update qy_tagrule set n=? where owner=? and site=? and tag=?", (len(l), owner, site, tag))
        s.anew(owner, site)

    def fill_day(s, owner):
        for site, in s.db.execute("select distinct site from qy_tagrule where owner=?", (owner,)).fetchall(): s._fill(owner, site)
        s.db.commit()

    def label_rules(s, owner, site): return [{"tag": t, **json.loads(r), "n": n} for t, r, n in s.db.execute("select tag, rule, n from qy_tagrule where owner=? and site=? order by tag", (owner, site))]

    def _carry(s, owner, d, at, now):
        """Labels of words both websites follow, rules for labels and own groups of pages, from one own website to another. What is there already stays."""
        site, other = s._own(owner, d["site"]), s._own(owner, d["from"]); L, H = REG["label_rules"], REG["hard"]["tags_most"]
        if site == other: raise Refused("not_complete")
        ruled = {t for t, in s.db.execute("select tag from qy_tagrule where owner=? and site in (?,?)", (owner, site, other))}
        here = {t for t, in s.db.execute("select tag from qy_tag where owner=? and site=? union select tag from qy_tagrule where owner=? and site=?", (owner, site, owner, site))}
        for t, r in s.db.execute("select tag, rule from qy_tagrule where owner=? and site=? order by tag", (owner, other)).fetchall():
            if t in here or len(here) >= H or s.db.execute("select count(*) from qy_tagrule where owner=? and site=?", (owner, site)).fetchone()[0] >= L["most"]: continue
            here.add(t); s.db.execute("insert into qy_tagrule values(?,?,?,?,null)", (owner, site, t, r))
        for w, t in s.db.execute("select g.word, g.tag from qy_tag g join qy_word w on w.owner=g.owner and w.site=? and w.word=g.word where g.owner=? and g.site=? order by g.tag, g.word limit ?", (site, owner, other, L["carry_most"])).fetchall():
            if t in ruled or t not in here and len(here) >= H: continue
            here.add(t); s.db.execute("insert or ignore into qy_tag values(?,?,?,?)", (owner, site, w, t))
        names = {n for n, in s.db.execute("select name from qy_bunch where owner=? and site=?", (owner, site))}
        for n, b in s.db.execute("select name, begins from qy_bunch where owner=? and site=? order by name", (owner, other)).fetchall():
            if n not in names and len(names) < REG["page_groups"]["most"]: names.add(n); s.db.execute("insert into qy_bunch values(?,?,?,?)", (owner, site, n, b))
        s._fill(owner, site); s.anew(owner, site); return site

    def _limit(s, owner, d, at, now):
        site = s._own(owner, d["site"])
        if not _whole(d["places"], 1, REG["news"]["limit_most"]): raise Refused("not_complete")
        part, least = d.get("part", ""), d.get("least", 0)                          # which own pages, and from how many visits more or less
        if not _whole(least, 0, REG["news"]["least_most"]) or part and (not isinstance(part, str) or not s.db.execute("select 1 from qy_bunch where owner=? and site=? and name=?", (owner, site, part)).fetchone()): raise Refused("not_complete")
        s.db.execute("insert or replace into qy_limit values(?,?,?,?,?)", (owner, site, d["places"], part, least)); s.anew(owner, site)
        return site

    def followed(s, owner, still=False):
        """(website, word), oldest first: as many as the plan reaches, on the websites it reaches. The others wait.
        still: also those of a website that rests, for the screen, so its figures stay to be seen."""
        ok = set(s.q.within(owner)) | (s.q.leave.resting(owner) if still else set())
        return [x for x in s.db.execute("select site, word from qy_word where owner=? order by at, rowid limit ?", (owner, REG["plans"][s.q.tier(owner)]["keywords"])) if x[0] in ok]

    def moves(s, owner):
        """Words that moved by the business's limit since the last time it was told. The first place seen is where counting begins, and is no news."""
        out, limit = [], dict(s.db.execute("select site, places from qy_limit where owner=?", (owner,)))
        for site, w in sorted(s.followed(owner)):
            now = s._place(owner, site, w)
            if now is None: continue
            was = s.db.execute("select place_x10 from qy_seat where owner=? and site=? and word=?", (owner, site, w)).fetchone()
            if was and abs(now - was[0]) < limit.get(site, REG["news"]["limit"]) * 10: continue
            s.db.execute("insert or replace into qy_seat values(?,?,?,?)", (owner, site, w, now))
            if was: out.append({"website": site, "word": w, "from_x10": was[0], "to_x10": now})
        s.db.commit()
        return out

    def tags(s, owner, site):
        out = {}
        for w, t in s.db.execute("select word, tag from qy_tag where owner=? and site=? order by word, tag", (owner, site)): out.setdefault(w, []).append(t)
        return out

    def _unfollow(s, owner, d, at, now):
        site, w = s._own(owner, d["site"]), norm(d["word"])
        tags = [t for t, in s.db.execute("select tag from qy_tag where owner=? and site=? and word=? and tag not in (select tag from qy_tagrule where owner=? and site=?) order by tag", (owner, site, w, owner, site))]; aim = s.db.execute("select page from qy_aim where owner=? and site=? and word=?", (owner, site, w)).fetchone()
        if not s.db.execute("delete from qy_word where owner=? and site=? and word=?", (owner, site, w)).rowcount: raise Refused("not_found")
        s._wordday(owner, site, at, 0, 1); s.db.execute("insert or replace into qy_letgo values(?,?,?,?,?,?)", (owner, site, w, at, json.dumps(tags, ensure_ascii=False), aim[0] if aim else ""))
        for t in ("qy_tag", "qy_seat", "qy_aim"): s.db.execute(f"delete from {t} where owner=? and site=? and word=?", (owner, site, w))
        s.db.execute("update qy_goal set gone=1, at=? where owner=? and site=? and kind='place' and word=?", (at, owner, site, w)); s.anew(owner, site)
        return site

    def _refollow(s, owner, d, at, now):
        """A word removed by mistake comes back with its own labels and the page wanted for it, while the plan has room."""
        site, w = s._own(owner, d["site"]), norm(d["word"]); r = s.db.execute("select tags, aim from qy_letgo where owner=? and site=? and word=?", (owner, site, w)).fetchone()
        if not r: raise Refused("not_found")
        room, why = s._room(owner, site)
        if room <= 0 and not s.db.execute("select 1 from qy_word where owner=? and site=? and word=?", (owner, site, w)).fetchone(): raise Refused(why)
        s._wordday(owner, site, at, 1, 0); s.db.execute("insert or ignore into qy_word values(?,?,?,?)", (owner, site, w, at)); have = {t for t, in s.db.execute("select tag from qy_tag where owner=? and site=? union select tag from qy_tagrule where owner=? and site=?", (owner, site, owner, site))}
        for t in json.loads(r[0]):
            if s.db.execute("select 1 from qy_tagrule where owner=? and site=? and tag=?", (owner, site, t)).fetchone() or t not in have and len(have) >= REG["hard"]["tags_most"]: continue
            have.add(t); s.db.execute("insert or ignore into qy_tag values(?,?,?,?)", (owner, site, w, t))
        if r[1]: s.db.execute("insert or replace into qy_aim values(?,?,?,?)", (owner, site, w, r[1]))
        s.db.execute("delete from qy_letgo where owner=? and site=? and word=?", (owner, site, w)); s._fill(owner, site); s.anew(owner, site); return site

    def _wordday(s, owner, site, at, added, gone):
        if added or gone: s.db.execute("insert into qy_wordday values(?,?,?,?,?) on conflict do update set added=added+excluded.added, gone=gone+excluded.gone", (owner, site, _today(at), added, gone))

    def word_days(s, owner, site, since): return [list(r) for r in s.db.execute("select day, added, gone from qy_wordday where owner=? and site=? and day>=? order by day", (owner, site, since))]

    def let_go(s, owner, site, now):
        """Words removed in the last days (catalog keeping.word_back_days), the newest first."""
        return [{"word": w, "day": _today(at), "tags": json.loads(t), "aim": a} for w, at, t, a in s.db.execute("select word, at, tags, aim from qy_letgo where owner=? and site=? and at>? order by at desc, word limit ?", (owner, site, now - REG["keeping"]["word_back_days"] * 86400, REG["keeping"]["words_back_most"]))]

    def _figures(s, owner, d, at, now):
        """Rows of the business's own file: word, whole number, day. A newer reading of the same day replaces the old one."""
        src, rows, land = d["source"], d["rows"], d.get("country") or ""
        if not re.fullmatch(LAND, land): raise Refused("not_complete")
        if src not in ("planner_file", "by_hand"): raise Refused("not_allowed")
        if not isinstance(rows, list) or not 0 < len(rows) <= MOST_ROWS: raise Refused("too_many")
        if any(not isinstance(r, list) or not 3 <= len(r) <= 6 or fault(r[0]) or not _whole(r[1]) or not _day(r[2]) or (len(r) > 3 and r[3] is not None and not (_whole(r[3]) and 0 < r[3] <= 10_000_000)) or (len(r) > 4 and r[4] is not None and not (_whole(r[4]) and r[3] and 0 < r[4] <= r[3])) or (len(r) > 5 and r[5] not in (None, 1, 2, 3)) for r in rows): raise Refused("not_complete")
        s.db.executemany("insert into qy_fig values(?,?,?,?,?,?) on conflict do update set value=excluded.value", [(owner, norm(r[0]), src, r[2], r[1], land) for r in rows])
        s.db.executemany("insert into qy_price values(?,?,?,?,?,?,?) on conflict do update set cents=excluded.cents, low=excluded.low, comp=excluded.comp, day=excluded.day where excluded.day>=day", [(owner, norm(r[0]), land, r[2], *(*r[3:], None, None, None)[:3]) for r in rows if any(r[3:])])
        return src

    def _goal(s, owner, d, at, now):
        site, kind, word = s._own(owner, d["site"]), d["kind"], ""
        if kind not in ("visits", "place", "done", "group") or not _whole(d["target"], 1, 100 if kind == "place" else MOST_VALUE) or not _day(d["by_day"]) or d["by_day"] <= _today(at): raise Refused("not_complete")
        if kind == "place":
            word = norm(d["word"])
            if not s.db.execute("select 1 from qy_word where owner=? and site=? and word=?", (owner, site, word)).fetchone(): raise Refused("not_found")
        elif kind == "done":
            word = d["word"]
            if word not in Q.REG["shared_links"]["acts"] and not (isinstance(word, str) and word.startswith("own:") and s.db.execute("select 1 from qy_done where owner=? and site=? and kind=? limit 1", (owner, site, word)).fetchone()): raise Refused("not_found")
        elif kind == "group":
            word = d["word"]
            if not isinstance(word, str) or not s.db.execute("select 1 from qy_bunch where owner=? and site=? and name=?", (owner, site, word)).fetchone(): raise Refused("not_found")
        s._later(owner, site, kind, word, at)
        s.db.execute("insert or replace into qy_goal values(?,?,?,?,?,?,?,'',0)", (owner, site, kind, word, d["target"], d["by_day"], at))
        return site

    def _goal_out(s, owner, d, at, now):
        site, word = s._own(owner, d["site"]), norm(d["word"]) if d["kind"] == "place" else d["word"] or "" if d["kind"] in ("done", "group") else ""
        s._later(owner, site, d["kind"], word, at)
        if not s.db.execute("update qy_goal set gone=1, at=? where owner=? and site=? and kind=? and word=? and gone=0", (at, owner, site, d["kind"], word)).rowcount: raise Refused("not_found")
        return site

    def _later(s, owner, site, kind, word, at):
        r = s.db.execute("select at from qy_goal where owner=? and site=? and kind=? and word=?", (owner, site, kind, word)).fetchone()
        if r and r[0] > at: raise Refused("newer_kept")

    def _decided(s, owner, d, at, now):
        """Yes or no to what the cloud prepared by itself."""
        if type(d["yes"]) is not bool or not _whole(d["id"]): raise Refused("not_complete")
        r = s.db.execute("select kind from qy_draft where id=? and owner=?", (d["id"], owner)).fetchone()
        if not r: raise Refused("not_found")
        if not s.db.execute("update qy_draft set state=?, by_who=? where id=? and owner=? and state='draft'", ("approved" if d["yes"] else "refused", s.who, d["id"], owner)).rowcount: raise Refused("wrong_state")
        return r[0]

    def _client(s, owner, d, at, now):
        cid, name = d["id"], " ".join(d["name"].split())
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", cid) or not 0 < len(name) <= 80: raise Refused("not_complete")
        if any(n.casefold() == name.casefold() or i == cid for i, n in s.db.execute("select id, name from qy_client where owner=?", (owner,))): raise Refused("already_done")
        s.db.execute("insert into qy_client values(?,?,?,1)", (owner, cid, name))
        return cid

    # ---- the business's own connected figures (written by the cloud only, never by a device)
    def places(s, owner, site, rows):
        """Places from the business's own connected account; a second reading of the same day replaces the first, never adds."""
        s._own(owner, site)
        if not s.q._site(owner, site)["google_ref"]: raise PermissionError("no_consent")
        s._places(owner, site, rows); s.anew(owner, site); s.db.commit()

    def _places(s, owner, site, rows):
        s.db.executemany("insert or replace into qy_place values(?,?,?,?,?,?,?,?)", [(owner, site, norm(w), dev, day, x10, shows, clicks) for w, dev, day, x10, shows, clicks in rows if fault(w) is None])

    def end_google(s, owner, site):
        """What came through the connection goes with it."""
        n = s.db.execute("delete from qy_place where owner=? and site=?", (owner, site)).rowcount; s.db.execute("delete from qy_seat where owner=? and site=?", (owner, site)); s.anew(owner, site)
        return n

    # ---- reading
    def words(s, owner, site=None, one=None, after=None, most=-1):
        a, b = (one or after or " ").split(" ", 1); where = "and site=? and word=?" if one else "and (site, word)>(?, ?)" if after else ""
        ok = s.q.within(owner)                                      # the same words as on the screens: what the plan reaches
        reach = f"and site in ({','.join('?' * len(ok))}) and rowid in (select rowid from qy_word where owner=? order by at, rowid limit ?)"
        return [{"id": f"{x} {w}", "website": x, "word": w, "followed_since": at, "place_x10": s._place(owner, x, w)} for x, w, at in s.db.execute(f"select site, word, at from qy_word where owner=? and (? is null or site=?) {where} {reach} order by site, word limit ?", (owner, site, site, *((a, b) if where else ()), *ok, owner, REG["plans"][s.q.tier(owner)]["keywords"], most))]

    def figures(s, owner, word):
        """The latest figure of each source with its day; sources that disagree are both shown."""
        cost = {k: {a: b for a, b in zip(("price", "low", "comp"), x) if b} for k, *x in s.db.execute("select country, cents, low, comp from qy_price where owner=? and word=?", (owner, norm(word)))}
        return [{"source": a, "day": b, "value": c, **({"country": k} if k else {}), **(cost.get(k, {}) if a == "planner_file" else {})} for a, b, c, k in s.db.execute("select source, max(day), value, country from qy_fig where owner=? and word=? group by source, country order by source, country", (owner, norm(word)))]

    def _newest(s, owner, site, until="9999"): return s.db.execute("select max(day) from qy_place where owner=? and site=? and day<=? and word<>''", (owner, site, until)).fetchone()[0]

    def _place(s, owner, site, word, until="9999"): return s.standing(owner, site, [word], until).get(word)

    def standing(s, owner, site, words, until="9999"):
        """{word: its latest day's place, up to a day}: over all devices, weighed by how often the page was shown. A word not shown in the 28
        days before the newest day read has no place any more, never its old one."""
        top, out = s._newest(owner, site, until), {}
        if top is None: return out
        since = _back(top, REG["steps"]["days_apart"] - 1)
        for w in words:
            a, n = s.db.execute("select sum(place_x10*shows), sum(shows) from qy_place where owner=? and site=? and word=? and place_x10 is not null and shows>0 and day=(select max(day) from qy_place where owner=? and site=? and word=? and day between ? and ?)", (owner, site, w, owner, site, w, since, top)).fetchone()
            if n: out[w] = (2 * a + n) // (2 * n)
        return out

    def path(s, owner, site, words, today):
        """{days, rows}: the place of each word today and on the same weekday of the weeks before (catalog "place_path"); 0 where it had none."""
        n = REG["place_path"]["weeks"]; days = [_back(today, 7 * i) for i in range(n - 1, -1, -1)]; words = list(dict.fromkeys(words))
        if not words or s._newest(owner, site, today) is None: return None
        def get(l): at = [s.standing(owner, site, l, d) for d in days]; return {w: [x.get(w, 0) for x in at] for w in l}
        have = s.known(owner, site, "path", today, lambda: get(words)); have |= get([w for w in words if w not in have])
        return {"days": days, "rows": {w: have[w] for w in words}}

    def shown(s, owner, site, today):
        """{word: [shows, clicks]} of the last 28 days, worked out once a day."""
        return s.known(owner, site, "month", today, lambda: s.db.execute("select word, sum(shows), sum(clicks) from qy_place where owner=? and site=? and day>? group by word", (owner, site, _back(today, 28))).fetchall())

    def steps(s, owner, site, words, today, had=None):
        """Where the followed words stand (catalog "steps"): how many on each step now and 28 days before, which came into the first ten, which left, and which are near."""
        R = REG["steps"]; back = _back(today, R["days_apart"]); mine = list(dict.fromkeys(words))
        if not mine or s._newest(owner, site, today) is None: return None
        get = lambda l: {w: [x.get(w), y.get(w)] for x, y in [(s.standing(owner, site, l, today), s.standing(owner, site, l, back))] for w in l}
        at_day = s.known(owner, site, "steps", today, lambda: get(mine)) if had is None else get(mine); at_day |= get([w for w in mine if w not in at_day])        # a word followed since this morning
        now, old = ({w: at_day[w][i] for w in mine} for i in (0, 1)); old = None if s._newest(owner, site, back) is None else old
        shows = dict(had) if had is not None else {w: a or 0 for w, a, _ in s.shown(owner, site, today)}; whole = lambda x: (x + 5) // 10
        at = lambda x: next((i for i, n in enumerate(R["to"]) if whole(x) <= n), len(R["to"]))
        def count(m):
            out = [0] * (len(R["to"]) + 2)
            for w in mine: out[at(m[w]) if m.get(w) else -1] += 1
            return out
        def rows(keep):
            l = sorted((w for w in mine if keep(now.get(w), old.get(w) if old else None)), key=lambda w: (-shows.get(w, 0), w)); return {"all": len(l), "rows": [[w, now.get(w), old.get(w) if old else None] for w in l[:R["shown"]]]}
        first = lambda x: bool(x) and whole(x) <= R["first"]
        move = s._unrest(owner, site, mine, today) if had is not None else s.known(owner, site, "unrest", today, lambda: s._unrest(owner, site, mine, today))
        return {**({"move": move} if move else {}), "now": count(now), "before": None if old is None else count(old), "came": rows(lambda a, b: old is not None and first(a) and not first(b)), "left": rows(lambda a, b: first(b) and not first(a)), "near": rows(lambda a, b: bool(a) and not first(a) and not first(b) and whole(a) <= R["to"][2])}

    def _unrest(s, owner, site, mine, today):
        """How many places the followed words move from one day to the next (catalog "unrest"), in tenths: the last days beside those before. None: too few words or days."""
        U, mine, day, days = REG["unrest"], set(mine), None, {}
        newest = s._newest(owner, site, today)
        if newest is None: return None
        d = dt.date.fromisoformat; first = (d(newest) - dt.timedelta(days=U["now"] + U["usual"])).isoformat(); was, here = {}, {}
        def close(at):
            both = [abs(here[w] - was[1][w]) for w in here if w in was[1]] if was and (d(at) - d(was[0])).days == 1 else []
            if len(both) >= U["words"]: days[at] = sum(both) / len(both)
        for at, w, x in s.db.execute("select day, word, sum(1.0*place_x10*shows)/sum(shows) from qy_place where owner=? and site=? and day between ? and ? and shows>0 and place_x10 is not null group by day, word order by day", (owner, site, first, newest)):
            if at != day:
                if day: close(day); was = (day, here); here = {}
                day = at
            if w in mine: here[w] = x
        if day: close(day)
        cut = (d(newest) - dt.timedelta(days=U["now"])).isoformat(); now, usual = [v for k, v in days.items() if k > cut], [v for k, v in days.items() if k <= cut]
        if len(now) < U["least_now"] or len(usual) < U["least_usual"]: return None
        a, b = round(sum(now) / len(now)), round(sum(usual) / len(usual)); far = abs(a - b) >= U["step_x10"]
        return {"now": a, "usual": b, "state": "more" if far and a * 100 >= b * U["ratio_pct"] else "less" if far and b * 100 >= a * U["ratio_pct"] else "same"}

    def clients(s, owner): return [{"id": i, "name": n, "send": bool(x), "websites": [w for w, in s.db.execute("select site from qy_site where owner=? and client=? order by site", (owner, i))]} for i, n, x in s.db.execute("select id, name, send from qy_client where owner=? order by name", (owner,))]

    def goals(s, owner, now=None):
        today, out = _today(Q._now(now)), []
        for site, kind, word, target, by in s.db.execute("select site, kind, word, target, by_day from qy_goal where owner=? and gone=0 order by site, kind, word", (owner,)).fetchall():
            if kind == "done": here = test = s.q.did(owner, site, today)["month"].get(word)
            elif kind == "group": here = test = next((x["month"] for x in s.q.see.bunches(owner, site, today, Q._now(now) // 3600) if x["name"] == word), None)
            elif kind == "visits":
                r = s.db.execute("select sum(visits) from qy_visit where owner=? and site=? and day between ? and ?", (owner, site, today[:8] + "01", today)).fetchone()[0]
                here, test = r, r
            else:
                x = s._place(owner, site, word); here, test = x, None if x is None else x / 10
            out.append({"id": " ".join(x for x in (site, kind, word) if x), "website": site, "kind": kind, "word": word or None, "target": target, "now_x10": None if here is None else here * (1 if kind == "place" else 10), "by_day": by, "state": goal_state(kind, target, by, test, today)})
        return out

    def history(s, owner, most=100): return [dict(zip(("at", "who", "what", "about"), r)) for r in s.db.execute("select at, who, what, about from qy_log where owner=? order by id desc limit ?", (owner, most))]

    # ---- what the cloud does by itself
    def goal_news(s, owner, now=None):
        """Goals that were reached or missed since the last look, each told once."""
        out = []
        for g in s.goals(owner, now):
            key = (owner, g["website"], g["kind"], g["word"] or "")
            was = s.db.execute("select state from qy_goal where owner=? and site=? and kind=? and word=?", key).fetchone()[0]
            if g["state"] in ("reached", "missed") and was not in ("reached", "missed"):
                s.db.execute("update qy_goal set state=? where owner=? and site=? and kind=? and word=?", (g["state"], *key)); out.append(g)
        s.db.commit()
        return out

    def seasons(s, owner, now=None):
        """Followed words whose season is two months away, from two whole years of the business's own figures."""
        month, out = int(_today(Q._now(now))[5:7]), []
        for w, in s.db.execute("select distinct word from qy_word where owner=? order by word", (owner,)).fetchall():
            for src in OWN:
                x = season({d[:7]: v for d, v in s.db.execute("select day, value from qy_fig where owner=? and word=? and source=? and country='' order by day", (owner, w, src))})
                if x and month in x["prepare"]: out.append({"word": w, "peak": x["peaks"][x["prepare"].index(month)]}); break
            else:                                                       # figures brought from an earlier tool, each tool and country by itself
                for l in s.q.begin.months(owner, w):
                    x = season(l)
                    if x and month in x["prepare"]: out.append({"word": w, "peak": x["peaks"][x["prepare"].index(month)]}); break
        return out

    def month_figures(s, owner, site, month):
        """A month, or a week named by its last day (query.span), as it ended, kept in its report so it says the same whenever a person opens it. visits: None when nothing was counted in it."""
        q = lambda sql, *x: s.db.execute(sql, (owner, site, *x)).fetchall(); of, (a, b) = "from qy_visit where owner=? and site=? and day between ? and ?", Q.span(month)
        first = dt.date.fromisoformat(b) + dt.timedelta(days=1); n = q(f"select sum(visits), count(*) {of}", a, b)[0]; end = b
        run = s.db.execute("select health from qy_run where owner=? and site=? and health is not null and ended<? order by ended desc limit 1", (owner, site, calendar.timegm(first.timetuple()))).fetchone()
        shown = dict(q("select word, sum(shows) from qy_place where owner=? and site=? and day between ? and ? group by word", a, b)); words = sorted((w for x, w in s.followed(owner, True) if x == site), key=lambda w: (-(shown.get(w) or 0), w))[:10]
        return {"visits": n[0] if n[1] else None, "sources": q(f"select source, sum(visits) {of} group by source having sum(visits)>0 order by 2 desc, 1", a, b), "pages": q(f"select page, sum(visits) {of} group by page having sum(visits)>0 order by 2 desc, 1 limit 5", a, b),
                "places": [[w, s._place(owner, site, w, end)] for w in words], "health": run[0] if run else None,
                "end": {"web": s.q.check._web(owner, site, (first - dt.timedelta(days=28)).isoformat()), "chances": s.q.desk._chances(owner, site, first.isoformat()), "rules": s.q.check.rules(owner, site), "did": s.q.did_month(owner, site, month), "pace": s.q.site.pace(owner, site, (first - dt.timedelta(days=1)).isoformat()), "steps": s.steps(owner, site, [w for x, w in s.followed(owner, True) if x == site], (first - dt.timedelta(days=1)).isoformat(), {w: n or 0 for w, n in shown.items()}), "arrivals": s._arrivals(owner, site, first.isoformat()), "page_search": s._page_search(owner, site, first.isoformat()), "fading": s.q.see._fading(owner, site, first.isoformat()), "made": s.q.check.made(owner, site, a, (first - dt.timedelta(days=1)).isoformat()), "bunches": s.q.see.bunches(owner, site, (first - dt.timedelta(days=1)).isoformat())}}          # as they stand when the report is prepared, on the first of the next month

    def client_reports(s, owner, now=None):
        """Last month's report of each client: its own websites only, totals only. Each is a draft for a person to send."""
        today = dt.date.fromisoformat(_today(Q._now(now)))
        last = today.replace(day=1) - dt.timedelta(days=1); month, out = last.isoformat()[:7], []
        have = {(d["client"], d["month"]) for d in s._drafts(owner)}
        for c in s.clients(owner):
            if not c["send"] or not c["websites"] or (c["id"], month) in have: continue
            sites = {w: {"visits": s.db.execute("select coalesce(sum(visits),0) from qy_visit where owner=? and site=? and substr(day,1,7)=?", (owner, w, month)).fetchone()[0], "words": s.db.execute("select count(*) from qy_word where owner=? and site=?", (owner, w)).fetchone()[0]} for w in c["websites"]}
            out.append(s.q.draft(owner, "client_report", {"client": c["id"], "month": month, "websites": sites, "figs": {w: s.month_figures(owner, w, month) for w in sites}}, now))
        return out

    def _drafts(s, owner): return [json.loads(a) for a, in s.db.execute("select about from qy_draft where owner=? and kind='client_report'", (owner,))]

    def forget(s, owner):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=?", (owner,))


def _today(t): return time.strftime("%Y-%m-%d", time.gmtime(t))
