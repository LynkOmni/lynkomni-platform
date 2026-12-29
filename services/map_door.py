"""The one door between LynkMap's pages and the cloud (MAP; section 7B; blueprint 120). The person and the business come from the signed-in session, never from the page; a person's own
map stands under their own name. What only a partner, the clock, a checker or somebody at LynkOmni may say is not here: a page never decides a correction, never confirms a name and
never answers for the traffic or weather partner. Every answer is {"ok": True, ...} or {"ok": False, "why": a short reason}. ts/src/mapcloud.ts is the page's side, and
contract/vectors/map-door.v1.json holds the two together (`python3 tools/map_door_vectors.py` after a change)."""
import time

from core import map_rules as R
from services.improvements import Table

WHY = {"name", "place", "kind", "hours", "offers", "not_shown", "plan_places", "plan_areas", "days", "nothing_to_look_for", "how_long", "people", "price", "currency", "points", "crossing", "too_small", "too_large", "colour", "many",
       "contact", "times", "twice", "late", "amount", "no such place", "state", "number"}


class MapDoor:
    def __init__(s, platform):
        s.p, s.m = platform, platform.map_cloud; s.keys = Table(platform.c.store.db, "map_keys")
        s.ops = {"list": ("look", s._list), "put": ("edit", s._put), "remove": ("edit", s._remove), "in_list": ("edit", s._in_list), "put_area": ("areas", s._put_area), "remove_area": ("areas", s._remove_area), "shop": ("edit", s._shop),
                 "link": ("look", s._link), "stop_links": ("edit", s._stop_links), "colour": ("", s._colour), "sites": ("", s._sites), "promise": ("", s._promise), "promise_ok": ("", s._promise_ok), "promise_end": ("", s._promise_end), "offers": ("look", s._offers),
                 "share": ("own", s._share), "i_am": ("own", s._i_am), "where": ("own", s._where), "fuel_tell": ("own", s._fuel_tell), "fuel_prices": ("own", s._fuel_prices), "shows_me": ("own", s._shows_me), "stop_me": ("own", s._stop_me), "speed": ("own", s._speed), "passed": ("own", s._passed), "report": ("own", s._report), "correct": ("own", s._correct), "say_name": ("own", s._say_name),
                 "busy": ("own", s._busy), "busy_agree": ("own", s._busy_agree), "card": ("edit", s._card), "list_link": ("edit", s._list_link), "list_off": ("edit", s._list_off), "list_may_add": ("edit", s._list_may_add), "list_vote": ("own", s._list_vote), "list_add": ("own", s._list_add), "list_note": ("own", s._list_note), "list_note_off": ("edit", s._list_note_off), "open_any": ("own", s._open_any), "fixes": ("own", s._fixes), "report_review": ("own", s._report_review)}

    def _role(s, who, m): return "owner" if who == m else s.p.shared.role(m, who)

    def call(s, person, m, op, a=None, now=None):
        """m: the business this person works in now, or the person's own name for a map of their own."""
        t = int(time.time() if now is None else now); need, f = s.ops.get(op, ("", None))
        if f is None or not isinstance(a or {}, dict): return {"ok": False, "why": "none"}
        if need not in ("", "own") and s._role(person, m) not in R.MAP["roles"][need]: return {"ok": False, "why": "not_allowed"}
        return s._answer(lambda: f(person, m, a or {}, t))

    def public(s, op, a=None, now=None):
        """Anybody who looks at the map, signed in or not: only what others chose to show."""
        t = int(time.time() if now is None else now); a = a or {}; M = s.m
        def area(): S, W, N, E = a["box"]; return (S, W, N, E)
        ops = {"look": lambda: {"shops": M.businesses(area()), "busy": M.busy_near(*area()), "news": M.news(t)}, "open": lambda: {"door": M.open_link(a["code"], t) or s._none()}, "fuel_prices": lambda: {"prices": M.fuel_prices(a["at"], a["fuel"], a["currency"], t)}, "open_any": lambda: {"thing": M.open_any(a["code"], t)}, "open_list": lambda: {"list": M.open_list(a["code"], t) or s._none()}, "shown": lambda: {"places": M.shown(a["owner"]), "colour": M.own(a["owner"])["colour"]},
               "deliver": lambda: {"area": s._price(M.deliver_to(a["owner"], a["at"], a.get("currency")))}, "names": lambda: {"changes": M.changes(int(a.get("after") or 0), limit=200)}, "exact": lambda: {"exact": M.exact(a["country"])}, "told": lambda: {"told": M.told(a["id"], a.get("lang"))}}
        return s._answer(ops[op]) if op in ops else {"ok": False, "why": "none"}

    def _answer(s, f):
        try: return {"ok": True, **(f() or {})}
        except PermissionError as e: return {"ok": False, "why": "plan" if str(e) == "plan" else "not_allowed"}
        except LookupError: return {"ok": False, "why": "none"}                                                          # a missing word of the page is a KeyError, which is one too
        except (ValueError, TypeError, AttributeError) as e: return {"ok": False, "why": str(e) if str(e) in WHY else "number"}

    @staticmethod
    def _none(): raise LookupError("none")
    @staticmethod
    def _price(x): return x and {k: x[k] for k in ("area_id", "kind", "name", "price_minor", "currency")}

    # ---- places, lists and areas
    def _list(s, who, m, a, t):
        M = s.m; edit = s._role(who, m) in R.MAP["roles"]["areas"]
        return {"tier": M._tier(m), "places": M.places(m), "areas": M.areas(m), "lists": M.lists(m), "own": M.own(m), **({"promises": [{k: r[k] for k in r if k != "by_digest"} for r in M.promises(m)]} if edit else {})}

    def _once(s, m, a, make):
        """key: the page's own word for a new thing, so that the same one sent twice, after a bad connection, is one thing."""
        k = f"{m}|{str(a['key'])[:40]}"; had = a.get("id") or (s.keys.get(k) or {}).get("id"); i = make(had); s.keys.put(k, {"id": i}); return i

    def _put(s, who, m, a, t):
        got = {}
        def make(i):
            x = s.m.put(m, a["kind"], a["name"], a["at"], str(a.get("landmark") or ""), a.get("public") is True, i, a.get("v") if i else None, min(t, int(a.get("t") or t)), a.get("more")); got.update(x); return x["place_id"]
        i = s._once(m, a, make); return {"id": i, "v": got["version"], **({"clash": got} if got.pop("clash", False) else {})}

    def _remove(s, who, m, a, t): s.m.remove(m, a["id"])
    def _in_list(s, who, m, a, t): s.m.in_list(m, a["name"], a["id"], a.get("on") is not False)
    def _put_area(s, who, m, a, t):
        got = {}
        def make(i): x = s.m.put_area(m, a["x"], i, t); got.update(x); return x["area_id"]
        return {"id": s._once(m, a, make), "v": got["version"]}
    def _remove_area(s, who, m, a, t): s.m.put_area(m, {"state": "off"}, a["id"], t)
    def _shop(s, who, m, a, t): return {"on": s.m.on_the_map(m, a["id"], a["offers"], a.get("hours"))}
    def _card(s, who, m, a, t): s.m.card(m, a["id"], a["card"])
    def _list_link(s, who, m, a, t): return s.m.list_link(m, a["name"], a.get("days"), a.get("may_add") is True, t)
    def _list_off(s, who, m, a, t): return {"n": s.m.list_off(m, a["name"])}
    def _list_may_add(s, who, m, a, t): s.m.list_may_add(m, a["name"], a["on"] is True)
    def _list_vote(s, who, m, a, t): s.m.list_vote(who, a["code"], a["item"], a.get("on") is not False, t)
    def _list_add(s, who, m, a, t): return {"id": s.m.list_add(who, s._name(who, a), a["code"], str(a["name"]), a["at"], str(a.get("landmark") or ""), t)}
    def _list_note(s, who, m, a, t): s.m.list_note(who, s._name(who, a), a["code"], a["item"], a.get("text") or "", t)
    def _list_note_off(s, who, m, a, t): s.m.list_note_off(m, a["id"])
    def _name(s, who, a):
        """The name others see beside a note or a place: the account's own, never one the page sends for somebody else."""
        n = s.p.account.shown_as(who); return n["name"] if n else str(a.get("shown") or who)
    def _fuel_tell(s, who, m, a, t): s.m.fuel_tell(who, a["at"], a["fuel"], a["minor"], a["currency"], t)
    def _fuel_prices(s, who, m, a, t): return {"prices": s.m.fuel_prices(a["at"], a["fuel"], a["currency"], t)}
    def _shows_me(s, who, m, a, t): return {"people": s.m.shows_me(who, t)}
    def _open_any(s, who, m, a, t): return {"thing": s.m.open_any(a["code"], t, who)}
    def _fixes(s, who, m, a, t): return {"fixes": s.m.fixes(who)}
    def _link(s, who, m, a, t): return s.m.link(m, a["id"], a.get("days"), t)
    def _stop_links(s, who, m, a, t): return {"n": s.m.stop_links(m, a["id"])}
    # ---- the organisation's own look and its promises: the cloud asks for an owner or a manager itself
    def _colour(s, who, m, a, t): s.m.own_look(m, who, a["colour"])
    def _sites(s, who, m, a, t): r = s.m.own_sites(m, who, list(a["sites"])); return r if r["ok"] else s._bad(r)
    @staticmethod
    def _bad(r): return {"ok": False, "why": "site", "bad": r["bad"]}
    def _promise(s, who, m, a, t): return {"id": s.m.promise(m, who, a["late_min"], a["kind"], a.get("minor") or 0, str(a.get("currency") or ""), a.get("most") or 0, now=t)}
    def _promise_ok(s, who, m, a, t): s.m.promise_approve(m, who, a["id"], t)
    def _promise_end(s, who, m, a, t): s.m.promise_end(m, who, a["id"], t)
    def _offers(s, who, m, a, t): return {"offers": s.m.offers(m)}
    # ---- the person alone, whichever business they work in now
    def _share(s, who, m, a, t): return s.m.share_me(who, list(a["people"]), a["seconds"], t)
    def _i_am(s, who, m, a, t): return {"on": s.m.i_am(who, a["id"], a["at"], t)}
    def _where(s, who, m, a, t): return {"where": s.m.where_is(who, a["id"], t)}
    def _stop_me(s, who, m, a, t): return {"n": s.m.stop_me(who, a["id"])}
    def _speed(s, who, m, a, t): s.m.share_speed(who, a["on"] is True)
    def _passed(s, who, m, a, t): s.m.passed(who, a["road"], a["on"], a["mode"], a["mms"], t)
    def _report(s, who, m, a, t): s.m.report(who, a["road"], a["kind"], a.get("gone") is True, False, t)
    def _correct(s, who, m, a, t): s.m.correct(who, a["target"], a["kind"], a["words"], t)
    def _say_name(s, who, m, a, t): s.m.say_name(a["place"], a["lang"], a["text"], "people", who, now=t)
    def _report_review(s, who, m, a, t): return {"new": s.p.market.report_review(str(a["review"]), a["why"], who, t)}
    def _busy(s, who, m, a, t): return {"id": s.m.busy_tell(who, a["kind"], a["at"], a["name"], a.get("weekdays") or (), a.get("date") or "", a.get("month_day") or 0, a.get("from") or 0, a.get("to", 1440), m if m != who and s._role(who, m) in R.MAP["remedy"]["who"] else None)}
    def _busy_agree(s, who, m, a, t): s.m.busy_agree(who, a["id"])
