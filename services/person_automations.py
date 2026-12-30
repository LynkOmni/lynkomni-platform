"""The automations of build section 7 that serve a person who deals with a business (catalog/automations.v1.json), run by LynkFlow
on services/person_side.py. None moves money, and no event carries a name, a contact, anybody's words or a figure of a payslip."""
from core import person_side as P
from services.flow import REGISTER


def register(flow, platform):
    k = platform.person_side

    def note(message, person, ref, now, **kw): return platform.notifier.notify(message, person, ref, now, **kw)["state"] not in ("refused", "suppressed", "duplicate")

    def shop_assistant(f, m, p, now):
        a = k.answer(p["thread_id"], now)
        if a is None: return None
        f.emit(m, "ShopQuestionAnswered", {"thread_id": p["thread_id"], "topic": p["topic"], "answer": a["kind"], "listings": [x["listing"] for x in a.get("items", [])]}, "shop-assistant", now)
        return {"answer": a["kind"], "why": "answered only from the shop's own list and opening hours" if a["kind"] != "staff" else "the shop's records do not hold the answer, so its staff gets the question"}

    def closed_hours(f, m, p, now):
        st = k.open_state(m, now)
        if not st["known"] or st["open"]: return None
        o = st["opens"] or {"day": None, "minute": None}; key = (p["thread_id"], o["day"], o["minute"])
        if key in k.away: return None                                                          # told once each time the shop is closed
        k.away.add(key)
        f.emit(m, "ChatAwaySent", {"thread_id": p["thread_id"], "opens_day": o["day"], "opens_minute": o["minute"], "lang": p.get("lang", "en")}, "closed-hours-reply", now)
        return {"opens": o, "why": "the shop is closed: the person is told once, with the time it opens again"}

    def ask_reviews(f, m, p, now):
        n = 0
        for (biz, sale), at in sorted(k.to_ask.items(), key=lambda x: x[1]):
            if biz != m or now - at < P.R["review"]["after_hours"] * 3600: continue
            del k.to_ask[(biz, sale)]; b = k.buyers.get((m, sale))
            if b is None or not b["review"]: continue                                            # nobody agreed to be asked, or they left
            last = k.reviewed.get((b["person"], m))
            if last is not None and now - last < P.R["review"]["rest_days"] * 86400: continue
            if not note("review_request", b["person"], f"review:{sale}", now, record=sale, business=m, lang=b["lang"], consent=True): continue
            k.reviewed[(b["person"], m)] = now; n += 1
            f.emit(m, "ReviewAsked", {"sale_id": sale, "lang": b["lang"]}, "review-request", now)
        return {"asked": n, "why": "buyers who said yes are asked once, the day after they bought, and not again for a while"} if n else None

    def wallet(f, m, p, now):
        got = k.file(m, p, now)
        if got is None: return None
        f.emit(m, "WalletFiled", {"sale_id": p["sale_id"], "filed": got["filed"]}, "receipt-wallet", now)
        return {**got, "why": "the buyer gave their code at the till, so the receipt and its warranties are in their own wallet"}

    def translate(f, m, p, now):
        x = k.shown.get(p["message_id"])
        if x is None or p["from_lang"] == p["to_lang"]: return None                              # one language: nothing is shown
        from services.translation import ContentTranslator
        r = ContentTranslator(k.words).show(x["original"], p["from_lang"], p["to_lang"], online=True)
        if not r["translated"]: return None                                                      # refused or no engine: the person reads the original
        x.update(text=r["text"], translated=True)
        return {"message": p["message_id"], "from": p["from_lang"], "to": p["to_lang"], "why": "the two people write in different languages; the original stays one tap away"}

    def payout(f, m, p, now):
        x = k.payouts.get(p["payout"])
        if x is None: return None
        owner = platform.person_side.owner_of(m)
        if not note("storefront_payout", owner, f"payout:{p['payout']}", now, record=p["payout"], business=m, facts={k_: x[k_] for k_ in ("price", "charges", "share", "paid", "currency")}): return None
        return {"sales": len(x["sales"]), "why": "the licensed provider paid the seller; every sale's price, charges, LynkOmni's share and what was received are shown"}

    def after_delivery(f, m, p, now):
        person = k.follows.get((m, p["delivery_id"]))
        if person is None: return None
        asked = platform.survey.ask_after(m, "delivery", person=person, now=now)
        return {"asked": 1, "why": "a delivery was handed over; one question to the person who followed it, within the business's rest days"} if asked else None

    def payslip(f, m, p, now):
        if k.told_to is None or not note("payslip_ready", k.told_to, f"payslip:{p['payslip']}", now, record=p["payslip"], business=m): return None
        return {"told": 1, "why": "the payslip is ready in the staff member's own account; the message carries no figure"}

    def arrived(f, m, p, now):
        done = []
        for l in p["lines"]: done += P.arrived([x for x in k.waiting.values() if x["m"] == m], l["product_id"], l["quantity_milli"])
        for i in done:
            x = k.waiting[i]; x["told"] = True
            note("pre_order_arrived", x["person"], f"preorder:{i}", now, record=i, business=m, lang=x["lang"])
            f.emit(m, "PreOrderArrived", {"pre_order": i, "product_id": x["product"]}, "pre-order-arrived", now)
            k._moved(m, i, "arrived", now)
        return {"arrived": len(done), "why": "goods came in: the longest waiting orders are served first, and each is told once when all of it is here"} if done else None

    def renewal(f, m, p, now):
        due = k.renewals(m, now)
        for d in due:
            note("card_renewal_soon", platform.person_side.owner_of(m), f"renewal:{d['card']}:{d['shop']}:{d['day']}", now, facts={"day": d["day"], "amount": d["last_amount"], "currency": d["currency"]}, record=d["card"])
            f.emit(m, "CardRenewalSoon", {"card": d["card"], "day": d["day"], "period": d["period"]}, "card-renewal-alert", now)
        return {"soon": len(due), "why": "the same shop took money at an even distance at least three times, so it is likely to do so again within three days (an estimate)"} if due else None

    def reason(f, m, p, now):
        q = k.outside.get(p["txn"])
        if q is None: return None
        note("card_spending_reason", platform.person_side.holder_of(m, p["card"]), f"reason:{p['txn']}", now, record=p["txn"], business=m, facts={"rules": q["why"]})
        f.emit(m, "CardReasonAsked", {"txn": p["txn"], "card": p["card"]}, "card-spending-reason", now)
        return {"asked": 1, "why": "the payment is outside the organisation's own rules; the person who holds the card is asked why. It is a question, not an accusation"}

    w = platform.rewards

    def points_expiry(f, m, p, now):
        due = w.expiring(m, now); w.daily_levels(m, now)
        for d in due:
            x = w.members[d["member"]]
            if platform.reward_run.may_tell(m, "points_expiring"): note("points_expiring", x["person"], f"points:{x['id']}:{d['day']}", now, business=m, record=x["id"], lang=x["lang"], facts={"points": d["points"], "day": d["day"]})
        return {"told": len(due), "why": "points run out within two weeks; each member is told once for that day"} if due else None

    def birthday(f, m, p, now):
        due = w.birthdays(m, now)
        for d in due:
            x = w.members[d["member"]]
            if platform.reward_run.may_tell(m, "birthday_reward"): note("birthday_reward", x["person"], f"birthday:{d['voucher']}", now, business=m, record=d["voucher"], lang=x["lang"], consent=True)
            f.emit(m, "BirthdayRewardIssued", {"member": x["id"]}, "birthday-reward", now)
        return {"given": len(due), "why": "members who chose it get their birthday reward, once a year; only the day and month are kept"} if due else None

    def level(f, m, p, now):
        x = w.members.get(p["member"])
        if x is None: return None
        lv = w.programmes[x["m"]].get("levels", [])
        if platform.reward_run.may_tell(m, "reward_level_changed"): note("reward_level_changed", x["person"], f"level:{x['id']}:{p['level']}:{int(now // 86400)}", now, business=m, record=x["id"], lang=x["lang"], facts={"level": lv[p["level"]]["name"] if p["level"] >= 0 else None})
        return {"level": p["level"], "why": "the points earned in the last year reach another level; the member is told what it brings"}

    for aid, fn in {"points-expiry-notice": points_expiry, "birthday-reward": birthday, "level-change": level, "shop-assistant": shop_assistant, "closed-hours-reply": closed_hours, "review-request": ask_reviews, "receipt-wallet": wallet,
                    "chat-translation": translate, "storefront-payout-notice": payout, "survey-after-delivery": after_delivery, "hr-payslip-ready": payslip, "pre-order-arrived": arrived,
                    "card-renewal-alert": renewal, "card-spending-reason": reason}.items():
        if REGISTER[aid]["build_section"] != 7: raise ValueError(aid)
        flow.handle(aid, fn)
