"""The one door between LynkLayout's pages and the cloud (section 8; blueprint 64.12.12): saved layouts, the layout in use, choosing again when a place is gone, and one order
with several sellers. The person and the business come from the signed-in session, never from the page. What only the payment partner, the clock or somebody at LynkOmni may say
is not here: a page can never confirm a payment, a refund or a decision. Every answer is {"ok": True, ...} or {"ok": False, "why": a short reason}; ts/src/layoutcloud.ts is
the page's side, and contract/vectors/layout-door.v1.json holds the two together (`python3 tools/layout_door_vectors.py` after a change)."""
import secrets
import time

from core import layouts as LY
from core import saved_layouts as SV
from core.locale import local_dt
from services.improvements import Table
from services.layout_links import LINKS
from services.layouts import Refused
from services.saved_layouts import large

WAYS = {"stalls": "E4", "fill": "E5e", "tmpl": "E6"}
BOOKS = 24                                                          # how many of the newest come with the list; an older one comes when it is opened


class LayoutDoor:
    def __init__(s, platform):
        s.p = platform; s.k = Table(platform.c.store.db, "ld_keys"); s.sold = lambda m, service, ref: []            # the places somebody has, by the service that sells them
        s.ref = lambda: f"o{secrets.token_hex(8)}"
        s.country = lambda who, m: s.p.c.profile(m).get("country")                                                    # where the host's account is, never what a page says
        s.name = lambda m: s.p.c.profile(m).get("name") or ""                                                         # a business's own trading name
        s.ops = {"list": s._list, "save": s._save, "open": s._open, "use": s._use, "drop": s._drop, "restore": s._restore, "file": s._file, "forever": s._forever, "stop": s._stop, "share": s._share, "end": s._end,
                 "put": s._put, "shown": s._shown, "lost": s._lost, "choose": s._choose, "offers": s._offers, "plans": s._plans, "replace": s._replace, "by_hand": s._by_hand, "make": s._make, "send": s._send, "see": s._see, "asked": s._asked, "reply": s._reply, "pay": s._pay, "cancel": s._cancel,
                 "withdraw": s._withdraw, "dispute": s._dispute, "answer": s._answer, "take": s._take, "outside": s._outside, "good": s._good, "earning": s._earning, "earn": s._earn, "earn_off": s._earn_off, "votes": s._votes, "links": s._links, "link": s._link,
                 "things": s._things, "thing": s._thing, "month": s._month, "hire": s._hire, "menu": s._menu, "offer": s._offer, "order": s._order, "mine": s._mine_orders, "bring": s._bring, "bring_step": s._bring_step}

    def public(s, op, a=None, now=None):
        """The family who got a link: no account, and nobody asks who they are. Only what stands behind the code of the link."""
        t = int(time.time() if now is None else now)
        try:
            if op == "look": return {"ok": True, **s.p.saved_layouts.look(a["code"], t)}
            if op == "vote": s.p.saved_layouts.vote(a["code"], a["who"], a["n"], t); return {"ok": True, **s.p.saved_layouts.look(a["code"], t)}
        except Refused as e: return {"ok": False, "why": e.why}
        except (KeyError, TypeError, ValueError, AttributeError): pass
        return {"ok": False, "why": "none"}

    def call(s, person, m, op, a=None, now=None):
        """m: the business this person works in now, or the person's own name for a private party."""
        t = int(time.time() if now is None else now); f = s.ops.get(op)
        if f is None or not isinstance(a or {}, dict): return {"ok": False, "why": "none"}
        try: return {"ok": True, **(f(person, m, a or {}, t) or {})}
        except Refused as e: return {"ok": False, "why": e.why, **({"places": e.places} if e.places else {})}
        except KeyError: return {"ok": False, "why": "none"}
        except (TypeError, ValueError, AttributeError): return {"ok": False, "why": "number"}

    # ---- somebody's own layouts
    def _list(s, who, m, a, t):
        S = s.p.saved_layouts; S._may(m, who); o = S._org(m, t); l = sorted((r for _, r in S.t.items() if r["m"] == m), key=lambda r: -r["last"]); out = []
        for n, r in enumerate(l):
            if S._state(r, o, t)["state"] == "purged": continue
            x = {k: r[k] for k in ("id", "name", "kind", "folder", "last", "event_end", "booked", "told7", "told1", "gone", "provider") if r.get(k)}
            out.append({**x, "needed": [*(r.get("needed") or []), *S.needed(m, r["id"])], "guests": bool(r["guests"]), **({"book": {**large(r["book"]), "guests": [], "at_table": {}}} if n < BOOKS else {})})
        return {"layouts": out, "org": {"tier": o["tier"], **{k: o[k] for k in ("lower", "forever", "ended") if o.get(k)}, "waits": bool(o.get("asked"))}, "cents": [S.cents(m, SV.price(o["tier"], y)) for y in (False, True)]}

    def _save(s, who, m, a, t):
        """key: the page's own word for this layout, so that the same save sent twice, after a bad connection, is one layout."""
        key = f"{m}|{str(a['key'])[:40]}"; had = s.k.get(key); i = a.get("id") or (had or {}).get("id"); S = s.p.saved_layouts
        if i is not None: S._item(m, i)
        i = S.save(m, who, a["book"], min(t, int(a.get("at") or t)), i, str(a.get("folder") or "")[:40]); s.k.put(key, {"id": i}); return {"id": i}

    def _open(s, who, m, a, t): return {"book": s.p.saved_layouts.use(m, who, a["id"], t)}

    def _use(s, who, m, a, t):
        """Used on the device, perhaps while it had no internet: the moment of the use counts, never a later one than now."""
        S = s.p.saved_layouts; S._may(m, who); S.used_offline(m, a["id"], min(t, int(a.get("at") or t)))

    def _drop(s, who, m, a, t): s.p.saved_layouts.drop(m, who, a["id"], t)
    def _restore(s, who, m, a, t): s.p.saved_layouts.restore(m, who, a["id"], t)
    def _file(s, who, m, a, t): s.p.saved_layouts.file(m, who, a["id"], str(a["folder"]))
    def _forever(s, who, m, a, t): return {"cents": s.p.saved_layouts.forever(m, who, a.get("yearly") is True, t)["cents"]}
    def _stop(s, who, m, a, t): s.p.saved_layouts.stop(m, who, t)
    def _share(s, who, m, a, t): return {"code": s.p.saved_layouts.share(m, who, list(a["ids"]), t)}
    def _end(s, who, m, a, t): s.p.saved_layouts.end(m, who, a["code"])

    # ---- the layout in use, and a place that is gone
    def _put(s, who, m, a, t): return {"version": s.p.layouts.use(m, a["service"], a["ref"], a["book"], who, s.sold(m, a["service"], a["ref"]), str(a.get("why") or ""), t, a.get("base"), a.get("keep"))}
    def _shown(s, who, m, a, t): return {"shown": s.p.layouts.shown(a.get("of") or m, a["service"], a["ref"])}

    def _lost(s, who, m, a, t):
        """What this person has to choose again: only their own, with the layout as it is now and what is taken in it. Nobody else's place is named as somebody's."""
        out = []
        for _, r in s.p.layouts.lost.items():
            if r["person"] == who and r["state"] == "waits": out.append({"id": r["id"], "service": r["service"], "places": r["places"], "taken": s._taken(r), "shown": s.p.layouts.shown(r["m"], r["service"], r["ref"])})
        return {"lost": out}

    def _taken(s, r): return sorted({*s.sold(r["m"], r["service"], r["ref"]), *(x for _, o in s.p.layouts.lost.items() if (o["m"], o["service"], o["ref"]) == (r["m"], r["service"], r["ref"]) for x in o["to"])})

    def _choose(s, who, m, a, t):
        r = s.p.layouts.lost.get(a["id"])
        if r is None or r["person"] != who: raise Refused("none")
        r = s.p.layouts.choose(who, a["id"], list(a.get("places") or []) or None, s._taken(r)); return {"state": r["state"], "to": r["to"]}

    # ---- one order with several sellers. The host is always the person who is signed in
    @staticmethod
    def _seen(o): return {"order": {"ref": o["ref"], "cur": o["cur"], "due": o["due"], "parts": [{k: p[k] for k in ("id", "earning", "seller", "amount", "pay", "free_until", "keep_bp", "of", "instead", "state", "owed", "back", "taken")} for p in o["parts"]]}}

    def _offers(s, who, m, a, t):
        """Who can do it on that day, in the usual order: what fits, how near, the price and how well rated. Each with its full price, and the part of an order it would be."""
        O, L = s.p.layout_orders, s.p.layout_sellers; day, last = a["day"], a.get("last") or a["day"]; days = last - day + 1; out = {"hall": [], "hire": [], "planner": [], "crew": []}; may = lambda x, e: x != m and O.verified(x, t) and s.p.layout_links.may(x, e) and (s.p.c.profile(x).get("currency") or a["cur"]) == a["cur"]  # noqa: E731
        put = lambda g, i, seller, price, rule, part, **x: out[g].append({"id": i, "seller": seller, "name": s.name(seller), "price": price, "free_days": rule[0], "keep_bp": rule[1], "parts": bool(O.splits(seller)), "metres": x.pop("metres", 0), "stars": x.pop("stars", 0), "part": {**part, "seller": seller}, **x})  # noqa: E731
        if not 1 <= days <= 60 or day < t // 86400: raise Refused("days")
        for i in O.halls(a["need"], day):
            h = O.h.get(i)
            if may(h["m"], "E2"): put("hall", i, h["m"], h["price"], (h["free_days"], h["keep_bp"]), {"earning": "E2", "hall": i}, metres=h["metres"], stars=h["stars"], most=h["most"])
        by = {}
        for n, x in enumerate((a.get("needs") or [])[:60]):
            seen = set()
            for y in s.p.supply.offers(x["item"], x["n"], day, last, x.get("size") or 0, t):
                if y["by"] not in seen and may(y["by"], "E1h") and y["thing"] not in by.get(y["by"], {}).get("things", {}): seen.add(y["by"]); q = by.setdefault(y["by"], {"things": {}, "has": [], "sum": 0}); q["things"][y["thing"]] = x["n"]; q["has"].append(n); q["sum"] += y["total"]
        for seller, q in sorted(by.items(), key=lambda x: (-len(x[1]["has"]), x[1]["sum"], x[0])): put("hire", seller, seller, q["sum"], (7, 0), {"earning": "E1h", "things": q["things"]}, has=q["has"])
        for k, r in L.t.items():
            if r["kind"] not in ("E7", "E15") or not r["on"] or not may(r["m"], r["kind"]): continue
            part = {"earning": r["kind"], "list": k, **({"people": a.get("people") or {}, "quarters": a.get("quarters") or 0} if r["kind"] == "E15" else {})}
            try: p = O.doors[r["kind"]]("price", {**part, "seller": r["m"], "id": "x"}, {"ref": "x", "day": day, "last": last, "need": a["need"], "at": t, "now": t})
            except Refused: p = None
            if p: put("planner" if r["kind"] == "E7" else "crew", k, r["m"], p["amount"], (p["free_days"], p["keep_bp"]), part)
        for g in ("planner", "crew"): out[g].sort(key=lambda x: (x["price"], x["id"]))
        return {"offers": {g: l[:20] for g, l in out.items()}}

    def _make(s, who, m, a, t):
        k = f"order|{who}|{str(a['key'])[:40]}"; had = s.k.get(k)
        if had: return s._see(who, m, {"ref": had["id"]}, t)                                                         # the same order sent twice
        ref = s.ref()
        parts = {i: {n: v for n, v in x.items() if n != "source"} for i, x in a["parts"].items()}                    # where a customer came from is not for the page to say
        lay = (m, a["layout"]) if a.get("layout") else None
        if lay: s.p.saved_layouts._may(m, who); s.p.saved_layouts._item(m, a["layout"])
        o = s.p.layout_orders.make(ref, who, a["day"], a["need"], str(a.get("area") or ""), parts, a["cur"], a.get("last"), lay, t); s.k.put(k, {"id": ref}); return s._seen(o)

    def _send(s, who, m, a, t): return s._seen(s.p.layout_orders.send(a["ref"], who, t))
    def _see(s, who, m, a, t):
        r = s.p.layout_orders._host(a["ref"], who); W = {p["id"]: s.p.layout_ways.a.get(f"{a['ref']}|{p['id']}") for p in r["order"]["parts"]}
        return {**s._seen(r["order"]), "talks": r.get("talks") or {}, "takes": {i: {"takes": [{k: x[k] for k in ("day", "amount", "how", "keep", "state")} for x in w["takes"]], "stopped": w["stopped"]} for i, w in W.items() if w}}

    def _asked(s, who, m, a, t):
        out = []
        for x in s.p.layout_orders.asked(m, who):
            ref, i = x["ref"].rsplit("|", 1); th = [(s.p.supply.x.get(k), n) for k, n in x["things"].items()]; out.append({**x, "things": [{"item": y["item"], "size": y["size"], "n": n} for y, n in th if y], "talk": (s.p.layout_orders._get(ref).get("talks") or {}).get(i)})
        return {"asked": out}

    def _reply(s, who, m, a, t): s.p.layout_orders.reply(m, who, a["ref"], a.get("share"), a.get("yes") is True, t)
    def _pay(s, who, m, a, t): return {"due": s.p.layout_orders.pay(a["ref"], who, a["seen"], t, s.country(who, m) or "", a.get("parts"), a.get("notice") is True), **s._see(who, m, a, t)}
    def _plans(s, who, m, a, t): s.p.layout_orders._host(a["ref"], who); return {"plans": s.p.layout_orders.plans(a["ref"], s.country(who, m), a.get("parts"), t)}
    def _by_hand(s, who, m, a, t): s.p.layout_orders._host(a["ref"], who); s.p.layout_ways.stop(f"{a['ref']}|{a['part']}", who)
    def _replace(s, who, m, a, t):
        r = s.p.layout_orders._host(a["ref"], who); new = f"n{len(r['extra']) + 1}"; return {**s._seen(s.p.layout_orders.replace(a["ref"], who, a["part"], new, {k: v for k, v in a["new"].items() if k != "source"}, t)), "id": new}

    def _cancel(s, who, m, a, t): return s._seen(s.p.layout_orders.cancel(a["ref"], who, a["part"], t))
    def _withdraw(s, who, m, a, t): return s._seen(s.p.layout_orders.withdraw(a["ref"], who, a["part"], t))
    def _dispute(s, who, m, a, t): return {"talk": s.p.layout_orders.dispute(a["ref"], who, a["part"], a["asks"], str(a.get("why") or ""), t)}
    def _answer(s, who, m, a, t): return {"talk": s.p.layout_orders.answer(a["ref"], m, who, a["part"], a["amount"], t)}
    def _take(s, who, m, a, t): return {"talk": s.p.layout_orders.take_offer(a["ref"], who, a["part"], t)}
    def _outside(s, who, m, a, t): s.p.layout_orders.outside(a["ref"], who, a["part"], t)
    def _good(s, who, m, a, t): return s._seen(s.p.layout_sellers.accept(a["ref"], who, a["part"], t))

    # ---- what a business earns with its own layout: each way off until it is switched on here
    def _made(s, who, m, i): s.p.layout_money._may(m, who); return large(s.p.saved_layouts._item(m, i)["book"])
    @staticmethod
    def _places(b, t):
        """Its places by their names, with the price of their section as the layout itself says it."""
        n, cost = LY.names(b, t), {x["id"]: x.get("price") or 0 for x in b["sections"]}
        return [(n[x["id"]], (cost.get(x["section"], 0) * LY.LAYOUTS["sofa_bp"] + 5000) // 10000 if x["mark"] == "sofa" else cost.get(x["section"], 0), x["mark"] == "wheelchair") for x in LY.places(b, t) if x["mark"] != "closed"]

    def _earning(s, who, m, a, t):
        """What is on for this layout, and how many were sold of it."""
        i = a["id"]; s._made(who, m, i); L, on = s.p.layout_sellers, {}
        for w in WAYS:
            r = L.t.get(f"{m}|{i}.{w}")
            if r is not None and r["on"]: on[w] = len(r["taken"]) if w != "tmpl" else sum(1 for _, o in s.p.layout_orders.o.items() for p in o["order"]["parts"] if o["extra"][p["id"]].get("list") == f"{m}|{i}.{w}" and p["state"] in ("booked", "done"))
        h = s.p.layout_orders.h.get(f"{m}|{i}")
        if h is not None and h.get("try"): on["hall"] = sum(1 for x in h["days"].values() if x[1] == "booked")
        if (s.p.layout_ads.h.get(m) or {}).get("on"): on["screen"] = 0
        return {"on": on, "fixed": s.p.layout_money._fixed(m) or {}}

    def _earn(s, who, m, a, t):
        i, w = a["id"], a["way"]; b, L, day = s._made(who, m, i), s.p.layout_sellers, a.get("day"); key = f"{i}.{w}"
        if w == "stalls": L.stalls(m, who, key, {n: c for n, c, _ in s._places(b, t) if c}, day, now=t)
        elif w == "fill":                                                                                       # for today, by the clock of the place itself
            now = local_dt(time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t)), s.p.c.profile(m).get("country")); hh, mm = divmod(int(a["until"]), 60); at = now.replace(hour=hh, minute=mm, second=0, microsecond=0)
            if at <= now: raise Refused("late")
            L.fill(m, who, key, "E5t" if b["kind"] == "restaurant" else "E5e", s._places(b, t), t // 86400, int(at.timestamp()), int(a.get("keep") or 0), t)
        elif w == "tmpl": L.template(m, who, key, b, a["price"], t)
        elif w == "hall": s.p.layout_orders.hall(m, who, i, {"most": LY.capacity(b, t), "w": a["w"], "h": a["h"], "price": a["price"], "free_days": a["free_days"], "keep_bp": a["keep_bp"], "try": True})
        elif w == "screen": s.p.layout_ads.host(m, who, True)
        else: raise Refused("none")
        return s._earning(who, m, a, t)

    def _earn_off(s, who, m, a, t):
        i, w = a["id"], a["way"]; s._made(who, m, i)
        if w in WAYS: s.p.layout_sellers.off(m, who, f"{i}.{w}")
        elif w == "screen": s.p.layout_ads.host(m, who, False)
        else:
            h = s.p.layout_orders.h.get(f"{m}|{i}")
            if h is None: raise Refused("none")
            h["try"] = False
        return s._earning(who, m, a, t)

    # ---- the family who looks and chooses, and what the layout works with
    def _votes(s, who, m, a, t): s.p.saved_layouts._may(m, who); return {"votes": s.p.saved_layouts.look(a["code"], t)["votes"]}
    def _links(s, who, m, a, t): s.p.saved_layouts._may(m, who); return {"off": [x for x in LINKS if not s.p.layout_links.on(m, x)]}
    def _link(s, who, m, a, t): s.p.layout_links.set(m, who, a["link"], a.get("on") is True); return s._links(who, m, a, t)

    # ---- food and drinks to a place
    def _menu(s, who, m, a, t): return {"menu": s.p.seat_orders.menu(a.get("of") or m, a["service"], a["ref"])}
    def _offer(s, who, m, a, t): s.p.seat_orders.offer(m, who, a["service"], a["ref"], a["items"]); return s._menu(who, m, {**a, "of": m}, t)
    def _order(s, who, m, a, t): return {"order": s.p.seat_orders.order(a["of"], a["service"], a["ref"], who, a["ticket"], a["want"], a["pay"], a["key"], t)}
    def _mine_orders(s, who, m, a, t): return {"orders": s.p.seat_orders.mine(who)}
    def _bring(s, who, m, a, t): return {"bring": s.p.seat_orders.bring(m, who, a["service"], a["ref"]), "sales": s.p.seat_orders.unsold(m, who, t)}
    def _bring_step(s, who, m, a, t): x = s.p.seat_orders.step(m, who, a["id"], a["to"], t); r = s._bring(who, m, a, t); return {**r, "sales": [*r["sales"], *([x] if x else [])]}

    # ---- the suppliers' calendar
    def _things(s, who, m, a, t): s.p.supply._may(m, who); return {"things": [{**x, "id": i.split("|", 1)[1]} for i, x in s.p.supply.x.items() if x["by"] == m]}
    def _thing(s, who, m, a, t): r = s.p.supply.put(m, who, a["thing"], t); return {"short": r["short"], **s._things(who, m, a, t)}
    def _hire(s, who, m, a, t):
        """The business's own customer, by phone or at the counter: promised for good at once, only while enough is free. key: the page's own word, so that it counts once."""
        s.p.supply._may(m, who); ref = f"{m}|own|{str(a['key'])[:40]}"; s.p.supply.hold(ref, f"{m}|{a['id']}", a["n"], a["from"], a["to"], t); s.p.supply.confirm(ref, t)
    def _month(s, who, m, a, t): s.p.supply._may(m, who); return {"days": [x["free"] for x in s.p.supply.month(f"{m}|{a['id']}", a["from"], int(a.get("days") or 31), t)]}
