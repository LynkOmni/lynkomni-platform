"""The office services in a customer conversation (CHAT UPDATE 74.5; section 4 step D4c), on the rules of core/chat.py and the
links of catalog/connections.v1.json (inv-chat, acc-chat, crm-chat, stat-chat; motion-chat and sentry-chat joined in build section 7B, exchange-chat in section 10).

Into the chat: LynkInv's invoice, quote and credit-note cards, LynkAcc's statement and reminder cards, and LynkStat's report card
with the chat figures. From the chat: make a quote or an invoice, note a payment promise, add a new customer, a note or a
follow-up. Every card comes from its own service and follows its rules, states and prices: a card only shows the service's
words, and its actions (Pay, Accept) open that service's own step; the chat never does them. Every conversation goes on the
customer's LynkCRM timeline and on the record it is about. The chats behind a figure open only for the roles allowed.

A card is sent by the cloud alone (chat.card_sent, ConversationCardSent in the contract); a message's words are never in an
event."""
import time, uuid

from core import chat as CH, track_links as TL
from core.vote_voter import RULES as VOTER
from services.improvements import Table

OFFICE_CARDS = {k: v for k, v in CH.CARDS.items() if v["service"] in ("lynkinv", "lynkacc", "lynkstat", "lynkfiles", "lynkhr", "lynkproject", "lynkvote", "lynktrace", "lynksentry", "lynkbooking", "lynkexchange") or k == "product"}   # the LynkFiles, LynkHR and LynkProj cards joined in build section 4B, LynkTrace's shipment card in 7B, LynkBooking's in 8
ALERT_KINDS = ("theft", "tamper", "custody")   # an alert card is only ever about a thing: a crash or a call for help is about a person
SHIPMENT_ASKS = {"reschedule": "new_time", "leave_with": "place"}   # a card's action -> the request the tracker takes (catalog/track-links.v1.json)
OPEN_CHATS_ROLES = ("owner", "manager")          # who may open the chats behind a figure (74.5: by role)


class OfficeChat:
    def __init__(s, p, now=time.time):
        s.p, s.now, db = p, now, p.c.store.db
        s.convs, s.follow, s.notes = Table(db, "oc_convs"), Table(db, "oc_follow"), Table(db, "oc_notes")

    # ---- conversations on the record they are about ----------------------------------------------------------------------------
    def open(s, m, customer=None, about=None, side="internal"):
        """A conversation with a customer, optionally about a record ('Chat about this'); it goes on the customer's timeline."""
        if about is not None and about[0] not in CH.CHAT["chat_about"]["records"]:
            raise ValueError("that record cannot be chatted about")
        cid = uuid.uuid4().hex
        s.convs.put(cid, {"merchant": m, "customer": customer, "about": list(about) if about else None, "side": side, "cards": [], "opened": s.now(),
                          "first_reply_min": None, "solved_min": None, "reopened": 0, "solved_by_assist": False})
        if customer:
            s.p.crm.add_activity(m, customer, "chats", s.now(), cid)
        if about:
            s.p.c.store.append(m, "server", "chat.about", {"conversation": cid, "kind": about[0], "record": about[1]})
        return cid

    # ---- cards into the chat -----------------------------------------------------------------------------------------------------
    def _body(s, m, kind, rec):
        """The card's facts, read from its own service; the words and states are the service's."""
        inv = s.p.invoicing
        if kind == "invoice":
            v = inv.inv[rec]
            if v["merchant"] != m:
                raise PermissionError("not this business's invoice")
            return {"number": v["number"], "label": v["label"], "currency": v["currency"], "total_minor": v["total_minor"],
                    "to_pay_minor": max(inv.outstanding(rec), 0), "state": inv.state(rec)}
        if kind == "credit_note":
            n = inv.notes.get(rec)
            if not n or inv.inv[n["invoice"]]["merchant"] != m:
                raise ValueError("no credit note with that id")
            return {"invoice_number": inv.inv[n["invoice"]]["number"], "amount_minor": n["amount_minor"], "reason": n["reason"]}
        if kind in ("quote", "statement"):
            d = inv.docs.get(rec)
            if not d or d["merchant"] != m or d["kind"] != kind:
                raise ValueError(f"no {kind} with that id")
            return {"kind": kind, "total_minor": d.get("total_minor"), "from": d.get("from")}
        if kind == "reminder":
            v = inv.inv[rec]
            return {"number": v["number"], "to_pay_minor": max(inv.outstanding(rec), 0), "promise": v.get("promise"), "step": (v.get("reminders") or [None])[-1]}
        if kind == "report":
            return s.chat_figures(m)
        if kind in ("document", "offer"):                               # LynkFiles (and an offer kept there): never the file's name or content
            d = s.p.files.docs.get(rec)
            if not d or d["merchant"] != m:
                raise ValueError("no document with that id")
            return {"kind": d["kind"] if kind == "document" else "offer", "versions": len(d["versions"])}
        if kind == "document_request":
            q = s.p.files.doc_requests.get(rec)
            if not q or q["merchant"] != m:
                raise ValueError("no request with that id")
            return {"kind": q["kind"], "due": q["due"], "state": q["state"]}
        if kind == "project_update":
            pj = s.p.projects
            tasks = pj.project_tasks(m, rec)
            pr = pj._project(m, rec)
            nxt = sorted((v["day"], k) for k, v in pr["milestones"].items() if not v["reached"])
            return {"tasks": len(tasks), "done": sum(1 for t in tasks if t["state"] == "done"), "next_milestone": nxt[0][1] if nxt else None}   # never costs or rates
        if kind == "shipment":                                          # the customer's own view: steps and times, never who carries it or where
            r = s.p.tracking.t.recs.get(("delivery", rec))
            if not r or r["owner"] != m:
                raise ValueError("no delivery with that id")
            v = s.p.tracking.view("delivery", rec, "customer", s.now())
            return {k: v[k] for k in ("state", "step", "steps", "eta", "late", "progress", "ended")}
        if kind == "booking":                                           # when, how it stands and what is still to pay; never who else comes
            b = s.p.booking_auto.bk.get(f"{m}|{rec}")
            if not b:
                raise ValueError("no booking with that id")
            return {"kind": b["kind"], "starts": b["from"], "ends": b["to"], "state": b["state"], "to_pay_minor": max(b["total"] - b["paid"], 0) if b["state"] == "confirmed" else 0, "currency": b["currency"], "coming": b["coming"]}
        if kind == "alert":                                             # the thing's own customer: what kind and whether it is over, never where or who
            i = s._incident(m, rec)
            return {"kind": i["kind"], "opened": i["opened"], "ended": i["ended"]}
        if kind == "vote_invitation":                                   # what and until when; never a code, a choice, the turnout or a result
            v = s.p.vote.votes.get(rec)
            if not v or v["merchant"] != m or v["state"] != "open":
                raise ValueError("no open vote with that id")
            return {"vote": v["public_id"], "kind": v["rules"]["kind"], "closes_at": v["rules"].get("closes_at")}
        if kind == "product":                                           # one of the shop's own listed products, with today's price
            x = s.p.market.listings.get(rec)
            if not x or x["merchant"] != m or not x["live"]:
                raise ValueError("no listed product with that id")
            return {"name": x["name"], "price_minor": x["price"], "currency": x["currency"], "can_order": x["on_hand_milli"] is None or x["on_hand_milli"] > 0}
        if kind == "exchange":                                          # a payment from abroad: how it stands and the two amounts; never a rate to deal on, a bank detail or LynkOmni's part
            o = s._from_abroad(m, rec)
            return {"state": o["state"], "sends_minor": o["amount"], "sends_currency": o["from"], "arrives_minor": o["to_amount_quoted"], "arrives_currency": o["to"], "invoice_number": s.p.invoicing.inv[o["for_id"]]["number"]}
        raise ValueError("not an office card")

    def _from_abroad(s, m, rec):
        """An order with which a customer abroad pays one of this business's invoices. Any other exchange is nobody's business in a chat."""
        o = s.p.exchange_office.orders.get(rec)
        if not o or o["merchant"] != m or o["practice"] or o["kind"] != "invoice_in" or o["for_id"] not in s.p.invoicing.inv:
            raise ValueError("no payment from abroad with that id")
        return o

    def _incident(s, m, rec):
        """LynkSentry's incident as its own events tell it; only one about a thing can be a card."""
        got = [e for e in s.p.c.store.since(m) if e["type"] in ("SentryIncidentOpened", "SentryIncidentClosed") and e["payload"].get("incident_id") == rec]
        first = next((e for e in got if e["type"] == "SentryIncidentOpened"), None)
        if not first or first["payload"]["kind"] not in ALERT_KINDS:
            raise ValueError("no incident about a thing with that id")
        end = next((e for e in got if e["type"] == "SentryIncidentClosed"), None)
        return {"kind": first["payload"]["kind"], "opened": first["ts"], "ended": end["ts"] if end else None}

    def alert_is_for(s, m, by, incident, customer):
        """A person says whose thing an incident is about: only that customer's conversation can carry its card."""
        s._incident(m, incident)
        if not s.p.crm.recs.get(customer) or s.p.crm.recs[customer]["merchant"] != m:
            raise PermissionError("not this business's customer")
        s.p.c.store.append(m, by, "chat.alert_customer_set", {"incident": incident, "customer": customer})

    def _asks(s, m, rec):
        """The shipment card's requests that the business takes and that the step still allows."""
        step = s.p.tracking.t._current("delivery", s.p.tracking.t.recs[("delivery", rec)])
        return [a for a, ask in SHIPMENT_ASKS.items() if not TL.why_not(ask, "delivery", step, "buyer", s.p.track_links.settings(m), True, set())]

    def card(s, m, conv, kind, record, online=True):
        """Send a card into a conversation: only an office card, only from its own service, with only the actions its service
        lists that are offered right now (Pay and Accept are never offered offline)."""
        if kind not in OFFICE_CARDS:
            raise ValueError("not an office card")
        c = s.convs.get(conv)
        if not c or c["merchant"] != m:
            raise PermissionError("not this business's conversation")
        if kind == "alert":
            said = [e["payload"]["customer"] for e in s.p.c.store.of(m, "chat.alert_customer_set") if e["payload"]["incident"] == record]
            if not c["customer"] or not said or said[-1] != c["customer"]:
                raise PermissionError("an alert card is only for the customer whose own thing it is")
        body = s._body(m, kind, record)
        actions = [a for a in OFFICE_CARDS[kind]["actions"] if CH.card_action(kind, a, online)]
        if kind == "invoice" and "pay" in actions and body["to_pay_minor"] <= 0:
            actions.remove("pay")                                     # nothing to pay: the Pay button is not shown
        if kind == "booking":
            if c["customer"] and s.p.booking_auto.bk[f"{m}|{record}"]["record"] not in (None, c["customer"]):
                raise PermissionError("a booking card is only for the customer who booked")
            if body["state"] != "confirmed":
                actions = []                                          # a booking that is over or cancelled is only shown
        if kind == "exchange":
            if not c["customer"] or s.p.invoicing.inv[s._from_abroad(m, record)["for_id"]].get("customer") != c["customer"]:
                raise PermissionError("this card is only for the customer who pays")
            if body["state"] != "placed":
                actions = []                                          # once the partner has the money there is nothing left to press
        if kind == "shipment":
            actions = [a for a in actions if online and a in s._asks(m, record)]   # the parcel may have moved on, so never offline
        c["cards"] = c["cards"] + [{"kind": kind, "record": record}]
        s.p.c.store.append(m, "server", "chat.card_sent", {"conversation": conv, "card": kind, "record": record, "side": c["side"]})
        if c["customer"]:
            s.p.crm.add_activity(m, c["customer"], "invoices" if OFFICE_CARDS[kind]["service"] == "lynkinv" else "payments" if kind in ("statement", "reminder") else "chats", s.now(), record)
        return {"kind": kind, "service": OFFICE_CARDS[kind]["service"], "record": record, "body": body, "actions": actions}

    def act(s, m, conv, kind, record, action, online=True, **kw):
        """A card's action opens its service's own step; the chat only passes the person on."""
        if not CH.card_action(kind, action, online):
            raise PermissionError("that action is not offered on this card now")
        if action == "pay":
            return {"opens": "lynkcheckout", "pay_link": s.p.invoicing.pay_link(m, record)}
        if kind == "shipment":                                          # opens the tracker's own request step on the customer's private link
            if action not in s._asks(m, record):
                raise PermissionError("the business does not take that request now")
            c = s.convs.get(conv)                                         # one link for each card: a new tap ends the one before
            old = (c.get("links") or {}).get(record)
            if old:
                s.p.track_links.stop(m, old, now=s.now())
            link = s.p.track_links.make(m, "delivery", record, "buyer", now=s.now())
            c["links"] = {**(c.get("links") or {}), record: link["link_id"]}
            return {"opens": "lynktrace", "request": SHIPMENT_ASKS[action], "url": link["url"]}
        if kind == "booking":                                           # move and cancel open the booking's own page, where the cost shows first
            if s._body(m, kind, record)["state"] != "confirmed":
                raise PermissionError("this booking is over or cancelled")
            return {"opens": "lynkbooking", "booking": record, "step": action}
        if kind == "exchange":                                          # the partner's own secure step, opened from the chat and never done in it
            if s._from_abroad(m, record)["state"] != "placed":
                raise PermissionError("this payment is already with the partner, or over")
            return {"opens": "lynkexchange", "order": record, "step": "pay"}
        if action == "accept" and kind == "project_update":
            return {"opens": "lynkproject", "project": record}
        if action == "accept":
            return {"opens": "lynkinv", "quote": record}
        if action == "sign":
            return {"opens": "lynkfiles", "document": record, "step": "signing"}
        if action == "open_vote":                                       # the person's own ballot, after their own sign-in; never inside the chat
            a = VOTER["address"]
            return {"opens": "lynkvote", "address": f"https://{a['host']}{a['my_ballot']}"}
        if action == "open_product":                                    # the product's own page on the shop, where it is chosen and paid
            s._body(m, kind, record)
            return {"opens": "market", "address": "https://shop.lynkomni.com" + s.p.market.address(record)}
        if action == "upload":
            return {"opens": "lynkfiles", "request": record, "step": "upload"}
        if action == "chat_about":
            return {"opens": "lynkchat", "conversation": s.open(m, s.convs.get(conv)["customer"], (kind, record))}
        if action == "promise_to_pay":
            return {"promise": s.p.invoicing.promise(m, record, kw["date"])}
        if action == "open_chats":
            return {"conversations": s.chats_behind(m, kw["figure"], kw["role"])}
        raise ValueError("unknown action")

    # ---- from the chat into the office services ---------------------------------------------------------------------------------
    def make_quote(s, m, conv, total_minor):
        did = s.p.invoicing.document(m, "quote", total_minor=int(total_minor))
        return s.card(m, conv, "quote", did)

    def make_invoice(s, m, conv, lines, preparer):
        c = s.convs.get(conv)
        if not c["customer"]:
            raise ValueError("add the customer first")
        r = s.p.invoicing.issue(m, c["customer"], lines, preparer=preparer)
        if r.get("state") == "awaiting_approval":
            return r                                                  # approval before sending: no card until it is issued
        return s.card(m, conv, "invoice", r["id"])

    def new_customer(s, m, conv, by, name=None, email=None, phone=None):
        """A new customer from a message; names and contacts go to the vault; the conversation joins their timeline."""
        rid = s.p.crm.create(m, by, "customer", name=name, email=email, phone=phone, source="chat")
        c = s.convs.get(conv); c["customer"] = rid
        s.p.crm.add_activity(m, rid, "chats", s.now(), conv)
        return rid

    def note(s, m, conv, by, text):
        c = s.convs.get(conv)
        if not c["customer"]:
            raise ValueError("add the customer first")
        text = str(text).strip()
        if not text or len(text) > 500:
            raise ValueError("a note has 1 to 500 characters")
        nid = uuid.uuid4().hex
        s.notes.put(nid, {"merchant": m, "customer": c["customer"], "conversation": conv, "by": by, "text": text, "at": s.now()})
        s.p.crm.add_activity(m, c["customer"], "notes", s.now(), nid)
        return nid

    def follow_up(s, m, conv, by, due, owner=None):
        c = s.convs.get(conv)
        fid = uuid.uuid4().hex
        s.follow.put(fid, {"merchant": m, "conversation": conv, "customer": c["customer"], "due": due, "owner": owner or by, "done": False})
        if c["customer"]:
            s.p.crm.add_activity(m, c["customer"], "notes", s.now(), fid)
        return fid

    # ---- chat figures and the chats behind them ----------------------------------------------------------------------------------
    def record(s, conv, first_reply_min=None, solved_min=None, reopened=False, solved_by_assist=None):
        c = s.convs.get(conv)
        if first_reply_min is not None:
            c["first_reply_min"] = int(first_reply_min)
        if solved_min is not None:
            c["solved_min"] = int(solved_min)
        if reopened:
            c["reopened"] = c["reopened"] + 1
        if solved_by_assist is not None:
            c["solved_by_assist"] = bool(solved_by_assist)

    def chat_figures(s, m):
        """First reply, time to solve, reopened and solved by LynkAssist alone, from real conversations; 'usually replies within'
        only from at least 20 replies (core/chat.py reply_time), never invented."""
        cs = [v for _, v in s.convs.items() if v["merchant"] == m]
        firsts = [v["first_reply_min"] for v in cs if v["first_reply_min"] is not None]
        solved = sorted(v["solved_min"] for v in cs if v["solved_min"] is not None)
        return {"conversations": len(cs), "usually_replies_within": CH.reply_time(firsts),
                "median_solve_min": solved[len(solved) // 2] if solved else None,
                "reopened": sum(1 for v in cs if v["reopened"]), "solved_by_assist": sum(1 for v in cs if v["solved_by_assist"])}

    def chats_behind(s, m, figure, role):
        if role not in OPEN_CHATS_ROLES:
            raise PermissionError("the chats behind a figure open only for the owner and managers")
        test = {"reopened": lambda v: v["reopened"] > 0, "solved_by_assist": lambda v: v["solved_by_assist"],
                "conversations": lambda v: True}.get(figure)
        if not test:
            raise ValueError("unknown figure")
        return [k for k, v in s.convs.items() if v["merchant"] == m and test(v)]
