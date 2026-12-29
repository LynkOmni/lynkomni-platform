"""The automations of LynkAds and its links with the other services (build section 12), each registered in catalog/automations.v1.json and
run by LynkFlow. They read what the other services say (stock, the queue, the shop's prices, orders, the books) and never keep a copy of
their records. None raises a total budget, publishes an advert or pays a bill: making is a draft for a person, resting can be undone with
one press (AdOutside.run_anyway), and the rest only tells. A campaign follows only what its owner chose in AdOutside.watch."""
import time
from datetime import date as _date
from urllib.parse import urlsplit

from core import ad_campaign as K, ad_formats as F, ad_plan as P, ad_prepaid as AP, ad_ready as READY
from core.regions import country
from services.billing import PRICE_CURRENCY

DAY = 86400
TIRED = {"days": 3, "times": 2}                                                       # the last days' cost for one result against the first days'
ODD = {"days": 3, "times": 3}                                                         # a day's spending against the usual day
ENDS_IN = 14                                                                          # a connection that ends within this many days is told
OFF = ("cancelled", "refused", "lapsed", "payment_failed", "returned", "failed")       # an order that did not stay sold


def _day(now): return int(now) // DAY


def _first(orders, o):
    """Is this the buyer's first order in this shop? None where the order does not say who and where."""
    if not o.get("buyer") or not o.get("merchant") or o.get("at") is None: return None
    return not any(z["buyer"] == o["buyer"] and z["merchant"] == o["merchant"] and z["at"] < o["at"] and z.get("placed_at") and z["step"] not in OFF for z in orders.values() if z is not o and "buyer" in z)


def _site(address):
    """The site and the page of an address: what follows "?" or "#" may change with every visit."""
    if not address: return ""
    u = urlsplit(address); return (u.hostname or "").removeprefix("www.") + u.path.rstrip("/")


class AdAutomations:
    def __init__(self, flow, platform):
        self.f, self.p, self.x, self.done, self.page = flow, platform, platform.ad_outside, set(), None
        self.lands = None                                        # link -> the address it ends at after every forward, or None when it could not be read
        for k, fn in self.handlers().items(): flow.handle(k, fn)

    def _once(self, *key):
        if key in self.done: return False
        self.done.add(key); return True

    def orgs(self, shop): return [o for o, r in self.x.orgs.items() if r["shop"] == shop]
    def running(self, shop):
        for i, c in list(self.x.camps.items()):
            if not c["over"] and not c["reach"].stopping and self.x._row(c["org"])["shop"] == shop: yield i, c

    def _rest(self, shop, why, wrong, note):
        """Rests every campaign for which wrong(campaign) is True, wakes the others; None from wrong means this campaign does not follow it."""
        did = {"rested": [], "awake": []}
        for i, c in self.running(shop):
            w = wrong(c)
            if w is None: continue
            if not w and why in c["anyway"]: c["anyway"].remove(why)                     # the reason is gone, so the next one counts again
            if self.x.rest(i, why, w): did["rested" if w else "awake"].append(i)
        return {**did, "undo": "run_anyway", "why": note} if did["rested"] or did["awake"] else None

    def _listing(self, c):
        k = c["watch"].get("listing")
        return self.p.market.listings.get(k) if k else None

    def handlers(self):
        x, p = self.x, self.p

        # ---- making: a draft, never sent
        def new_product(f, shop, pl, now):
            out = []
            for l in p.market.listings.values():
                if l["merchant"] == shop and l["live"] and int(now) - l["listed"] < DAY and self._once("new", l["id"]): out.append({"listing": l["id"], "name": l["name"], "goal": "sales"})
            return {"drafts": out, "why": "something new is on sale: an ad for it is ready to look at, and nothing is sent before you press Send"} if out and self.orgs(shop) else None

        def season(f, shop, pl, now):
            out = []
            for o in self.orgs(shop):
                days = [((_date.fromisoformat(d) - _date(1970, 1, 1)).days, "estimated" in n.lower()) for y in (country(x._row(o)["country"]).get("holidays") or {}).get("years", {}).values() for d, n in y.items()]
                for s in READY.seasons(days, _day(now), ahead=30):
                    if self._once("season", o, s["day"]): out.append({"business": o, **s})
            return {"drafts": out, "why": "a public holiday of your country is less than 30 days away: an ad for it is ready to plan, and nothing is sent before you press Send"} if out else None

        def missing(f, shop, pl, now):
            out = []
            for i, c in self.running(shop):
                o = x._row(c["org"]); ready = F.spread(c["brief"], o["plan"], x.live(o["country"]), list(o["accounts"]))
                need = {k: v[0][:2] for k, v in ready.items() if v and F.FORMAT[k]["platform"] in {K.platform_of(q) for q in c["by"]} and all(m[1] in ("small", "few", "none") for m in v)}
                if need and self._once("missing", i): out.append({"campaign": i, "formats": sorted(need)})
            return {"drafts": out, "why": "these places could show the ad too with one more size, photo or line"} if out else None

        def tired(f, shop, pl, now):
            out = []
            for i, c in self.running(shop):
                d, n = [v for _, v in sorted(c["days"].items())], TIRED["days"]
                if len(d) < 2 * n: continue
                a, b, z = d[0], d[n - 1], d[-1]; y = d[-n]
                early, late = (b[0] - a[0], b[1] - a[1]), (z[0] - y[0], z[1] - y[1])
                if early[1] > 0 and late[0] > 0 and late[0] * early[1] > TIRED["times"] * early[0] * max(1, late[1]) and self._once("tired", i): out.append({"campaign": i, "was": early, "now": late})
            return {"drafts": out, "why": "one result now costs more than twice what it did at the start: people have seen this ad; a fresh one is ready to look at"} if out else None

        # ---- resting and waking
        def sold_out(f, shop, pl, now):
            def wrong(c):
                l = self._listing(c)
                return None if l is None or l["on_hand_milli"] is None else l["on_hand_milli"] <= 0
            return self._rest(shop, "sold_out", wrong, "the advert rests while the product is sold out and comes back with the stock")

        def busy(f, shop, pl, now):
            def wrong(c):
                q = c["watch"].get("queue")
                if not q: return None
                s = next((s for s in p.queue.see_wait(q["place"]) if s["section"] == q["section"]), None)
                return None if s is None else s["about_minutes"] > q["most"]
            return self._rest(shop, "busy", wrong, "the wait is longer than you allow, so the advert rests until it is shorter")

        def page_broken(f, shop, pl, now):
            r = self._rest(shop, "page", lambda c: None if not (c["watch"].get("page") and self.page) else not self.page(c["link"]), "the page the ad opens does not work, so no money is spent on it")
            moved = [i for i, c in self.running(shop) if c["link"] and self.lands and (w := _site(self.lands(c["link"]))) and x.link_moved(i, w)]
            if not moved: return r
            return {"rested": (r or {}).get("rested", []) + moved, "awake": (r or {}).get("awake", []), "undo": "run_anyway", "why": "the link of the ad now opens another page, so it rests until a person at LynkOmni has looked at it"}

        def wrong_price(f, shop, pl, now):
            def wrong(c):
                l = self._listing(c)
                return None if l is None or c["watch"].get("price") is None else l["price"] != c["watch"]["price"]
            return self._rest(shop, "price", wrong, "the advert names a price that is not the shop's price now")

        def gone(f, shop, pl, now):
            return self._rest(shop, "gone", lambda c: None if not c["watch"].get("listing") else not (self._listing(c) or {}).get("live"), "what the advert shows is no longer offered")

        def rights(f, shop, pl, now):
            made = [i for o in self.orgs(shop) for i in x.creators.hourly(o, now)]              # a creator's right ends to the minute, by each country's clock
            if made: return {"rested": made, "why": "the creator's agreement ends within the hour, so the ad stops before it"}
            return self._rest(shop, "rights", lambda c: None if c["watch"].get("rights") is None else _day(now) >= c["watch"]["rights"], "the right to use a photo, song or creator ends today")   # rests the day before nobody may show it

        def loss(f, shop, pl, now):
            def wrong(c):
                n = c["watch"].get("loss")
                if n is None: return None
                sold = any(o["code"].split(".")[0] == next(k for k, v in x.camps.items() if v is c) and o["state"] == "confirmed" for o in x.orders.get(c["org"], {}).values())
                return not sold and sum(r["spent"] for r in c["reach"].p.values()) >= n
            return self._rest(shop, "loss", wrong, "it spent what you allow without one order")

        def frozen(f, shop, pl, now):
            if not (pl.get("new_device") and pl.get("new_payment_way") and pl.get("big_budget")): return None
            out = [i for o in self.orgs(shop) for i in x.freeze(o)]
            return {"rested": out, "why": "a new device, a new way to pay and a big budget came together: nothing is spent until the owner proves it is them"}

        # ---- money
        def moved(f, shop, pl, now):
            out = []
            for i, c in self.running(shop):
                m = x.day(i, _day(now))
                if m: out.append({"campaign": i, "from": m[0], "to": m[1], "cents": m[2]})
            return {"moved": out, "undo": "put_right", "why": "a little of the budget went from the dearest to the cheapest result; the total stays the same"} if out else None

        def nearly_used(f, shop, pl, now):
            out = [i for i, c in self.running(shop) if sum(r["spent"] for r in c["reach"].p.values()) * 100 >= 80 * c["whole"] and self._once("80", i)]
            return {"campaigns": out, "why": "80% of the budget is used"} if out else None

        def unusual(f, shop, pl, now):
            out = []
            for i, c in self.running(shop):
                d = [v[0] for _, v in sorted(c["days"].items())]; per = [b - a for a, b in zip(d, d[1:])]
                if len(per) > ODD["days"] and per[-1] * (len(per) - 1) > ODD["times"] * P.times(c["busy"], max(c["days"]) - 1) * sum(per[:-1]) and self._once("unusual", i, len(per)): out.append({"campaign": i, "today": per[-1], "usual": sum(per[:-1]) // (len(per) - 1)})
            return {"campaigns": out, "why": "yesterday cost more than three times a usual day"} if out else None

        def odd_clicks(f, shop, pl, now):
            s = p.ad_sales; out = [{"advert": i, "clicks": sum(len(g["clicks"]) for g in g_)} for i in sorted(s.camp) if (g_ := s.odd(i)) and self._once("odd", i, sum(len(g["clicks"]) for g in g_))]
            return {"drafts": out, "why": "these clicks look odd: a person at LynkOmni looks, and clicks taken off are never charged"} if out else None

        def bills(f, shop, pl, now):
            """Each platform's month as one draft bill in the books; a person approves it, and only the platform's own bill is ever paid."""
            month, out = time.strftime("%Y-%m", time.gmtime(now)), []
            for o in self.orgs(shop):
                for i, c in x.camps.items():
                    if c["org"] != o: continue
                    for k, r in c["reach"].p.items():
                        new = r["spent"] - c.setdefault("billed", {}).get(k, 0)
                        if K.platform_of(k) == "lynkomni" or new <= 0: continue
                        c["billed"][k] = r["spent"]; out.append([o, K.platform_of(k), new])
            total = {}
            for o, k, n in out: total[(o, k)] = total.get((o, k), 0) + n
            rows = []
            for (o, k), n in sorted(total.items()):
                bill = p.books.record_bill(shop, "server", n, account="6000", supplier=k, bill_id=f"ads:{shop}:{month}:{k}")["bill"] if p.c.store.of(shop, "merchant.registered") and p.c.profile(shop)["currency"] == PRICE_CURRENCY else None
                rows.append({"platform": k, "cents": n, "currency": PRICE_CURRENCY, "bill": bill})
            return {"drafts": rows, "why": "the month's ad costs by platform, ready to approve against each platform's own bill"} if rows else None

        def balance_low(f, shop, pl, now):
            out = []
            for o in {shop, *self.orgs(shop)}:
                if o in p.ad_sales.terms or not any(a["advertiser"] == o and a["state"] == "approved" for a in p.ad_sales.desk.ads.values()): continue
                b = p.ad_sales.balance(o)
                if (b["low"] or not b["left"]) and self._once("purse", o, p.ad_sales.purse(o).added): out.append({"left": b["left"]})
            return {"balances": out, "why": "the money paid ahead is nearly used: ads in LynkOmni's own places rest when it is"} if out else None

        def balance_back(f, shop, pl, now):
            out = []
            for o in {shop, *self.orgs(shop)}:
                mine = [a for a in p.ad_sales.desk.ads.values() if a["advertiser"] == o]
                if o not in p.ad_sales.purses or any(a["state"] in ("approved", "paused", "checking") for a in mine) or any(_day(now) - a["end"] < AP.RULE["idle_days"] for a in mine): continue
                n = p.ad_sales.balance(o)["free"]
                if n > 0: out.append({"cents": n})
            return {"drafts": out, "why": "no ad has used this money for 30 days: it can go back the way it came, once you say yes"} if out else None

        def agency(f, shop, pl, now):
            out = []
            for o in self.orgs(shop):
                for client, bps in x._row(o)["clients"].items():
                    n = sum(r["spent"] for c in x.camps.values() if c["org"] == client for r in c["reach"].p.values()); done = x._row(o).setdefault("client_billed", {}); new = n - done.get(client, 0)
                    if new > 0: done[client] = n; out.append({"client": client, "spent": new, "fee": new * bps // 10_000})
            return {"drafts": out, "why": "each client's ad costs and your fee for the month, ready to send as an invoice"} if out else None

        def shared(f, shop, pl, now):
            out = x.shares.bills(shop)
            return {"drafts": out, "why": "what each business that shares an ad owes for its part, ready for you to send as an invoice"} if out else None

        def waves(f, shop, pl, now):
            out = x.waves.run(shop, _day(now))
            return {"waves": out, "undo": "call_off", "why": "the next countries start on their day when the ones before went well, and wait for you when they did not"} if out else None

        def areas(f, shop, pl, now):
            out = x.button.told(shop)
            return {"areas": out, "undo": "untick the place", "why": "places where ads can show joined or left LynkAds, and your ads follow the places you chose"} if out else None

        def own_rules(f, shop, pl, now):
            did = x.control.run(shop, _day(now), now)
            return {"did": did, "undo": "undo in the history", "why": "one of your own rules for ads spoke"} if did else None

        # ---- people
        def lead(f, shop, pl, now):
            l = x.leads.get(pl.get("lead"))
            if not l or l["record"]: return None
            l["record"] = p.crm.create(shop, "server", "customer", name=l["name"], email=l["email"], phone=l["phone"], tags=("advert",), source="advert")
            l.update(name=None, phone=None, email=None)                                   # LynkCRM and its vault have them now; no second copy stays here
            f.on_event(shop, {"id": f"kept:{pl['lead']}", "type": "AdLeadKept", "payload": {"lead": pl["lead"]}}, now=now, depth=1)
            return {"record": l["record"], "advert": l["code"], "why": "a person asked to be contacted from this ad, with their own yes"}

        def answered(f, shop, pl, now):
            l = x.leads.get(pl.get("lead"))
            if not l or not l.get("talk"): return None                                     # no way to write back inside the platform: a person calls
            r = x.inbox.first_answer(*l["talk"], now)
            return {"lead": pl["lead"], "answered": True, "why": "a new contact got your own approved words at once; a person goes on from there"} if r == "" else None

        def held(f, shop, pl, now):
            m = x.inbox.items.get(pl.get("comment"))
            if not m or not m["why"] or m["looked"]: return None
            x.inbox.hold(pl["comment"]); return {"comment": pl["comment"], "reasons": list(m["why"]), "undo": "show_again", "why": "this comment is hidden until you have looked at it"}

        def no_more(f, shop, pl, now):
            n = x.lists.follow(shop, now)
            return {"people": n, "why": "somebody took their yes back in LynkCRM: they are off every platform's list, and the page shows any platform that has not answered yet"} if n else None

        def just_bought(f, shop, pl, now):
            o = p.market.orders.get(pl.get("order_id"))
            out = [i for l in (o or {}).get("lines", ()) for i in x.lists.bought(shop, o["buyer"], l["listing"])]
            return {"lists": out, "why": "a customer who said yes just bought this, so its ad no longer goes to them"} if out else None

        # ---- truth
        def orders(f, shop, pl, now):
            k = pl.get("order_id"); w = x.waits.get(k)
            if not w: return None
            to, o = pl.get("to") or pl.get("state"), p.market.orders.get(k) or {}
            if to in OFF: state = "returned"
            elif to == "received" or (to == "placed" and o.get("pay") == "online"): state = "confirmed"
            else: return None
            if x.orders.get(w[0], {}).get(k, {}).get("state") == state: return None
            x.order(w[0], k, w[1], state, first=_first(p.market.orders, o))
            return {"order": k, "state": state, "why": "LynkOmni's own books say this order is " + ("paid" if state == "confirmed" else "off") + ", so the ad's count follows"}

        def settings(f, shop, pl, now):
            out = [{"campaign": i, "platform": k, **d} for i, c in self.running(shop) for k, d in c["diff"].items() if self._once("diff", i, k, d["there"], _day(now))]
            return {"differences": out, "why": "this platform holds another limit than the one agreed; one press puts it right"} if out else None

        def corrected(f, shop, pl, now):
            out = [{"campaign": i, **n} for i, c in self.running(shop) for n in c["notes"]]
            for _, c in self.running(shop): c["notes"] = []
            return {"corrected": out, "why": "a platform changed figures it had already given; both the old and the new ones are kept"} if out else None

        def tested(f, shop, pl, now):
            out = []
            for t, r in x.tests.items():
                if x._row(r["org"])["shop"] != shop or r["chosen"]: continue
                s = x.test_says(t, _day(now))
                if s["verdict"] != "running" and self._once("test", t): out.append({"test": t, "says": s["verdict"], "a": s["sum"][:2], "b": s["sum"][2:]})
            return {"drafts": out, "why": "the test is over: a winner is named only when luck alone would hardly show such a difference, and you choose what stays"} if out else None

        def guessed(f, shop, pl, now):
            out = []
            for i, c in x.camps.items():
                if x._row(c["org"])["shop"] != shop or not (c["over"] or c.get("end", _day(now)) < _day(now)): continue
                g = x.guess_checked(i)
                if g and self._once("guess", i): out.append({"campaign": i, **g})
            return {"campaigns": out, "why": "what was guessed beside what came, for the money that was really spent"} if out else None

        # ---- watching
        def refused(f, shop, pl, now):
            out = []
            for i, c in self.running(shop):
                for k, v in c["seen"].items():
                    for fm, w in v.get("adverts", {}).items():
                        if w and self._once("refused", i, k, fm, w): out.append({"campaign": i, "platform": k, "format": fm, "reason": w})
                if c["reach"].p.get("lynkomni", {}).get("state") == "failed" and self._once("refused", i, "lynkomni"): out.append({"campaign": i, "platform": "lynkomni", "format": "", "reason": c["reach"].p["lynkomni"]["why"]})
            return {"drafts": out, "why": "an ad was refused: the reason and what to change are ready to look at"} if out else None

        def ends_soon(f, shop, pl, now):
            out = [{"platform": k, "in_days": a["until"] - _day(now)} for o in self.orgs(shop) for k, a in x._row(o)["accounts"].items() if a.get("until") is not None and a["until"] - _day(now) <= ENDS_IN and self._once("ends", o, k, a["until"])]
            kinds = [e for o in self.orgs(shop) for e in x.ending(o) if e["day"] - _day(now) <= ENDS_IN and self._once("format", e["campaign"], e["platform"], e["format"], e["day"])]
            wide = [e for o in self.orgs(shop) for e in x.changed.touched(o) if self._once("choice", e["campaign"], e["platform"], e["choice"], e["day"])]
            if not out and not kinds and wide: return {"choices": wide, "why": "the platform takes this choice away: say what your ad does without it, or it stops there on that day; it is never shown to more people by itself"}
            if not out and not kinds: return None
            return {"connections": out, "formats": kinds, **({"choices": wide} if wide else {}), "why": "this connection ends soon: renew it so that no ad stops" if out else "the platform ends this kind of ad soon: choose what takes its place, or the nearest kind does on that day"}

        def down(f, shop, pl, now):
            out = [{"campaign": i, "platform": k} for i, c in self.running(shop) for k, v in c["seen"].items() if v.get("late") and self._once("down", i, k, _day(now))]
            return {"platforms": out, "why": "this platform does not answer now; its last figures show, and its limit still counts inside your budget"} if out else None

        def morning(f, shop, pl, now):
            rows = [{"campaign": i, "spent": sum(r["spent"] for r in c["reach"].p.values()), "orders": x.truth_of(i)["orders"], "why": list(c["why"])} for i, c in self.running(shop)]
            return {"campaigns": rows, "why": "the summary you asked for each morning"} if rows else None

        def together(f, shop, pl, now):
            did = x.steady.run([i for i, c in x.camps.items() if x._row(c["org"])["shop"] == shop])
            return {"campaigns": did, "why": "changes that make a platform learn again are sent together, at most once a day; yours have waited long enough"} if did else None

        def profit(f, shop, pl, now):
            out = []
            for i, c in self.running(shop):
                was = "no_profit" in c["why"]; m = x.detail.follow(i); off = "no_profit" in c["why"]
                if m and not c["over"]: x.turn(i)
                if m or was != off: out.append({"campaign": i, "targets": {k: v[1] for k, v in m.items()}, "rests": off})
            return {"campaigns": out, "why": "what a sale leaves has changed, so what one sale may cost here has changed with it; your budget is the same"} if out else None

        def looked(f, shop, pl, now):
            new = x.changed.look(_day(now)); return {"drafts": new, "why": "a platform's own list is not the same as ours any more: a person at LynkOmni looks at it"} if new else None

        def cancel_days(f, shop, pl, now):
            out = [r for o in self.orgs(shop) for r in x.booked.follow(o, _day(now)) + x.booked.tell(o, _day(now))]
            return {"places": out, "why": "the last day to cancel a booked place comes near, or the event it was booked for has moved"} if out else None

        def ruled(f, shop, pl, now):
            out = [i for o in self.orgs(shop) for i in x.brought.day(o)]
            return {"campaigns": out, "undo": "ads-goods-rule", "why": "you wrote a rule for the products of this ad, and your products have changed"} if out else None

        def mailed(f, shop, pl, now):
            out = [who for o in self.orgs(shop) for who in x.changes.mail_day(o, _day(now))]
            for who in out: p.notifier.notify("ads_report_ready", who, f"adsreport|{_day(now)}|{who}", now)
            return {"people": len(out), "undo": "ads-report-mail", "why": "you asked for the results of your ads by email; it holds a link and never a figure"} if out else None

        def report(f, shop, pl, now):
            out = [{"client": k, "campaigns": sum(c["org"] == k for c in x.camps.values())} for o in self.orgs(shop) for k in x._row(o)["clients"] if any(c["org"] == k for c in x.camps.values())]
            return {"drafts": out, "why": "each client's month as a report, ready to look at; nothing is sent before your yes"} if out else None

        return {"ads-new-product": new_product, "ads-season-plan": season, "ads-missing-sizes": missing, "ads-tired": tired, "ads-sold-out": sold_out, "ads-too-busy": busy, "ads-page-broken": page_broken,
                "ads-price-differs": wrong_price, "ads-item-gone": gone, "ads-rights-end": rights, "ads-loss-limit": loss, "ads-freeze": frozen, "ads-budget-moves": moved, "ads-budget-nearly-used": nearly_used,
                "ads-spending-unusual": unusual, "ads-odd-clicks": odd_clicks, "ads-platform-bills": bills, "ads-balance-nearly-used": balance_low, "ads-balance-back": balance_back, "ads-agency-bills": agency, "ads-lead-to-crm": lead, "ads-orders-matched": orders,
                "ads-order-placed": orders, "ads-settings-compared": settings, "ads-figures-corrected": corrected, "ads-own-rules": own_rules, "ads-next-countries": waves, "ads-areas-changed": areas, "ads-shared-costs": shared, "ads-yes-withdrawn": no_more, "ads-just-bought": just_bought, "ads-lead-answered": answered, "ads-comments": held, "ads-test-finished": tested, "ads-forecast-checked": guessed, "ads-refused-fix": refused, "ads-connection-ends": ends_soon, "ads-platform-down": down,
                "ads-morning-summary": morning, "ads-client-report": report, "ads-report-mail": mailed, "ads-goods-rule": ruled, "ads-changes-together": together, "ads-profit-target": profit, "ads-platform-watch": looked, "ads-cancel-days": cancel_days}


def register(flow, platform):
    platform.ad_auto = AdAutomations(flow, platform)
    return platform.ad_auto
