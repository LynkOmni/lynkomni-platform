"""LynkCart in the cloud (SERVICES UPDATE, blueprint 67.10) and LynkRecover's Fix my payment (67.9), on the rules of
core/checkout.py: pay links, baskets, collect from many, donations and fundraising, digital goods and the fix link.

- A payment counts only when the provider confirms it: `provider_answer` is the cloud's alone, and a repeated answer changes nothing.
- A code (pay link, fix link, download) is returned once and kept only as a lookup digest; it travels after the # of the address.
- Electronic payment needs the licensed partner signed in the business's country (core.regions.enabled "paylinks"); until then the
  link exists and says Coming to your country soon.
- A payer's contact is a PII vault reference handed in by the caller; this service never sees a contact, and no event carries one.
- LynkOmni never holds the money: the provider takes and settles it."""
import secrets
import time

from core import checkout as C
from core import checkout_link as N
from core import regions
from core.secrethash import lookup_digest
from contract.tools.validate_contract import uuid7

HOST = "https://pay.lynkomni.com"


def _now(n): return time.time() if n is None else n


class Checkout:
    def __init__(s, platform):
        s.p = platform
        s.links, s.by_code = {}, {}            # link id -> link; code digest -> ("link" | "fix" | "download", id)
        s.pays, s.fixes, s.grants = {}, {}, {}
        s.on_answer = []                       # who else must know of a provider's answer (services/cart.py)

    # ---- the business
    def _biz(s, m):
        r = s.p.business.db.execute("select country, currency from biz where lynkoid=?", (m,)).fetchone()
        if not r: raise ValueError("unknown business")
        return {"country": r[0], "currency": r[1]}

    def _code(s, what, id_):
        code = secrets.token_urlsafe(C.RULES["link"]["code_bytes"])
        s.by_code[lookup_digest(code)] = (what, id_)
        return code

    def _signal(s, m, type_, payload, now): return s.p.cloud.signal(m, type_, payload, now=now)

    # ---- making and stopping a link
    def make(s, m, kind, by, amount=None, items=None, members=None, shares=None, suggested=None, goal=None, goods=None, ref=None, days=None, side="internal", now=None):
        if kind not in C.RULES["kinds"]: raise ValueError("unknown kind of link")
        if side not in ("internal", "external"): raise ValueError("unknown side")
        t, biz, K = _now(now), s._biz(m), C.RULES["kinds"][kind]
        link = {"id": uuid7(), "merchant": m, "kind": kind, "by": by, "currency": biz["currency"], "ref": ref, "side": side, "made_at": t,
                "ends_at": t + C.link_days(days) * C.DAY, "stopped": False, "paid": 0, "total": None, "reminded": 0, "payer": None}
        if K["amount"] == "fixed":
            link["total"] = C.whole(amount)
            if kind == "digital":
                if not goods: raise ValueError("a digital link names what is delivered")
                link["goods"] = [str(g) for g in goods]                    # LynkFiles document ids or the business's own references
        elif K["amount"] == "items":
            link["items"] = [{"ref": str(i["ref"]), "price": i["price"], "qty": i["qty"]} for i in items or []]
            link["total"] = C.basket_total(link["items"])
        elif K["amount"] == "shares":
            total = C.whole(amount)
            link["shares"] = C.own_shares(total, shares) if shares else C.equal_shares(total, list(members or []))
            link["total"], link["paid_by"], link["member_reminded"] = total, {}, {}
        elif K["amount"] == "goods": pass                                  # the buyer chooses the numbers (services/checkout_links.py)
        else:                                                              # a donation: the donor chooses the amount
            sug = [C.whole(x) for x in (suggested or [])]
            if len(sug) > C.RULES["donation"]["most_suggested"]: raise ValueError("too many suggested amounts")
            link["suggested"], link["goal"] = sug, (C.whole(goal) if goal is not None else None)
        s.links[link["id"]] = link
        code = s._code("link", link["id"])
        s._signal(m, "CheckoutLinkMade", {"link": link["id"], "kind": kind, "total": link["total"], "currency": link["currency"], "ends_at": int(link["ends_at"]), "side": side}, t)
        return {"link": link["id"], "code": code, "url": f"{HOST}{C.RULES['link']['path']}#{code}"}

    def stop(s, m, link_id, by, now=None):
        link = s.links.get(link_id)
        if not link or link["merchant"] != m: raise ValueError("unknown link")
        if not link["stopped"]:
            link["stopped"] = True
            s._signal(m, "CheckoutLinkStopped", {"link": link_id}, _now(now))
        return s.state(link_id, now)

    # ---- reading
    def _due(s, link, member=None):
        if link["kind"] == "collect":
            return None if member not in link["shares"] else link["shares"][member] - link["paid_by"].get(member, 0)
        if C.RULES["kinds"][link["kind"]]["payers"] == "many": return link["total"]          # each buyer pays the whole price (a donor: any amount)
        return None if link["total"] is None else link["total"] - link["paid"] - link.get("held", 0)          # what gift cards hold is not asked for again

    def state(s, link_id, now=None):
        link = s.links[link_id]
        many = C.RULES["kinds"][link["kind"]]["payers"] == "many"                            # a link many people pay is never "paid": it stays open until it ends
        return C.state(link["kind"], None if many else link["total"], link["paid"], link["ends_at"], link["stopped"], _now(now), s._full(link))

    def _full(s, link):
        """Paid as often as the seller allowed; a payment that waits for the provider holds its place."""
        if link.get("times") is None: return False
        mine = [p["state"] for p in s.pays.values() if p["link"] == link["id"]]
        return N.full(link["times"], mine.count("confirmed"), mine.count("asked"))

    def open_id(s, code):
        found = s.by_code.get(lookup_digest(code)); return found[1] if found and found[0] == "link" else None

    def open(s, code, now=None):
        """What the pay page shows for a code: never who made it, who paid or any contact."""
        found = s.by_code.get(lookup_digest(code))
        if not found or found[0] != "link": return None
        link = s.links[found[1]]; st = s.state(link["id"], now)
        biz = s._biz(link["merchant"])
        out = {"link": link["id"], "kind": link["kind"], "state": st, "shown": C.RULES["shown_state"][st], "currency": link["currency"], "total": link["total"],
               "paid": link["paid"], "due": s._due(link) if link["kind"] != "collect" else link["total"] - link["paid"],
               "pay_ready": regions.enabled(biz["country"], "paylinks"), "side": link["side"]}
        if link["kind"] == "donation": out.update(suggested=link["suggested"], goal=link["goal"])
        if link["kind"] == "collect": out.update(members=len(link["shares"]), members_paid=sum(1 for mb, v in link["shares"].items() if link["paid_by"].get(mb, 0) >= v))
        if link["kind"] == "basket": out["items"] = len(link["items"])
        return out

    # ---- paying
    def ask(s, code, amount=None, member=None, contact_ref=None, channel=None, lang="en", remind_ok=False, wants_receipt=False, now=None):
        """The payer asks to pay: the request goes to the provider and waits; nothing is paid until the provider's answer."""
        found = s.by_code.get(lookup_digest(code))
        if not found or found[0] != "link": raise ValueError("unknown link")
        return s._ask(s.links[found[1]], amount, member, contact_ref, channel, lang, remind_ok, wants_receipt, _now(now))

    def note_payer(s, code, contact_ref, channel, lang="en", remind_ok=False):
        """The payer left a way to be reached before paying (a basket or a pay link they opened): reminders need their yes."""
        found = s.by_code.get(lookup_digest(code))
        if not found or found[0] != "link": raise ValueError("unknown link")
        s.links[found[1]]["payer"] = {"contact_ref": contact_ref, "channel": channel, "lang": lang, "remind_ok": bool(remind_ok)}

    def note_member(s, link_id, member, contact_ref, channel, lang="en"):
        """A collection member's way to be reached (given by the member or the organiser with the member's yes)."""
        link = s.links[link_id]
        if link["kind"] != "collect" or member not in link["shares"]: raise ValueError("unknown member")
        link.setdefault("contacts", {})[member] = {"contact_ref": contact_ref, "channel": channel, "lang": lang}

    def _ask(s, link, amount, member, contact_ref, channel, lang, remind_ok, wants_receipt, t, fix_of=None):
        m, biz = link["merchant"], s._biz(link["merchant"])
        if not regions.enabled(biz["country"], "paylinks"): raise PermissionError("coming_soon")
        due = s._due(link, member)
        if link["kind"] == "collect" and due is None: raise ValueError("unknown member")
        amount = due if amount is None and due is not None else amount
        why = C.may_ask(link["kind"], s.state(link["id"], t), amount, due)
        if why: raise ValueError(why)
        if any(p["link"] == link["id"] and p["state"] == "asked" and p["member"] == member and C.RULES["kinds"][link["kind"]]["payers"] != "many" for p in s.pays.values()):
            raise ValueError("already_waiting")                            # one request at a time: never two charges for the same due amount
        pid = uuid7()
        s.pays[pid] = {"id": pid, "link": link["id"], "merchant": m, "amount": amount, "currency": link["currency"], "member": member, "state": "asked", "asked_at": t,
                       "contact_ref": contact_ref, "channel": channel, "lang": lang, "wants_receipt": bool(wants_receipt), "reason": None, "fix_of": fix_of}
        if contact_ref and link["kind"] != "collect": link["payer"] = {"contact_ref": contact_ref, "channel": channel, "lang": lang, "remind_ok": bool(remind_ok)}
        s._signal(m, "CheckoutPaymentAsked", {"payment_id": pid, "link": link["id"], "amount": amount, "currency": link["currency"]}, t)
        return pid

    def provider_answer(s, payment_id, confirmed, reason=None, reference=None, now=None):
        """The provider's answer, written by the cloud alone. A repeated answer changes nothing."""
        p = s.pays.get(payment_id)
        if p is None: raise ValueError("unknown payment")
        if p["state"] != "asked": return p["state"]
        t, link = _now(now), s.links[p["link"]]
        p["state"], p["answered_at"] = ("confirmed" if confirmed else "failed"), t
        if confirmed:
            link["paid"] += p["amount"]
            if link["kind"] == "collect": link["paid_by"][p["member"]] = link["paid_by"].get(p["member"], 0) + p["amount"]
        else:
            p["reason"] = C.fix_advice(reason)["reason"]
        for f in s.on_answer: f(p, t)
        payload = {"payment_id": payment_id, "from_status": "pending_confirmation", "to_status": "confirmed" if confirmed else "failed", "source": "provider_callback", "side": link["side"]}
        if reference: payload["provider_reference"] = reference
        s.p.cloud.event(p["merchant"], "PaymentStatusChanged", payload, now=t)
        if not confirmed:
            s._signal(p["merchant"], "PaymentFailed", {"payment_id": payment_id, "link": link["id"], "reason": p["reason"]}, t)
        return p["state"]

    def payment(s, payment_id):
        p = s.pays.get(payment_id)
        return None if p is None else {"payment_id": p["id"], "link": p["link"], "amount": p["amount"], "currency": p["currency"], "state": p["state"],
                                       "shown": C.RULES["payment_states"][p["state"]], "reason": p["reason"]}

    # ---- reminders (one each; opt-in kinds only with the person's yes)
    def reminders_due(s, m, kind, now=None):
        t, out = _now(now), []
        for link in s.links.values():
            if link["merchant"] != m or link["kind"] != kind or s.state(link["id"], t) not in ("open", "part_paid"): continue
            if kind == "collect":
                for member, share in link["shares"].items():
                    c = link.get("contacts", {}).get(member)
                    if c and link["paid_by"].get(member, 0) < share and C.reminder_due(kind, link["made_at"], link["member_reminded"].get(member, 0), True, t):
                        out.append({"link": link["id"], "member": member, **c})
            else:
                pr = link["payer"]
                if pr and pr.get("contact_ref") and C.reminder_due(kind, link["made_at"], link["reminded"], pr.get("remind_ok", False), t):
                    out.append({"link": link["id"], "member": None, "contact_ref": pr["contact_ref"], "channel": pr["channel"], "lang": pr["lang"]})
        return out

    def reminded(s, link_id, member=None):
        link = s.links[link_id]
        if member is None: link["reminded"] += 1
        else: link["member_reminded"][member] = link["member_reminded"].get(member, 0) + 1

    # ---- digital goods: delivered once per payment, only after the provider's confirmation
    def deliver(s, payment_id, now=None):
        p = s.pays.get(payment_id)
        if p is None or p["state"] != "confirmed" or s.links[p["link"]]["kind"] != "digital": return None
        if any(g["payment"] == payment_id for g in s.grants.values()): return None
        gid = uuid7(); s.grants[gid] = {"id": gid, "payment": payment_id, "goods": list(s.links[p["link"]]["goods"]), "granted_at": _now(now), "used": 0}
        code = s._code("download", gid)
        return {"grant": gid, "code": code, "url": f"{HOST}{C.RULES['digital']['download_path']}#{code}"}

    def download(s, code, now=None):
        """Opens the goods of a download code; each opening counts, and the code ends by itself."""
        found = s.by_code.get(lookup_digest(code))
        if not found or found[0] != "download": return {"state": "unknown", "goods": []}
        g = s.grants[found[1]]; st = C.download_state(g["granted_at"], g["used"], _now(now))
        if st != "open": return {"state": st, "goods": []}
        g["used"] += 1
        return {"state": "open", "goods": list(g["goods"]), "left": C.RULES["digital"]["most_downloads"] - g["used"]}

    # ---- receipts
    def receipt_kind(s, payment_id):
        p = s.pays[payment_id]
        if s.links[p["link"]]["kind"] != "donation": return "payment_receipt"
        return C.receipt_kind(regions.country(s._biz(p["merchant"])["country"]))

    # ---- Fix my payment (LynkRecover)
    def fix_link(s, payment_id, now=None):
        p = s.pays.get(payment_id)
        if p is None or p["state"] != "failed": return None
        if any(f["payment"] == payment_id for f in s.fixes.values()): return None      # one fix link for a failed payment
        root = p["fix_of"] or payment_id
        tries = sum(1 for x in s.pays.values() if (x["fix_of"] or x["id"]) == root)
        fid = uuid7(); s.fixes[fid] = {"id": fid, "payment": payment_id, "root": root, "made_at": _now(now), "tries": tries, "reason": p["reason"], "used": False}
        code = s._code("fix", fid)
        return {"fix": fid, "code": code, "url": f"{HOST}{C.RULES['fix']['path']}#{code}", "reason": p["reason"]}

    def fix_open(s, code, now=None):
        """The Fix my payment page: the plain reason, what to do, and whether trying again is offered."""
        found = s.by_code.get(lookup_digest(code))
        if not found or found[0] != "fix": return None
        f = s.fixes[found[1]]; p = s.pays[f["payment"]]; link = s.links[p["link"]]
        st = "used" if f["used"] else C.fix_open(f["made_at"], f["tries"], f["reason"], _now(now))
        if st == "open" and s.state(link["id"], now) in ("paid", "full", "ended", "stopped"): st = "ended"
        return {"state": st, **C.fix_advice(f["reason"]), "amount": p["amount"], "currency": p["currency"], "tries_left": max(0, C.RULES["fix"]["most_tries"] - f["tries"])}

    def fix_retry(s, code, now=None):
        """Try again from the fix link: a new request to the provider for the same amount; nothing is paid until its answer."""
        v = s.fix_open(code, now)
        if v is None or v["state"] != "open": raise ValueError("unknown" if v is None else v["state"])
        f = s.fixes[s.by_code[lookup_digest(code)][1]]; p = s.pays[f["payment"]]
        pid = s._ask(s.links[p["link"]], p["amount"], p["member"], p["contact_ref"], p["channel"], p["lang"], False, p["wants_receipt"], _now(now), fix_of=f["root"])
        f["used"] = True
        return pid
