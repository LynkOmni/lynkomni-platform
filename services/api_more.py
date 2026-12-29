"""LynkAPI, the answers of the services of sections 7 to 14 (build section 11; registered from services/api_routes.py, same rules): LynkRewards,
LynkEssential, LynkBet, LynkRecover, LynkProperty's repairs, LynkBooking's free times and LynkCheck. Never a person, a contact, a number that was topped up or a
ticket's whole code: whoever holds a betting ticket's code could ask for its money, so an answer shows only its last four characters."""
import datetime as dt
from urllib.parse import parse_qs, urlsplit
from core import api_fields as AF, developers as D, device_records as DR, stock_view
from contract.tools.validate_contract import uuid7

REWARD_SAYS = {"unknown": "this voucher is not one of this shop's", "already_used": "this voucher was used for another sale", "over": "this voucher has ended"}

CHECK_SAYS = {"coming_soon": "a step of this flow has no partner in that country yet", "not_allowed_here": "the law of that country does not allow this check"}


def register(p, reads, writes):
    d = p.developers

    # ---- LynkRewards: a member by the programme's own number, never who it is; a sale gives points once, a voucher is used once
    w = p.rewards
    def members(m): return [x for x in w.members.values() if x["m"] == w.home(m)]
    def member(m, x): return {"id": x["id"], "points": w.balance(x["person"], m), "level": x["level"] + 1 if x["level"] >= 0 else None, "since": x["since"], "vouchers": sum(1 for v in w.vouchers.values() if v["member"] == x["id"] and not v["used"])}
    def the(m, i):
        x = next((x for x in members(m) if x["id"] == i), None)
        if x is None: raise KeyError("there is no such member")
        return x
    def earn(m, b):
        x = the(m, b["member"]); r = w.sale(m, b["sale"], x["person"], b["total_minor"]); return {"id": x["id"], "points": w.balance(x["person"], m), "added": r["points"], "voucher": None}
    def spend(m, i, b):
        x = the(m, i)
        if b.get("voucher") is None and b.get("returned_minor") is None: raise D.ApiError("wrong_fields", detail=["voucher or returned_minor is needed"])
        off = 0
        if b.get("voucher") is not None:
            if (w.vouchers.get(b["voucher"]) or {}).get("member") != x["id"]: raise ValueError(REWARD_SAYS["unknown"])
            got = w.use(m, b["voucher"], b["sale"])
            if got != "used": raise ValueError(REWARD_SAYS[got])
        if b.get("returned_minor") is not None:
            if (w.sales.get((m, b["sale"])) or {}).get("member") != x["id"]: raise KeyError("there is no such sale of this member")
            off = w.refund(m, b["sale"], b["returned_minor"])
        return {"id": x["id"], "points": w.balance(x["person"], m), "added": -off, "voucher": b.get("voucher")}
    reads("rewards:points.read", lambda m, q: [member(m, x) for x in members(m)]); writes("rewards:points.write", earn, spend)

    # ---- LynkEssential: what the business bought from a provider, never the number or account it was for
    reads("essentials:purchases.read", lambda m, q: [{"id": b["id"], "service": b["service"], "country": b["country"], "state": b["state"], "amount_minor": b["amount"], "amount_currency": b["amount_currency"], "total_minor": b["total"], "currency": b["currency"], "made_at": b["at"],
                                                       "delivered_at": int(b["delivered_at"]) if b["delivered_at"] else None} for b in p.essential.buys.values() if b["merchant"] == m and q.get("state") in (None, b["state"])])

    # ---- LynkBet: the shop's own records of what the operators answered
    k = p.betting; end = lambda code: code[-4:] if code else None; cur = lambda m: p.c.profile(m)["currency"]
    mine = lambda table, m: [x for x in table.values() if x["m"] == m]
    reads("bet:shops.read", lambda m, q: [{"id": o, "state": v["status"], "most_minor": v["shop_max"], "currency": cur(m)} for o, v in (k.shops.get(m) or {"operators": {}})["operators"].items()])
    reads("bet:bets.read", lambda m, q: [{"id": b["id"], "operator": b["operator"], "kind": b["kind"], "selections": len(b["picks"]), "stake_minor": b["stake"], "currency": b["currency"], "state": b["state"], "reason": b["reason"], "ticket_end": end(b["ticket"]), "possible_win_minor": b["possible_win"],
                                          "paid_minor": b["paid"], "offline": b["slip"], "made_at": b["at"]} for b in mine(k.bets, m) if q.get("state") in (None, b["state"])])
    def log(m, *types): return p.c.store.of(m, *types)
    def seen(e): return {"id": e["id"], "ticket_end": end(e["payload"]["ticket_ref"])}
    reads("bet:tickets.read", lambda m, q: [{**seen(e), "answer": e["payload"]["answer"], "day": e["ts"][:10]} for e in log(m, "BetTicketChecked")])
    reads("bet:payouts.read", lambda m, q: [{**seen(e), "paid_minor": e["payload"]["paid"], "currency": e["payload"]["currency"], "paid_from": e["payload"]["from"], "day": e["ts"][:10]} for e in log(m, "BetPaidOut")])
    reads("bet:referrals.read", lambda m, q: [{"id": r["id"], "operator": r["operator"], "ticket_end": end(r["ticket"]), "way": r["way"], "state": r["step"], "payable_minor": r["payable"], "currency": cur(m)} for r in mine(k.referrals, m)])
    reads("bet:settlements.read", lambda m, q: [{"id": x["id"], "operator": x["operator"], "last_day": x["end"], "stakes_minor": x["stakes"], "payouts_minor": x["payouts"], "commission_minor": x["commission"], "net_minor": x["net"], "currency": cur(m), "agrees": not x["differences"]} for x in k.statements if x["m"] == m])

    # ---- LynkRecover: a payment that did not go through and what happens next; the customer decides about it, never an app
    reads("recovery:retries.read", lambda m, q: [{"id": c["id"], "ref": c["ref"], "kind": c["kind"], "amount_minor": c["amount"], "currency": c["currency"], "state": c["state"], "reason": c["reason"], "tries": sum(c["tries"].values()), "next_at": None if c["next_at"] is None else int(c["next_at"]), "opened_at": int(c["opened"])}
                                                 for c in p.recovery.cases.values() if c["m"] == m and q.get("state") in (None, c["state"])])

    # ---- LynkProperty: where each repair stands, never what a tenant wrote
    reads("property:repairs.read", lambda m, q: [x for x in p.device_records.with_asks(m, [{"id": i.split("|", 1)[1], "place": r["place"], "state": r["state"]} for i, r in p.property.jobs.items() if r["m"] == m], "property:repairs.write") if q.get("place") in (None, x["place"])])

    # ---- LynkBooking: what can be booked, and the free times of one day; never who booked or how many
    def service(v): return {"id": v["id"], "name": v["name"], "kind": v["kind"], "way": v["way"], "minutes": v["minutes"] or None, "price_minor": v["price"], "currency": v["currency"], "place": v["place"], "times": None}
    def free(m, method, path, body):
        if method != "GET": raise D.ApiError("wrong_method")
        u = urlsplit(path); parts = [x for x in u.path.split("/") if x]; q = {a: b[0] for a, b in parse_qs(u.query).items()}; l = [service(v) for v in p.bookings.call("api", m, "find", {})["services"]]
        if len(parts) <= 3: return {"records": l[:50], "next": None}
        r = next((x for x in l if x["id"] == parts[3]), None)
        if r is None: raise KeyError("there is no such record")
        if "day" not in q: return r
        try: dt.date.fromisoformat(q["day"])
        except ValueError: raise ValueError("day is a day such as 2027-01-31") from None
        try: n = int(q.get("guests") or 1); got = p.bookings.call("api", m, "times", {"service": r["id"], "date": q["day"], "guests": n})
        except ValueError: raise ValueError("guests is a whole number") from None
        if not got.get("ok"): raise ValueError("there are no times to show for this service on that day")
        return {**r, "times": [x if isinstance(x, int) else x["from"] for x in got["times"]]}
    d.route("bookings:availability.read", free)
    # A booking from the business's own website or program: the place is held and booked like one made at the desk, without LynkOmni's part (the business brought the
    # customer itself). The name goes to the vault. What must be paid first is paid on LynkCart's page, and only the provider's answer books it.
    pb = p.bookings; asked = lambda m, op, **a: pb.call(m, m, op, a)
    def fine(r):
        if not r.get("ok"): raise (KeyError if r["why"] == "no_service" else ValueError)(AF.BOOK_SAYS.get(r["why"], "this cannot be booked now"))
        return r
    def booking(m, i, **more):
        e = pb.engine(m); b = e.get(pb.pub.get(i)["id"]); return {"id": i, "state": b["state"], "service": b["service"], "start": b["from"], "total_minor": b["quote"]["total"], "currency": b["quote"]["currency"], "until": b["until"] if b["state"] == "held" else None, "code": None, "url": None, **more}
    def book(m, b):
        i = fine(asked(m, "hold", service=b["service"], ask={"start": b["start"], "guests": b["guests"]}, source="own_link", customer=b["customer"]))["id"]; r = asked(m, "book", booking=i)
        if r.get("ok"): return booking(m, i, code=r.get("code"))
        if r["why"] != "pay_first": fine(r)
        had = booking(m, i)
        try: got = p.booking_links.make(m, i, had["total_minor"], had["until"], m, now=pb.t)
        except (ValueError, KeyError): asked(m, "cancel", booking=i); raise ValueError(AF.BOOK_SAYS["cannot_pay"]) from None
        return {**had, "url": f"https://pay.lynkomni.com/link#{got['code']}"}
    def unbook(m, i, b):
        if (pb.pub.get(i) or {}).get("m") != m: raise KeyError("there is no such booking")
        fine(asked(m, "cancel", booking=i)); return booking(m, i)
    writes("bookings:bookings.write", book, unbook)

    # ---- LynkStock: what to order again, as a draft that changes nothing. A person orders it
    def reorder(m, b):
        why = AF.draft_says(b)
        if why: raise ValueError(why)
        levels = {}
        for _, product, n in stock_view.moves(p.c.store.of(m, *stock_view.TYPES)): levels[product] = levels.get(product, 0) + n
        return {"id": uuid7(), "state": "draft", "lines": AF.draft_lines(levels, b)}
    writes("stock:reorders.draft", reorder)

    # ---- LynkCheck: a check with the person's own yes, one yes or no question, and a software helper's proof. The results a business may act on, each
    #      with its reasons, never as an accusation, and never who was checked
    cases, asks = p.check_cases, p.check_yes
    ENDS = {"passed": "passed", "not_passed": "not_passed", "review": "please_check", "asked": "waiting", "running": "waiting", "waiting": "waiting"}
    def checks(m, q):
        got = [{"id": x["record"], "service": x["service"], "kind": x["kind"], "result": x["check"]["result"] if isinstance(x["check"], dict) else x["check"], "reasons": x["reasons"]} for x in p.checks.please_check(m)]; has = {x["id"] for x in got}
        got += [{"id": i, "service": "lynkcheck", "kind": c["flow_name"], "result": ENDS.get(c["state"], "closed"), "reasons": []} for i, c in cases.cases.items() if c["merchant"] == m and i not in has]
        return got + [{"id": x["id"], "service": "lynkcheck", "kind": x["question"], "result": {"yes": "passed", "waiting": "waiting"}.get(x["state"], "closed"), "reasons": []} for x in asks.mine(m)]
    def start(m, b):
        if (not b.get("question")) == (not b.get("flow")): raise ValueError("either question or flow is needed")
        if b.get("question"):
            x = asks.ask(m, "staff", b["question"], b["country"]); return {"id": x["id"], "kind": b["question"], "result": "waiting", "code": x["code"], "url": f"https://account.lynkomni.com/checks#{x['code']}", "until": x["until"]}
        if not b.get("person") or not str(b.get("purpose") or "").strip(): raise ValueError("a flow needs person and purpose")
        f = next((i for i, f in cases.flows.items() if f["merchant"] == m and f["name"] == b["flow"]), None)
        if f is None: raise KeyError("there is no such flow")
        who = p.account.db.execute("select person from acct_people where username=? and status='active'", (b["person"].lstrip("@").lower(),)).fetchone()
        if who is None: raise KeyError("there is no such person")
        x = cases.ask(m, "app", "staff", f, who[0], b["country"], b["purpose"])
        if x.get("refused"): raise ValueError(CHECK_SAYS[x["refused"]])
        return {"id": x["check"], "kind": b["flow"], "result": "waiting", "code": None, "url": "https://account.lynkomni.com/checks", "until": None}
    reads("check:checks.read", checks); writes("check:checks.write", start)
    def helper(m, b):
        x = p.helper_proofs.check(b["shown"], {k: b[k] for k in ("nonce", "to", "act", "minor", "currency") if b.get(k) is not None}); y = x["most"] or {}
        return {"result": x["result"], "why": x["native"], "acts_for": x["for"], "does": x["does"], "most_minor": y.get("minor"), "currency": y.get("currency"), "until": x["until"]}
    writes("check:helpers.ask", helper)

    # ---- LynkAcademy: the organisation's courses and how its learners do, by its own code for a person; a course that comes in is a draft for a person
    ac = p.academy; one = lambda q, k, v: q.get(k) in (None, v)
    def courses(m, q): return [x for x in ac.all(m, "course") + [came(x) for x in ac.waiting(m)] if one(q, "state", x["state"])]
    def came(x): return {"id": x["id"], "title": x["title"], "state": "draft", "version": 0, "langs": [x["lang"]], "lessons": len(x["lessons"])}
    def bring(m, b): i = ac.bring(m, b["title"], b["lang"], b["lessons"]); return next(came(x) for x in ac.waiting(m) if x["id"] == i)
    def results(m, q):
        certs = [{"id": x["id"], "course": x["course"], "learner": x["learner"], "kind": "certificate", "lesson": None, "mark_bp": None, "passed": x["state"] == "valid", "day": x["day"], "until": x["until"], "certificate": x["code"]} for x in ac.all(m, "certificate")]
        return [x for x in [{**x, "kind": "mark", "until": None, "certificate": None} for x in ac.all(m, "result")] + certs if one(q, "course", x["course"]) and one(q, "learner", x["learner"]) and one(q, "kind", x["kind"])]
    reads("academy:courses.read", courses); writes("academy:courses.write", bring)
    reads("academy:learners.read", lambda m, q: [x for x in ac.all(m, "enrol") if one(q, "course", x["course"]) and one(q, "learner", x["learner"])]); reads("academy:results.read", results)

    # ---- a delivery company LynkOmni checked: the deliveries it may take, and each step to the buyer's code
    reads("storefront:deliveries.read", lambda m, q: [x for x in p.delivery_jobs.all(m) if q.get("state") in (None, x["state"])]); writes("storefront:deliveries.write", change=lambda m, i, b: p.delivery_jobs.move(m, i, b))

    # ---- LynkExchange: the newest rates while they are fresh, a price with everything in it, and requests to be paid from abroad. An order itself is placed by a person
    xo, xc = p.exchange_office, p.exchange_cloud; xt = lambda: int(xo.now())
    def rates(m, q): return [{"id": k, "from_currency": k[:3], "to_currency": k[4:], "rate_top": x["rate"][0], "rate_bottom": x["rate"][1], "at": x["at"]} for k, x in xc.rates.items() if xc.fresh(k[:3], k[4:], xt()) and q.get("from") in (None, k[:3]) and q.get("to") in (None, k[4:])]
    def price(m, b):
        o = xo.quote(m, b["from_currency"], b["to_currency"], b["amount_minor"])
        if o["state"] != "quoted": raise ValueError(AF.EXCHANGE_SAYS[o["state"]])
        return {"id": o["quote_id"], "amount_minor": o["amount"], "from_currency": o["currency"], "to_amount_minor": o["to_amount"], "to_currency": o["to_currency"], "part_minor": o["part"], "above_mid_bp": o["above_mid_bps"], "until": int(xo.quotes.get(o["quote_id"])["until"])}
    def request(i, x): return {"id": i, "state": "ended" if x["state"] == "open" and xt() >= x["until"] else x["state"], "amount_minor": x["amount"], "currency": x["currency"], "until": x["until"]}
    def ask_for(m, b):
        why = AF.request_says(b)
        if why: raise ValueError(why)
        x = xc.ask(m, b["amount_minor"], b["currency"], b["days"]); return {**request(x["id"], xc.asks.get(f"{m}|{x['id']}")), "url": f"https://lynkomni.com/exchange#{x['code']}"}      # the link is given once and kept nowhere
    def stop_asking(m, i, b):
        x = xc.asks.get(f"{m}|{i}")
        if x is None: raise KeyError("there is no such request")
        if request(i, x)["state"] != "open" or not xc.end_ask(m, i): raise ValueError("this request is over")
        return {**request(i, xc.asks.get(f"{m}|{i}")), "url": None}
    reads("exchange:rates.read", rates); writes("exchange:quotes.write", price)
    reads("exchange:requests.read", lambda m, q: [y for y in (request(i, x) for i, x in xc._mine(xc.asks, m)) if q.get("state") in (None, y["state"])]); writes("exchange:requests.write", ask_for, stop_asking)

    # ---- the services whose records live on the business's own devices (catalog/device-records.v1.json): filtered by any plain field, ?state=open
    from_ask = {"gate:passes.read": "gate:passes.write", "trace:shipments.read": "trace:shipments.write", "stock:transfers.read": "stock:transfers.write", "crm:tasks.read": "crm:tasks.write"}; dr = p.device_records
    def listed(m, scope): l = dr.all(m, scope); return dr.with_asks(m, l, from_ask[scope]) if scope in from_ask else l
    def put(scope): return lambda m, b: {"id": dr.ask(m, scope, b), "state": "asked"}
    for scope in DR.REG["asks"]["scopes"]: writes(scope, put(scope))
    def kept(scope):
        plain = {k for k, t in AF.F["gives"][scope].items() if t.rstrip("?") in ("text", "yesno")}
        return lambda m, q: [x for x in listed(m, scope) if all(str(x[k]).lower() == str(v).lower() for k, v in q.items() if k in plain)]
    for scope in DR.REG["scopes"]: reads(scope, kept(scope))
