"""Everything one person's LynkQuery screens need for one website, from the business's own records (owner, 25 December 2026). The screens read
it through qyWorld in ts/src/queryload.ts. What is not known is left out or null, and the screens say "No data"; nothing is ever made up here.

Who is asking decides what is in it: a client's person gets the own client's websites only, and never the agency's staff, log, other
clients, fixes, letters or connected accounts. The platform's role map says who somebody is; this module trusts nothing the device says."""
import datetime as dt
import json
import sqlite3
import types

from services import query as Q
from services.query_ask import names_in
from services.query_keep import _today
from services.query_see import OPEN, PAGE

S = Q.REG["screen"]
STAFF_ONLY = ("log", "fixes", "said_no", "robots", "ad_results")


def nothing_yet(plan, who, team, now):
    """The screens of a business that has no website yet, in the very shape of any other: worked out on an empty store of its own."""
    db = sqlite3.connect(":memory:"); q = Q.QueryCloud(types.SimpleNamespace(c=types.SimpleNamespace(store=types.SimpleNamespace(db=db, append=lambda *a: None)), billing=types.SimpleNamespace(tier=lambda o, f: plan)), lambda a: None)
    q.add_site("x", "https://x.example/"); r = screen(q, "x", who, "owner", "x.example", team, now=now); db.close(); r["kept"]["sites"] = []; r["world"].update(site="", all=[]); return r


def _side(shows, clicks, counted): return {"shows": shows, "clicks": clicks, "position_x10": 0, "counted": counted}


def drops(c, owner, site, t, most):
    """Own pages in the last 28 days beside the 28 before, those that lost most first, and how many lost anything."""
    db = c.db; until = c.google.until(owner, site, _today(t))
    if until is None: return [], 0
    d = dt.date.fromisoformat(until); day = lambda n: (d - dt.timedelta(days=n)).isoformat()
    seen = lambda a, b: {p: (x, y) for p, x, y in db.execute("select page, sum(shows), sum(clicks) from qy_shown where owner=? and site=? and day between ? and ? group by page", (owner, site, a, b))}
    still = set(c.rest.unsure(day(56), day(1))); gap = {x for n in range(1, 57) if day(n) in still for x in (day(n), day(n + 28 if n < 29 else n - 28))}                    # a day the count stood still, and the same day of the other four weeks
    counted = lambda a, b: dict(db.execute(f"select page, sum(visits) from qy_visit where owner=? and site=? and day between ? and ? and source='search' and day not in ({','.join('?' * len(gap))}) group by page", (owner, site, a, b, *gap)))
    was, new, cold, cnew = seen(day(56), day(29)), seen(day(28), day(1)), counted(day(56), day(29)), counted(day(28), day(1)); drop = []
    for p, (x, y) in sorted(was.items()) if new else ():                      # a connection that stopped is not a fall
        path = Q.urllib.parse.urlsplit(p).path or "/"; a = new.get(p, (0, 0))
        drop.append({"page": path, "before": _side(x, y, cold.get(path)), "after": _side(*a, cnew.get(path, 0) if path in cold else None), "address": p})
    n = lambda x: x["clicks"] if x["counted"] is None else x["counted"]; lost = lambda x: n(x["before"]) - n(x["after"]); fell = [x for x in drop if lost(x) > 0]
    out = sorted(fell, key=lambda x: (-lost(x), x["page"]))[:most] if fell else drop[:1]                       # nothing fell is not the same as no data
    for x in out:
        p = x.pop("address"); r = db.execute("select json_extract(answer,'$.status') from qy_page where owner=? and site=? and address=?", (owner, site, p)).fetchone()
        x["changed"] = [dict(zip(("what", "day"), y)) for y in db.execute("select what, day from qy_own where owner=? and site=? and address=? and day>? and what<>'new' order by day desc, id desc limit 3", (owner, site, p, day(56)))]
        x.update(status=200 if r is None else r[0] or 0, hidden=bool(db.execute("select 1 from qy_found where owner=? and site=? and page=? and id='hidden_from_search' and state<>'fixed'", (owner, site, p)).fetchone()))
    return out, len(fell)


def _parts(db, owner, site, since):
    """A big website by its parts, counted here: ts/src/querysee.ts qyWebParts gives the same from the pages of a small one."""
    out, part = {}, lambda path: "/" + (path.split("/") + [""])[1]
    at = lambda path: out.setdefault(part(path), {"part": part(path), "pages": 0, "visits": 0, "faults": 0})
    for a, in db.execute(f"select address from qy_page where owner=? and site=? and {PAGE}", (owner, site)): at(Q.urllib.parse.urlsplit(a).path or "/")["pages"] += 1
    for p, n in db.execute("select page, sum(visits) from qy_visit where owner=? and site=? and day>=? group by page", (owner, site, since)): at(p)["visits"] += n
    for p, n in db.execute("select page, count(*) from qy_found where owner=? and site=? and state='open' group by page", (owner, site)):
        if p.startswith("http"): at(Q.urllib.parse.urlsplit(p).path or "/")["faults"] += n
    return sorted(out.values(), key=lambda x: (-x["visits"], -x["pages"], x["part"]))[:20]


def screen(c, owner, who, role, site, team=(), client=None, now=None):
    """c: QueryCloud. team: [(name, role)] from the platform. client: the client a client's person belongs to. Raises PermissionError for a website that is not theirs to see."""
    if role not in Q.REG["roles"]["read"]: raise PermissionError("not_a_member")
    t, db, me = Q._now(now), c.db, role == "client"; today = _today(t); d = dt.date.fromisoformat(today)
    day = lambda n: (d - dt.timedelta(days=n)).isoformat()
    sites = [{"id": a, "address": f, "proven": bool(p), "client": k, "google": bool(g), "ill": {"query_site_down": "down", "query_site_hidden": "hidden"}.get(i)} for a, f, k, p, g, i in db.execute("select site, front, client, proven, google_ref, ill from qy_site where owner=? order by site", (owner,)) if not me or (client is not None and k == client)]
    if site not in {x["id"] for x in sites}: raise PermissionError("not_shared")
    names = {x["id"] for x in sites}
    reach = set(c.within(owner)); going = {} if me else c.leave.waits(owner)
    still = set() if me else c.leave.resting(owner)
    for x in sites:
        key = db.execute("select site_key from qy_key where owner=? and site=?", (owner, x["id"])).fetchone()
        x.update(rest=x["id"] in still, over=not me and x["id"] not in reach and x["id"] not in still, gstate=c.google.state(owner, x["id"]) if not me else "soon", gate=None if me else c.gate.state(owner, x["id"]), goes=going.get(x["id"]), proof=c.proof(owner, x["id"]), counter=bool(key), key=key[0] if key and not me else None, logs=not me and db.execute("select 1 from qy_log_key where owner=? and site=?", (owner, x["id"])).fetchone() is not None, mark=None if me or x["proven"] else c.mark(owner, x["id"]))
    month = today[:7]; used = db.execute("select pages from qy_used where owner=? and month=?", (owner, month)).fetchone()
    words = {}
    for w, x in c.keep.followed(owner, True):
        if w == site: words.setdefault(w, []).append(x)
    elsewhere = db.execute("select count(*) from qy_word where owner=? and site<>?", (owner, site)).fetchone()[0]
    rv, desk, see, st = c.rivals.report(owner, site, t), c.desk, c.see, c.site
    lists = {k: {"day": x["day"], "links": x["links"], "before": x["links"] + x["gone"] if x["gone"] else None, **({"lost": x["lost"]} if x.get("lost") else {})} for k, x in desk.links(owner, site).items()}
    since = day(S["days"])
    top = [p for p, in db.execute("select page from qy_visit where owner=? and site=? and day>=? group by page order by sum(visits) desc, page limit ?", (owner, site, since, S["pages"]))]
    many = "page" if len(top) < S["pages"] else "case when page in (%s) then page else '/*' end" % ",".join("?" * len(top))
    kept = {
        "who": who, "role": role, "plan": c.tier(owner), "used": {"pages": used[0] if used else 0, "reports": c.reported(owner, t)},
        "team": [] if me else [{"who": a, "role": b} for a, b in team],
        "clients": [{"id": x["id"], "name": x["name"], "send": x["send"], **({} if me else {"people": c.guests.people(owner, x["id"])})} for x in c.keep.clients(owner) if not me or x["id"] == client],
        "sites": sites, "words": words, "elsewhere": 0 if me else elsewhere,
        "goals": [{"site": g["website"], "kind": g["kind"], "word": g["word"], "target": g["target"], "by_day": g["by_day"]} for g in c.keep.goals(owner, t) if g["website"] in names],
        "facts": desk.facts(owner, site), "meanings": desk.meanings(owner, site), "noted": desk.noted(owner, site), "law": [p for p, in db.execute("select page from qy_law where owner=? and site=? order by page", (owner, site))], "links": lists,
        "questions": c.asks.questions(owner, site), "names": c.asks.names(owner, site), "rivals": [r["rival"] for r in rv["rivals"]], "club": rv["club"], "hand": rv["places"], "rival_words": rv["words"], "said_no": c.begin.said_no(owner),
        "home": c.keep.home(owner, who), "pins": c.keep.pins(owner, who), "boards": [] if me else c.keep.boards(owner), "matters": see.matters(owner, site), "daily": [] if me else c.check.dailies(owner, site), "watching": [] if me else see.watched(owner, site), "let_go": [] if me else c.keep.let_go(owner, site, t), "label_rules": [] if me else c.keep.label_rules(owner, site), "lookats": [] if me else st.lookats(owner, site), "wishes": [] if me else desk.wishes(owner, site), "linkline": {} if me else desk.link_line(owner, site), "tell": dict(zip(("part", "least"), db.execute("select part, least from qy_limit where owner=? and site=?", (owner, site)).fetchone() or ("", 0))), "limit": (db.execute("select places from qy_limit where owner=? and site=?", (owner, site)).fetchone() or [None])[0], "ad_results": see.ad_results(owner, site),
        "sheets": [{k: x[k] for k in ("name", "note", "parts", "monthly", "weekly", "day")} for x in c.write.sheets(owner, site)], "marks": see.marks(owner, site), "writing": [{**x, **({"who": "", "note": ""} if me else {})} for x in see.writing(owner, site)], "scope": c.check.scope(owner, site), "soon": c.check.soon(owner, site), "cap": None if me else c.keep.cap(owner, site), "tries": [] if me else see.tries(owner, site), "rules": c.check.rules(owner, site), "aims": {} if me else see.aims(owner, site), "apart": [x for x, in db.execute("select term from qy_apart where owner=? and site=? order by term", (owner, site))], "views": [] if me else see.views(owner, site), "bunches": see.bunches(owner, site, today, t // 3600), "asides": [{**x, "who": "" if me else x["who"]} for x in c.check.asides(owner, site)], "tones": see.tones(owner, site),
        "stall": [] if me else c.begin.stall(owner, site), "cites": [] if me else c.begin.cites(owner, site), "announcing": bool((db.execute("select on_now from qy_tell where owner=? and site=?", (owner, site)).fetchone() or [0])[0]), "history": [], "tags": c.keep.tags(owner, site),
        "listings": [x["address"] for x in st.listings(owner, site)], "fixes": [{"site": site, **f} for f in st.fixes(owner, site)], "log": [x for x in reversed(c.keep.history(owner, S["log"]))],
        "visits": [list(r) for r in db.execute(f"select day, {many} p, source, device, sum(visits) from qy_visit where owner=? and site=? and day>=? group by day, p, source, device having sum(visits)>0 order by day, p, source, device", (*([] if many == "page" else top), owner, site, since))],
        "finds": [[w, bool(f), n] for f in (1, 0) for w, n in c.searches(owner, site, day(27), today, f)], "ways": see.ways(owner, site, day(27), today)}
    found = c.check.report(owner, site, S["findings"], t); shut = {p for p, in db.execute("select page from qy_found where owner=? and site=? and id='hidden_from_search' and state<>'fixed'", (owner, site))}
    findings = found["findings"]; whole = lambda sql, *a: db.execute(f"select count(*) from qy_page where owner=? and site=? and {sql}", (owner, site, *a)).fetchone()[0]
    many = {"pages": whole(PAGE), "findings": found["all"], "words": len(words.get(site, [])), "list": 0, "parts": None}
    # a big website: the pages with something to say, then the first by address; the rest is counted, never left out in silence
    first = [] if many["pages"] <= S["pages_shown"] else list(dict.fromkeys([next(x["address"] for x in sites if x["id"] == site)] + [f["page"] for f in findings] + ["https://" + site + p for p in top]))[:S["pages_shown"]]
    rows = [r for a in first for r in db.execute(f"select address, answer from qy_page where owner=? and site=? and address=? and {PAGE}", (owner, site, a))]; got = {a for a, _ in rows}
    for r in db.execute(f"select address, answer from qy_page where owner=? and site=? and {PAGE} order by address limit ?", (owner, site, S["pages_shown"])):
        if len(rows) >= S["pages_shown"]: break
        if r[0] not in got: rows.append(r)
    pages = sorted(({"address": a, "status": x.get("status", 0), "hops": x.get("hops", 0), "hidden": a in shut, "title": "", "desc": "", "h1": "", "lang": ""} for a, x in ((a, json.loads(x)) for a, x in rows)), key=lambda p: p["address"])
    for p in pages:
        r = db.execute("select title, descr, h1, lang from qy_face where owner=? and site=? and page=?", (owner, site, p["address"])).fetchone()
        if r: p["title"], p["desc"], p["h1"], p["lang"] = r
        r = db.execute("select links, taps from qy_web where owner=? and site=? and address=?", (owner, site, p["address"])).fetchone()
        if r: p["links"], p["taps"] = r
    many["list"] = max(0, min(whole(OPEN), Q.REG["see"]["list_most"] + len(shut)) - len(shut))
    if many["pages"] > len(pages) or many["findings"] > len(findings): many["parts"] = _parts(db, owner, site, day(27))
    gone = [a for a, in db.execute("select address from qy_page where owner=? and site=? and (coalesce(json_extract(answer,'$.status'),0)=0 or json_extract(answer,'$.status')>=400) and " + PAGE + " order by address limit ?", (owner, site, S["gone"]))]
    old = desk.old_pages(owner, site, t, S["old"]); many["old"] = whole(OPEN)
    outlines = desk.outlines(owner, site)
    mine = words.get(site, []); had = {w: (a or 0, b or 0) for w, a, b in c.keep.shown(owner, site, today)}
    most = dict(db.execute("select word, max(value) from (select word, value, max(day) from qy_fig where owner=? group by word, source, country) group by word", (owner,)))
    use = lambda w: (-had.get(w, (0, 0))[0], -most.get(w, 0)); ranked = sorted(mine, key=use); top_words = set(ranked[:S["words"]]); own = set(mine)
    more = [] if me else sorted((w for w in {*most, *had} if w not in own), key=lambda w: (*use(w), w))[:S["words_more"]]          # people already find the website for them, or they came from a file; not followed yet
    asked, rows = {o["word"]: [x["address"] for x in o["results"]] for o in outlines}, []
    for w in [w for w in mine if w in top_words] + more:
        a, b = had.get(w, (0, 0)); rows.append({"word": w, "figs": c.keep.figures(owner, w), "click_bp": (2 * b * 10_000 + a) // (2 * a) if a else 0, "price": 0, "now": c.keep._place(owner, site, w) or 0, "before": c.keep._place(owner, site, w, day(28)) or 0, "results": asked.get(w, [])})
    if not me or client is not None: kept["history"] = c.begin.trail(owner, site, {w: i for i, w in enumerate(ranked)}, S["history_words"], S["history_rows"], today)
    drop, many["drop"] = drops(c, owner, site, t, S["drop"])
    # a searched word without own visits counts in the whole; without any own figures nothing is known
    voice = [{"word": w, "mine": had.get(w, (0, 0))[1], "all": most[w]} for w in mine if had and w in most and most[w] >= had.get(w, (0, 0))[1]]
    brand = [n["name"] for n in c.asks.names(owner, site) if n["mine"]]
    for v in voice if brand else ():
        if names_in(v["word"], brand): v["own"] = True
    if len(voice) > S["voice"]:                                             # the rest in one line, so the sum stays whole
        voice.sort(key=lambda v: (-v["all"], v["word"])); two = 2 if any(v.get("own") for v in voice) else 1; rest = voice[S["voice"] - two:]; voice = voice[:S["voice"] - two] + [{"word": "", "mine": sum(v["mine"] for v in l), "all": sum(v["all"] for v in l), **({"own": True} if o else {})} for o in (False, True) if (l := [v for v in rest if bool(v.get("own")) is o])]
    texts = {}
    for p, said in db.execute("select page, said from qy_where where owner=? and site=? order by page, said", (owner, site)): texts.setdefault(p, []).append(said)
    last = found["last"]
    world = {
        "site": site, "today": today, "pages": pages, "many": many, "health": last["health"] if last else None, "findings": findings, "asked": last["asked"] if last else 0,
        "report": {"running": found["running"], "far": found["far"], "last": {k: last[k] for k in ("ended", "new", "fixed", "back")} if last else None, "history": found["history"]},
        "words": rows, "drop": drop, "voice": voice, "texts": [{"address": a, "text": " \n ".join(x)} for a, x in texts.items()],
        "old": old, "gone": gone, "outlines": outlines,
        "rivals": [{k: r[k] for k in ("rival", "band", "visits", "pages", "changes", "ads", "moves")} for r in rv["rivals"]], "band": rv["mine"]["band"] if rv["mine"] else None,
        "rising": c.begin.risen(owner, site), "inside": c.check.inside(owner, site, today), "own_changes": c.check.own_changes(owner, site, t), "engine_days": c.rivals.engine_days(t), "cover": desk.cover(owner, site, today), "word_days": c.keep.word_days(owner, site, day(Q.REG["word_days"]["days"] - 1)), "rounds": see.rounds(owner, site), "across": see.across(owner, names, today), "ad_value": see.ad_value(owner, site, today), "kin": None if me else see.kin(owner, site, names, today), "web": c.check.web(owner, site, day(27)), "chances": c.desk.chances(owner, site, today), "trail": {"days": [list(r) for r in db.execute("select day, sum(visits) from qy_visit where owner=? and site=? and day>=? group by day order by day", (owner, site, day(Q.REG["trail"]["days_kept"] - 1)))], "doubt": c.rest.unsure(day(Q.REG["trail"]["days_kept"] - 1), today)}, "steps": c.keep.steps(owner, site, mine, today), "look": c.show.look(owner), "flow": see.flow(owner, site, day(27), today), "shows": [] if me else c.show.list(owner, site, t), "passed": [] if me else c.share.list(owner, site, t), "click_devices": dict(db.execute("select device, sum(clicks) from qy_place where owner=? and site=? and day>? and clicks>0 group by device", (owner, site, day(28)))), "path": c.keep.path(owner, site, [w for w in mine if w in top_words], today), "arrivals": c.keep.arrivals(owner, site, today), "page_search": c.keep.page_search(owner, site, today), "fading": see.fading(owner, site, today), "made": c.check.made(owner, site, day(27), today), "label_visits": c.keep.label_visits(owner, site, today), "pace": st.pace(owner, site, today), "did": c.did(owner, site, today, c.rest.unsure(day(55), today)), "open": c.begin.report(owner, site), "link_facts": see.link_facts(owner, site),
        "ai": {"assistants": [] if me or not c.asks.source else c.asks.source.assistants(), "accounts": [] if me else c.asks.accounts(owner, t, site), "result": c.asks.result(owner, site, t)},
        "all": [r for r in see.overview(owner, t) if r["site"] in names], "robots": see.robots(t), "tell": {k: v for k, v in see.tell_state(owner, site).items() if k in ("key", "state")} if not me else {"key": "", "state": ""},
        "server_log": c.logs.result(owner, site, t), "drafted": [{"word": w, "text": x, "out": json.loads(o)} for w, x, o in db.execute("select word, text, out from qy_text where owner=? and site=? order by id desc limit ?", (owner, site, S["drafts"]))],
        "drafts": [] if me else c.draft_cards(owner, S["cards"]), "speeds": st.speeds(owner, site, t), "moves": st.moves(owner, site), "listed": st.listings(owner, site), "lands": desk.lands(owner, site), "proofs": [] if me else c.proofs(owner, site), "both": [] if me else desk.both_ways(owner, site), "halves": {} if me else see.halves(owner, site, today), "shop": None if me else c.shop.report(owner, site, t), "near": None if me else c.near.report(owner, site), "harm": None if me else c.harm.report(owner, site), "checked": 0 if me else st.asked(owner, month + "-01", today)}
    if me:
        for k in STAFF_ONLY:
            if k in kept: kept[k] = []
        world.update(robots={}, drafted=[], inside=[]); world["ai"]["result"]["look"] = []
    return {"kept": kept, "world": world}
