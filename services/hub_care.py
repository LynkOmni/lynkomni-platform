"""Beside LynkHub's list in the cloud (build section 11; the page's own copy is ts/src/hubcare.ts; rules in catalog/hub.v1.json care): what a
business saved and asks, how a review helps, why a business left, and what the developer sees of it. The developer gets totals; a searched word
shows from 5 searches and a reason from 5 businesses, never who, and words are forgotten after the days the figures cover."""
import re, secrets, time

from core import developers as D, hub as U

C, DAY = U.H["care"], 86400


def _day(t): return time.strftime("%Y-%m-%d", time.gmtime(t))
def _len(text, lo_hi): return lo_hi[0] <= len(text.strip()) <= lo_hi[1]
def seek(pages, works=None, risk=None, price=None, stars=False, quality=False, sort="fit"):
    """The list after every choice of the person, in the order chosen. Money never moves it."""
    if sort not in C["sorts"]: raise ValueError("choose one of the listed orders")
    out = [p for p in pages if (not works or any(x["scope"].split(":")[0] == works for x in p["permissions"])) and (not risk or p["risk"] == risk) and (not price or (price == "free") == (p["price"] is None))
           and (not stars or (p["stars"]["tenths"] or 0) >= C["stars_at_least"]) and (not quality or p["quality"])]
    name = lambda p: p["name"].lower()
    return sorted(out, key={"newest": lambda p: (-(p["notes"][0]["at"] if p["notes"] else 0), name(p)), "stars": lambda p: (-(p["stars"]["tenths"] if p["stars"]["tenths"] is not None else -1), -p["stars"]["reviews"], name(p)), "name": name}[sort]) if sort != "fit" else out


class HubCare:
    def __init__(s, hub):
        s.h, s.db = hub, hub.db
        s.db.executescript("""create table if not exists hb_saved(business text, app text, at real, primary key(business, app));
        create table if not exists hb_asks(ask text primary key, app text, business text, person text, words text, at real, answer text, answered real);
        create table if not exists hb_helped(app text, writer text, business text, primary key(app, writer, business));
        create table if not exists hb_words(app text, word text, day text, n integer, primary key(app, word, day));
        create table if not exists hb_listed(app text, day text, n integer, primary key(app, day));
        create table if not exists hb_because(app text, reason text, at real);""")

    # ---- the business
    def keep(s, business, app, by, yes=True, now=None):
        s.h._runs(business, by); s.h._row(app); s.db.execute("delete from hb_saved where business=? and app=?", (business, app))
        if yes: s.db.execute("insert into hb_saved values(?,?,?)", (business, app, s.h.dev.now(now)))
        s.db.commit()
    def kept(s, business, now=None): seen = {p["app"]: p for p in s.h.find(business=business, now=now)}; return [seen[a] for (a,) in s.db.execute("select app from hb_saved where business=? order by at", (business,)).fetchall() if a in seen]
    def suits(s, business, now=None):
        """Apps not joined yet that need only services this business already lets an app read."""
        has = {x.split(":")[0] for j in s.h.joined(business) for x in s.h.dev.allowed(business, j["app"])}
        return [p for p in s.h.find(business=business, now=now) if not s.h.in_(p["app"], business) and all(x["scope"].split(":")[0] in has for x in p["permissions"] if x["needed"])][:3] if has else []
    def change(s, business, app, by, scopes, now=None):
        """What a business inside lets the app do from now on. What the app needs stays; without it the business leaves."""
        s.h._runs(business, by)
        if not s.h.in_(app, business): raise ValueError("this business is not in this app")
        page, trial = s.h._row(app)["live"]["permissions"], s.db.execute("select trial_ends from hb_joined where app=? and business=?", (app, business)).fetchone()[0] is not None; want, had = set(D.check_scopes(scopes)), set(s.h.dev.allowed(business, app))
        if trial and any(D.is_write(x) for x in want): raise ValueError("a trial only reads")
        need = {x for x, v in page.items() if v["needed"] and not (trial and D.is_write(x))} - want
        if need: raise ValueError("needed: " + ", ".join(sorted(need)))
        if want - had: s.h.dev.allow(business, app, sorted(want - had), by, now)
        if had - want: s.h.dev.take_back(business, app, sorted(had - want), now)
    def ask(s, business, app, person, words, now=None):
        """A question only this business and the developer see."""
        s.h._runs(business, person); q = C["questions"]
        if not s.h._row(app)["live"]: raise KeyError("there is no such app")
        if not _len(words, q["words"]): raise ValueError(f"{q['words'][0]} to {q['words'][1]} characters")
        if s.db.execute("select count(*) from hb_asks where app=? and business=? and answered is null", (app, business)).fetchone()[0] >= q["open_at_once"]: raise ValueError(f"at most {q['open_at_once']} questions wait at once")
        a = "hq_" + secrets.token_hex(6); s.db.execute("insert into hb_asks values(?,?,?,?,?,?,null,null)", (a, app, business, person, words.strip(), s.h.dev.now(now))); s.db.commit(); s.h._tell(app, "hub_question", a); return a
    def asked(s, business, app): return [dict(zip(("ask", "words", "at", "answer", "answered"), r)) for r in s.db.execute("select ask,words,at,answer,answered from hb_asks where business=? and app=? order by at desc", (business, app))]
    def because(s, app, reason):
        """Asked once when a business leaves, never required, kept without the business."""
        if reason not in C["left_because"]: raise ValueError("choose a reason")
        s.db.execute("insert into hb_because values(?,?,?)", (app, reason, s.h.dev.now())); s.db.commit()

    # ---- reviews
    def help(s, app, writer, business, by, yes=True):
        s.h._runs(business, by)
        if writer == business: raise PermissionError("nobody marks their own review")
        if not s.db.execute("select 1 from hb_reviews where app=? and business=? and hidden is null", (app, writer)).fetchone(): raise KeyError("no such review")
        s.db.execute("insert or ignore into hb_helped values(?,?,?)" if yes else "delete from hb_helped where app=? and writer=? and business=?", (app, writer, business)); s.db.commit()
    def reviews(s, app, stars=None):
        """What helped most first; each with the days the app had been in use. Never which business wrote it."""
        out = []
        for b, n, words, at, answer, joined in s.db.execute("select r.business,r.stars,r.words,r.at,r.answer,j.at from hb_reviews r left join hb_joined j on j.app=r.app and j.business=r.business where r.app=? and r.hidden is null", (app,)):
            if not stars or n == stars: out.append({"stars": n, "words": words, "at": at, "answer": answer, "used_days": max(0, int((at - joined) // DAY)) if joined else None, "helped": s.db.execute("select count(*) from hb_helped where app=? and writer=?", (app, b)).fetchone()[0]})
        return sorted(out, key=lambda r: (-r["helped"], -r["at"]))
    def spread(s, app): d = dict(s.db.execute("select stars,count(*) from hb_reviews where app=? and hidden is null group by stars", (app,)).fetchall()); return [(n, d.get(n, 0)) for n in (5, 4, 3, 2, 1)]
    def take_away(s, app, business, by):
        s.h._runs(business, by)
        if not s.db.execute("delete from hb_reviews where app=? and business=? and hidden is null", (app, business)).rowcount: raise KeyError("no such review")
        s.db.execute("delete from hb_helped where app=? and writer=?", (app, business)); s.db.commit()

    # ---- the developer
    def picture(s, app, by, kind, data, ask=False):
        """The app's logo or a picture of one of its screens: every picture rule, then the scan, before anyone sees it. Its number goes into the page."""
        s.h.dev._need(app, by, "team")
        if kind not in ("logo", "app_screen"): raise ValueError("the logo, or a picture of a screen")
        return s.h.p.images.add(app, kind, data, for_id=app, ask_for_check=ask)
    def answer(s, ask, by, words, now=None):
        r = s.db.execute("select app,business from hb_asks where ask=?", (ask,)).fetchone()
        if not r: raise KeyError("no such question")
        s.h.dev._need(r[0], by, "team")
        if not _len(words, C["questions"]["answer"]): raise ValueError(f"1 to {C['questions']['answer'][1]} characters")
        s.db.execute("update hb_asks set answer=?, answered=? where ask=?", (words.strip(), s.h.dev.now(now), ask)); s.db.commit(); s.h._say(r[1], "hub_answered", r[0])
    def questions(s, app, by): s.h.dev._need(app, by, "read"); return [dict(zip(("ask", "business", "words", "at", "answer", "answered"), r)) for r in s.db.execute("select ask,business,words,at,answer,answered from hb_asks where app=? order by at desc", (app,))]
    def uninvite(s, app, by, business):
        """No new join by that business; one that is inside stays inside."""
        s.h.dev._need(app, by, "team"); s.db.execute("delete from hb_invited where app=? and business=?", (app, business)); s.db.commit()
    def rest(s, app, by, yes, now=None):
        """The developer closes the app to new businesses, or opens it again; only what the developer closed may the developer open."""
        s.h.dev._need(app, by, "team"); r = s.h._row(app)
        if yes: s.h._move(app, "paused", now, stopped_why="by_developer")
        elif r["state"] != "paused" or r["why"] != "by_developer": raise PermissionError("the developer did not close it")
        else: s.h._move(app, "listed", now, stopped_why=None)
    def inside(s, app, by): s.h.dev._need(app, by, "read"); return [dict(zip(("business", "since", "trial_ends"), r)) for r in s.db.execute("select business,at,trial_ends from hb_joined where app=? and left is null order by at", (app,))]
    def listed(s, pages, words="", now=None):
        """The list was shown: a total for each app, and each searched word of the apps it found."""
        d = _day(s.h.dev.now(now)); found = {w for w in re.findall(r"\w+", words.lower()) if len(w) > 1}
        for p in pages:
            s.db.execute("insert into hb_listed values(?,?,1) on conflict(app,day) do update set n=n+1", (p["app"], d))
            for w in found: s.db.execute("insert into hb_words values(?,?,?,1) on conflict(app,word,day) do update set n=n+1", (p["app"], w[:40], d))
        s.db.commit()
    def figures(s, app, by, now=None, days=None):
        """Totals over the days asked for; each day by itself too, so the developer sees what a change did. Words cover 30 days at most."""
        if days not in (None, *C["periods"]): raise ValueError("choose one of the listed times")
        s.h.dev._need(app, by, "read"); since = _day(s.h.dev.now(now) - ((days or C["figures_days"]) - 1) * DAY); n = lambda t: s.db.execute(f"select coalesce(sum(n),0) from {t} where app=? and day>=?", (app, since)).fetchone()[0]
        return {"days": {t: dict(s.db.execute(f"select day,n from {q} where app=? and day>=? order by day", (app, since)).fetchall()) for t, q in (("list", "hb_listed"), ("open", "hb_seen"))}, "list": n("hb_listed"), "open": n("hb_seen"), "words": [{"word": w, "n": k} for w, k in s.db.execute("select word,sum(n) k from hb_words where app=? and day>=? group by word having k>=? order by k desc, word limit 10", (app, since, C["words_from"]))],
                "reasons": [{"reason": r, "n": k} for r, k in s.db.execute("select reason,count(*) k from hb_because where app=? group by reason having k>=? order by k desc, reason", (app, C["reasons_from"]))]}
    def tidy(s, t): s.db.execute("delete from hb_words where day<?", (_day(t - (C["figures_days"] - 1) * DAY),)); s.db.execute("delete from hb_asks where at<?", (t - C["questions"]["keep_days"] * DAY,)); s.db.commit()
