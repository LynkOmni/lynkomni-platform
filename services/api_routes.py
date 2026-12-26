"""LynkAPI (build section 11; catalog/apis.v1.json): what each permission really answers, taken from the service that owns the records, through that
service's own functions and rules. The front door (services/developers.py) has already checked the key, the business's yes, the plan, the speed and
the repeat; here nothing is decided again and nothing is copied. An answer never holds a name, a contact, a PIN, a face, pay or a position; money is
whole minor units with its currency; lists come 50 at a time. A permission without a function here says "coming soon", never a made-up answer."""
import base64, calendar, datetime as dt, itertools, json, time
from urllib.parse import parse_qs, unquote, urlsplit
from services import translation as TR
from services.assist_connect import ConnectAssist
from uuid import uuid4
from core import api_fields as F, developers as D, market as MK, stock_view, surveys as SV
from people import common

from core.tracking_pass import to_epcis
from services.contact_centre import APP, SAYS as CHAT_SAYS
from services.sealed_codes import SAYS as SEAL_SAYS
from services.track_passes import SAYS as PASS_SAYS
PAGE = D.REG["practice"]["page"]
def _epoch(ts): return calendar.timegm(time.strptime(ts[:19], "%Y-%m-%dT%H:%M:%S"))
def _ask(path):
    """What an address asks for: the record, if one is named, and the words after the question mark."""
    u = urlsplit(path); parts = [x for x in u.path.split("/") if x]; return (unquote(parts[3]) if len(parts) > 3 else None), {k: v[0] for k, v in parse_qs(u.query).items()}
def _page(rows, q):
    after = q.get("after")
    if after is not None:
        i = next((i for i, r in enumerate(rows) if r["id"] == after), None)
        if i is None: raise KeyError("there is no such record to go on from")
        rows = rows[i + 1:]
    return {"records": rows[:PAGE], "next": rows[PAGE - 1]["id"] if len(rows) > PAGE else None}
def _show(rows, one, q):
    if one is None: return _page(rows, q)
    r = next((r for r in rows if r["id"] == one), None)
    if r is None: raise KeyError("there is no such record")
    return r

def _fit(scope, body, changing=False):
    """What was sent against what the permission takes: every wrong field at once, before the service is asked anything."""
    bad = F.wrong(scope, body, changing)
    if bad: raise D.ApiError("wrong_fields", detail=bad)


def register(p):
    """Gives the front door one function for each permission that has a real answer today."""
    d, store = p.developers, p.c.store
    own = lambda table, m: [(k, v) for k, v in table.items() if v["merchant"] == m]
    def reads(scope, rows):
        def fn(m, method, path, body):
            if method != "GET": raise D.ApiError("wrong_method")
            one, q = _ask(path); return _show(rows(m, q), one, q)
        d.route(scope, fn)
    def writes(scope, make=None, change=None):
        def fn(m, method, path, body):
            one, _ = _ask(path)
            if method == "POST" and one is None and make: _fit(scope, body); return make(m, body)
            if method == "PATCH" and one is not None and change:
                _fit(scope, body, True); return change(m, one, body)
            if method == "PATCH" and one is not None and D.REG["practice"]["kinds"].get(scope.replace(":", ".").rsplit(".", 1)[0], {}).get("fixed"): raise D.ApiError("never_changes")
            raise D.ApiError("wrong_method")
        d.route(scope, fn)

    # ---- LynkPOS and LynkStock: the event log is the truth, so what is shown is what the tills wrote
    def sales(m, q):
        gone = {e["payload"]["sale_id"] for e in store.of(m, "SaleVoided")}; back = {}
        for e in store.of(m, "ReturnRecorded"): back[e["payload"]["sale_id"]] = back.get(e["payload"]["sale_id"], 0) + e["payload"]["refund_total"]
        out = []
        for e in store.of(m, "SaleRecorded"):
            x = e["payload"]
            if q.get("from") and e["ts"][:10] < q["from"] or q.get("to") and e["ts"][:10] > q["to"]: continue
            out.append({"id": x["sale_id"], "made_at": _epoch(e["ts"]), "currency": x["currency"], "total_minor": x["total"], "tax_minor": x["tax_total"], "discount_minor": x["discount_total"], "returned_minor": back.get(x["sale_id"], 0), "voided": x["sale_id"] in gone,
                        "lines": [{"product": l["product_id"], "quantity_thousandths": l["quantity_milli"], "unit_minor": l["unit_price"], "total_minor": l["line_total"]} for l in x["lines"]]})
        return out
    goods = p.outside_goods
    def product(i, r): return {"id": i, "name": r["name"], "unit": r["unit"], "price_minor": r["price"], "currency": r["currency"], "barcode": r["barcode"], "sku": r["sku"], "tracks_stock": bool(r["track_stock"]), "archived": r["archived"], "waiting": r["waiting"], "changed_at": _epoch(r["at"])}
    def products(m, q): return [product(i, r) for i, r in goods.known(m).items()]
    def send_product(m, b, i=None): i = goods.send(m, {{"price_minor": "price", "tracks_stock": "track_stock"}.get(k, k): v for k, v in b.items()}, i); return product(i, goods.known(m)[i])
    writes("pos:catalog.write", send_product, lambda m, i, b: send_product(m, b, i))
    def shifts(m, q):
        out = {}
        for e in store.of(m, "ShiftOpened", "ShiftClosed"):
            x = e["payload"]; r = out.setdefault(x["shift_id"], {"id": x["shift_id"], "currency": x["currency"], "opened_at": None, "closed_at": None, "float_minor": None, "counted_minor": None, "expected_minor": None})
            if e["type"] == "ShiftOpened": r.update(opened_at=_epoch(e["ts"]), float_minor=x["float_amount"])
            else: r.update(closed_at=_epoch(e["ts"]), counted_minor=x["counted_cash"], expected_minor=x["expected_cash"])
        return list(out.values())
    def stock(m, q):
        level, at = {}, {}
        for e, product, n in stock_view.moves(store.of(m, *stock_view.TYPES)): level[product] = level.get(product, 0) + n; at[product] = _epoch(e["ts"])
        return [{"id": k, "quantity_thousandths": v, "below_nothing": v < 0, "changed_at": at[k]} for k, v in level.items()]
    reads("pos:sales.read", sales); reads("pos:catalog.read", products); reads("pos:shifts.read", shifts); reads("stock:stock.read", stock)
    def hold(m, b):
        if b["product"] not in goods.known(m): raise KeyError("there is no such product")
        return goods.hold(m, b["product"], b["quantity_thousandths"], b["order"], next((x["quantity_thousandths"] for x in stock(m, {}) if x["id"] == b["product"]), 0))
    outside = p.outside_orders
    def outside_order(o): return {"id": o["id"], "channel": o["channel"], "number": o["ref"], "state": o["step"], "way": o["way"], "paid": o["paid"], "total_minor": o["total_minor"], "currency": o["currency"], "reason": o["why"], "answer_by": o["at"] + MK.ANSWER_S if o["step"] == "placed" else None, "sale": o["sale"], "made_at": o["at"], "changed_at": o["changed"], "lines": o["lines"]}
    reads("pos:orders.read", lambda m, q: [outside_order(o) for o in outside.of(m) if q.get("state") in (None, o["step"])])
    writes("pos:orders.write", lambda m, b: outside_order(outside.place(m, b["channel"], b["number"], b["way"], b["paid"], b["lines"])), lambda m, i, b: outside_order(outside.cancel(m, i)))
    reads("stock:holds.read", lambda m, q: goods.holds(m)); writes("stock:holds.write", hold, lambda m, i, b: goods.let_go(m, i))

    # ---- LynkInv
    def invoice(i, v): return {"id": i, "number": f"{v['series']}{v['number']}", "customer": v["customer"], "state": p.invoicing.state(i), "currency": v["currency"], "net_minor": v["net_minor"], "tax_minor": v["tax_minor"], "total_minor": v["total_minor"], "paid_minor": v["paid_minor"], "credited_minor": v["credited_minor"], "owed_minor": p.invoicing.outstanding(i), "issued_at": int(v["issued_at"]), "due_at": int(v["due_at"])}
    def make_invoice(m, b):
        rows = b["lines"]
        r = p.invoicing.issue(m, b["customer"], [{"qty_milli": l["quantity_thousandths"], "unit_minor": l["unit_minor"], "discount_minor": l.get("discount_minor") or 0} for l in rows], due_days=b.get("due_days") or 14, taxes=b.get("taxes"), preparer="api"); return {"held": r["held"], "state": r["state"]} if "held" in r else invoice(r["id"], p.invoicing.inv[r["id"]])
    def make_credit(m, b):
        if (p.invoicing.inv.get(b["invoice"]) or {}).get("merchant") != m: raise KeyError("there is no such invoice")
        r = p.invoicing.credit_note(m, b["invoice"], b["amount_minor"], b["reason"]); return {"id": r["credit"], "invoice": b["invoice"], "owed_minor": r["outstanding_minor"]}
    reads("invoicing:invoices.read", lambda m, q: [invoice(k, v) for k, v in own(p.invoicing.inv, m) if q.get("state") in (None, p.invoicing.state(k))]); writes("invoicing:invoices.write", make_invoice); writes("invoicing:credit_notes.write", make_credit)

    # ---- LynkCRM: a record's kind, tags and fields that are not hidden; a name, an email or a phone number stays in the vault
    SEEN = {"id": "api", "role": "staff", "team": None}
    def contact(m, i, v): r = p.crm.view(m, {**SEEN, "id": v["owner"]}, i); return {"id": i, "kind": r["kind"], "tags": r["tags"], "fields": r["fields"], "made_at": _epoch(v["created"])}
    def make_contact(m, b):
        i = p.crm.create(m, "api", b["kind"], name=b.get("name"), email=b.get("email"), phone=b.get("phone"), tags=b.get("tags") or (), fields=b.get("fields"), source="api"); return contact(m, i, p.crm.recs[i])
    def change_contact(m, i, b):
        if (p.crm.recs.get(i) or {}).get("merchant") != m: raise KeyError("there is no such record")
        p.crm.update(m, i, "api", b["fields"]); return contact(m, i, p.crm.recs[i])
    reads("crm:contacts.read", lambda m, q: [contact(m, k, v) for k, v in own(p.crm.recs, m) if not v.get("merged_into")]); writes("crm:contacts.write", make_contact, change_contact)

    # ---- LynkAcc and LynkStat
    def draft(m, b):
        r = p.books.prepare_journal(m, "manual", [[l["account"], l["debit_minor"], l["credit_minor"]] for l in b["lines"]], "api", b.get("date"))
        if "pending" not in r: raise RuntimeError("a journal from an app only ever waits for a person")
        return {"id": r["pending"], "state": r["state"]}
    reads("accounting:books.read", lambda m, q: [{"id": e["event_id"], "kind": e["type"], "lines": [{"account": a, "debit_minor": x, "credit_minor": y} for a, x, y in e["lines"]]} for e in p.accountant.journal(m)])
    def report(fn):
        def f(m, method, path, body):
            if method != "GET": raise D.ApiError("wrong_method")
            return fn(m)
        return f
    d.route("accounting:reports.read", report(lambda m: p.books.statements(m))); writes("accounting:journal.draft", draft); d.route("analytics:reports.read", report(lambda m: p.stats.figures(m)))

    # ---- LynkFiles: what a file is, never what is in it, unless the file itself is asked for
    def file(v): return {"id": v["id"], "kind": v["kind"], "type": v["type"], "record_kind": v["record_kind"], "record": v["record_id"], "version": len(v["versions"]), "size": v["versions"][-1]["size"], "sha256": v["versions"][-1]["sha256"], "on_hold": bool(v["hold"])}
    def files(m, method, path, body):
        if method != "GET": raise D.ApiError("wrong_method")
        one, q = _ask(path); l = [file(v) for _, v in own(p.files.docs, m) if not v.get("deleted")]
        if one is None: return _page(l, q)
        r = dict(_show(l, one, q)); o = p.files.open(m, one, "api"); return {**r, "data": base64.b64encode(o["data"]).decode()} if q.get("with") == "data" and o["in_browser"] else r
    def make_file(m, b):
        try: raw = base64.b64decode(b["data"], validate=True)
        except Exception: raise ValueError("data is the file in base64") from None
        i = p.files.store(m, "api", b["record_kind"], b["record"], b["kind"], raw); return file(p.files.docs[i])
    d.route("documents:files.read", files); writes("documents:files.write", make_file)

    # ---- LynkHR: never a name, pay, a health or family detail
    def staff(m, q): return [{"id": k, "kind": v["kind"], "role": v["role"], "start_date": v["start"], "branch": v["branch"], "department": v["department"], "left": bool(v["left"])} for k, v in own(p.hr.staff, m)]
    def leave(i, v): return {"id": i, "staff": v["staff"], "kind": v["kind"] if v["kind"] in F.OPEN_LEAVE else "other", "half_days": v["half_days"], "first_day": v["first"], "last_day": v["last"], "state": v["state"]}
    def ask_leave(m, b):
        r = p.hr.request_leave(m, b["staff"], b["kind"], b["half_days"], b["first_day"], b["last_day"]); return leave(r["request"], p.hr.leave[r["request"]])
    reads("hr:staff.read", staff); reads("hr:leave.read", lambda m, q: [leave(k, v) for k, v in own(p.hr.leave, m)]); writes("hr:leave.write", ask_leave)

    # ---- LynkProj
    def project(i, v): return {"id": i, "name": v["name"], "method": v["method"]}
    def task(i, v): return {"id": i, "project": v["project"], "title": v["title"], "state": v["state"], "priority": v["priority"], "due_day": v["due"], "days": v["days"], "waits_on": list(v["waits_on"])}
    def make_project(m, b): i = p.projects.create(m, "api", b["name"], b.get("method") or "list"); return {**project(i, p.projects.projects[i]), "added": None, "already": None, "unused": None}
    def make_task(m, b): i = p.projects.add_task(m, b["project"], "api", b["title"], b.get("priority") or "normal", due=b.get("due_day"), days=1 if b.get("days") is None else b["days"]); return task(i, p.projects.tasks[i])
    def bring_tasks(m, i, b):
        if i not in p.projects.projects or p.projects.projects[i]["merchant"] != m: raise KeyError("there is no such record")
        return {**project(i, p.projects.projects[i]), **p.projects.from_calendar(m, i, "api", b["calendar"])}
    def move_task(m, i, b): p.projects.move(m, i, b["state"], "api"); return task(i, p.projects.tasks[i])
    reads("projects:projects.read", lambda m, q: [project(k, v) for k, v in own(p.projects.projects, m)]); writes("projects:projects.write", make_project, bring_tasks)
    def tasks(m, method, path, body):
        if method != "GET": raise D.ApiError("wrong_method")
        one, q = _ask(path); l = [task(k, v) for k, v in own(p.projects.tasks, m) if q.get("project") in (None, v["project"])]
        return {"calendar": p.projects.calendar(m, q.get("project"))} if one is None and q.get("as") == "calendar" else _show(l, one, q)
    d.route("projects:tasks.read", tasks); writes("projects:tasks.write", make_task, move_task)

    # ---- LynkCart: a link is made and read; what was paid counts only once the provider said so
    def link(v): return {"id": v["id"], "kind": v["kind"], "currency": v["currency"], "total_minor": v["total"], "paid_minor": v["paid"], "state": p.checkout.state(v["id"]), "made_at": int(v["made_at"]), "ends_at": int(v["ends_at"]), "ref": v["ref"]}
    def make_link(m, b):
        r = p.checkout.make(m, b["kind"], "api", amount=b.get("amount_minor"), days=b.get("days"), ref=b.get("ref")); return {**link(p.checkout.links[r["link"]]), "url": r["url"]}
    def stop_link(m, i, b):
        p.checkout.stop(m, i, "api"); return link(p.checkout.links[i])
    reads("checkout:paylinks.read", lambda m, q: [link(v) for v in p.checkout.links.values() if v["merchant"] == m]); writes("checkout:paylinks.write", make_link, stop_link)

    # ---- a business's devices and the screens on them, for its own device management (70.16)
    reads("devices:devices.read", lambda m, q: p.panel.app_devices(m)); reads("devices:connections.read", lambda m, q: p.panel.app_connections(m))
    writes("devices:connections.write", lambda m, b: p.panel.app_connect(m, b["device"], b["screen"]), lambda m, i, b: p.panel.app_disconnect(m, i))

    # ---- LynkQueue, LynkAttend, LynkSurvey, LynkVote: numbers and states, never a person
    db = store.db
    reads("queue:places.read", lambda m, q: [{"id": x, "sections": [r[0] for r in db.execute("select code from qu_sections where place=? order by code", (x,))]} for x in p.queue.places(m)])
    reads("queue:waits.read", lambda m, q: [{"id": x, "sections": [{k: s[k] for k in ("section", "waiting", "longest_wait_minutes", "open_counters")} for s in p.queue.live(m, x)["sections"]]} for x in p.queue.places(m)])
    def asked(i, section): return {"id": i, "number": "", "section": section, "state": "asked", "position": None, "about_minutes": None, "counter": None}
    def take_ticket(m, b):
        """A request from another system. The place's own queue gives the number a moment later; until then the ticket is asked for, never made up."""
        if b["place"] not in p.queue.places(m): raise KeyError("there is no such place")
        if b["section"] not in {r[0] for r in db.execute("select code from qu_sections where place=?", (b["place"],))}: raise ValueError(F.QUEUE_SAYS["section"])
        if "@" not in b["contact"] and sum(c.isdigit() for c in b["contact"]) < 6: raise ValueError(F.QUEUE_SAYS["contact"])
        r = p.queue.join(m, b["place"], b["section"], "link", b["contact"].strip(), b.get("language") or "en")
        if r["state"] != "sent": raise ValueError(F.QUEUE_SAYS.get(r.get("reason"), "the queue gives no ticket now"))
        return asked(r["join_id"], b["section"])
    def ticket(i): v = p.queue.ticket(i); return {"id": i, "number": v["number"], "section": v["section"], "state": v["state"], "position": v.get("place"), "about_minutes": v.get("about_minutes"), "counter": v.get("counter_id")}
    reads("queue:tickets.read", lambda m, q: [ticket(r[0]) for r in db.execute("select ticket_id from qu_tickets where merchant=? order by rowid", (m,)).fetchall()] + [asked(x["join_id"], x["section"]) for at in p.queue.places(m) for x in p.queue.pending(at)])
    writes("queue:tickets.write", take_ticket)
    reads("attendance:people.read", lambda m, q: [{"id": x["member_id"], "place": x["place_id"], "state": x["state"]} for x in p.attendance.live(m)["people"]])
    reads("attendance:checkins.read", lambda m, q: [dict(zip(("id", "person", "place", "in_at", "out_at", "minutes"), (*r[:3], int(r[3]), r[4] and int(r[4]), r[5]))) for r in db.execute("select record_id,member,place,in_at,out_at,minutes from at_records where merchant=? order by rowid", (m,)).fetchall()])
    reads("attendance:visitors.read", lambda m, q: [{"id": x["visitor_id"], "place": x["place_id"], "in_at": int(x["in_at"])} for x in p.attendance.inside(m)["visitors"]])
    def surveys(m): return db.execute("select survey_id,kind,state,by from sv_surveys where merchant=? order by rowid", (m,)).fetchall()
    reads("survey:surveys.read", lambda m, q: [{"id": i, "kind": k, "state": st} for i, k, st, _ in surveys(m)]); reads("survey:results.read", lambda m, q: [{"id": i, **p.survey.results(m, i, by)} for i, _, _, by in surveys(m)])
    votes = lambda m: own(p.vote.votes, m)
    reads("voting:votes.read", lambda m, q: [{"id": i, "kind": v["rules"].get("kind") or v.get("kind"), "state": v["state"]} for i, v in votes(m)])
    reads("voting:results.read", lambda m, q: [{"id": i, "state": v["state"], "results": v["results"]} for i, v in votes(m) if v["state"] in ("counted", "certified")])
    def proofs(m, method, path, body):
        """The public list of each vote, or one counted vote's whole record, line by line, for the published checking tool."""
        if method != "GET": raise D.ApiError("wrong_method")
        one, q = _ask(path); l = [{"id": i, **p.vote.public_list(i)} for i, v in votes(m) if v["state"] in ("open", "closed", "counted", "certified")]
        if one is None or q.get("with") != "record": return _show(l, one, q)
        if not any(x["id"] == one for x in l): raise KeyError("there is no such record")
        try: after = int(q.get("after") or 0); step = list(itertools.islice(p.vote.record(one), after, after + 21))
        except (PermissionError, ValueError): raise ValueError("a vote's record is published once it is counted; after is a line's number") from None
        return {"records": step[:20], "next": str(after + 20) if len(step) > 20 else None}
    d.route("voting:proofs.read", proofs)
    # ---- LynkBooking: the layouts of seats, tables and places, for the business's own website
    reads("bookings:layouts.read", lambda m, q: p.layouts.shown_all(m))

    # ---- LynkMap: a business's own places and areas, the price at a door, and every name that changed. Map pieces, open search and routes join with
    # LynkOmni's own map data (ledger later item map_hosting); until then they are not answered, never made up
    def spot(v): return {"id": v["place_id"], "kind": v["kind"], "name": v["name"], "latitude_udeg": v["at"][0], "longitude_udeg": v["at"][1], "landmark": v["landmark"] or None, "public": v["public"], "version": v["version"]}
    def put_spot(*a):
        try: return p.map_cloud.put(*a)
        except ValueError as e: raise ValueError(F.MAP_SAYS.get(str(e), str(e)))
    def make_spot(m, b): return spot(put_spot(m, b["kind"], b["name"], [b["latitude_udeg"], b["longitude_udeg"]], b.get("landmark") or "", b.get("public") or False))
    def move_spot(m, i, b):
        v = p.map_cloud.get(m, i)
        if v is None: raise KeyError("there is no such record")
        r = put_spot(m, b.get("kind") or v["kind"], b.get("name") or v["name"], [v["at"][0] if b.get("latitude_udeg") is None else b["latitude_udeg"], v["at"][1] if b.get("longitude_udeg") is None else b["longitude_udeg"]],
                            v["landmark"] if b.get("landmark") is None else b["landmark"], v["public"] if b.get("public") is None else b["public"], i, b["version"])
        if r.get("clash"): raise ValueError(F.MAP_SAYS["changed"])
        return spot(r)
    corners = lambda l: [[x["latitude_udeg"], x["longitude_udeg"]] for x in l]
    def area(v): return {"id": v["area_id"], "kind": v["kind"], "name": v["name"], "points": [{"latitude_udeg": a, "longitude_udeg": b} for a, b in v["points"]], "price_minor": v["price_minor"], "currency": v["currency"], "state": v["state"], "version": v["version"]}
    def keep_area(m, b, i=None):
        try: return area(p.map_cloud.put_area(m, {k: corners(v) if k == "points" else v for k, v in b.items() if v is not None}, i))
        except LookupError: raise KeyError("there is no such record")
        except ValueError as e: raise ValueError(F.MAP_SAYS.get(str(e), str(e)))
    def areas(m, q):
        if "at" not in q: return [area(v) for v in p.map_cloud.areas(m)]
        try: at = [int(x) for x in q["at"].split(",")]; v = p.map_cloud.deliver_to(m, at, q.get("currency"))
        except ValueError: raise ValueError("at is a latitude and a longitude in millionths of a degree, such as -1286389,36817223")
        return [area(v)] if v else []
    def names(m, q):
        show = lambda r: {"id": str(r["n"]), "place": r["place"], "kind": r["kind"], "lang": r["lang"], "name": r["name"], "from_day": r["from_day"]}
        if q.get("place") and q.get("day"): r = p.map_cloud.name_on(q["place"], q.get("lang") or "en", q["day"]); return [show(r)] if r else []
        return [show(r) for r in p.map_cloud.changes(0, q.get("place"), q.get("lang"), -1)]
    reads("map:places.read", lambda m, q: [spot(v) for v in p.map_cloud.places(m)]); writes("map:places.write", make_spot, move_spot)
    reads("map:areas.read", areas); writes("map:areas.write", keep_area, lambda m, i, b: keep_area(m, b, i)); reads("map:maps.read", names)

    # ---- LynkTrace: the open tracking pass, one record of goods from company to company
    def passing(fn, *a, **k):
        try: return fn(*a, **k)
        except ValueError as e: raise ValueError(PASS_SAYS.get(e.args[0], str(e.args[0])))
    def passes(m, method, path, body):
        if method != "GET": raise D.ApiError("wrong_method")
        one, q = _ask(path); r = _show(p.track_passes.of(m), one, q); return {"id": one, "epcis": to_epcis(r["record"])} if one and q.get("as") == "epcis" else r
    def make_pass(m, b):
        if b.get("record") is not None: return passing(p.track_passes.take, m, b["record"])
        return passing(p.track_passes.start, m, {k: v for k, v in b.items() if v is not None})
    def grow_pass(m, i, b):
        if b.get("epcis") is not None: return passing(p.track_passes.bring_in, m, i, b["epcis"])
        if not b.get("step"): raise D.ApiError("wrong_fields", detail=["step is needed"])
        return passing(p.track_passes.add, m, i, b["step"], at=b.get("at"), **{k: b.get(k) for k in ("country", "place", "to")})
    d.route("trace:passes.read", passes); writes("trace:passes.write", make_pass, grow_pass)

    # ---- LynkSupport: a business's own help desk by its tickets' public numbers; never a name, a contact or a note
    desk = p.own_help
    reads("support:tickets.read", lambda m, q: desk.app_tickets(m, q.get("state"), q.get("customer"), q.get("with") == "messages")); reads("support:articles.read", lambda m, q: desk.app_articles(m))
    writes("support:tickets.write", lambda m, b: desk.app_open(m, b["customer"], b["text"], b.get("lang") or "en", b.get("kind"), b.get("ref")), lambda m, i, b: desk.app_write(m, i, b.get("text"), b.get("note"), b.get("ref")))
    writes("support:articles.write", lambda m, b: desk.app_article(m, None, b["title"], b["text"], b.get("live")), lambda m, i, b: desk.app_article(m, i, b.get("title"), b.get("text"), b.get("live")))
    # ---- LynkChat: conversations, queues, people's statuses and reply times; never a note, a contact or a card number
    def said(fn, *a, **k):
        try: return fn(*a, **k)
        except ValueError as e: raise ValueError(CHAT_SAYS.get(e.args[0], str(e.args[0])))
    chat = p.contact
    def talks(m, q):
        words = q.get("with") == "messages"; l = [c for c in chat.of(m).convs.values() if q.get("state") in (None, c["state"]) and q.get("customer") in (None, c["customer"])]
        return [chat.shown(m, c, words=words) for c in reversed(l)]
    def begin(m, b):
        mark = p.chat_world.helper_for(d.agents._agent(d.via), b["customer"]) if d.via else None
        r = said(chat.receive, m, b["channel"], b["customer"], b["text"], b.get("lang") or "en", b.get("subject") or "", b.get("priority"), b.get("ref")); p.chat_world.marked(chat.of(m), r, mark); return chat.shown(m, chat.of(m).convs[r["conv"]])
    def tell(m, b):
        mark = p.chat_world.helper_for(d.agents._agent(d.via)) if d.via else None
        r = said(chat.answer, m, b["conversation"], APP, b["text"], b.get("kind") or "public"); p.chat_world.marked(chat.of(m), {**r, "conv": b["conversation"]}, mark); return {"id": r["id"], "conversation": b["conversation"], "answered": r["answered"], "hidden": r.get("masked", [])}
    reads("chat:conversations.read", talks); reads("chat:queues.read", lambda m, q: chat.queues(m)); reads("chat:statuses.read", lambda m, q: chat.people(m)); writes("chat:messages.write", tell)
    writes("chat:conversations.write", begin, lambda m, i, b: chat.shown(m, said(chat.move, m, i, APP, b.get("state"), b.get("tags"), b.get("group"), b.get("note"))))
    writes("chat:statuses.write", lambda m, b: said(chat.status, m, b["person"], b["status"], b.get("custom")))

    def tell_staff(m, b):
        """NOTICE: a business's own app tells one of its people that something waits. Only the person's own choices decide how it reaches them, and
        the answer never says whether they are on shift, asleep or have switched it off."""
        s = p.hr.staff.get(b["person"])
        if s is None or s["merchant"] != m or s.get("left"): raise KeyError("there is no such record")
        if not b["about"].strip(): raise ValueError(CHAT_SAYS["empty"])
        r = p.message_care.ask(b["kind"], b["person"], f"api|{m}|{b['about']}", business=m); return {"id": b["about"], "person": b["person"], "state": "told_before" if r["state"] == "duplicate" else "taken"}
    writes("chat:notices.write", tell_staff)

    # ---- a business's own apps: their plans and records, with the rights of a member of staff
    own_apps = p.own_apps
    reads("ops:apps.read", lambda m, q: own_apps.apps(m)); reads("ops:records.read", lambda m, q: own_apps.records(m, q.get("app"), q.get("table"), q.get("step"))); writes("ops:records.write", own_apps.write, lambda m, i, b: own_apps.write(m, b, i))

    # ---- LynkCheck: the results a business may act on, each with its reasons, never as an accusation
    reads("check:checks.read", lambda m, q: [{"id": x["record"], "service": x["service"], "kind": x["kind"], "result": x["check"]["result"] if isinstance(x["check"], dict) else x["check"], "reasons": x["reasons"]} for x in p.checks.please_check(m)])
    def sealed(fn, *a):
        try: return fn(*a)
        except ValueError as e: raise ValueError(SEAL_SAYS.get(str(e), str(e)))
    def codes(m, q):
        if "code" not in q: return p.sealed_codes.of(m)
        r = sealed(p.sealed_codes.check, q["code"]); return [r] if r else []
    reads("check:codes.read", codes); writes("check:codes.write", lambda m, b: sealed(p.sealed_codes.seal, m, b["sha256"]), lambda m, i, b: p.sealed_codes.withdraw(m, i))

    # ---- the shop on LynkMarket: its items, orders, returns, problems and reviews; never who bought, an address or a hand-over code
    k = p.market
    def item(x): shop = p.business.db.execute("select username from biz where lynkoid=?", (x["merchant"],)).fetchone(); return {"id": x["id"], "name": x["name"], "text": x["text"] or None, "category": x["category"], "price_minor": x["price"], "currency": x["currency"], "live": x["live"], "ways": F.listed_ways(x), "unit": x["unit"], "product": x["product"], "barcode": x["code"], "on_hand_thousandths": x["on_hand_milli"]}
    def list_item(m, b, i=None):
        x = {a: v for a, v in b.items() if v is not None}; old = {}
        if i is not None:
            if (k.listings.get(i) or {}).get("merchant") != m: raise KeyError("there is no such record")
            old = item(k.listings[i])
        n = {**old, **x}; why = F.listing_says(n)
        if why: raise ValueError(why)
        i = k.put(m, n["name"], n["category"], n["price_minor"], n.get("text") or "", x.get("ways") or (k.listings[i]["ways"] if i else None), n.get("unit"), n.get("on_hand_thousandths"), i, n.get("product"), n.get("barcode"))
        if n.get("live") is False: k.take_down(m, i)
        return item(k.listings[i])
    def orders(m, q): return [{"id": o["id"], "code": o["code"], "state": o["step"], "way": o["way"], "pay": o["pay"], "total_minor": o["total"], "currency": o["currency"], "refund": None if o["refund"] == "none" else o["refund"], "placed_at": int(o["placed_at"]), "lines": [{"listing": l["listing"], "name": l["name"], "quantity_thousandths": l["qty_milli"], "price_minor": l["price"]} for l in o["lines"]]} for o in k.orders.values() if o["merchant"] == m and o["placed_at"] and q.get("state") in (None, o["step"])]
    reads("storefront:listings.read", lambda m, q: [item(x) for _, x in own(k.listings, m)]); writes("storefront:listings.write", list_item, lambda m, i, b: list_item(m, b, i)); reads("storefront:orders.read", orders)
    reads("storefront:returns.read", lambda m, q: [{"id": i, "order": r["order"], "listing": r["listing"], "state": r["step"], "who_pays": r["who_pays"]} for i, r in own(k.returns, m)])
    reads("storefront:problems.read", lambda m, q: [{"id": i, "order": r["order"], "kind": r["kind"], "wants": r["want"], "state": r["step"], "listings": sorted(r["picked"]), "answer_by": int(r["at"] + 3600 * MK.PROBLEMS["answer_hours"]) if r["step"] == "open" else None} for i, r in own(k.problems, m)])
    reads("storefront:reviews.read", lambda m, q: [{"id": i, "listing": r["listing"], "stars": r["stars"], "text": r["text"] or None, "answer": r["answer"]} for i, r in own(k.reviews, m) if not r["removed"]])

    # ---- time, hours, documents, exports, answers, exchanges: figures and states, never who
    reads("projects:time.read", lambda m, q: [{"id": i, "project": v["project"], "minutes": v["minutes"], "billable": v["billable"], "approved": v["approved"], "billed": v["billed"]} for i, v in own(p.projects.time, m) if q.get("project") in (None, v["project"])])
    def day(q, name, usual):
        try: return dt.date.fromisoformat(q[name]) if name in q else usual
        except ValueError: raise ValueError(f"{name} is a day such as 2027-01-31") from None
    def hours(m, q):
        """The minutes each person worked between two days, both included; this month so far when none are named."""
        today = dt.datetime.fromtimestamp(time.time(), dt.timezone.utc).date(); b = day(q, "to", today); a = day(q, "from", b.replace(day=1))
        if not 0 <= (b - a).days <= 366: raise ValueError("from comes before to, and at most 366 days are asked at once")
        n = lambda x: x.toordinal() - common.EPOCH_DAY; return [{"id": x["member_id"], "from_day": a.isoformat(), "to_day": b.isoformat(), "minutes": p.attendance.hours(m, x["member_id"], n(a), n(b))} for x in p.attendance.live(m)["people"]]
    reads("attendance:hours.read", hours)
    def paper(i, v): return {"id": i, "what": "document_request", "state": v["state"], "document": v["doc"], "wanted": v["kind"], "due_day": v["due"], "signers": None, "signed": None}
    def papers(m, q):
        asked = [{"id": i, "what": "signature_request", "state": p.files.state(i), "document": v["document"], "wanted": None, "due_day": time.strftime("%Y-%m-%d", time.gmtime(v["until"])), "signers": len(v["signers"]), "signed": len(v["signed"])} for i, v in own(p.files.requests, m)]
        return asked + [paper(i, v) for i, v in own(p.files.doc_requests, m)]
    def want_paper(m, b): i = p.files.request_document(m, "api", b["wanted"], b["due_day"], b.get("record_kind") or "other", b.get("record")); return paper(i, p.files.doc_requests.get(i))
    def end_paper(m, i, b):
        if (p.files.doc_requests.get(i) or {}).get("merchant") != m: raise KeyError("there is no such record")
        try: p.files.answer_request(m, i, "api", result=b["state"])
        except PermissionError as e: raise ValueError(str(e)) from None          # nobody is stopped: the request is simply past this
        return paper(i, p.files.doc_requests.get(i))
    reads("documents:documents.read", papers); writes("documents:documents.write", want_paper, end_paper)
    reads("analytics:exports.read", lambda m, q: [{"id": i, "every": x["every"], "format": x["format"], "next_days": p.stats.next_exports(i)} for i, x in own(p.stats.exports, m)])
    def answers(m, q):
        """Single answers of a survey with at least the smallest group: numbers and choices; typed words stay with the business, and an anonymous answer has only its day."""
        out = []
        for i, _, _, by in surveys(m):
            if q.get("survey") not in (None, i) or not SV.can_show(len(rows := p.survey._rows(m, i, by))): continue
            hidden = p.survey._sv(i)["anonymous"]; out += [{"id": r["answer_id"], "survey": i, "way": r["way"], "at": int(r["at"] // 86400 * 86400 if hidden else r["at"]), "answers": [{"question": a, "number": v.get("number"), "choice": v.get("choice"), "written": bool(v.get("text"))} for a, v in r["answers"].items()]} for r in rows]
        return out
    reads("survey:answers.read", answers)
    xc, xo = p.exchange_cloud, p.exchange_office
    reads("exchange:transfers.read", lambda m, q: xc.transfers(m)); reads("exchange:rates.read", lambda m, q: xc.shown_rates())
    def price(m, b):
        if F.quote_says(b): raise ValueError(F.quote_says(b))
        r = xo.quote(m, b["currency"], b["to_currency"], b["amount_minor"])
        if r["state"] == "coming_soon": raise D.ApiError("coming_soon")
        if r["state"] != "quoted": raise ValueError("no licensed partner has a price for this now")
        return {"id": r["quote_id"], "currency": r["currency"], "amount_minor": r["amount"], "to_currency": r["to_currency"], "to_amount_minor": r["to_amount"], "part_minor": r["part"], "above_market_bps": r["above_mid_bps"], "ends_at": int(xo.quotes[r["quote_id"]]["until"]), "practice": r["practice"]}
    def transfer(m, i): return next(x for x in xc.transfers(m) if x["id"] == i)
    def stop_transfer(m, i, b): xc.app_stop(m, i, True); return transfer(m, i)
    writes("exchange:quotes.write", price); writes("exchange:transfers.write", lambda m, b: transfer(m, xc.from_app(m, b["quote"], b.get("recipient"))), stop_transfer)
    reads("exchange:recipients.read", lambda m, q: [{"id": a.split("|", 1)[1]} for a, x in p.exchange_office.payees.items() if a.startswith(m + "|") and not x.get("stopped")])

    # ---- LynkCCTV: only about the cameras the owner chose for this app; never the video, a picture or who
    eye = p.cctv_door
    reads("cctv:cameras.read", lambda m, q: eye.cameras(m, d.asker)); reads("cctv:alarms.read", lambda m, q: [x for x in eye.alarms(m, d.asker) if q.get("state") in (None, x["state"])]); reads("cctv:clips.read", lambda m, q: eye.clips(m, d.asker))

    # ---- LynkGate: what its sites wrote down. No answer holds a plate, a tag, a name or a code, and no permission opens a gate
    LANES = ("GatePassageRecorded", "LaneClosed", "LaneOpened", "LaneDirectionChanged")
    def lanes(m, q):
        out, now = {}, time.time()
        for e in store.of(m, *LANES):
            x, at = e["payload"], _epoch(e["ts"]); r = out.setdefault(x["lane_id"], {"id": x["lane_id"], "state": "open", "direction": None, "closed_until": None, "passages": 0, "last_at": None})
            if e["type"] == "GatePassageRecorded": r.update(passages=r["passages"] + 1, last_at=at, direction=x["direction"])
            elif e["type"] == "LaneClosed": r.update(state="closed", closed_until=_epoch(x["valid_until"]) if x.get("valid_until") else None)
            elif e["type"] == "LaneOpened": r.update(state="open", closed_until=None)
            else: r["direction"] = x["direction"]
        for r in out.values():
            if r["closed_until"] and r["closed_until"] <= now: r.update(state="open", closed_until=None)
        return list(out.values())
    def passages(m, q):
        paid = {e["payload"]["passage_id"]: e["payload"] for e in store.of(m, "TollCharged")}; seen = set()
        for e in store.of(m, "GatePassageRecorded"):
            x = e["payload"]; c = paid.get(x["passage_id"])
            if x["passage_id"] in seen or q.get("lane") not in (None, x["lane_id"]): continue
            seen.add(x["passage_id"]); yield {"id": x["passage_id"], "lane": x["lane_id"], "direction": x["direction"], "opened_by": x["opened_by"], "flags": x.get("flags", []), "at": _epoch(e["ts"]), "charged_minor": c["amount"] if c else None, "currency": c["currency"] if c else None}
    def passes(m, q):
        made = {e["payload"]["pass_id"]: e["payload"] for e in store.of(m, "PassIssued")}
        return [{"id": i, "site": made.get(i, {}).get("site_id"), "kind": made.get(i, {}).get("kind"), "state": x["state"], "ends_at": x.get("until"), "made_at": x["at"]} for i, x in p.gate._mine(m, "gate_pass")]
    def make_pass(m, b):
        if (p.gate.sites.get(b["site"]) or {}).get("m") != m: raise KeyError("there is no such site")
        if F.pass_says(b["days"]): raise ValueError(F.pass_says(b["days"]))
        i = p.gate.give_pass(m, b["site"], b["kind"], int(time.time()) + b["days"] * 86400); return _show(passes(m, {}), i, {})
    def stop_pass(m, i, b): _show(passes(m, {}), i, {}); p.gate.state(m, "gate_pass", i, "cancelled"); return _show(passes(m, {}), i, {})
    reads("gate:sites.read", lambda m, q: [{"id": i, "heard_at": x["heard"], "quiet": x["quiet"]} for i, x in p.gate.sites.items() if x["m"] == m])
    reads("gate:lanes.read", lanes); reads("gate:passages.read", lambda m, q: list(passages(m, q))); reads("gate:passes.read", passes); writes("gate:passes.write", make_pass, stop_pass)

    # ---- LynkHR's new person (the name goes to the vault and never comes back) and LynkVote's new vote (set up only: people lock its roll and open it)
    def join_staff(m, b): i = p.hr.add(m, "api", b["kind"], b["start_day"], b["name"], b.get("role") or "staff", branch=b.get("branch"), department=b.get("department")); return next(x for x in staff(m, {}) if x["id"] == i)
    def make_vote(m, b):
        if F.choices_say(b["choices"]): raise ValueError(F.choices_say(b["choices"]))
        i = p.vote.create(m, "api", b["kind"], b["method"], b["choices"]); return {"id": i, "kind": b["kind"], "state": p.vote.votes[i]["state"]}
    writes("hr:staff.write", join_staff); writes("voting:votes.write", make_vote)
    reads("developer:apps.read", lambda m, q: [{"id": i, "name": n, "on": o == "on", "permissions": json.loads(sc), "made_at": int(at)} for i, n, sc, o, at in d.db.execute("select app,name,scopes,state,at from dv_apps where own=? order by at", (m,)).fetchall()])
    def used(m, method, path, body):
        """How many calls the business's own apps made on each day of a month, those that were refused among them."""
        if method != "GET": raise D.ApiError("wrong_method")
        _, q = _ask(path); month = q.get("month") or time.strftime("%Y-%m", time.gmtime())
        try: a = dt.date.fromisoformat(month + "-01")
        except ValueError: raise ValueError("month is a month such as 2027-01") from None
        z = (a.replace(day=28) + dt.timedelta(days=4)).replace(day=1); at = lambda x: calendar.timegm(x.timetuple()); days = {}
        for day_, n, no in d.db.execute("select cast(l.at/86400 as integer), count(*), sum(l.status>=400) from dv_log l join dv_apps x on x.app=l.app where x.own=? and l.env='live' and l.at>=? and l.at<? group by 1 order by 1", (m, at(a), at(z))): days[time.strftime("%Y-%m-%d", time.gmtime(day_ * 86400))] = {"calls": n, "refused": no}
        return {"month": month, "days": days, "calls": sum(x["calls"] for x in days.values())}
    d.route("developer:usage.read", used)
    def shop(m, method, path, body):
        """What everyone sees of a shop: its name, how much it sells and its stars; one that is closed or deleted is not here."""
        one, _ = _ask(path)
        if method != "GET" or one is None: raise D.ApiError("wrong_method")
        who = p.market_pages.answer("/" + one.lstrip("@").lower())
        if who.get("status") != 200 or "shop" not in who: raise KeyError("there is no such shop")
        l = [x for x in k.listings.values() if x["merchant"] == who["shop"] and MK.shown(x)]; return {"id": one.lstrip("@").lower(), "name": k.shop_name(who["shop"]), "url": p.market_pages.home(who["shop"]), "listings": len(l), "reviews": sum(x.get("reviews", 0) for x in l)}
    d.route("usernames:shops.read", shop)

    # ---- payments as the tills and the provider wrote them: an electronic one counts only as confirmed when the provider said so
    def payments(m, q):
        out = {}
        for e in store.of(m, "PaymentRecorded", "PaymentStatusChanged"):
            x = e["payload"]
            if e["type"] == "PaymentRecorded": out[x["payment_id"]] = {"id": x["payment_id"], "sale": x["sale_id"], "method": x["method"], "amount_minor": x["amount"], "currency": x["currency"], "state": x["status"], "made_at": _epoch(e["ts"]), "changed_at": _epoch(e["ts"])}
            elif x["payment_id"] in out: out[x["payment_id"]].update(state=x["to_status"], changed_at=_epoch(e["ts"]))
        return [r for r in out.values() if q.get("state") in (None, r["state"])]
    reads("payments:payments.read", payments)

    # ---- LynkOmni's own translation engine: every text passes services/translation.run or comes back as it was, and only translated ones are charged
    def translate(m, b):
        if F.texts_say(b): raise ValueError(F.texts_say(b))
        src, l, eng = b.get("source") or "en", b["texts"], p.translator
        if eng is None: raise D.ApiError("coming_soon")                                    # it opens with the engine's own server (ledger later item translation_server)
        d.spend(m, "translated_characters", sum(map(len, l)), only_ask=True)
        got = TR.run(eng, l, src, b["to"]); done = [x is not None for x, _, _ in got]; n = sum(len(t) for t, ok in zip(l, done) if ok)
        if n: d.spend(m, "translated_characters", n)
        return {"source": src, "to": b["to"], "texts": [{"text": x if ok else t, "translated": ok, "why": None if ok else "the engine was not sure enough, so your own words came back"} for t, (x, _, _), ok in zip(l, got, done)], "characters": n}
    writes("translation:texts.write", translate)

    # ---- LynkAssist's questions across services: figures from the records with their source; what a manager may not see is left out and said so
    def ask(m, b):
        d.spend(m, "assistant_questions", 1, p.billing.entitlement(m, "lynkassist").get("ai_questions"))
        r = ConnectAssist(p, m, "api", "api").do("api", "api", "manager", "ask_across", kind=b["question"])["result"]
        return {"question": b["question"], "parts": [{"part": k, **v} for k, v in r["parts"].items()], "left_out": r["hidden"], "label": r["label"]}
    writes("assistant:assist.ask", ask)
    def draft_plan(m, b):
        """A plan for an invoice that is late: only a suggestion. Nobody is told and nothing is kept until a person agrees it with the customer."""
        v = p.invoicing.inv.get(b["invoice"])
        if v is None or v["merchant"] != m: raise KeyError("there is no such invoice")
        if F.instalments_say(b.get("instalments")): raise ValueError(F.instalments_say(b["instalments"]))
        o = p.invoicing.outstanding(b["invoice"])
        if o <= 0: raise ValueError("nothing is owed on this invoice")
        return {"invoice": b["invoice"], "owed_minor": o, "instalments": F.in_parts(o, b.get("instalments") or 3), "state": "suggestion"}
    writes("assistant:drafts.write", draft_plan)
    def send_survey(m, b):
        """The business's open survey for this moment, for one customer of another system: a code that works once. Its address and sending stay with LynkSurvey."""
        if not F.reachable(b["contact"]): raise ValueError("a survey goes to an email address or a phone number")
        r = p.survey.ask_after(m, "api", contact_ref=p.survey.vault.put(uuid4().hex, "contact", b["contact"].strip()))
        if not r: raise ValueError("no open survey is set to follow another system")
        return {"survey": r["survey_id"], "code": r["code"]}
    writes("survey:surveys.write", send_survey)

    # ---- the trackers of each service: the steps a customer may see, by the public id or the record's own
    def trackers(kinds):
        def fn(m, method, path, body):
            if method != "GET": raise D.ApiError("wrong_method")
            one, q = _ask(path); l = [(k, r) for (k, r), v in p.tracking.t.recs.items() if k in kinds and v["owner"] == m]
            if one is None: return _page([{"id": r, "kind": k, "state": p.tracking.t.state(k, r)} for k, r in l], q)
            k = next((k for k, r in l if r == one), None)
            if k is None: raise KeyError("there is no such record")
            v = p.tracking.view(k, one, "customer"); return {"id": one, "kind": k, "tracker": {a: b for a, b in v.items() if a not in ("record", "owner")}}
        return fn
    for a in D.APIS.values():
        if a.get("tracks") and "tracking.read" in a["scopes"]: d.route(f"{a['id']}:tracking.read", trackers(set(a["tracks"])))
    def username(m, method, path, body):
        one, _ = _ask(path)
        if method != "GET" or one is None: raise D.ApiError("wrong_method")
        s = p.account.username_status(one); return {"id": one, "free": s in ("free", "available") if isinstance(s, str) else bool(s)}
    d.route("usernames:usernames.check", username)
    return d.routes
