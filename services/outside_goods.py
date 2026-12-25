"""Goods from other sales channels (LynkAPI, build section 11): an online shop or another system sends new and changed products, and holds stock while
its customer pays. The till stays the one who writes a product: the cloud keeps what was sent, any till of the business takes it with its next sync
and writes the ordinary product event, marked with the request's own number (intake_id). Until then it is shown as waiting, never as done. What a
person changed at a till after the request came stays as that person left it. A sale at the counter is never stopped by a hold."""
import json, time

from contract.tools.validate_contract import uuid7
from core.api_fields import product_says
from core.regions import business_currency
from core.reservations import Reservations

FIELDS = ("name", "unit", "price", "barcode", "sku", "track_stock")


class OutsideGoods:
    def __init__(s, platform):
        s.p, s.db, s.res = platform, platform.c.store.db, {}
        s.db.execute("create table if not exists og_sent(id text primary key, business text, product text, new int, fields text, at real, done real)")
        s.db.execute("create table if not exists og_holds(id text primary key, business text, product text, qty int, ref text, ends real, state text)")
        platform.c.store.observers.append(s._heard)

    # ---- products
    def _heard(s, m, type_, payload, ts):
        if type_ in ("ProductCreated", "ProductUpdated") and payload.get("intake_id"): s.db.execute("update og_sent set done=? where id=? and business=? and done is null", (time.time(), payload["intake_id"], m))
    def _waiting(s, m, product=None):
        return [{"id": r[0], "product": r[1], "new": bool(r[2]), "fields": json.loads(r[3]), "at": r[4]} for r in s.db.execute("select id,product,new,fields,at from og_sent where business=? and done is null" + (" and product=?" if product else "") + " order by rowid", (m, product) if product else (m,))]
    def currency(s, m): b = s.p.c.profile(m) or {}; return business_currency(b.get("currency"), b.get("country"))
    def known(s, m):
        """Every product as the tills wrote it, with what waits on top: id -> its fields, whether something waits and its version at the tills."""
        out = {}
        for e in s.p.c.store.of(m, "ProductCreated", "ProductUpdated", "ProductArchived"):
            x, i = e["payload"], e["payload"]["product_id"]
            if e["type"] == "ProductCreated": out[i] = {**{k: x.get(k) for k in FIELDS}, "currency": x["currency"], "version": 1, "archived": False, "waiting": False, "at": e["ts"], "changed": {}}
            elif i in out:
                r = out[i]; r["version"] += 1; r["at"] = e["ts"]
                if e["type"] == "ProductArchived": r["archived"] = True
                else: r.update({k: v for k, v in x["changes"].items() if k in FIELDS}); r["changed"].update({k: e["ts"] for k in x["changes"]})
        for w in s._waiting(m):
            if w["new"]: out[w["product"]] = {**{k: w["fields"].get(k) for k in FIELDS}, "currency": s.currency(m), "version": 0, "archived": False, "waiting": True, "at": _iso(w["at"]), "changed": {}}
            elif w["product"] in out: out[w["product"]].update({**s._still(out[w["product"]], w), "waiting": True, "at": _iso(w["at"])})
        return out
    @staticmethod
    def _still(r, w): return {k: v for k, v in w["fields"].items() if r["changed"].get(k, "") <= _iso(w["at"])}
    def send(s, m, fields, product=None, now=None):
        """A new product, or changes to one the business has. Refused in full words before anything is kept."""
        have = s.known(m)
        if product is not None and (product not in have or have[product]["archived"]): raise KeyError("there is no such record")
        f = {k: v for k, v in fields.items() if v is not None}; full = {**({k: have[product][k] for k in FIELDS} if product else {"unit": "piece", "track_stock": True}), **f}; why = product_says(full)
        if not why and full.get("barcode") and any(i != product and not r["archived"] and r["barcode"] == full["barcode"] for i, r in have.items()): why = "another product has this barcode"
        if why: raise ValueError(why)
        i = product or uuid7(); s.db.execute("insert into og_sent values(?,?,?,?,?,?,null)", (uuid7(), m, i, product is None, json.dumps(f if product else {k: v for k, v in full.items() if v is not None}, ensure_ascii=False), time.time() if now is None else now)); s.db.commit()
        return i
    def for_till(s, m, most=100):
        """What a till writes with its next sync, in its order: ready events, each once. The till signs and sends them like its own."""
        out, r = [], {}
        have = {}
        for e in s.p.c.store.of(m, "ProductCreated", "ProductUpdated", "ProductArchived"):
            x, i = e["payload"], e["payload"]["product_id"]; h = have.setdefault(i, {"version": 0, "changed": {}, "gone": False}); h["version"] += 1; h["gone"] = h["gone"] or e["type"] == "ProductArchived"; h["changed"].update({k: e["ts"] for k in x.get("changes", {})})
        for w in s._waiting(m)[:most]:
            i = w["product"]; h = have.setdefault(i, {"version": 0, "changed": {}, "gone": False})
            if w["new"]:
                if h["version"]: s._drop(w["id"]); continue
                out.append(["ProductCreated", {"product_id": i, **w["fields"], "currency": s.currency(m), "intake_id": w["id"]}])
            else:
                left = s._still(h, w)
                if h["gone"] or not left: s._drop(w["id"]); continue                 # taken off sale, or a person at the till said otherwise since
                out.append(["ProductUpdated", {"product_id": i, "base_version": h["version"], "changes": left, "intake_id": w["id"]}])
            h["version"] += 1
        s.db.commit(); return out
    def _drop(s, id_): s.db.execute("update og_sent set done=? where id=?", (time.time(), id_))

    # ---- holds
    def _r(s, m, now):
        if m not in s.res:
            r = s.res[m] = Reservations(lambda t, x: s.p.cloud.signal(m, t, x, now=s._at))
            for i, p, q, ref, ends, state in s.db.execute("select id,product,qty,ref,ends,state from og_holds where business=? and state='held'", (m,)): r.holds[i] = {"product": p, "qty_milli": q, "order": ref, "expires_at": ends, "state": state}
        s._at = now
        for i in s.res[m].expire(now): s._keep(m, i)
        return s.res[m]
    def _keep(s, m, i): h = s.res[m].holds[i]; s.db.execute("insert or replace into og_holds values(?,?,?,?,?,?,?)", (i, m, h["product"], h["qty_milli"], h["order"], h["expires_at"], h["state"])); s.db.commit()
    def hold(s, m, product, qty, ref, on_hand, now=None):
        """Free stock kept for a customer who is paying somewhere else, for 15 minutes. The same order and product again is the same hold."""
        t = time.time() if now is None else now; r = s._r(m, t); i = next((i for i, h in r.holds.items() if (h["order"], h["product"], h["state"]) == (ref, product, "held")), None)
        if i:
            if r.holds[i]["qty_milli"] != qty: raise ValueError("this order holds another quantity already: let it go first")
            return s.shown(m, i, t)
        i = uuid7()
        if not r.reserve(i, product, qty, ref, on_hand, t)["ok"]: raise ValueError(f"not enough is free: {max(0, r.free(product, on_hand, t))} thousandths")
        s._keep(m, i); return s.shown(m, i, t)
    def let_go(s, m, i, now=None):
        t = time.time() if now is None else now; r = s._r(m, t); h = r.holds.get(i)
        if not h: raise KeyError("there is no such record")
        if h["state"] == "held": h["state"] = "released"; s.p.cloud.signal(m, "StockReservationReleased", {"reservation_id": i, "product_id": h["product"], "reason": "let_go"}, now=t); s._keep(m, i)
        return s.shown(m, i, t)
    def shown(s, m, i, now): h = s.res[m].holds[i]; return {"id": i, "product": h["product"], "quantity_thousandths": h["qty_milli"], "order": h["order"], "state": h["state"], "ends_at": int(h["expires_at"])}
    def holds(s, m, now=None):
        t = time.time() if now is None else now; r = s._r(m, t); return [s.shown(m, i, t) for i in r.holds]
    def held(s, m, product, now=None): t = time.time() if now is None else now; return s._r(m, t).held(product, t)


def _iso(t): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))
