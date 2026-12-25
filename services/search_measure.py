"""Search measurement (LynkReach, blueprint 97 and 71.7; catalog/search-measure.v1.json). Staff only.

Two honest sources: what search engines report about the public pages (SearchReports, behind an interface; the accounts are opened
when the website goes live) and the website's own daily totals, counted by the host. No visitor, device or address is ever here.
Whole numbers only: a position is kept in tenths, a share in basis points. It informs; it never changes a page."""
import datetime as dt
import json
import os
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


REG = _load("catalog", "search-measure.v1.json")
MIN, WATCH = REG["min_group"], REG["watch"]
_LANGS = set(_load("design", "fonts", "scripts.v1.json")["languages"])
PAGES = {p["url"] for p in _load("catalog", "search.v1.json")["pages"] if p["status"] == "built"}


class SearchReports:
    """What a search engine's owner reports must offer; read-only, for LynkOmni's own domain."""

    def rows(self, day):
        """[{page, query, shown, clicks, position_tenths}] of one finished day."""
        raise NotImplementedError

    def state(self, page):
        """One of the register's page_states."""
        raise NotImplementedError


class SandboxSearchReports(SearchReports):
    """SANDBOX: answers only what a test gave it; no search engine is connected before the website goes live."""

    def __init__(self, days=None, states=None):
        self.days, self.states = days or {}, states or {}

    def rows(self, day):
        return self.days.get(day, [])

    def state(self, page):
        return self.states.get(page, "unknown")


def _whole(n):
    return isinstance(n, int) and not isinstance(n, bool) and n >= 0


def _day(d):
    return dt.date.fromisoformat(d)


def private_words(q):
    """A search that may hold a contact or a private number is never kept."""
    digits = max((len(r) for r in "".join(c if c.isdigit() else " " for c in q if c not in "-. ()").split()), default=0)
    return "@" in q or digits >= 5


def split(parts):
    """Parts of one total with small ones hidden (None). When hiding one would let it be worked out, the next smallest goes too."""
    out = {k: (n if n >= MIN or n == 0 else None) for k, n in parts.items()}
    if sum(v is None for v in out.values()) == 1:
        left = [k for k, v in out.items() if v]
        if left:
            out[min(left, key=lambda k: (parts[k], k))] = None
    return out


class SearchMeasure:
    def __init__(self, sources=None, pages=None):
        self.sources, self.pages = sources or {}, set(pages if pages is not None else PAGES)
        self.reports, self.visits, self.states = {}, {}, {}

    # ---- what comes in ---------------------------------------------------------------------------------------------------
    def read(self, source, day, today):
        """One finished day from one search engine. Reading it again replaces it, so nothing counts twice."""
        if source not in REG["sources"] or source not in self.sources:
            return "not_connected"
        if (_day(today) - _day(day)).days < REG["sources"][source]["late_days"]:
            return "too_early"
        kept = {}
        for r in self.sources[source].rows(day):
            q = " ".join(unicodedata.normalize("NFC", str(r.get("query", ""))).lower().split())
            n = (r.get("shown"), r.get("clicks"), r.get("position_tenths"))
            if r.get("page") not in self.pages or not q or private_words(q) or not all(_whole(x) for x in n) or n[1] > n[0] or n[0] == 0 or n[2] < 10:
                continue
            a = kept.setdefault((r["page"], q), [0, 0, 0])
            a[0] += n[0]
            a[1] += n[1]
            a[2] += n[2] * n[0]
        self.reports[(source, day)] = kept
        return "read"

    def receive(self, day, rows):
        """The host's totals of one day: [{page, lang, came_from, views}]. A repeat replaces the day; anything else in a row is dropped."""
        _day(day)
        box = {}
        for r in rows:
            k = (r.get("page"), r.get("lang"), r.get("came_from"))
            if k[0] in self.pages and k[1] in _LANGS and k[2] in REG["came_from"] and _whole(r.get("views")) and r["views"]:
                box[k] = box.get(k, 0) + r["views"]
        self.visits[day] = box
        return sum(box.values())

    def check_states(self, source, day):
        self.states[source] = {p: (day, s if s in REG["page_states"] else "unknown") for p in sorted(self.pages) for s in [self.sources[source].state(p)]}

    def tick(self, today):
        """Forgets days older than the months kept."""
        t = _day(today)
        first = f"{(t.year * 12 + t.month - 1 - REG['keep_months']) // 12:04d}-{(t.year * 12 + t.month - 1 - REG['keep_months']) % 12 + 1:02d}-01"
        self.reports = {k: v for k, v in self.reports.items() if k[1] >= first}
        self.visits = {k: v for k, v in self.visits.items() if k >= first}

    # ---- what staff see --------------------------------------------------------------------------------------------------
    def _sum(self, start, end, by, source=None):
        out = {}
        for (s, day), rows in self.reports.items():
            if start <= day <= end and source in (None, s):
                for k, (shown, clicks, weight) in rows.items():
                    a = out.setdefault(by(k), [0, 0, 0])
                    a[0] += shown
                    a[1] += clicks
                    a[2] += weight
        return out

    @staticmethod
    def _line(a):
        clicks = a[1] if a[1] >= MIN or a[1] == 0 else None
        return {"shown": a[0], "clicks": clicks, "click_share_bp": None if clicks is None else (clicks * 20000 + a[0]) // (2 * a[0]), "position_tenths": (2 * a[2] + a[0]) // (2 * a[0])}

    def by_page(self, start, end, source=None):
        return {k: self._line(a) for k, a in sorted(self._sum(start, end, lambda k: k[0], source).items(), key=lambda x: (-x[1][1], -x[1][0], x[0])) if a[0] >= MIN}

    def by_query(self, start, end, source=None):
        return {k: self._line(a) for k, a in sorted(self._sum(start, end, lambda k: k[1], source).items(), key=lambda x: (-x[1][1], -x[1][0], x[0])) if a[0] >= MIN}

    def came_from(self, start, end, page=None):
        parts = dict.fromkeys(REG["came_from"], 0)
        for day, box in self.visits.items():
            if start <= day <= end:
                for (p, _, c), n in box.items():
                    if page in (None, p):
                        parts[c] += n
        total = sum(parts.values())
        return {"total": total if total >= MIN or total == 0 else None, "parts": split(parts)}

    def days_read(self, start, end):
        return {s: sorted(d for x, d in self.reports if x == s and start <= d <= end) for s in self.sources}

    def to_look_at(self, end, built=None):
        """What a person should look at, each with its figures: a fall, many see it but few open it, two pages for one search,
        a page no search engine shows, a page left out. built gives each page's first day online."""
        n = WATCH["period_days"]
        e = _day(end)
        s, pe = e - dt.timedelta(n - 1), e - dt.timedelta(n)
        ps = pe - dt.timedelta(n - 1)
        iso = dt.date.isoformat
        now, before = self._sum(iso(s), end, lambda k: k[0]), self._sum(iso(ps), iso(pe), lambda k: k[0])
        out = []
        both = all(len(self.days_read(iso(a), iso(b))[x]) == n for a, b in ((s, e), (ps, pe)) for x in self.sources) and bool(self.sources)
        for p, a in before.items():
            c = now.get(p, [0, 0, 0])[1]
            if both and a[1] >= WATCH["fall_min_clicks"] and (a[1] - c) * 10000 >= WATCH["fall_bp"] * a[1]:
                out.append({"why": "fall", "page": p, "before": a[1], "now": c if c >= MIN or c == 0 else None})
        for p, a in now.items():
            if a[0] >= WATCH["few_clicks_min_shown"] and a[1] * 10000 < WATCH["few_clicks_bp"] * a[0] and a[2] <= WATCH["few_clicks_position_tenths"] * a[0]:
                out.append({"why": "few_clicks", "page": p, **self._line(a)})
        same = {}
        for (p, q), a in self._sum(iso(s), end, lambda k: k).items():
            if a[0] >= WATCH["same_search_min_shown"]:
                same.setdefault(q, []).append(p)
        out += [{"why": "same_search", "query": q, "pages": sorted(ps_)} for q, ps_ in sorted(same.items()) if len(ps_) > 1]
        for p, day in (built or {}).items():
            if p in self.pages and both and (e - _day(day)).days >= WATCH["not_seen_after_days"] and not now.get(p):
                out.append({"why": "not_seen", "page": p, "since": day})
        for src, got in self.states.items():
            out += [{"why": f"state_{st}", "page": p, "source": src, "on": day} for p, (day, st) in got.items() if st in ("left_out", "blocked", "error")]
        return sorted(out, key=lambda x: (x["why"], x.get("page", ""), x.get("query", "")))
