"""The one door between LynkLayout's pages and the cloud (section 8; blueprint 64.12.12): saved layouts, the layout in use, choosing again when a place is gone, and one order
with several sellers. The person and the business come from the signed-in session, never from the page. What only the payment partner, the clock or somebody at LynkOmni may say
is not here: a page can never confirm a payment, a refund or a decision. Every answer is {"ok": True, ...} or {"ok": False, "why": a short reason}; ts/src/layoutcloud.ts is
the page's side, and contract/vectors/layout-door.v1.json holds the two together (`python3 tools/layout_door_vectors.py` after a change)."""
import secrets
import time

from core import saved_layouts as SV
from services.improvements import Table
from services.layouts import Refused
from services.saved_layouts import large

BOOKS = 24                                                          # how many of the newest come with the list; an older one comes when it is opened


class LayoutDoor:
    def __init__(s, platform):
        s.p = platform; s.k = Table(platform.c.store.db, "ld_keys"); s.sold = lambda m, service, ref: []            # the places somebody has, by the service that sells them
        s.ops = {"list": s._list, "save": s._save, "open": s._open, "use": s._use, "drop": s._drop, "restore": s._restore, "file": s._file, "forever": s._forever, "stop": s._stop, "share": s._share, "end": s._end,
                 "put": s._put, "shown": s._shown, "lost": s._lost, "choose": s._choose, "halls": s._halls, "make": s._make, "send": s._send, "see": s._see, "asked": s._asked, "reply": s._reply, "pay": s._pay, "cancel": s._cancel,
                 "withdraw": s._withdraw, "dispute": s._dispute, "answer": s._answer, "take": s._take, "outside": s._outside, "good": s._good}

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

    def _halls(s, who, m, a, t): return {"halls": [{"id": i, **{k: s.p.layout_orders.h.get(i)[k] for k in ("m", "most", "price", "metres", "stars", "free_days", "keep_bp")}} for i in s.p.layout_orders.halls(a["need"], a["day"])[:20]]}

    def _make(s, who, m, a, t):
        k = f"order|{who}|{str(a['key'])[:40]}"; had = s.k.get(k)
        if had: return s._see(who, m, {"ref": had["id"]}, t)                                                         # the same order sent twice
        ref = f"o{secrets.token_hex(8)}"
        parts = {i: {n: v for n, v in x.items() if n != "source"} for i, x in a["parts"].items()}                    # where a customer came from is not for the page to say
        lay = (m, a["layout"]) if a.get("layout") else None
        if lay: s.p.saved_layouts._may(m, who); s.p.saved_layouts._item(m, a["layout"])
        o = s.p.layout_orders.make(ref, who, a["day"], a["need"], str(a.get("area") or ""), parts, a["cur"], a.get("last"), lay, t); s.k.put(k, {"id": ref}); return s._seen(o)

    def _send(s, who, m, a, t): return s._seen(s.p.layout_orders.send(a["ref"], who, t))
    def _see(s, who, m, a, t): r = s.p.layout_orders._host(a["ref"], who); return {**s._seen(r["order"]), "talks": r.get("talks") or {}}
    def _asked(s, who, m, a, t): return {"asked": s.p.layout_orders.asked(m, who)}
    def _reply(s, who, m, a, t): s.p.layout_orders.reply(m, who, a["ref"], a.get("share"), a.get("yes") is True, t)
    def _pay(s, who, m, a, t): return {"due": s.p.layout_orders.pay(a["ref"], who, a["seen"], t, a.get("country"), a.get("parts"), a.get("notice") is True)}
    def _cancel(s, who, m, a, t): return s._seen(s.p.layout_orders.cancel(a["ref"], who, a["part"], t))
    def _withdraw(s, who, m, a, t): return s._seen(s.p.layout_orders.withdraw(a["ref"], who, a["part"], t))
    def _dispute(s, who, m, a, t): return {"talk": s.p.layout_orders.dispute(a["ref"], who, a["part"], a["asks"], str(a.get("why") or ""), t)}
    def _answer(s, who, m, a, t): return {"talk": s.p.layout_orders.answer(a["ref"], m, who, a["part"], a["amount"], t)}
    def _take(s, who, m, a, t): return {"talk": s.p.layout_orders.take_offer(a["ref"], who, a["part"], t)}
    def _outside(s, who, m, a, t): s.p.layout_orders.outside(a["ref"], who, a["part"], t)
    def _good(s, who, m, a, t): return s._seen(s.p.layout_sellers.accept(a["ref"], who, a["part"], t))
