"""The shop's own cards, a reward and a company's bill on a LynkMarket order, in the cloud (LynkMarket options, piece 6), on
core/market_pay.py. LynkOmni holds no money: a card is a debt of the shop (LynkAcc 2200 and 2510), only held here while the order runs and
used once the buyer has received it. What was sold posts to LynkAcc once, when it is received; money going back posts when it went back."""
import json
import secrets
import time
import uuid

from contract.tools.validate_contract import uuid7
from core import cart as K
from core import market as M
from core import market_pay as MP
from core import rewards as W

DONE = ("received", "refused", "cancelled", "lapsed", "failed", "payment_failed")


def _now(n): return time.time() if n is None else n


class MarketPay:
    def __init__(s, platform): s.p, s.tries, s.failed = platform, {}, []          # (person, shop, day) -> wrong codes; bills LynkInv could not make, for the shop

    # ---- cards
    def _held(s, m, card, but=None):
        """What can still be used on a card: never what another order or a payment page is waiting with."""
        waits = sum(x["amount"] for o in s.p.market.orders.values() if o["step"] not in DONE and o["id"] != but for x in o["stored"] if x["id"] == card)
        return s.p.office_money.balance(m, card) - s.p.cart._waiting(card) - waits

    def _own(s, person, m):
        """The cards this person keeps, and the store credit this shop gave them."""
        w = s.p.wallet
        return [c for (shop, c), x in w.cards.items() if shop == m and x["person"] == person] + [c for c, (shop, who) in w.credits.items() if (shop, who) == (m, person)]

    def mine(s, person, m):
        """For the pay page: the person's own cards of this shop that still hold something."""
        return [{"card": c, "held": n, "ends": K.card_code(c)[-4:]} for c in s._own(person, m) for n in [s._held(m, c)] if n > 0]

    def try_code(s, person, m, typed, now=None):
        """A gift card's printed code. {card, held, ends} or {refused: unknown | too_many_tries}: ten wrong ones a day end the trying."""
        t = _now(now); key = (person, m, int(t // M.DAY))
        if s.tries.get(key, 0) >= MP.R["wrong_tries_a_day"]: return {"refused": "too_many_tries"}
        want = "".join(c for c in str(typed or "").upper() if c.isalnum())
        hit = [x["id"] for x in s.p.office_money.stored_value(m)["cards"] if len(want) == K.CART["stored"]["code_length"] and secrets.compare_digest(K.card_code(x["id"]).replace("-", "").encode(), want.encode()) and s._held(m, x["id"]) > 0]
        if len(hit) != 1: s.tries[key] = s.tries.get(key, 0) + 1; return {"refused": "unknown"}
        return {"card": hit[0], "held": s._held(m, hit[0]), "ends": want[-4:]}

    def split(s, person, m, cards, total, t):
        """cards: [{card}] of their own, or [{code}] as typed. {parts, rest} or {refused}."""
        ids, own = [], set(s._own(person, m)) if cards else ()
        for c in cards:
            if c.get("card") in own: ids.append(c["card"]); continue
            got = s.try_code(person, m, c.get("code"), t)
            if "refused" in got: return got
            ids.append(got["card"])
        return K.split(total, [{"id": i, "held": s._held(m, i)} for i in ids])

    def again(s, o, total):
        """The same cards for an order that changed."""
        return K.split(total, [{"id": x["id"], "held": s._held(o["merchant"], x["id"], o["id"])} for x in o["stored"]])

    # ---- a reward and a company
    def rewards(s, person, m, now=None):
        """Rewards from LynkRewards this person can use on an order: a thing the shop adds, or money off the goods."""
        return [v for x in s.p.rewards.mine(person, now) if x["business"] == s.p.rewards.home(m) for v in x["vouchers"]]

    def off(s, m, reward, rows, order=None):
        """What a reward takes off each line, or None when the goods are fewer than it asks for. A reward used on another order takes nothing."""
        v = s.p.rewards.vouchers.get(reward) if reward else None; values = [M.line_value(r) for r in rows]
        if not v or v["m"] != s.p.rewards.home(m) or v["used"] not in (None, order): return [0] * len(rows)
        got = W.off_bill(v, sum(values)); return None if "why" in got else MP.spread(got["off"], values)

    def check(s, person, m, reward, company, t):
        if reward is not None and reward not in {v["id"] for v in s.rewards(person, m, t)}: raise ValueError("this reward cannot be used")
        if company is not None and MP.company_problem(company.get("name", ""), company.get("number")): raise ValueError("a company has a name, and its number only letters and digits")
        if company is not None and company.get("books") is not None and company["books"] not in {b["id"] for b in s.firms(person, s.p.market._biz(m)["currency"], m)}: raise ValueError("only a business this person works at")

    def payouts(s, m, today=None):
        """For the shop: every payout of the payment partner with the orders behind it. Only the partner's report fills it; money paid by hand is never here."""
        om = s.p.office_money; seen = lambda o: {"order": o["id"], "code": o["code"]}
        lines = [{"ref": r, "amount": l["amount"], "provider_fee": l["provider_fee"], "lynkomni_part": l["lynkomni_part"], "payout": l.get("payout_id")} for r, l in om._rows(om.pay, m)]
        mine = {o["id"]: o for o in s.p.market.orders.values() if o["merchant"] == m and o["pay"] == "online" and o["paid"]}
        got = MP.payout_orders([{**p, "day": s._day(m, p)} for p in om.payout_calendar(m, today)], lines, [{"ref": o.get("pay_ref"), "order": o["id"], "paid": o["paid"]} for o in mine.values() if o["refund"] != "returned" or o.get("pay_ref")])
        for r in [x for p in got["payouts"] for x in p["rows"]] + got["waiting"]: r.update(seen(mine[r["order"]]))
        return got

    def _day(s, m, p): return (s.p.office_money.out.get(f"{m}|{p['id']}")["arrived"] or p["expected_on"]) if p["state"] == "arrived" else p["expected_on"]

    def firms(s, person, currency, but=None):
        """The businesses this person works at that can take the order as an expense: never the shop itself, and in one currency."""
        def cur(m):
            try: return s.p.market._biz(m)["currency"]
            except ValueError: return None
        return [{"id": b["internal"], "name": b["name"]} for b in s.p.account.memberships(person) if b["internal"] != but and cur(b["internal"]) == currency]

    def keep(s, o, reward, company, join=False):
        if join is True: o["join"] = True                                          # their own yes to the shop's points programme, never ticked before
        if company is not None and company.get("books"): o["books"] = company["books"]
        if reward is not None: s.p.rewards.use(o["merchant"], reward, o["id"], s.p.market._at, total=o["goods"] + o.get("reward_off", 0)); o["reward"] = reward
        if company is not None: o["company"] = s.p.vault.put(o["buyer"], "order_company", json.dumps({"name": " ".join(company["name"].split()), "number": str(company.get("number") or "").strip()}, ensure_ascii=False))

    def seen(s, o):
        """For the buyer and the shop alike: who the bill is for, its number once it exists, and the reward to add."""
        v = s.p.rewards.vouchers.get(o.get("reward")); c = json.loads(s.p.vault.get(o["company"]) or "null") if o.get("company") else None
        return {"reward": v["what"] if v and not v.get("kind") else None, "company": c, "bill": o.get("bill"), "expense": o.get("expense"), "points": o.get("points")}

    # ---- points for an order (LynkRewards, services/rewards.py): given once, when it was received
    def _sold(s, o):
        """The goods of an order by name: pieces and amounts, without delivery, and without what the scale said less."""
        items, parts = {}, {}
        for l in o["lines"]:
            n = s.p.market.listings[l["listing"]]["name"]; items[n] = items.get(n, 0) + max(1, l["qty_milli"] // 1000); parts[n] = parts.get(n, 0) + M.line_value(l) - l.get("weighed_back", 0)
        return sum(parts.values()), items, parts
    def would_give(s, person, m, goods, items=None, parts=None, now=None):
        """What an order of these goods would give, said before paying: at least so many points, and whether the person is in the programme already."""
        R = s.p.rewards; h = R.home(m); p = R.programmes.get(h); day = W.add_days("1970-01-01", int(_now(now) // 86400))
        if not p or R.closed(h, day): return None
        i = R.by.get((h, person)); x = R.members.get(i)
        if x and x.get("out"): return None
        lv = p.get("levels", []); base = W.base_points(p, goods, items, parts, not any(v["member"] == i and v["day"] == day for v in R.sales.values()))
        return {"points": base + (W.bonus(base, lv[W.level_now(x, lv, day)]["bonus_bp"]) if x and W.level_now(x, lv, day) >= 0 else 0), "member": x is not None, "word": p.get("word")}
    def _points(s, o, t):
        R, m = s.p.rewards, o["merchant"]; h = R.home(m)
        if h not in R.programmes: return
        if (h, o["buyer"]) not in R.by:
            if not o.get("join"): return
            try: R.join(o["buyer"], m, True, now=t)
            except PermissionError: return                                                # the shop's plan has no room: the order is right all the same
        total, items, parts = s._sold(o); o["points"] = s.p.reward_offers.sale(m, o["id"], o["buyer"], total, items=items, parts=parts, now=t)["points"]

    # ---- the order goes on
    def ended(s, o):
        """An order that ended before it was handed over: the reward is free again, and the cards were never used."""
        v = s.p.rewards.vouchers.get(o.get("reward"))
        if v and v["used"] == o["id"]: v["used"] = None

    def received(s, o, cash, t):
        m, less = o["merchant"], sum(l.get("weighed_back", 0) for l in o["lines"]); over = max(0, less - o["rest"]) if o["pay"] == "cash" else 0       # the scale said less than was to pay by hand: the cards pay less
        for x in reversed(o["stored"]): n = min(over, x["amount"]); x["amount"] -= n; over -= n
        if o["pay"] == "cash": o["money_back"] = o.get("money_back", 0) + min(less, o["rest"])
        by_cards = sum(x["amount"] for x in o["stored"])
        for x in o["stored"]:
            if x["amount"]: s.p.c.store.append(m, "server", "VoucherRedeemed", {"redemption_id": uuid7(), "voucher_id": x["id"], "amount": x["amount"], "currency": o["currency"], "side": "external"})
        money = cash if o["pay"] == "cash" else o["paid"]; mine = max(0, MP.shops_part(money - o.get("import", 0), o["delivery"], bool(o["choice"] and o["choice"]["by"] == "matched")))
        matched = bool(o["choice"] and o["choice"]["by"] == "matched"); fee = MP.fee_for_shop(money, o["delivery"], (o["choice"] or {}).get("seller_pays", 0), matched and o["way"] == "delivery")
        if fee["cost"]: online = fee["taken"] if o["pay"] == "online" else 0; s.p.books._post_journal(m, "market_delivery", [l for l in (["6000", fee["cost"], 0], ["1010", 0, online], ["2000", 0, fee["cost"] - online]) if l[1] or l[2]], "lynkmarket")
        s._points(o, t)
        if o.get("books"): s._expense(o, money)
        if not o.get("company"): s._post(m, "1000" if o["pay"] == "cash" else "1010", mine); return
        o["bill"] = s._bill(o, mine, by_cards)

    def _post(s, m, into, amount):
        """The sale in the books: money in, what was earned and its tax. What cards paid was posted by the cards."""
        if not amount: return
        tot = s.p.invoicing.totals(m, [{"qty_milli": 1000, "unit_minor": amount}], included=True)
        s.p.books._post_journal(m, "market_sale", [l for l in ([into, amount, 0], ["4000", 0, tot["net_minor"]], ["2100", 0, tot["tax_minor"]]) if l[1] or l[2]], "lynkmarket")

    def _expense(s, o, money):
        """What the person paid with their own money, as a claim at the business they chose; somebody else there approves it."""
        if not money or o["books"] not in {b["id"] for b in s.firms(o["buyer"], o["currency"], o["merchant"])}: return   # they left it since
        o["expense"] = {"claim": s.p.books.submit_claim(o["books"], o["buyer"], "receipt", total_minor=money)["claim"], "over": 0}

    def _expense_back(s, o, amount):
        """Money that came back: a claim nobody approved yet asks for less; after that the person is told to give it back."""
        x = o.get("expense")
        if not x or not amount: return
        c = s.p.books.claims[x["claim"]]
        if c["state"] != "submitted": x["over"] += amount; return
        c["total"] = max(0, c["total"] - amount); c["state"] = c["state"] if c["total"] else "withdrawn"

    def _bill(s, o, mine, by_cards):
        """LynkInv makes the bill for the company, paid already. When the shop's plan cannot, the sale still posts and the shop is told."""
        m, c = o["merchant"], json.loads(s.p.vault.get(o["company"])); into = "cash" if o["pay"] == "cash" else "mobile_money"
        if not mine: return None
        name = " · ".join(x for x in (c["name"], c["number"]) if x)
        try: v = s.p.invoicing.issue(m, name, [{"name": o["code"], "qty_milli": 1000, "unit_minor": mine}], included=True, due_days=0)
        except PermissionError as why: s.failed.append({"merchant": m, "order": o["id"], "why": str(why)}); s._post(m, "1000" if into == "cash" else "1010", mine); return None
        s.p.invoicing.record_payment(m, v["id"], into, v["total_minor"], provider_confirmed=True, payment_ref=o["id"])
        return {"id": v["id"], "number": v["number"], "label": v["label"], "total": v["total_minor"], "by_cards": by_cards}

    def back(s, o, amount, why, t):
        """(what goes back as money, what as store credit). Store credit is given at once: it is the shop's own."""
        if why == "changed": return amount, 0                                       # a cheaper order: only money above the new amount goes back
        if o.get("points") is not None: s.p.reward_offers.refund(o["merchant"], o["id"], amount, now=t)      # its points go back in the same share
        left = o["rest"] - o.get("money_back", 0); x = MP.back_split(amount, left if o["pay"] != "cards" else 0); o["money_back"] = o.get("money_back", 0) + x["money"]
        if x["credit"]:
            cid = str(uuid.uuid4()); s.p.wallet.credits[cid] = (o["merchant"], o["buyer"])
            s.p.c.store.append(o["merchant"], "server", "StoreCreditIssued", {"credit_id": cid, "customer_id": str(uuid.uuid4()), "amount": x["credit"], "currency": o["currency"], "reason": "return", "side": "external"})
        return x["money"], x["credit"]

    def tick(s, t):
        """The company's name and number leave the order once it is over; the bill keeps what the law asks for."""
        for o in s.p.market.orders.values():
            if o.get("company") and o["step"] in DONE:
                end = o.setdefault("company_until", t + M.MARKET["wishes"]["delete_after_end_days"] * M.DAY)
                if t >= end: s.p.vault.db.execute("delete from pii_vault where ref=?", (o.pop("company"),)); s.p.vault.db.commit()

    def went_back(s, o, amount, by_hand):
        """Money that was returned for goods already sold leaves the books the way it came."""
        s._expense_back(o, amount)
        if amount and o["received_at"]: s.p.books._post_journal(o["merchant"], "market_refund", [["6400", amount, 0], ["1000" if by_hand else "1010", 0, amount]], "lynkmarket")
