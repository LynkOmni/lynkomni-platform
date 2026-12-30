"""Links to somebody else for LynkEssential (blueprint 85; catalog/essential.v1.json links), on the rules of core/essential.py: somebody is
asked to pay for a number, or a voucher already bought is given as a present.

- LynkOmni sends neither link; the person does, in their own way. A code travels only after the # and is kept only as a lookup digest.
- Whoever opens a request sees the name the asker typed, the service and the last digits of the number, never the whole number.
- A request is paid once and ends after some days; its maker can stop it. A present opens from its day; its words and code are only behind the link.
- Nothing here moves money: a request leads to an ordinary quote and purchase of the one who pays, under their own checks."""
import secrets
import time

from contract.tools.validate_contract import uuid7
from core import essential as E
from core.secrethash import lookup_digest

BACK = ("payment_failed", "stopped", "refunded")          # a payment that ended like this leaves the request open


class EssentialLinks:
    def __init__(s, essential): s.k = essential; s.rows, s.by_code, s.via = {}, {}, {}          # link id -> link; digest -> id; quote id -> link id

    @staticmethod
    def _today(now): return int((time.time() if now is None else now) // E.DAY)

    def _free(s, x):
        """A request whose payment did not go through can be paid again."""
        b = s.k.buys.get(x["used"]) if x["used"] else None
        if b and b["state"] in BACK: x["used"] = None

    def _add(s, person, kind, row, now):
        if sum(1 for x in s.rows.values() if x["person"] == person and E.link_state(x, s._today(now)) in ("open", "waits")) >= E.RULES["links"]["most_open"]: return {"refused": "full"}
        i, code = uuid7(), secrets.token_urlsafe(12); s.rows[i] = {"id": i, "person": person, "kind": kind, "used": None, "stopped": False, "day": None, **row}
        s.by_code[lookup_digest(code)] = i; return {"link": i, "code": code}

    def ask(s, person, name, service, country, detail, note="", now=None):
        """Ask somebody to pay for a number, a meter or a bill. The providers are asked first, so nobody pays for a number that does not exist."""
        today = s._today(now); why = E.link_problem("ask", name, note); x = E.SERVICES[service]
        if why: return {"refused": why}
        if x.get("partner_decides") or x.get("step_up") or x["detail"] in ("none", "passengers", "device"): return {"refused": "service"}
        found = s.k.find(service, country, now)
        if not found: return {"refused": "coming_soon"}
        ok = [p["id"] for p in found if s.k.check(p["id"], service, detail)["ok"]]
        if not ok: return {"refused": s.k.check(found[0]["id"], service, detail).get("why", "not_known")}
        return s._add(person, "ask", {"name": name.strip(), "note": (note or "").strip(), "service": service, "country": country, "detail": detail, "providers": ok, "made": today, "ends": E.link_ends("ask", today)}, now)

    def gift(s, person, purchase, name, note="", day=None, now=None):
        """A voucher the person bought becomes a present for whoever has its link. One present for each voucher."""
        today = s._today(now); b = s.k._mine(person, purchase); why = E.link_problem("gift", name, note, day, today)
        if why: return {"refused": why}
        if b["service"] != "voucher" or b["state"] != "delivered" or any(x["kind"] == "gift" and x["purchase"] == purchase and not x["stopped"] for x in s.rows.values()): return {"refused": "service"}
        return s._add(person, "gift", {"name": name.strip(), "note": (note or "").strip(), "service": "voucher", "purchase": purchase, "day": day, "made": today, "ends": E.link_ends("gift", today if day is None else day)}, now)

    def stop(s, person, i):
        x = s.rows.get(i)
        if not x or x["person"] != person: raise ValueError("link")
        x["stopped"] = True

    def _by(s, code):
        x = s.rows.get(s.by_code.get(lookup_digest(str(code)), ""))
        if x: s._free(x)
        return x

    def open(s, code, now=None):
        """What whoever has the link sees; an unknown code and one that ended look the same."""
        x = s._by(code); st = E.link_state(x, s._today(now)) if x else "ended"
        if st in ("ended", "used"): return {"state": st}
        out = {"state": st, "kind": x["kind"], "name": x["name"], "service": x["service"]}
        if st == "waits": return {**out, "day": x["day"]}
        if x["kind"] == "ask": return {**out, "note": x["note"], "country": x["country"], "end": E.hide(x["detail"]), "providers": x["providers"]}
        b = s.k.buys[x["purchase"]]
        return {**out, "note": x["note"], "provider": s.k.providers[b["provider"]]["name"], "result": b["result"]} if b["state"] == "delivered" else {"state": "ended"}

    def quote(s, payer, code, provider, offer=None, amount=None, mine=None, now=None):
        """The one who pays gets their own quote; the number stays hidden in it."""
        x = s._by(code)
        if not x or x["kind"] != "ask" or E.link_state(x, s._today(now)) != "open": return {"refused": "link"}
        if provider not in x["providers"]: return {"refused": "coming_soon"}
        q = s.k.quote(payer, provider, x["service"], x["country"], x["detail"], offer, amount, mine, now)
        if "refused" in q: return q
        s.via[q["id"]] = x["id"]; return {**q, "detail": E.hide(x["detail"])}

    def buy(s, payer, quote_id, key, confirmed=(), now=None):
        """An ordinary purchase of the one who pays. The request is taken while the payment is on its way, so it is never paid twice."""
        x = s.rows.get(s.via.get(quote_id, ""))
        if x: s._free(x)
        if not x or x["stopped"] or (x["used"] and s.k.keys.get((payer, key)) != x["used"]): return {"refused": "link"}
        r = s.k.buy(payer, quote_id, key, confirmed, for_whom=x["name"], now=now)
        if "purchase" in r: x["used"] = r["purchase"]
        return r

    def mine(s, person, now=None):
        """The person's own links and how each stands."""
        out = []
        for x in s.rows.values():
            if x["person"] != person: continue
            s._free(x); out.append({k: x[k] for k in ("id", "kind", "service", "made", "ends", "day")} | {"state": E.link_state(x, s._today(now))})
        return sorted(out, key=lambda x: (-x["made"], x["id"]))
