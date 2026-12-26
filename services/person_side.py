"""The person side of dealing with a business, in the cloud (build section 7; rules in catalog/person-side.v1.json and
core/person_side.py): opening hours and questions to a shop, a person's own wallet of receipts, warranties and tickets, orders
waiting for goods, payslips told to staff, what the provider paid a seller, and a card's renewals and spending rules.

What a person wrote, who keeps what and any figure of a payslip are never in an event. A receipt joins a wallet only when the
person asked for it (their code at the till, or scanning the receipt). Money is moved only by the licensed provider; this service
only tells. Its automations are in services/person_automations.py."""
import json, secrets, time, uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from core import market as M, person_side as P
from core.secrethash import lookup_digest


def _now(n): return time.time() if n is None else n
def _day(t): return datetime.fromtimestamp(t, timezone.utc).date().isoformat()


class PersonSide:
    def __init__(s, platform):
        s.p = platform
        s.hours, s.asked, s.away = {}, {}, set()             # business -> hours; chat -> the question being answered; (chat, opening) already answered
        s.buyers, s.reviewed = {}, {}                         # (business, sale) -> {person, lang, review}; (person, business) -> when a review was asked
        s.kept, s.warranty = {}, {}                           # person -> wallet rows; (business, product) -> months
        s.offered, s.early = {}, {}                           # digest of a keep code -> the paper offered; digest -> who scanned it before the till was online
        s.waiting, s.payouts, s.follows = {}, {}, {}          # pre-orders; provider's payouts; (business, delivery) -> person
        s.words, s.shown = None, {}                           # the translation engine (services/translation.py); message -> what the reader sees
        s.told_to = None                                       # the staff member a payslip is being told to, never in the log
        s.to_ask = {}                                          # (business, sale) -> when it happened: a review is asked the day after, never on top of the receipt
        s.owners, s.holders = {}, {}                           # business -> its owner; (account, card) -> the person who holds the card
        s.rules, s.outside, s.told = {}, {}, set()            # account -> card rules; payment -> the question; renewals already told
        s.p.c.store.observers.append(s._follow)

    def _tz(s, m):
        from merchant.automations import _tz
        return ZoneInfo(_tz(s.p.business, m))

    def _here(s, m, t): d = datetime.fromtimestamp(t, s._tz(m)); return d.date().isoformat(), d.hour * 60 + d.minute

    def _follow(s, account, type_, payload, ts):
        """A card payment that was approved is looked at under the organisation's own rules."""
        if type_ == "VirtualCardAuthorized": s._spent(account, payload, ts)

    def set_owner(s, m, person): s.owners[m] = person
    def owner_of(s, m):
        """The business's owner from its members (a business set up without an account: whoever was named). A person's own account is its own owner."""
        r = s.p.account.db.execute("select mb.person from members mb join orgs o on o.internal=mb.org where o.internal=? and mb.role='owner' and mb.status='active' limit 1", (m,)).fetchone()
        return r[0] if r else s.owners.get(m, m)
    def set_holder(s, account, card, person): s.holders[(account, card)] = person
    def holder_of(s, account, card): return s.holders.get((account, card)) or s.owner_of(account)

    # ---- opening hours, and asking a shop
    def set_hours(s, m, role, hours):
        if role not in ("owner", "manager"): raise PermissionError("only the owner or a manager sets the opening hours")
        if not P.hours_ok(hours): raise ValueError("these opening hours do not fit together")
        s.hours[m] = json.loads(json.dumps(hours))

    def open_state(s, m, now=None):
        """{"known": False} without hours; else whether the shop is open, until when, or when it opens again (its own clock)."""
        h = s.hours.get(m)
        if h is None: return {"known": False}
        day, minute = s._here(m, _now(now)); until = P.open_until(h, day, minute)
        if until is not None: return {"known": True, "open": True, "until": until % P.DAY_MIN}
        nxt = P.next_open(h, day, minute); return {"known": True, "open": False, "opens": nxt and {"day": nxt[0], "minute": nxt[1]}}

    def ask_shop(s, m, chat, topic, text="", lang="en", now=None):
        """A person asks a shop something before anyone answers. The words stay out of every event."""
        if topic not in P.R["shop_questions"]["topics"] + ["other"]: raise ValueError("unknown question")
        s.asked[chat] = {"m": m, "topic": topic, "text": text, "answer": None}
        s.p.cloud.signal(m, "ShopChatOpened", {"thread_id": chat, "topic": topic, "lang": lang}, now=now); return s.asked[chat]["answer"]

    def answer(s, chat, now):
        q = s.asked.get(chat)
        if q is None: return None
        m, a = q["m"], {"kind": "staff"}                                                     # what LynkAssist cannot say from the shop's own records goes to its staff
        if q["topic"] == "hours":
            st = s.open_state(m, now)
            if st["known"]: a = {"kind": "hours", **st}
        elif q["topic"] == "item":
            mine = [x for x in s.p.market.listings.values() if x["merchant"] == m]; cur = s.p.market._biz(m)["currency"]
            r = M.help_suggest(mine, M.help_read(q["text"], mine, {}, {}, 2), cur, {})
            rows = [s.p.market.listings[i] for i in r["ids"]][:P.R["shop_questions"]["most_items"]] if r["mode"] != "none" else []
            if rows: a = {"kind": "items", "items": [{"listing": x["id"], "name": x["name"], "price": x["price"], "currency": x["currency"]} for x in rows]}
        q["text"], q["answer"] = "", a; return a                                              # the words are not kept once answered

    # ---- receipts, warranties and tickets a person keeps
    def set_warranty(s, m, product, months):
        if not P.whole(months) or months > P.R["wallet"]["most_warranty_months"]: raise ValueError("a warranty is a number of months")
        s.warranty[(m, product)] = months

    def knows_buyer(s, m, sale, person, lang="en", review=False):
        """The person gave their code at the till before paying: their receipt goes to their wallet. `review` is their own yes to being asked."""
        s.buyers[(m, sale)] = {"person": person, "lang": lang, "review": review is True}

    def claim(s, person, m, sale, lang="en", review=None, now=None):
        """The person scanned the receipt afterwards. A receipt belongs to the first person who claims it."""
        had = s.buyers.get((m, sale))
        if had and had["person"] != person: raise PermissionError("this receipt is already in somebody's wallet")
        s.knows_buyer(m, sale, person, lang, had["review"] if had and review is None else review)          # scanning it again never takes back what they said
        got = next((e["payload"] for e in s.p.c.store.of(m, "ReceiptIssued") if e["payload"]["sale_id"] == sale), None)
        out = s.file(m, got, _now(now)) if got else None
        s.to_review(m, sale, _now(now)); return out

    def _put(s, person, row):
        rows = s.kept.setdefault(person, []); same = next((r for r in rows if (r["kind"], r["ref"], r.get("item")) == (row["kind"], row["ref"], row.get("item"))), None)
        if same: return None
        rows.append({"id": uuid.uuid4().hex, **row}); return rows[-1]["id"]

    def file(s, m, receipt, now):
        """The receipt and a warranty for each item that has one. A copy of a receipt never makes a second one."""
        s.to_review(m, receipt["sale_id"], now); b = s.buyers.get((m, receipt["sale_id"])); sale = next((e for e in s.p.c.store.of(m, "SaleRecorded") if e["payload"]["sale_id"] == receipt["sale_id"]), None)
        if b is None or sale is None: return None
        p, day = sale["payload"], _day(now); base = {"business": m, "ref": p["sale_id"], "day": day}
        n = 1 if s._put(b["person"], {"kind": "receipt", "total": p["total"], "currency": p["currency"], "number": p.get("receipt_number_local"), "lines": [{"name": l["product_name"], "quantity_milli": l["quantity_milli"], "total": l["line_total"]} for l in p["lines"]], **base}) else 0
        for l in p["lines"]:
            months = s.warranty.get((m, l["product_id"]))
            if months and s._put(b["person"], {"kind": "warranty", "item": l["product_name"], "until": P.add_months(day, months), **base}): n += 1
        return {"filed": n} if n else None

    def offer(s, m, kind, ref, item=None, day=None, now=None, code=None, made=None):
        """The device's delivery menu, "To their LynkOmni account": a one-time code for one paper. A till that was offline sends the
        digest of the code it made itself with the moment it made it. The answer is the code, shown once; only its digest is kept."""
        t = _now(now); K = P.R["wallet"]["keep"]
        if kind not in ("receipt", "ticket", "document"): raise ValueError("a receipt, a ticket or a document")
        digest = code
        if digest is None:
            plain = secrets.token_urlsafe(24); digest = lookup_digest(plain)
        s.offered[digest] = {"m": m, "kind": kind, "ref": ref, "item": item, "day": day, "until": (t if made is None else min(made, t)) + K["minutes"] * 60, "used": False}
        early = s.early.pop(digest, None)
        if early and t < early["until"] and early["at"] < s.offered[digest]["until"]: s._keep(early["person"], digest, early["lang"], t)
        return plain if code is None else None

    def _keep(s, person, digest, lang, t):
        o = s.offered[digest]; o["used"] = True
        if o["kind"] == "receipt": s.knows_buyer(o["m"], o["ref"], person, lang, s.buyers.get((o["m"], o["ref"]), {}).get("review", False)); return s.claim(person, o["m"], o["ref"], lang, now=t)
        return s._put(person, {"kind": o["kind"], "business": o["m"], "ref": o["ref"], "item": o["item"], "day": o["day"] or _day(t)})

    def keep(s, person, code, lang="en", now=None):
        """A person scanned the code. {"state": kept, waiting (the till is offline: it joins when the till is back), taken or ended}. The
        shop is never told who, and one code keeps one paper once."""
        t, code = _now(now), str(code or "")
        if len(code) < P.R["wallet"]["keep"]["least_letters"]: return {"state": "ended"}
        digest = lookup_digest(code); o = s.offered.get(digest)
        if o is None:
            s.early = {k: v for k, v in s.early.items() if t < v["until"]}
            if s.early.get(digest, {}).get("person", person) != person: return {"state": "taken"}
            s.early[digest] = {"person": person, "lang": lang, "at": t, "until": t + P.R["wallet"]["keep"]["waits_days"] * 86400}; return {"state": "waiting"}
        if o["used"]: return {"state": "taken"}
        if t >= o["until"]: return {"state": "ended"}
        had = s.buyers.get((o["m"], o["ref"])) if o["kind"] == "receipt" else None
        if had and had["person"] != person: return {"state": "taken"}
        s._keep(person, digest, lang, t); return {"state": "kept"}

    def to_review(s, m, sale, now):
        if s.buyers.get((m, sale), {}).get("review"): s.to_ask.setdefault((m, sale), now)

    def add_ticket(s, person, m, ref, item, day): return s._put(person, {"kind": "ticket", "business": m, "ref": ref, "item": item, "day": day})
    def wallet(s, person): return [dict(r) for r in s.kept.get(person, [])]
    def drop(s, person, row): was = s.kept.get(person, []); s.kept[person] = [r for r in was if r["id"] != row]; return len(was) != len(s.kept[person])
    def gone(s, person):
        """The person closed their account: nothing about them stays here."""
        s.kept.pop(person, None); s.early = {k: v for k, v in s.early.items() if v["person"] != person}; s.buyers = {k: v for k, v in s.buyers.items() if v["person"] != person}; s.reviewed = {k: v for k, v in s.reviewed.items() if k[0] != person}
        s.waiting = {k: v for k, v in s.waiting.items() if v["person"] != person}; s.follows = {k: v for k, v in s.follows.items() if v != person}

    # ---- orders waiting for goods
    def pre_order(s, m, person, product, quantity_milli, lang="en", now=None):
        if not P.whole(quantity_milli) or not quantity_milli: raise ValueError("a quantity is a whole number above nothing")
        i = uuid.uuid4().hex; s.waiting[i] = {"id": i, "m": m, "person": person, "product": product, "need": quantity_milli, "have": 0, "at": _now(now), "lang": lang, "told": False}; s._moved(m, i, "waiting", now); return i
    def _moved(s, m, i, state, now): s.p.cloud.signal(m, "PreOrderMoved", {"state": state, "pre_order": i}, now=now)
    def waits(s, m, product, person): return product is not None and any(x["m"] == m and x["product"] == product and x["person"] == person for x in s.waiting.values())
    def cancel_pre_order(s, person, i, now=None):
        x = s.waiting.get(i, {})
        if x.get("person") != person: raise KeyError("no such order")
        if x["told"]: raise ValueError("the goods are here")                                 # all of it arrived: it is the shop's to hand over
        del s.waiting[i]; s._moved(x["m"], i, "cancelled", now)
    def hand_over_pre_order(s, m, i, now=None):
        """The shop hands over an order whose goods all arrived."""
        x = s.waiting.get(i, {})
        if x.get("m") != m: raise KeyError("no such order")
        if not x["told"]: raise ValueError("the goods are not here yet")
        del s.waiting[i]; s._moved(m, i, "collected", now)

    # ---- payslips, payouts, deliveries
    def payslip(s, m, person, lodoc, period, now=None):
        """LynkAcc's payroll made this payslip. It is written to the staff member's own account; the business's log says only that one exists."""
        if any(x["lodoc"] == lodoc for x in s.p.account.payslips(person)): return False
        s.p.c.store.append(person, "server", "payslip.issued", {"lodoc": lodoc, "period": period, "lynkoid": m})
        s.told_to = person; s.p.cloud.signal(m, "PayslipIssued", {"payslip": lodoc, "period": period}, now=now); s.told_to = None; return True

    def paid_out(s, m, payout, currency, sales, now=None):
        """The provider's statement of one payout: every sale's price, its charges, LynkOmni's share and what the seller received."""
        if payout in s.payouts: return False
        if not sales or not all(P.payout_ok(x["price"], x["charges"], x["share"], x["paid"]) for x in sales): raise ValueError("the payout does not add up")
        s.payouts[payout] = {"m": m, "currency": currency, "sales": [dict(x) for x in sales], **{k: sum(x[k] for x in sales) for k in ("price", "charges", "share", "paid")}}
        s.p.cloud.signal(m, "StorefrontPayoutSent", {"payout": payout, "sales": len(sales), "paid": s.payouts[payout]["paid"], "currency": currency}, now=now); return True

    def follow_delivery(s, person, m, delivery): s.follows[(m, delivery)] = person

    # ---- a message in the reader's language
    def sent(s, m, chat, message, text, from_lang, to_lang, now=None):
        s.shown[message] = {"text": text, "translated": False, "from": from_lang, "to": to_lang, "original": text}
        s.p.cloud.signal(m, "MessageSent", {"thread_id": chat, "message_id": message, "from_lang": from_lang, "to_lang": to_lang}, now=now); return s.shown[message]

    # ---- cards: what renews, and what the organisation asks about
    def set_card_rules(s, account, role, over_amount=None, weekend=False, kinds=None):
        if role != "owner" or (over_amount is not None and not P.whole(over_amount)): raise ValueError("the owner sets whole amounts")
        s.rules[account] = {"over_amount": over_amount, "weekend": bool(weekend), "kinds": kinds}

    def _spent(s, account, p, ts):
        r = s.rules.get(account)
        if r is None or p["txn"] in s.outside: return
        t = datetime.fromisoformat(str(ts).replace("Z", "+00:00")).timestamp(); why = P.outside(r, p["amount"], s._here(account, t)[0], p.get("mcc"))
        if not why: return
        s.outside[p["txn"]] = {"account": account, "card": p["card"], "why": why, "reason": None}
        s.p.cloud.signal(account, "CardSpendOutsideRules", {"txn": p["txn"], "card": p["card"], "rules": why}, now=t)

    def give_reason(s, person, txn, text):
        q, text = s.outside[txn], " ".join(str(text).split())
        if person != s.holder_of(q["account"], q["card"]): raise PermissionError("the person who holds the card gives the reason")
        if not text or len(text) > P.R["card_reason"]["most_letters"]: raise ValueError("a reason has 1 to 200 letters")
        q["reason"] = text

    def renewals(s, account, now=None):
        """Subscriptions on this account's cards that are likely to take money within the coming days, each told once."""
        out, today = [], _day(_now(now)); seen = {}
        for card, shop, amount, cur, at in s.p.c.store.db.execute("select card, merchant, amount, currency, created from vtxns where account=? and state in ('authorized','settled') order by created", (account,)):
            seen.setdefault((card, shop), []).append((_day(at), amount, cur))
        for (card, shop), xs in sorted(seen.items()):
            n = P.renewal([x[0] for x in xs]); state = s.p.c.store.db.execute("select state from vcards where card=?", (card,)).fetchone()
            if n is None or not state or state[0] != "active" or not today <= n["day"] <= P.add_days(today, P.R["card_renewal"]["tell_days"]) or (card, shop, n["day"]) in s.told: continue
            s.told.add((card, shop, n["day"])); out.append({"card": card, "shop": shop, "day": n["day"], "period": n["period"], "last_amount": xs[-1][1], "currency": xs[-1][2], "estimate": True})
        return out
