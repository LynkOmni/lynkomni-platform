"""LynkQuery's part of LynkAPI (catalog/query-api.v1.json): what each permission answers, from LynkQuery's own cloud side (services/query.py).
The front door (services/developers.py) has already checked the key, the business's yes, the plan, the speed and the repeat. An app reads and
asks for pages to be read; approving a fix, putting it live, connecting Google and switching the counter on stay a person's."""
import datetime as dt
import json
import os
import time

from core import developers as D
from services.api_routes import PAGE, _ask, _fit, _show
from services.query_keep import _today, norm
from services.query_near import good

MINE = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "query-api.v1.json"), encoding="utf-8"))
MOST = MINE["limits"]
SAYS = {"bad_address": "this is not a public website's address", "plan_limit": "the plan holds no more websites", "waits": "this website waits, because the plan holds no more websites"}
PARTS = ("day", "page", "source", "device")


def _days(q, now):
    """The days asked for, the last 28 when none are named, as on the screens; both ends count."""
    try:
        last = dt.date.fromisoformat(q["to"]) if q.get("to") else dt.datetime.fromtimestamp(now(), dt.timezone.utc).date()
        first = dt.date.fromisoformat(q["from"]) if q.get("from") else last - dt.timedelta(days=MOST["days_usual"] - 1)
    except ValueError:
        raise ValueError("from and to are days such as 2027-01-31") from None
    if not 0 <= (last - first).days < MOST["days_most"]:
        raise ValueError(f"ask for 1 to {MOST['days_most']} days, the first one first")
    return first.isoformat(), last.isoformat()


def register(p, now=time.time):
    """Joins the front door once catalog/apis.v1.json carries LynkQuery's row; before that nothing answers. Gives the permissions joined."""
    d, c = p.developers, p.query
    if "query" not in D.APIS:
        return []

    def of(m, q):
        """The website asked for, or all of the business's own."""
        w, mine = q.get("website"), c.sites(m)
        if w is not None and w not in mine:
            raise KeyError("there is no such website")
        return [w] if w is not None else mine

    def websites(m, q):
        return c.site_rows(m, now())

    def visits(m, q):
        by = q.get("by", "day")
        if by not in PARTS:
            raise ValueError("by is one of " + ", ".join(PARTS))
        a, b = _days(q, now)
        rows = [{"id": f"{w} {part}", "website": w, "by": by, "part": part, **n} for w in of(m, q) for part, n in c.visits(m, w, a, b, by).items()]
        return sorted(rows, key=lambda r: (r["website"], r["part"])) if by == "day" else rows

    def searches(m, q):
        a, b = _days(q, now)
        return [{"id": f"{w} {'found' if found else 'nothing'} {word}", "website": w, "word": word, "found": found, "times": n}
                for w in of(m, q) for found in (True, False) for word, n in c.searches(m, w, a, b, found)]

    def reads(rows):
        def fn(m, method, path, body):
            if method != "GET":
                raise D.ApiError("wrong_method")
            one, q = _ask(path)
            return _show(rows(m, q), one, q)
        return fn

    def walk(rows):
        """For long lists: only the records asked for are looked up, however long the list is."""
        def fn(m, method, path, body):
            if method != "GET":
                raise D.ApiError("wrong_method")
            one, q = _ask(path)
            of(m, q)
            w, after = q.get("website"), q.get("after")
            named = one if one is not None else after
            if named is not None and not (got := rows(m, w, one=named) if " " in named or named.startswith("http") else []):
                raise KeyError("there is no such record" if one is not None else "there is no such record to go on from")
            if one is not None:
                return got[0]
            l = rows(m, w, after=after, most=PAGE + 1)
            return {"records": l[:PAGE], "next": l[PAGE - 1]["id"] if len(l) > PAGE else None}
        return fn

    def writes(m, method, path, body):
        one, _ = _ask(path)
        if method == "POST" and one is None:
            _fit("query:websites.write", body)
            try:
                one = c.add_site(m, body["address"])
            except ValueError as e:
                raise ValueError(SAYS.get(str(e), str(e))) from None
        elif method == "PATCH" and one is not None:
            _fit("query:websites.write", body, True)
            want = body["pages"]
            if one not in c.sites(m):
                raise KeyError("there is no such record")
            if one not in c.within(m):
                raise ValueError(SAYS["waits"])
            if not 0 < len(want) <= MOST["pages_at_once"] or not all(isinstance(x, str) and c.host_of(x) == one for x in want):
                raise ValueError(f"pages are 1 to {MOST['pages_at_once']} addresses of this website")
            c.ask(m, want, "api", now())
        else:
            raise D.ApiError("wrong_method")
        return next(r for r in c.site_rows(m, now()) if r["id"] == one)

    def follow(m, method, path, body):
        one, _ = _ask(path)
        if method != "POST" or one is not None:
            raise D.ApiError("wrong_method")
        _fit("query:words.write", body)
        of(m, {"website": body["website"]})
        app = [{"seq": c.keep.next_seq(m, "api"), "at": int(now()), "kind": "follow", "data": {"site": body["website"], "words": [body["word"]]}}]
        got = c.keep.apply(m, "an app", "staff", "api", app, now())[0]
        if got["state"] == "failed":
            raise ValueError({"plan_limit": "the plan holds no more words"}.get(got["why"], "this is not a word that can be followed"))
        return c.keep.words(m, one=f"{body['website']} {norm(body['word'])}")[0]

    def goals(m, q):
        of(m, q)
        return [g for g in c.keep.goals(m, now()) if q.get("website") in (None, g["website"])]

    def each(fn):
        """Rows of every website asked for."""
        return reads(lambda m, q: [{"id": f"{w} {i}", "website": w, **row} for w in of(m, q) for i, row in fn(m, w)])

    at = lambda x: x and x["within"]
    speed = each(lambda m, w: [(r["page"] or "all", {"page": r["page"], "visits": r["visits"], "shown_within_ms": at(r["shown"]), "answered_within_ms": at(r["answered"]), "moved_within_x1000": at(r["jumped"])}) for r in c.site.speeds(m, w, now())])
    moves = each(lambda m, w: [(r["old"], {"old": r["old"], "new": r["new"], "state": r["state"], "looked_on": r["day"], "until": r["until"]}) for r in c.site.moves(m, w)])
    listings = each(lambda m, w: [(r["address"], {"address": r["address"], "state": r["state"], "missing": r["missing"], "looked_on": r["day"]}) for r in c.site.listings(m, w)])
    rivals = each(lambda m, w: [(r["rival"], {"rival": r["rival"], "among_most_visited": r["band"] and r["band"]["band"], "visits_low": r["visits"] and r["visits"]["low"], "visits_high": r["visits"] and r["visits"]["high"]}) for r in c.rivals.report(m, w, now())["rivals"]])
    branches = each(lambda m, w: [(f"{x['word']} {b['id']}", {"branch": b["name"], "word": x["word"], "first_three": good(b["spots"]), "spots": b["spots"], "looked_on": x["day"]}) for x in (c.near.report(m, w, None) or {"words": []})["words"] for b in x["branches"]])
    reports = each(lambda m, w: [(r["name"], {k: r[k] for k in ("name", "note", "parts", "monthly")}) for r in c.write.sheets(m, w)])
    today = lambda: _today(now())
    chances = each(lambda m, w: [(f"seldom {r['word']}", {"kind": "seldom_clicked", "word": r["word"], "page": r["path"], "shown": r["shows"], "clicked": r["shows"] * r["rate_bp"] // 10_000, "place_x10": r["place_x10"], "usual_clicks_of_10000": r["usual_bp"]}) for r in c.desk.chances(m, w, today())["seldom"]]
                   + [(f"compete {r['word']} {p['path']}", {"kind": "pages_compete", "word": r["word"], "page": p["path"], "shown": p["shows"], "clicked": p["clicks"], "place_x10": None, "usual_clicks_of_10000": None}) for r in c.desk.chances(m, w, today())["clash"] for p in r["pages"]])
    checks = each(lambda m, w: [(f"{r['how']} {r['part'] or '/'} {r['words']}", {"must": r["how"], "words": r["words"], "addresses_from": r["part"] or "/", "pages": r["pages"], "broken": r["broken"]}) for r in c.check.rules(m, w)])
    groups = each(lambda m, w: [(r["name"], {"name": r["name"], "begins": r["begins"], "pages": r["pages"], "visits": r["visits"], "visits_before": r["before"], "from_search": r["search"], "to_fix": r["faults"]}) for r in c.see.bunches(m, w, today())])
    actions = each(lambda m, w: [(f"{k} {a}", {"kind": k, "name": a, "count": n, "count_before": b}) for x in [c.did(m, w, today(), c.rest.unsure("0000", today()))] for k, l in (("shared_link", x["camps"]), ("done", x["acts"]), ("country", [[a, n, None] for a, n in x["lands"]]), ("language", [[a, n, None] for a, n, _ in x["tongues"]])) for a, n, b, *_ in l])
    def written(m, w):
        seen = c.visits(m, w, _today(now() - 27 * 86400), today()); began = bool(seen)
        return [(r["word"], {"word": r["word"], "month": r["month"], "page": r["page"] or None, "visits": seen.get(r["page"], {"visits": 0})["visits"] if r["page"] and began else None}) for r in c.see.writing(m, w)]
    def trends(m, w):
        A, P = c.keep.arrivals(m, w, today()), c.keep.page_search(m, w, today())
        return [(f"{k} {x[0]}", {"kind": k, "word": x[0], "page": None, "visits": x[2] if k == "word_new" else 0, "visits_before": 0 if k == "word_new" else x[2], "shown": x[1] if k == "word_new" else 0}) for k, g in (("word_new", "new"), ("word_gone", "lost")) if A for x in A[g]["rows"]] \
            + [(f"{k} {x[0]}", {"kind": k, "word": x[5] or None, "page": x[0], "visits": x[1], "visits_before": x[2], "shown": x[3]}) for k, g in (("page_wins", "up"), ("page_loses", "down")) if P for x in P[g]["rows"]] \
            + [(f"page_fades {p}", {"kind": "page_fades", "word": None, "page": p, "visits": v[-1], "visits_before": v[0], "shown": 0}) for p, v, _ in (c.see.fading(m, w, today()) or {"rows": []})["rows"]]
    ways = {"trends.read": each(trends), "writing.read": each(written), "actions.read": actions, "chances.read": chances, "checks.read": checks, "groups.read": groups, "speed.read": speed, "moves.read": moves, "listings.read": listings, "rivals.read": rivals, "branches.read": branches, "reports.read": reports, "findings.read": walk(c.check.rows), "changes.read": walk(c.check.own_rows), "words.read": walk(c.keep.words), "words.write": follow, "goals.read": reads(goals), "websites.read": reads(websites), "websites.write": writes, "pages.read": walk(c.page_rows), "visits.read": reads(visits),
            "searches.read": reads(searches), "fixes.read": reads(lambda m, q: c.draft_rows(m))}
    # while LynkQuery is switched off or can only be looked at, the front door answers (services/developers.py, services/switches.py)
    for scope, fn in ways.items():
        d.route(f"query:{scope}", fn)
    return sorted(ways)
