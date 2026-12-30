"""LynkHub in the cloud (build section 11): an app's page, the check before anyone may join, joining and trying, private offers, reviews,
leaving with proof that the data is gone, and what staff may do. It runs on LynkDev (services/developers.py), which keeps every permission;
the rules are core/hub.py and catalog/hub.v1.json. No event carries anybody's words, name or contact, only marks and numbers."""
import hashlib, json, secrets, time
from core import developers as D, hub as U

DAY, H = 86400, U.H
def _now(n): return time.time() if n is None else n
def _mark(text): return hashlib.sha256(text.encode()).hexdigest()


class Hub:
    def __init__(s, dev):
        s.dev, s.db, s.p = dev, dev.db, dev.p
        s.staff = lambda person: False                                            # the staff tools say who may look at apps (section 12); nobody until then
        s.runs = lambda business, person: s.p.shared.role(business, person) in ("owner", "manager")
        s.db.executescript("""
        create table if not exists hb_apps(app text primary key, state text, live text, draft text, mark text, looked_at real, version integer, by text, stopped_why text);
        create table if not exists hb_versions(app text, version integer, notes text, at real, primary key(app, version));
        create table if not exists hb_looks(app text, version integer, person text, answers text, ok integer, note text, at real, primary key(app, version, person));
        create table if not exists hb_invited(app text, business text, primary key(app, business));
        create table if not exists hb_joined(app text, business text, by text, at real, trial_ends real, told integer default 0, left real, price text, primary key(app, business));
        create table if not exists hb_offers(offer text primary key, app text, business text, price text, ends real, state text, by text, at real);
        create table if not exists hb_reviews(app text, business text, person text, stars integer, words text, at real, answer text, hidden text, primary key(app, business));
        create table if not exists hb_leaves(leave text primary key, app text, business text, at real, state text, tries integer, next_at real, done real, told integer default 0);
        create table if not exists hb_tests(app text primary key, leave text, answered real);
        create table if not exists hb_reports(report text primary key, app text, business text, why text, words text, at real, state text);
        create table if not exists hb_staff(n integer primary key autoincrement, app text, person text, what text, why text, note text, at real);
        create table if not exists hb_appeals(app text primary key, words text, at real, state text, by text);
        create table if not exists hb_seen(app text, day text, n integer, primary key(app, day));""")
        from services.hub_money import Money
        s.money = Money(s)
        from services.hub_care import HubCare
        from services.hub_copy import HubCopy
        s.copy = HubCopy(s)                                    # an app tried on a practice copy of the business, and the terms a business said yes to
        s.care = HubCare(s)                                    # what stands beside the list: saved, asked, helped, left, and the developer's totals
    def _row(s, app):
        r = s.db.execute("select state,live,draft,mark,looked_at,version,stopped_why from hb_apps where app=?", (app,)).fetchone()
        if not r: raise KeyError("this app has no page yet")
        return {"state": r[0], "live": json.loads(r[1]) if r[1] else None, "draft": json.loads(r[2]) if r[2] else None, "mark": r[3], "looked_at": r[4], "version": r[5], "why": r[6]}
    def _set(s, app, **f):
        s.db.execute(f"update hb_apps set {','.join(k + '=?' for k in f)} where app=?", (*f.values(), app)); s.db.commit()
    def _move(s, app, new, now, **f):
        old = s._row(app)["state"]
        if not U.may_move(old, new): raise ValueError(f"an app that is {old} cannot become {new}")
        s._set(app, state=new, **f); s.dev._fact("hub.app.state", now, app_id=app, state=new)
    def _tell(s, app, kind, ref="", **detail): s.dev._tell(s.dev._app(app), kind, ref or app, detail)
    def _person(s, person, app=None):
        if not s.staff(person): raise PermissionError("only LynkOmni's own reviewers do this")
        if app and s.dev.role(app, person): raise PermissionError("nobody looks at an app of their own")
    def _runs(s, business, person):
        if not s.runs(business, person): raise PermissionError("the owner or a manager does this")

    # ---- the app's page and its check
    def write(s, app, by, page, now=None):
        """The page as a draft. What everyone sees does not change until the draft goes through its check."""
        a = s.dev._need(app, by, "team"); page = {k: page.get(k) for k in ("name", "short", "long", "notes", "kind", "group", "seen_by", "privacy", "help", "permissions", "price", "leave_hook")} | ({"more": U.more_of(page["more"])} if page.get("more") else {})
        if a["own"]: raise ValueError("a business's own app needs no page: it is already joined")
        if s.db.execute("select 1 from hb_apps where app=?", (app,)).fetchone(): s._set(app, draft=json.dumps(page, ensure_ascii=False))
        else: s.db.execute("insert into hb_apps values(?,?,?,?,?,?,?,?,?)", (app, "draft", None, json.dumps(page, ensure_ascii=False), None, None, 0, by, None)); s.db.commit()
        return s.problems(app, by, now)
    def test_leave(s, app, by, now=None):
        """The leave notice, tried with a made-up business. The app answers it like a real one."""
        a, t = s.dev._need(app, by, "build"), _now(now); hook = s._leave_hook(app, s._row(app)["draft"] or {})
        if not hook: raise ValueError("choose the address that hears when a business leaves")
        leave = "lv_" + secrets.token_hex(8); s.db.execute("insert or replace into hb_tests values(?,?,null)", (app, leave)); s.db.commit()
        return leave, s._say_leave(hook, leave, "sample", t, False)
    def _leave_hook(s, app, page):
        try: h = s.dev._hook(page.get("leave_hook") or "")
        except KeyError: return None
        return h if h["app"] == app and h["state"] == "on" else None
    def _say_leave(s, hook, leave, business, t, live):
        body = json.dumps({"id": leave, "type": "BusinessLeft", "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t)), "business": business, "live": live, "delete_by": time.strftime("%Y-%m-%d", time.gmtime(t + H["leave"]["answer_days"] * DAY))}, separators=(",", ":"))
        got = s.dev._post(hook, leave, body, t); return type(got) is int and 200 <= got < 300
    def problems(s, app, by, now=None):
        """Everything that stands in the way, at once: the page itself and how the app did in practice."""
        a = s.dev._need(app, by, "read"); r, t = s._row(app), _now(now); page = r["draft"] or r["live"]; since = t - H["automatic"]["test_days"] * DAY
        bad = U.listing_problems(page, a["scopes"]) + (U.more_problems(page["more"]) + s._pictures(app, page["more"]) if page.get("more") else []); same = s.db.execute("select l.live from hb_apps l where l.app!=? and l.live is not null", (app,)).fetchall()
        if any(json.loads(x[0])["name"].strip().casefold() == str(page.get("name") or "").strip().casefold() for x in same): bad.append(["name", "taken"])
        if not s._leave_hook(app, page): bad.append(["leave_hook", "address"])
        good, wrong = s.db.execute("select coalesce(sum(status<400),0), coalesce(sum(status>=400),0) from dv_log where app=? and env='test' and at>?", (app, since)).fetchone()
        used = {x for (x,) in s.db.execute("select distinct scope from dv_log where app=? and status<400 and at>?", (app, since)).fetchall()} | {D.full(D.EVENTS[e]["api"], D.EVENTS[e]["scope"]) for (e,) in s.db.execute("select distinct n.type from dv_sends n join dv_hooks h on h.hook=n.hook where h.app=? and n.state='confirmed'", (app,)).fetchall()}
        x = s.db.execute("select answered from hb_tests where app=?", (app,)).fetchone()
        return bad + U.automatic({"good": good, "bad": wrong, "asked": a["scopes"], "used": used, "leave_answered": bool(x and x[0])})
    def _pictures(s, app, m):
        """Each picture is one this app sent in and the scan let through (services/images.py), named by its number."""
        ok = {kind: {i["id"] if isinstance(i, dict) else i for i in s.p.images.shown(app, kind, app)} for kind in ("logo", "app_screen")}
        return ([["logo", "choose"]] if m["logo"] and m["logo"] not in ok["logo"] else []) + ([["shots", "choose"]] if any(x["src"] not in ok["app_screen"] for x in m["shots"]) else [])
    def _known(s, person): return s.db.execute("select 1 from acct_idchecks where person=? and state='confirmed'", (person,)).fetchone() is not None
    def send(s, app, by, now=None):
        """Asks for the check. The owner is a known person or company (the licensed partner's identity check), and nothing is left to mend."""
        a = s.dev._need(app, by, "team"); r = s._row(app)
        if not r["draft"]: raise ValueError("there is nothing new to look at")
        if not s._known(a["owner"]): s.p.account.request_identity_check(a["owner"], "app_owner", now); raise PermissionError("identity_first")
        bad = s.problems(app, by, now)
        if bad: raise ValueError(json.dumps(bad))
        n = r["version"] + 1
        if r["live"] and U.looked_at(r["draft"], s.dev.rules.of(app, "on")) == r["mark"] and r["state"] == "listed" and _now(now) - r["looked_at"] < (H["people"]["again_after_days"] - 60) * DAY: return s._publish(app, r, n, now, r["looked_at"])      # only the words changed, and the check is still young
        if r["state"] == "removed": raise ValueError("this app was removed: appeal first")
        s.db.execute("delete from hb_looks where app=? and version=?", (app, n))
        if r["state"] in ("draft", "returned"): s._move(app, "sent", now)
        s._set(app, draft=json.dumps({**r["draft"], "sent": _now(now)}, ensure_ascii=False)); s.dev._fact("hub.app.sent", now, app_id=app, version=n, people=U.people_needed(a["scopes"])); return n
    def waiting(s, person):
        """The reviewers' list, the longest waiting first, each with the day it is due."""
        s._person(person); out = []
        for app, d in s.db.execute("select app,draft from hb_apps where draft is not null").fetchall():
            d = json.loads(d)
            if d.get("sent"): out.append({"app": app, "name": d["name"], "risk": U.risk(d["permissions"]), "people": U.people_needed(d["permissions"]), "due": d["sent"] + H["people"]["answer_days"] * DAY, "sent": d["sent"]})
        return sorted(out, key=lambda x: x["sent"])
    def look(s, app, person, answers, note="", now=None):
        """One reviewer's answers to every question. One no sends the app back with its reason; a yes counts once for each person."""
        s._person(person, app); r, t = s._row(app), _now(now); d = r["draft"]
        if not d or not d.get("sent"): raise ValueError("this app is not waiting for a check")
        if set(answers) != set(H["people"]["questions"]) or any(type(v) is not bool for v in answers.values()): raise ValueError("answer every question with yes or no")
        ok, n = all(answers.values()), r["version"] + 1
        if not ok and not note.strip(): raise ValueError("say what has to change")
        s.db.execute("insert or replace into hb_looks values(?,?,?,?,?,?,?)", (app, n, person, json.dumps(answers), int(ok), note[:1000], t)); s.db.commit()
        s.dev._fact("hub.app.looked", now, app_id=app, version=n, ok=ok)
        if r["state"] == "sent": s._move(app, "checking", now)
        if not ok:
            d.pop("sent"); s._set(app, draft=json.dumps(d, ensure_ascii=False))
            if s._row(app)["state"] == "checking": s._move(app, "returned", now)
            s._tell(app, "hub_returned", questions=[q for q, v in answers.items() if not v]); return "returned"
        if s.db.execute("select count(*) from hb_looks where app=? and version=? and ok=1", (app, n)).fetchone()[0] < U.people_needed(d["permissions"]): return "checking"
        return s._publish(app, r, n, now, t) and "listed"
    def _publish(s, app, r, n, now, looked):
        a, d = s.dev._app(app), {k: v for k, v in r["draft"].items() if k != "sent"}
        if set(d["permissions"]) != set(a["scopes"]): raise ValueError("the app's permissions changed since it was sent: send it again")
        s._set(app, live=json.dumps(d, ensure_ascii=False), draft=None, mark=U.looked_at(d, s.dev.rules.of(app, "on")), looked_at=looked, version=n)
        s.db.execute("insert into hb_versions values(?,?,?,?)", (app, n, d["notes"], _now(now))); s.db.commit()
        if s._row(app)["state"] == "checking" or r["why"] == "check_too_old": s._move(app, "listed", now, stopped_why=None)
        s._tell(app, "hub_listed", version=n); return n
    def current(s, app):
        """Is what runs still what was looked at? A new permission or automation closes nothing for those inside, but nobody new gets it."""
        r = s._row(app); a = s.dev._app(app); return bool(r["live"]) and set(a["scopes"]) == set(r["live"]["permissions"]) and U.looked_at(r["live"], s.dev.rules.of(app, "on")) == r["mark"]

    # ---- finding
    def _page(s, app, now=None, lang=None):
        r, t = s._row(app), _now(now); x = r["live"]; sc = sorted(x["permissions"]); given = [n for (n,) in s.db.execute("select stars from hb_reviews where app=? and hidden is null", (app,)).fetchall()]
        return {"app": app, **{k: x[k] for k in ("name", "short", "long", "kind", "group", "privacy", "help", "price")}, "about": " ".join(sc).replace(":", " ").replace(".", " "), "permissions": [{"scope": p, **x["permissions"][p], "changes": D.is_write(p), "about_people": U.personal(p)} for p in sc],
                **({k: v for k, v in x["more"].items() if k != "texts"} | {"written_in": sorted(x["more"]["texts"])} | (x["more"]["texts"].get(lang) or {}) if x.get("more") else {}), "risk": U.risk(sc), "looked_at": r["looked_at"], "look_covers": H["people"]["questions"], "version": r["version"], "stars": U.stars(given), "quality": not s.missing(app, t),
                "automations": [{"rule": z["rule"], "name": z["name"], "when": z["when"], "do": z["do"], "how": z["how"]} for z in s.dev.rules.of(app, "on") if (s.dev.rules._key(z["key_id"]) or (0, ""))[1] == "live"],
                "notes": [{"version": v, "notes": n, "at": at} for v, n, at in s.db.execute("select version,notes,at from hb_versions where app=? order by version desc", (app,)).fetchall()]}
    def find(s, words="", group=None, kind=None, business=None, now=None):
        """Everyone's list; an invited-only app shows only to the businesses it invited."""
        mine = {x for (x,) in s.db.execute("select app from hb_invited where business=?", (business,)).fetchall()} if business else set()
        apps = [app for app, live in s.db.execute("select app,live from hb_apps where state='listed' and live is not null").fetchall() if json.loads(live)["seen_by"] == "everyone" or app in mine]
        return U.find([s._page(a, now) for a in apps], words, group, kind)
    def page(s, app, business=None, now=None, lang=None):
        r, t = s._row(app), _now(now)
        if r["state"] not in ("listed", "paused") or not r["live"] or (r["live"]["seen_by"] == "invited" and not s._invited(app, business)): raise KeyError("there is no such app")
        s.db.execute("insert into hb_seen values(?,?,1) on conflict(app,day) do update set n=n+1", (app, time.strftime("%Y-%m-%d", time.gmtime(t)))); s.db.commit(); return s._page(app, t, lang)
    def _invited(s, app, business): return s.db.execute("select 1 from hb_invited where app=? and business=?", (app, business)).fetchone() is not None
    def invite(s, app, by, business): s.dev._need(app, by, "team"); s.db.execute("insert or ignore into hb_invited values(?,?)", (app, business)); s.db.commit()

    # ---- joining
    def may_join(s, business, app):
        """Why this business may not join now, or None. An app of its own needs no page."""
        a = s.dev._app(app)
        if a["own"]: return None if a["own"] == business else "not_yours"
        try: r = s._row(app)
        except KeyError: return "not_looked_at"
        if r["state"] != "listed": return "closed" if r["live"] else "not_looked_at"
        if r["live"]["seen_by"] == "invited" and not s._invited(app, business): return "not_invited"
        return None if s.current(app) else "changed"
    def in_(s, app, business): return s.db.execute("select 1 from hb_joined where app=? and business=? and left is null", (app, business)).fetchone() is not None
    def gate(s, business, app, scopes, now=None):
        """LynkDev asks this before it writes any permission down: only what was looked at is ever allowed, also for a business already in."""
        a = s.dev._app(app)
        if a["own"]: return
        try: live = s._row(app)["live"] or {"permissions": {}}
        except KeyError: live = {"permissions": {}}
        if not s.in_(app, business) or not set(scopes) <= set(live["permissions"]): raise PermissionError("join the app on LynkHub first: only what was looked at can be allowed")
    def join(s, business, app, by, scopes, price=None, now=None, trial=False, terms=None):
        """The owner or a manager says yes to each permission by name. What the app cannot work without has to be among them; the rest is their choice."""
        s._runs(business, by); why = s.may_join(business, app); t = _now(now)
        if why: raise PermissionError(why)
        page = s._row(app)["live"]; scopes = D.check_scopes(scopes); need = {x for x, v in page["permissions"].items() if v["needed"] and (not trial or not D.is_write(x))}
        if not set(scopes) <= set(page["permissions"]): raise D.ApiError("scope_missing")
        if need - set(scopes): raise ValueError("needed: " + ", ".join(sorted(need - set(scopes))))
        if trial and any(D.is_write(x) for x in scopes): raise ValueError("a trial only reads")
        old = s.db.execute("select trial_ends,left from hb_joined where app=? and business=?", (app, business)).fetchone()
        if trial and old: raise ValueError("this business has tried or joined it before")
        o = s.db.execute("select price from hb_offers where app=? and business=? and state='accepted' and ends>?", (app, business, t)).fetchone(); agreed = json.loads(o[0]) if o else page["price"]
        plans = [] if o else [{"cents": q["cents"], "period": q["period"]} for q in (page.get("more") or {}).get("plans", [])]
        if not trial and price in plans: agreed = price                          # one of the further plans, chosen as it is shown
        if not trial and agreed and price != agreed: raise ValueError("the price has to be agreed as it is shown")
        s.copy.terms(business, app, by, page, s._row(app)["version"], terms, t)
        s.db.execute("insert or replace into hb_joined values(?,?,?,?,?,0,null,?)", (app, business, by, t, t + H["trial"]["days"] * DAY if trial else None, json.dumps(agreed) if agreed and not trial else None)); s.db.commit()
        if not trial and s.db.execute("select 1 from hb_copies where app=? and business=?", (app, business)).fetchone(): s.copy.end(business, app, by, now)      # the real thing takes its place
        if old: s.dev.take_back(business, app, None, now)                         # joined again: only what is said yes to now
        s.dev.allow(business, app, scopes, by, now); s.dev._fact("hub.app.joined", now, app_id=app, trial=trial, scopes=scopes)
        return {"trial_ends": t + H["trial"]["days"] * DAY if trial else None, "price": None if trial else agreed, "charged": False}
    def join_many(s, businesses, app, by, scopes, price=None, now=None, terms=None):
        """One yes for every business of a group: all of them or none, and only those this person runs."""
        for b in businesses:
            s._runs(b, by); why = s.may_join(b, app)
            if why: raise PermissionError(f"{b}: {why}")
        return {b: s.join(b, app, by, scopes, price, now, terms=terms) for b in dict.fromkeys(businesses)}
    def joined(s, business):
        out = []
        for app, at, ends, price in s.db.execute("select app,at,trial_ends,price from hb_joined where business=? and left is null order by at", (business,)).fetchall():
            live = s._row(app)["live"]; out.append({"app": app, "name": live["name"], "since": at, "trial_ends": ends, "price": json.loads(price) if price else None, "waiting": sorted(set(live["permissions"]) - s.dev.allowed(business, app))})
        return out

    # ---- private offers
    def offer(s, app, by, business, price, days=30, now=None):
        s.dev._need(app, by, "team"); t = _now(now)
        if not U.price_ok(price): raise ValueError("a whole price for a month or a year")
        if not 1 <= days <= H["offers"]["longest_days"]: raise ValueError(f"1 to {H['offers']['longest_days']} days")
        if s.may_join(business, app) == "not_invited": s.invite(app, by, business)
        s.db.execute("update hb_offers set state='replaced' where app=? and business=? and state='open'", (app, business)); o = "of_" + secrets.token_hex(6)
        s.db.execute("insert into hb_offers values(?,?,?,?,?,?,?,?)", (o, app, business, json.dumps(price), t + days * DAY, "open", by, t)); s.db.commit(); return o
    def answer_offer(s, offer, by, yes, now=None):
        r = s.db.execute("select business,state,ends from hb_offers where offer=?", (offer,)).fetchone()
        if not r: raise KeyError("no such offer")
        s._runs(r[0], by)
        if r[1] != "open" or r[2] <= _now(now): raise ValueError("this offer is no longer open")
        s.db.execute("update hb_offers set state=? where offer=?", ("accepted" if yes else "declined", offer)); s.db.commit()
    def offers(s, business, now=None): return [dict(zip(("offer", "app", "price", "ends"), (o, a, json.loads(p), e))) for o, a, p, e in s.db.execute("select offer,app,price,ends from hb_offers where business=? and state='open' and ends>? order by at", (business, _now(now))).fetchall()]

    # ---- leaving
    def leave(s, business, app, by, now=None):
        """Everything stops at once; then the app is told to delete, and the business can see whether it did."""
        s._runs(business, by); return s._out(business, app, _now(now))
    def _out(s, business, app, t):
        if not s.in_(app, business): raise ValueError("this business is not in this app")
        s.db.execute("update hb_joined set left=? where app=? and business=?", (t, app, business))
        for r in s.dev.rules.of(app):
            if s.db.execute("select 1 from dv_rule_yes where rule=? and business=?", (r["rule"], business)).fetchone(): s.dev.rules.take_back(business, r["rule"], t)
        s.dev.take_back(business, app, None, t); leave = "lv_" + secrets.token_hex(8)
        s.db.execute("insert into hb_leaves values(?,?,?,?,?,?,?,?,0)", (leave, app, business, t, "waiting", 0, t, None)); s.db.commit(); s.money.give_back(app, business, t); s.dev._fact("hub.app.left", t, app_id=app, leave=leave); s._send_leaves(t); return leave
    def _send_leaves(s, t):
        for leave, app, business, at, tries in s.db.execute("select leave,app,business,at,tries from hb_leaves where state='waiting' and next_at<=?", (t,)).fetchall():
            r = s._row(app); hook = s._leave_hook(app, r["live"] or {}); ok = bool(hook) and s._say_leave(hook, leave, business, at, True); nxt = None if ok else D.next_try(at, tries + 1)
            s.db.execute("update hb_leaves set tries=tries+1, state=?, next_at=? where leave=?", ("told" if ok else "waiting", nxt if ok or nxt else t + DAY, leave))
        s.db.commit()
    def deleted(s, key, leave, now=None):
        """The app says, with its own key, that everything of this business is gone. The same answer serves the test before listing."""
        from core.secrethash import lookup_digest
        r = s.db.execute("select app,env from dv_keys where digest=? and stopped is null and ends>?", (lookup_digest(key or ""), _now(now))).fetchone(); t = _now(now)
        if not r: raise D.ApiError("bad_key")
        if s.db.execute("update hb_tests set answered=? where app=? and leave=?", (t, r[0], leave)).rowcount: s.db.commit(); return "tested"
        if r[1] != "live" or not s.db.execute("update hb_leaves set state='deleted', done=coalesce(done,?) where app=? and leave=?", (t, r[0], leave)).rowcount: raise D.ApiError("not_found")
        s.db.commit(); s.dev._fact("hub.app.deleted", now, app_id=r[0], leave=leave); x = s._row(r[0])
        if x["state"] == "paused" and x["why"] == "no_leave_answer" and not s.db.execute("select 1 from hb_leaves where app=? and state!='deleted' and told>=9", (r[0],)).fetchone(): s._move(r[0], "listed", now, stopped_why=None)      # it answered them all: open again
        return "deleted"
    def left(s, business):
        """What the business sees: each app it left, and whether that app said its data is gone, by which day."""
        return [{"app": a, "name": s._row(a)["live"]["name"], "left": at, "state": "late" if st != "deleted" and told >= 9 else "deleted" if st == "deleted" else "waiting", "deleted": done, "by": at + H["leave"]["answer_days"] * DAY}
                for a, at, st, done, told in s.db.execute("select app,at,state,done,told from hb_leaves where business=? order by at desc", (business,)).fetchall()]

    # ---- reviews
    def review(s, business, app, person, stars, words="", now=None):
        """One for each business, by its owner or a manager, after it really used the app; the same one can be changed. Never by the app's own team."""
        s._runs(business, person); t, R = _now(now), H["reviews"]; j = s.db.execute("select at,trial_ends from hb_joined where app=? and business=?", (app, business)).fetchone(); a = s.dev._app(app)
        if s.dev.role(app, person) or any(s.runs(business, x) for (x,) in s.db.execute("select person from dv_team where app=?", (app,)).fetchall()): raise PermissionError("the app's own people do not review it")
        if not j or t - j[0] < R["after_days"] * DAY or s.db.execute("select count(*) from dv_log where app=? and business=? and env='live' and status<400", (app, business)).fetchone()[0] < R["after_calls"]: raise ValueError("a review comes after a week of real use")
        if type(stars) is not int or not R["stars"][0] <= stars <= R["stars"][1] or len(words) > R["words"][1]: raise ValueError("1 to 5, and at most 1,000 characters")
        if U.REACH.search(words): raise ValueError("leave out email addresses, phone numbers and links")
        s.db.execute("insert into hb_reviews values(?,?,?,?,?,?,null,null) on conflict(app,business) do update set stars=excluded.stars, words=excluded.words, person=excluded.person, at=excluded.at, answer=null", (app, business, person, stars, words, t)); s.db.commit()
        s.dev._fact("hub.app.reviewed", now, app_id=app, stars=stars, words_mark=_mark(words) if words else None)
    def answer_review(s, app, by, business, words):
        s.dev._need(app, by, "team")
        if not 1 <= len(words.strip()) <= H["reviews"]["answer"][1]: raise ValueError("1 to 1,000 characters")
        if U.REACH.search(words): raise ValueError("leave out email addresses, phone numbers and links")
        if not s.db.execute("update hb_reviews set answer=? where app=? and business=?", (words, app, business)).rowcount: raise KeyError("no such review")
        s.db.commit()
    def reviews(s, app): return [dict(zip(("stars", "words", "at", "answer"), r)) for r in s.db.execute("select stars,words,at,answer from hb_reviews where app=? and hidden is null order by at desc", (app,)).fetchall()]
    def hide_review(s, app, business, person, why):
        """A person hides it for a reason of the rules, never because it is a bad one: the stars of a hidden review no longer count."""
        s._person(person, app)
        if why not in ("personal_details", "hate", "not_about_the_app", "false_use"): raise ValueError("choose a reason")
        s.db.execute("update hb_reviews set hidden=? where app=? and business=?", (why, app, business)); s._note(app, person, "review_hidden", why, "")

    # ---- figures
    def missing(s, app, now=None):
        t = _now(now); since = t - H["quality"]["days"] * DAY
        n, bad = s.db.execute("select count(*), coalesce(sum(status>=400),0) from dv_log where app=? and env='live' and at>?", (app, since)).fetchone()
        sent, ok = s.db.execute("select count(*), coalesce(sum(n.state='confirmed'),0) from dv_sends n join dv_hooks h on h.hook=n.hook where h.app=? and h.env='live' and n.state in ('confirmed','failed') and n.at>?", (app, since)).fetchone()
        late = s.db.execute("select count(*) from hb_leaves where app=? and state!='deleted' and at<?", (app, t - H["leave"]["answer_days"] * DAY)).fetchone()[0]
        return U.quality({"calls": n, "bad": bad, "notices": sent, "taken": ok, "stars": [x for (x,) in s.db.execute("select stars from hb_reviews where app=? and hidden is null", (app,)).fetchall()], "late_leaves": late})
    def figures(s, app, by, now=None):
        """The developer's own page: where the app stands, who is in, and what is missing for checked quality. Looks below 5 stay hidden."""
        s.dev._need(app, by, "read"); r, t = s._row(app), _now(now); one = lambda q, *a: s.db.execute(q, (app, *a)).fetchone()[0]
        looks = one("select coalesce(sum(n),0) from hb_seen where app=?")
        return {"state": r["state"], "why": r["why"], "version": r["version"], "looked_at": r["looked_at"], "looks": looks if looks >= 5 else None, "joined": one("select count(*) from hb_joined where app=? and left is null and trial_ends is null"), "trying": one("select count(*) from hb_joined where app=? and left is null and trial_ends is not null"),
                "left": one("select count(*) from hb_leaves where app=?"), "to_delete": one("select count(*) from hb_leaves where app=? and state!='deleted'"), "missing": s.missing(app, t),
                "returned": [{"question": q, "note": n} for a, n in s.db.execute("select answers,note from hb_looks where app=? and version=? and ok=0", (app, r["version"] + 1)).fetchall() for q, v in json.loads(a).items() if not v]}

    # ---- safety
    def report(s, business, app, person, why, words="", now=None):
        if why not in H["reports"]: raise ValueError("choose a reason")
        s._row(app); x = "rp_" + secrets.token_hex(6); s.db.execute("insert into hb_reports values(?,?,?,?,?,?,?)", (x, app, business, why, words[:1000], _now(now), "open")); s.db.commit(); s.dev._fact("hub.app.reported", now, app_id=app, why=why); return x
    def _note(s, app, person, what, why, note, now=None): s.db.execute("insert into hb_staff(app,person,what,why,note,at) values(?,?,?,?,?,?)", (app, person, what, why, note, _now(now))); s.db.commit()
    def close(s, app, person, why, note, now=None):
        """No new businesses, at once, by one reviewer with a reason. Those inside are not cut off."""
        s._person(person, app)
        if why not in H["staff"]["reasons"] or not note.strip(): raise ValueError("a reason and a note")
        s._move(app, "paused", now, stopped_why=why); s._note(app, person, "closed", why, note, now); s._tell(app, "hub_closed", why=why)
    def remove(s, app, person, why, note, now=None):
        """Two different people; then every permission of the app stops everywhere."""
        s._person(person, app); t = _now(now)
        if why not in H["staff"]["reasons"] or not note.strip(): raise ValueError("a reason and a note")
        first = s.db.execute("select person from hb_staff where app=? and what='remove_asked' and at>? order by n desc limit 1", (app, t - 7 * DAY)).fetchone()
        if not first: s._note(app, person, "remove_asked", why, note, now); return "waits_for_another"
        if first[0] == person: raise PermissionError("a second, different person removes an app")
        s._move(app, "removed", now, stopped_why=why); s._note(app, person, "removed", why, note, now)
        for (b,) in s.db.execute("select business from hb_joined where app=? and left is null", (app,)).fetchall(): s._out(b, app, t)
        s.copy.close(app, now)
        for r in s.dev.rules.of(app): s.dev.rules.set_state(r["rule"], s.dev._app(app)["owner"], "stopped", now)
        s._tell(app, "hub_removed", why=why); return "removed"
    def appeal(s, app, by, words, now=None):
        s.dev._need(app, by, "team"); r = s._row(app); t = _now(now); last = s.db.execute("select at from hb_staff where app=? and what in ('closed','removed') order by n desc limit 1", (app,)).fetchone()
        if r["state"] not in ("paused", "removed") or not last or t - last[0] > H["staff"]["appeal_days"] * DAY or not words.strip(): raise ValueError(f"an appeal comes within {H['staff']['appeal_days']} days of a decision, with its reasons")
        s.db.execute("insert or replace into hb_appeals values(?,?,?,?,?)", (app, words[:2000], t, "open", None)); s.db.commit()
    def decide_appeal(s, app, person, yes, note, now=None):
        """Somebody who took no part in the decision. A yes opens the app again; its businesses choose for themselves whether to come back."""
        s._person(person, app)
        if s.db.execute("select 1 from hb_staff where app=? and person=? and what in ('closed','remove_asked','removed')", (app, person)).fetchone(): raise PermissionError("somebody else decides an appeal")
        if not s.db.execute("update hb_appeals set state=?, by=? where app=? and state='open'", ("yes" if yes else "no", person, app)).rowcount: raise ValueError("no open appeal")
        s._note(app, person, "appeal_yes" if yes else "appeal_no", "", note, now)
        if yes: s._move(app, "listed", now, stopped_why=None)
        s._tell(app, "hub_appeal", yes=yes)

    # ---- the clock
    def tick(s, now=None):
        """Leave notices again, trials that end, answers that are late, and apps whose check is a year old."""
        t = _now(now); s._send_leaves(t); s.money.tick(t); s.care.tidy(t); s.copy.tidy(t)
        for app, b, ends, told in s.db.execute("select app,business,trial_ends,told from hb_joined where left is null and trial_ends is not null").fetchall():
            if ends <= t: s._out(b, app, t); s._say(b, "hub_trial_ended", app)
            elif not told and ends - t <= H["trial"]["tell_before_days"] * DAY: s.db.execute("update hb_joined set told=1 where app=? and business=?", (app, b)); s._say(b, "hub_trial_ends", app)
        for leave, app, b, at, told in s.db.execute("select leave,app,business,at,told from hb_leaves where state!='deleted' and told<9").fetchall():
            days = int((t - at) // DAY); n = sum(days >= x for x in H["leave"]["remind_days"])
            if days >= H["leave"]["answer_days"]:
                s.db.execute("update hb_leaves set told=9 where leave=?", (leave,)); s._say(b, "hub_leave_late", app)
                if s._row(app)["state"] == "listed": s._move(app, "paused", now, stopped_why="no_leave_answer"); s._note(app, "clock", "closed", "no_leave_answer", leave, now); s._tell(app, "hub_closed", why="no_leave_answer")
            elif n > told: s.db.execute("update hb_leaves set told=? where leave=?", (n, leave)); s._tell(app, "hub_delete_due", leave, days=H["leave"]["answer_days"] - days)
        for app, at in s.db.execute("select app,looked_at from hb_apps where state='listed'").fetchall():
            old = int((t - at) // DAY) - H["people"]["again_after_days"]
            if old >= H["people"]["grace_days"]: s._move(app, "paused", now, stopped_why="check_too_old"); s._note(app, "clock", "closed", "check_too_old", "", now); s._tell(app, "hub_closed", why="check_too_old")
            elif old >= 0 and s.dev._once(f"hub|again|{app}|{int(at)}"): s._tell(app, "hub_check_again", days=H["people"]["grace_days"] - old)
        s.db.commit()
    def _say(s, business, kind, app): s.dev.c.store.append(business, "server", "AlertSent", {"kind": kind, "ref": app, "detail": {"app": s._row(app)["live"]["name"]}, "by_automation": "lynkhub"})
