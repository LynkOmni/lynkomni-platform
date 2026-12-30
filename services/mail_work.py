"""An email of the business becomes work in LynkOmni: an order, an invoice, a booking, a support ticket or a task.

The mail system (mail/src/works.ts) reads the email, a person there looks at every field and says yes, and the result arrives here
over one sealed line. One key makes one record, however often it is sent, so a second press or a lost answer never doubles work.

A ticket is opened in LynkCRM and a task is added in LynkProj at once. An order, an invoice, a bill to pay and a booking are only drafts that wait
in their own service: a person there finishes them, because prices, stock, tax and free hours are known there and not in an email.
A bill to pay never carries bank details out of an email. Nothing here issues an invoice, confirms a booking or moves money.

The words of the email and the contact stay in the PII vault; the record keeps their references. A business without a key has no
line, and nothing is answered."""
import base64, datetime, hmac, json, threading, time
from core import files as F
from core.crm import normalise
from core.money import CURRENCIES
from core.regions import business_currency
from core.shared import SHARED
from services.crm import SENSITIVE_KINDS
from services.improvements import Table
from services.mail_stops import KEY_LEAST, LATE_S, seal

KINDS = {"order": ("ORD", "/business/online-shop"), "invoice": ("DOC", "/invoicing"), "bill": ("DOC", "/accounting"), "booking": ("BK", "/booking"), "ticket": ("CASE", "/crm"), "task": ("TSK", "/project")}
FILE_NAME_MOST = 300
DRAFTS = ("order", "invoice", "bill", "booking")                    # these wait for a person in their own service
INVOICE_STATE = {"paid": "paid", "overdue": "late", "void": "cancelled", "voided": "cancelled", "credited": "cancelled", "written_off": "cancelled"}    # every other one still waits to be paid
CASE_STATE = {"open": "open", "solved": "done", "closed": "done"}
DAYS_LINK = {"lynkinv": "inv-mail-days", "lynkacc": "acc-mail-days", "lynkhr": "hr-mail-days", "lynkproject": "proj-mail-days", "lynkbooking": "booking-mail-days"}    # the business's own yes for each (catalog/connections.v1.json)
DAYS_AT = {"lynkinv": "/invoicing", "lynkacc": "/accounting", "lynkhr": "/hr", "lynkproject": "/project", "lynkbooking": "/booking"}
DAYS_MOST, DAYS_SPAN, PEOPLE_MOST, KNOWN_MOST = 2000, 800, 20_000, 8
HOST, PROJECT, BY = "app.lynkomni.com", "Email", "mail"


class MailWork:
    def __init__(s, p, now=time.time):
        s.p, s.now, s.keys, s.made, s.lock = p, now, {}, Table(p.c.store.db, "mail_work"), threading.RLock()

    def connect(s, business, key):
        """The key only this business's mail and LynkOmni know. It comes from the secret store and is never shown again."""
        if not isinstance(key, str) or len(key) < KEY_LEAST:
            raise ValueError("the key needs at least %d characters" % KEY_LEAST)
        s.keys[business] = key

    def disconnect(s, business):
        s.keys.pop(business, None)

    def kinds(s, business):
        """What an email can become in this business: a ticket only where its LynkCRM plan has cases."""
        return [k for k in KINDS if k != "ticket" or s.p.crm.ent(business).get("cases")]

    def answer(s, business, body, at, sealed):
        """One question of the mail system. Anything not sealed with the business's own key, or older than five minutes, is refused."""
        key = s.keys.get(business)
        if not key or not str(at).isdigit() or abs(s.now() - int(at)) > LATE_S or not hmac.compare_digest(seal(key, at, body), str(sealed)):
            raise PermissionError("not sealed by this business's mail")
        q = json.loads(body)
        if not isinstance(q, dict):
            raise ValueError("this question can't be read")
        if q.get("ask") == "kinds":
            profile = s.p.c.profile(business)
            return {"kinds": s.kinds(business), "currency": business_currency(profile.get("currency"), profile.get("country"))}
        if q.get("ask") == "about":
            return {"records": s._about(business, q.get("addresses"))}
        if q.get("ask") == "days":
            return s._days(business, q.get("from"), q.get("to"))
        if q.get("ask") == "people":
            return s._staff(business)
        if q.get("ask") == "door":
            if not all(isinstance(q.get(k), str) and 0 < len(q[k]) <= 100 for k in ("request", "ref")) or type(q.get("yes")) is not bool:
                raise ValueError("this question can't be read")
            s.p.mail_seen.heard(business, q["request"], q["ref"], q["yes"])
            return {"heard": True}
        if q.get("ask") == "chat":
            return s.p.mail_inbox.take(business, q)
        if q.get("ask") == "room":
            return s.p.mail_figures.room(business, q)
        if q.get("ask") == "ring":
            return s.p.mail_doors.ring(business, q)
        if q.get("ask") == "came":
            return s.p.mail_flow.came(business, q)
        if q.get("ask") == "known":
            return {"people": s._known(business, q.get("words"))}
        if q.get("ask") == "file":
            with s.lock:
                return s._file(business, q)
        if q.get("ask") != "make":
            raise ValueError("this question can't be read")
        with s.lock:                                                        # two presses at once wait for each other
            return s._make(business, q)

    # ---- one record for one key --------------------------------------------------------------------------------------------------
    @staticmethod
    def _text(d, name, most, needed=False):
        x = d.get(name, "")
        if not isinstance(x, str) or len(x) > most or (needed and not x.strip()):
            raise ValueError(f"{name} can't be read")
        return x.strip()

    @staticmethod
    def _whole(d, name, most):
        x = d.get(name)
        if x is not None and (type(x) is not int or not 0 <= x <= most):
            raise ValueError(f"{name} is not a whole number")
        return x

    def _make(s, business, q):
        key, d = q.get("key"), q.get("draft")
        if not isinstance(key, str) or not 0 < len(key) <= 400 or not isinstance(d, dict) or d.get("kind") not in KINDS:
            raise ValueError("this question can't be read")
        slot, kind = f"{business}|{key}", d["kind"]
        old = s.made.get(slot)
        if old:
            return s._said(old)
        if kind not in s.kinds(business):
            raise PermissionError("this business doesn't use that service")
        title, note, name, address = s._text(d, "title", 200, True), s._text(d, "note", 5000), s._text(d, "name", 200), s._text(d, "address", 320)
        day, minute, amount, currency = s._whole(d, "day", 4_000_000_000_000), s._whole(d, "time", 1439), s._whole(d, "amount", 2 ** 53 - 1), s._text(d, "currency", 3)
        if amount and currency not in CURRENCIES:
            raise ValueError("an amount needs its currency")
        if kind in ("invoice", "bill") and not amount or kind == "booking" and day is None:
            raise ValueError("an invoice or a bill needs an amount and a booking a day")
        by = q.get("by") if isinstance(q.get("by"), dict) else {}
        address_by = s._text(by, "address", 320, True)                       # who pressed: only in the vault, the records say "mail"
        rec = {"merchant": business, "kind": kind, "state": "waiting" if kind in DRAFTS else "made", "at": s.now(), "customer": None, "day": None if day is None else day // 86_400_000,
               "time": minute, "amount_minor": amount or None, "currency": currency if amount else None}
        words = {"title": title, "note": note, "by": address_by}
        if kind == "bill":                                                  # a supplier is no customer: who sent it stays with the words until a person takes it over
            words.update(name=name, address=address)
        elif kind != "task":
            rec["customer"] = s._customer(business, name, address)
        if kind == "task":
            rec["number"] = s.p.projects.add_task(business, s._project(business), BY, title, source="email", due=rec["day"])
        elif kind == "ticket":
            rec["case"] = s.p.crm.open_case(business, rec["customer"], hour=int(s.now()) // 3600)["case"]
            rec["number"] = s.p.ids.assign("CASE", rec["case"])
        else:
            rec["number"] = s.p.ids.assign(KINDS[kind][0], "mail-work:" + slot)
        rec["words_ref"] = s.p.vault.put(rec["number"], "mail_work", json.dumps(words, ensure_ascii=False))
        s.made.put(slot, rec)
        return s._said(rec)

    def _file(s, business, q):
        """A file of an email goes into LynkFiles, beside the customer it came from when LynkCRM knows them. The same file is kept once.
        A file that LynkFiles doesn't keep, or that no longer fits, is refused with the reason, so the person can be told."""
        key = q.get("key")
        if not isinstance(key, str) or not 0 < len(key) <= 400:
            raise ValueError("this question can't be read")
        slot = f"{business}|{key}"
        old = s.made.get(slot)
        if old and not (s.p.files.docs.get(old["doc"]) or {}).get("deleted"):       # deleted there since: it may come in again
            return s._filed(old)
        name, kind, person = s._text(q, "name", FILE_NAME_MOST, True), q.get("kind"), s._text(q, "person", 320)
        try:
            data = base64.b64decode(q.get("data") or "", validate=True)
        except (ValueError, TypeError):
            raise ValueError("the file can't be read") from None
        if not data or kind not in F.FILES["kinds"]:
            raise ValueError("this question can't be read")
        if len(data) > F.FILES["content"]["max_mb"] * 1024 * 1024:
            return {"refused": "large"}
        if F.sniff(data) in (None, "blocked"):
            return {"refused": "kind"}
        customer = next(iter(s.p.mail_stops._people(business, person)), None) if person else None
        try:
            doc = s.p.files.store(business, BY, "customer" if customer else "other", customer or "email", kind, data)
        except PermissionError:
            return {"refused": "full"}
        rec = {"merchant": business, "kind": "file", "doc": doc, "at": s.now(), "customer": customer, "number": s.p.ids.assign("DOC", doc)}
        rec["words_ref"] = s.p.vault.put(rec["number"], "mail_file", json.dumps({"name": name}, ensure_ascii=False))
        s.made.put(slot, rec)
        return s._filed(rec)

    @staticmethod
    def _filed(rec):
        return {"number": rec["number"], "link": f"https://{HOST}/files"}

    @staticmethod
    def _said(rec):
        return {"number": rec["number"], "link": f"https://{HOST}{KINDS[rec['kind']][1]}"}

    def _customer(s, business, name, address):
        """The customer with this email address in LynkCRM, else a new record there. Without an address nobody is guessed by name."""
        if address:
            for one in s.p.mail_stops._people(business, address):
                return one
        if not address and not name:
            return None
        return s.p.crm.create(business, BY, "customer", name=name or None, email=address or None, source="email")

    def _project(s, business):
        """Tasks from emails gather in one project of the business."""
        slot = f"{business}|"
        own = s.made.get(slot)
        if own and s.p.projects.projects.get(own["project"]):
            return own["project"]
        pid = s.p.projects.create(business, BY, PROJECT)
        s.made.put(slot, {"merchant": business, "kind": "", "project": pid})
        return pid

    # ---- what the business has with one person
    def _about(s, business, addresses):
        """The tickets, invoices and waiting drafts of the customer with one of these addresses. No name and no words: the mail knows who it asks about."""
        if not isinstance(addresses, list) or not 0 < len(addresses) <= 20 or not all(isinstance(a, str) and 0 < len(a) <= 320 for a in addresses):
            raise ValueError("this question can't be read")
        people = {one for a in addresses for one in s.p.mail_stops._people(business, a)}
        if not people:
            return []
        out, ms = [], lambda at: int(at * 1000)

        def add(kind, number, at, state, amount=None, currency=None):
            out.append({"kind": kind, "number": number, "link": f"https://{HOST}{KINDS[kind][1]}", "at": ms(at), "state": state, "amount": amount, "currency": currency or ""})
        for iid, v in s.p.invoicing.inv.items():
            if v["merchant"] == business and v["customer"] in people:
                add("invoice", iid, v["issued_at"], INVOICE_STATE.get(s.p.invoicing.state(iid), "due"), v["total_minor"], v["currency"])
        for cid, v in s.p.crm.cases.items():
            if v["merchant"] == business and v["record"] in people:
                add("ticket", s.p.ids.assign("CASE", cid), v["opened"] * 3600, CASE_STATE.get(v["state"], "waiting"))
        for _, r in s.made.items():
            if r["merchant"] == business and r.get("state") == "waiting" and r["customer"] in people:
                add(r["kind"], r["number"], r["at"], "waiting", r["amount_minor"], r["currency"])
        return sorted(out, key=lambda x: -x["at"])[:50]

    # ---- the days of the other services, for the calendar beside the mail -------------------------------------------------------------
    def _days(s, business, first, last):
        """What has a day in the services this business said yes to, read from the one shared calendar (services/shared.py): the kind, the
        day and the number, and a task's own title. Never a name, never an amount, never what kind of leave it is. `on`: the kinds the
        business shares, so the mail can say which there are even when nothing stands in these days."""
        try:
            a, z = (datetime.date.fromisoformat(x) for x in (first, last))
        except (TypeError, ValueError):
            raise ValueError("this question can't be read") from None
        if not 0 <= (z - a).days <= DAYS_SPAN:
            raise ValueError("this question can't be read")
        service = {x["id"]: x["service"] for x in SHARED["calendar"]["sources"]}
        may = {k for k, v in service.items() if v in DAYS_LINK and s.p.shared.link_on(business, DAYS_LINK[v])}
        ms, out = lambda day: int(datetime.datetime.fromisoformat(day + "T00:00:00+00:00").timestamp()) * 1000, []
        for x in s.p.shared.calendar(business, a.isoformat(), z.isoformat()):
            if x["source"] in may:
                out.append({"kind": x["source"], "number": s._printed(x), "title": s.p.projects.tasks[x["ref"]]["title"] if x["source"] == "task" else "", "day": ms(x["date"]), "until": ms(x.get("until") or x["date"]),
                            "at": x["at"] * 1000 if x.get("at") else None, "end": x["end"] * 1000 if x.get("at") else None, "link": f"https://{HOST}{DAYS_AT[service[x['source']]]}"})
        return {"on": sorted(may), "days": out[:DAYS_MOST]}

    def _printed(s, x):
        """The number a person knows a record by; a record without one has none."""
        if x["source"] in ("invoice_due", "promise_to_pay"):
            return str(s.p.invoicing.inv[x["ref"]]["number"])
        if x["source"] == "leave":                                          # the staff record's own number: the mail knows whose mailbox that is, and nobody else is named
            return s.p.hr.leave[x["ref"]]["staff"]
        return x["ref"] if x["source"] == "task" else ""

    def _staff(s, business):
        """Who works here, so whoever joins gets a mailbox, whoever is away is not on duty, and whoever leaves hands over. Only after the
        business's yes. A name goes along only when the organisation typed it itself: a legal name that came from somebody's own LynkOmni
        account stays in the vault. Never pay, never the kind of leave, never anything else of the staff record."""
        if not s.p.shared.link_on(business, "hr-mail-people"):
            return {"on": False, "rows": []}
        today, off, rows = time.strftime("%Y-%m-%d", time.gmtime(s.now())), {}, []
        for _, q in s.p.hr.leave.items():
            if q["merchant"] == business and q["state"] == "approved" and q["last"] >= today:
                off.setdefault(q["staff"], []).append({"first": q["first"], "last": q["last"]})
        for sid, r in s.p.hr.staff.items():
            if r["merchant"] == business:
                rows.append({"number": sid, "name": s.p.vault.get(r["name_ref"]) if r.get("typed") else "", "start": r["start"], "left": r.get("left"), "off": sorted(off.get(sid, []), key=lambda x: x["first"])[:20]})
        return {"on": True, "rows": sorted(rows, key=lambda x: (x["start"], x["number"]))[-PEOPLE_MOST:]}

    def _known(s, business, words):
        """Customers and contacts for the To line of an email: every typed word begins a word of their name, or it is their whole address.
        Only after the business's yes, at most eight, never a record of a kind the law protects, and the mail keeps none of them."""
        if not isinstance(words, str) or not 0 < len(words) <= 100:
            raise ValueError("this question can't be read")
        if not s.p.shared.link_on(business, "crm-mail-known"):
            return []
        want, out, whole = normalise(words).split(), {}, set(s.p.mail_stops._people(business, words))
        if sum(map(len, want)) < 2 and not whole:
            return []
        for rid, r in s.p.crm.recs.items():
            if r["merchant"] == business and r.get("email_ref") and not r.get("merged_into") and r["kind"] not in SENSITIVE_KINDS:
                parts = (r.get("name_key") or "").split()
                if rid in whole or want and all(any(p.startswith(w) for p in parts) for w in want):
                    out[rid] = (r.get("name_key") or "", rid, r)
        rows, had = [], set()
        for _, _, r in sorted(out.values(), key=lambda x: x[:2]):
            address = s.p.vault.get(r["email_ref"])
            if address and address.lower() not in had:
                had.add(address.lower())
                rows.append({"name": (s.p.vault.get(r["name_ref"]) if r.get("name_ref") else "") or "", "address": address})
            if len(rows) == KNOWN_MOST:
                break
        return rows

    # ---- the drafts that wait for a person ------------------------------------------------------------------------------------------
    def waiting(s, business, kind):
        """The drafts of one service, the oldest first, with their words from the vault."""
        out = []
        for _, r in s.made.items():
            if r["merchant"] == business and r["kind"] == kind and r.get("state") == "waiting":
                out.append({k: r[k] for k in ("number", "customer", "day", "time", "amount_minor", "currency", "at")} | json.loads(s.p.vault.get(r["words_ref"])))
        return out

    def to_bills(s, business, number, by, supplier=None, account="6000"):
        """A person takes a bill from an email into Bills to pay (services/accounting.py), where somebody else approves it before it is paid."""
        r = next((r for _, r in s.made.items() if r["merchant"] == business and r.get("number") == number and r["kind"] == "bill"), None)
        if not r or r["state"] != "waiting":
            raise KeyError("no such bill waits")
        profile = s.p.c.profile(business)
        if r["currency"] != business_currency(profile.get("currency"), profile.get("country")):
            raise ValueError("a bill in another currency is entered with its rate in LynkAcc")
        got = s.p.books.record_bill(business, by, r["amount_minor"], source="email", account=account, due=None if r["day"] is None else (datetime.date(1970, 1, 1) + datetime.timedelta(days=r["day"])).isoformat(), supplier=supplier, bill_id=f"mail-{number}")
        s.finish(business, number, got["bill"])
        return got["bill"]

    def finish(s, business, number, record=None):
        """The person in that service made the real record from the draft, or let it go (no record). Once."""
        for _, r in s.made.items():
            if r["merchant"] == business and r.get("number") == number and r["kind"] in DRAFTS:
                if r["state"] != "waiting":
                    raise ValueError("this draft is finished already")
                r["became"] = record
                r["state"] = "made" if record else "let_go"
                return r["state"]
        raise KeyError("no such draft")
