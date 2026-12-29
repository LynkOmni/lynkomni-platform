"""What each permission takes and gives (catalog/api-fields.v1.json; LynkAPI, build section 11): one check for every request, real or practice, and
the same answer from a practice place as from a real business. Pure rules, the same as ts/src/devfields.ts (shared cases:
contract/vectors/developers.v1.json fields). Whole numbers only. A field or value is refused by name, and every wrong one is named at once."""
import base64, datetime as dt, hashlib, json, os, re
from core import academy as AC, delivery_jobs as DJ
from core import developers as D, files as FL, map_rules as MR, market as MK, studio as ST, tracking_pass as TP
from core.books import ADDED_TAXES, round_div
from core.money import FALLBACK_CURRENCY

F = D._read("api-fields.v1.json"); DAY = 86400
def _choices():
    """The values a service knows, read from that service's own register, never written twice."""
    out = {}
    for k, where in F["choices"].items():
        if isinstance(where, list): out[k] = where; continue
        file, *path = where.split(" "); x = D._read(file)
        for p in path: x = x[p]
        out[k] = sorted({v for l in x.values() for v in l}) if isinstance(x, dict) and all(isinstance(l, list) for l in x.values()) else [v["id"] if isinstance(v, dict) else v for v in x]
    return out
OPEN_LEAVE = ("annual", "public_holiday", "unpaid")                      # every other kind of leave shows as other: it could tell something about a person
CHOICES, MOVES = _choices(), D._read("project.v1.json")["moves"]
CHOICES["storefront:listings.write category"] = MK.open_categories()             # one with its own legal rules joins when they are built
CHOICES["voting:votes.write method"] = [m for m in CHOICES["voting:votes.write method"] if m != "budget"]              # a budget vote also needs each project's cost: made in LynkVote
WAYS_OF = {c: MK.ways_of({"category": c}) for c in MK.open_categories()}


def _day(v):
    try: return isinstance(v, str) and len(v) == 10 and dt.date.fromisoformat(v).isoformat() == v
    except ValueError: return False
_whole = lambda v: isinstance(v, int) and not isinstance(v, bool) and abs(v) <= 2**53 - 1
IS = {"text": lambda v: isinstance(v, str), "day": _day, "whole": _whole, "money": _whole, "yesno": lambda v: isinstance(v, bool), "list": lambda v: isinstance(v, list), "object": lambda v: isinstance(v, dict)}
A = {"text": "text", "day": "a day such as 2027-01-31", "whole": "a whole number", "money": "a whole number", "yesno": "true or false", "list": "a list", "object": "an object"}


def wrong(scope, body, changing=False):
    """Every wrong field of a request, each in a few words; an empty list when it fits, None when this permission has no list yet."""
    want = F["changes" if changing else "takes"].get(scope)
    if want is None: return None
    if not isinstance(body, dict) or not body: return ["send an object with fields"]
    out = _of(want, body, scope)
    for k in want:
        inside = F["inside"].get(f"{scope} {k}"); v = body.get(k)
        if inside and isinstance(v, list):
            if not v and not want[k].endswith("?"): out.append(f"{k} is empty")
            for i, x in enumerate(v, 1): out += [f"{k} {i}: {w}" for w in (_of(inside, x, f"{scope} {k}") if isinstance(x, dict) else ["is not an object"])]
    return out[:20]
def _of(want, body, name):
    out = []
    for k, kind in want.items():
        v = body.get(k); t = kind.rstrip("?")
        if v is None or v == "": out += [] if kind.endswith("?") else [f"{k} is needed"]
        elif not IS[t](v): out.append(f"{k} is not {A[t]}")
        elif f"{name} {k}" in CHOICES and v not in CHOICES[f"{name} {k}"]: out.append(f"{k} is one of " + ", ".join(CHOICES[f"{name} {k}"]))
    return out + [f"{k} is not known here" for k in sorted(set(body) - set(want))]


# ---- practice places: the same answer as a real business gives
def reads(kind): return kind.replace(".", ":", 1) + ".read"
def _utc(t): return dt.datetime.fromtimestamp(t, dt.timezone.utc)
def _net(l): return round_div(l["quantity_thousandths"] * l["unit_minor"], 1000) - (l.get("discount_minor") or 0)
def _invoice(place, r, now):
    f = r["fields"]; nets = [_net(l) for l in f.get("lines") or []]; taxes = f.get("taxes") or []
    net = sum(nets) if nets else (f.get("total_minor") or 0); each = lambda kinds: sum(round_div(n * x["rate_bp"], 10000) for n in (nets or [net]) for x in taxes if x["kind"] in kinds)
    tax, held = each(ADDED_TAXES), each(("withholding",)); credited = sum(x["fields"]["amount_minor"] for x in place["records"] if x["kind"] == "invoicing.credit_notes" and x["fields"].get("invoice") == r["id"] and _whole(x["fields"].get("amount_minor")))
    owed, due = net + tax - held - credited, r["at"] + (f.get("due_days") or 14) * DAY
    return {"number": f"P{1 + sum(x['kind'] == r['kind'] and x['n'] < r['n'] for x in _numbered(place))}", "state": "credited" if owed == 0 and credited else "overdue" if now > due else "issued", "net_minor": net, "tax_minor": tax, "total_minor": net + tax, "paid_minor": 0, "credited_minor": credited, "owed_minor": owed, "issued_at": r["at"], "due_at": due}
def _numbered(place): return [{**x, "n": int(x["id"].split("-")[1])} for x in place["records"]]
def _file(place, r, now): return {"version": 1}
def _link(place, r, now):
    f = r["fields"]; ends = r["at"] + (f.get("days") or 30) * DAY
    return {"total_minor": f.get("amount_minor"), "made_at": r["at"], "ends_at": ends, "state": f.get("state") or ("ended" if now >= ends else "open")}
def _sale(place, r, now):
    f = r["fields"]; q = f.get("quantity_thousandths"); total = f.get("total_minor") or 0
    return {} if f.get("lines") else {"lines": [{"product": f["product"], "quantity_thousandths": q, "unit_minor": round_div(total * 1000, q), "total_minor": total}] if f.get("product") and _whole(q) and q > 0 else []}
def _stock(place, r, now): return {"below_nothing": (r["fields"].get("quantity_thousandths") or 0) < 0}
def _leave(place, r, now): k = r["fields"].get("kind"); return {"kind": k if k in OPEN_LEAVE else "other", "state": r["fields"].get("state") or "asked"}
def _task(place, r, now): f = r["fields"]; return {"state": f.get("state") or "todo", "priority": f.get("priority") or "normal", "days": 1 if f.get("days") is None else f["days"]}
def _project(place, r, now): return {"method": r["fields"].get("method") or "list"}
def _job(place, r, now): f = r["fields"]; return {"state": "draft", "last_day": f.get("last_day"), "places": f.get("places") or 1, "places_left": f.get("places") or 1}
def _product(place, r, now): return {"unit": r["fields"].get("unit") or "each", "tracks_stock": r["fields"].get("tracks_stock", True)}
def _listing(place, r, now): f = r["fields"]; return {"live": f.get("live") is not False, "ways": listed_ways(f)}
def _vote(place, r, now): return {"state": "set_up"}
def _ticket(place, r, now): return {"number": "", "state": "asked"}
def _paper(place, r, now): return {"what": "document_request", "state": r["fields"].get("state") or "asked"}
def _spot(place, r, now): return {"version": len(r["history"])}
def _area(place, r, now): f = r["fields"]; return {"state": f.get("state") or "on", "version": len(r["history"]), "currency": f.get("currency")}
def _points(place, r, now): f = r["fields"]; return {"points": max(0, (f.get("total_minor") or 0) // 100 - (f.get("returned_minor") or 0) // 100), "vouchers": 0}      # a practice programme gives 1 point for each 100
HELPER_PRACTICE = {"acts_for": "passed", "not_heard": "please_check", **dict.fromkeys(("unknown", "not_the_holder", "too_old", "ended", "stopped", "not_allowed", "over_limit"), "not_passed")}
PERSON_PRACTICE = {"practice-clear": "passed", "practice-unclear": "please_check", "practice-wrong": "not_passed"}      # the test people: the result is there at the next look
def _checked(place, r, now): f = r["fields"]; return {"service": "lynkcheck", "kind": f.get("question") or f.get("flow") or "", "result": "waiting" if now <= r["at"] else PERSON_PRACTICE.get(f.get("person") or "", "waiting"), "reasons": []}
def _seal(place, r, now): return {"issuer": "@practice", "state": r["fields"].get("state") or "valid"}
def _pass(place, r, now): return {"goods": f"https://shop.lynkomni.com/track/practice-{r['id']}", "state": r["fields"].get("step") or "created", "check": "passed", "lines": len(r["history"]), "holder": "@practice"}
def _talk(place, r, now):
    """A practice conversation: the customer wrote once; what the app wrote back is in the practice messages. Its clock is always open, with a normal target."""
    f = r["fields"]; told = any(x["kind"] == "chat.messages" and x["fields"].get("conversation") == r["id"] and x["fields"].get("kind") != "note" for x in place["records"]); state = f.get("state") or ("open" if told else "new"); at, t = r["at"] // 60, CHAT["targets"][f.get("priority") or "normal"]
    n = now // 60 - at; reply = None if told or state in ("solved", "closed") else "missed" if n > t else "paused" if state == "pending" else "at_risk" if n * 10000 >= t * CHAT["at_risk_bp"] else "running"
    return {"lang": f.get("lang") or "en", "state": state, "priority": f.get("priority") or "normal", "queue": "standard", "unanswered": 0 if told else 1, "opened_at": at * 60, "last_at": at * 60, "reply": reply, "reply_due_at": (at + t) * 60 if reply in ("running", "at_risk") else None}
def own_apps(place):
    """The own apps of a practice place, on the same engine as a real business's. A plan that is none is left out."""
    x = ST.Studio(lambda kind, who: [{"id": r["id"], "name": r["id"]} for r in place["records"] if r["kind"] == {"customer": "crm.contacts", "invoice": "invoicing.invoices", "item": "pos.catalog", "project": "projects.projects"}[kind]])
    for r in place["records"]:
        f = r["fields"]; d = {"tables": f.get("tables")}
        if r["kind"] == "ops.apps" and ST.shaped(d) and not ST.problems(d): x.apps.append({"id": r["id"], "name": str(f.get("name") or r["id"]), "icon": "", "versions": [{"n": 1, "state": "live", "def": d, "by": "", "approved": "", "tried": ""}]})
        if r["kind"] == "hr.staff": x.people.append({"id": r["id"], "name": r["id"], "role": "staff", "teams": []})
    count = {}
    for r in place["records"]:
        f = r["fields"]; t = r["kind"] == "ops.records" and x.at(f.get("app"), f.get("table"))
        if t: k = (f["app"], t["id"]); count[k] = count.get(k, 0) + 1; v = dict(f["fields"]) if isinstance(f.get("fields"), dict) else {}; x.rows.append({"id": r["id"], "app": f["app"], "table": t["id"], "no": count[k], "by": ST.APP, "at": r["at"], "step": f.get("step") or (t["steps"][0]["id"] if t["steps"] else ""), "rev": len(r["history"]), "gone": False, "v": v, "revs": {k: 1 for k in v}})
    return ST.as_app(x)
def _own_app(place, r, now): x = own_apps(place); a = x.app(r["id"]); return ST.app_shown(x, a) if a else {}
def _own_row(place, r, now): x = own_apps(place); y = ST.find(x.rows, r["id"]); return ST.row_shown(x, y) if y else {}
_SV = D._read("service.v1.json")
CHAT = {"targets": {k: v["first_reply"] for k, v in _SV["contact_centre"]["targets"].items()}, "at_risk_bp": _SV["sla"]["at_risk_bp"],
        "says": {"empty": "write something first", "placeholder": "a word in brackets is still open", "closed": "the conversation is closed: a new message from the customer opens a new one", "solve_first": "a conversation is solved before it is closed", "note": "say in a note why it moves to another group", "group": "nobody is in that group", "custom": "that status is not one of the business's own, or it does not go with away"}}
HOLD_S = 15 * 60
def _hold(place, r, now): e = r["at"] + HOLD_S; return {"state": r["fields"].get("state") or ("released" if now >= e else "held"), "ends_at": e}
def _order(place, r, now):
    f = r["fields"]; name = {x["id"]: x["fields"].get("name") or "" for x in place["records"] if x["kind"] == "pos.catalog"}; end = r["at"] + MK.ANSWER_S; st = f.get("state") or ("lapsed" if now >= end else "placed")
    lines = [{"product": l["product"], "name": name.get(l["product"], ""), "quantity_thousandths": l["quantity_thousandths"], "unit_minor": l["unit_minor"], "total_minor": round_div(l["quantity_thousandths"] * l["unit_minor"], 1000)} for l in f.get("lines") or []]
    return {"state": st, "answer_by": end if st == "placed" else None, "lines": lines, "total_minor": sum(l["total_minor"] for l in lines)}
def _course(place, r, now): f = r["fields"]; return {"state": "draft", "version": 0, "langs": [f["lang"]], "lessons": len(f["lessons"])}
ASKS = tuple(D._read("device-records.v1.json")["asks"]["scopes"])
def _asked(scope):
    """A practice request: asked, and made at the next look."""
    def works(place, r, now):
        from core import device_records as DR
        x = DR.asked_row(scope, r["id"], r["fields"], "asked" if now <= r["at"] else {"gate:passes.write": "open", "property:repairs.write": "received", "stock:transfers.write": "shipped", "crm:tasks.write": "open"}.get(scope, "waiting")); return x
    return works
def _delivery(place, r, now): f = r["fields"]; return {"state": f.get("state") or "offered", "ready": True}
DJ_PRACTICE = {"rider": "practice-rider", "code": "000000"}      # the made-up rider who is checked, and the made-up buyer's code
# LynkBooking: what a booking from outside is told when it cannot be made or ended
BOOK_SAYS = {"no_service": "there is no such service", "full": "this time is full", "hours": "it is closed at that time", "past": "this time is over", "time": "choose one of the free times", "start": "choose one of the free times", "guests": "this service does not take so many people", "customer": "a booking needs the customer's name", "seats": "these seats cannot be chosen", "hold_over": "the place was kept for a while and has been let go", "too_late": "it is too late for this", "state": "this booking is past that", "season": "it is closed at that time", "limit": "this customer has booked as often as the business allows", "cannot_pay": "payment is not open for this business yet"}
def draft_says(b): return "order up to more than the level that calls for an order, and neither is below nothing" if not 0 <= b["at_or_below_thousandths"] < b["up_to_thousandths"] else None
def draft_lines(levels, b): return [{"product": k, "on_hand_thousandths": n, "order_thousandths": b["up_to_thousandths"] - n} for k, n in sorted(levels.items()) if n <= b["at_or_below_thousandths"]]
# LynkExchange: a practice price is worked exactly like a real one, on the practice partner's own rates (services/exchange_partners.py)
EXCHANGE_SAYS = {"coming_soon": "LynkExchange is coming to this country soon", "no_price": "there is no price for these currencies now"}
EX_DAYS, EX_ENDS, EX_PART = D._read("exchange.v1.json")["ask"]["most_days"], 30, 50
def request_says(b): return "a request is for a whole amount above nothing, in one currency, for 1 to 90 days" if b["amount_minor"] <= 0 or not 1 <= b["days"] <= EX_DAYS or not re.fullmatch("[A-Z]{3}", b["currency"]) else None
def _price(f):
    from core import exchange as X
    from services.exchange_partners import PRACTICE
    a, b = PRACTICE.get((f["from_currency"], f["to_currency"]), (0, 0)); n = f["amount_minor"]
    if not a: return EXCHANGE_SAYS["no_price"]
    if n <= 0: return "an amount and a rate are more than nothing, and a part is below 100%"
    x = X.quote(n, a * 995, b * 1000, EX_PART); return {"to_amount_minor": x["to_amount"], "part_minor": x["part"], "above_mid_bp": X.above_mid_bps(n, x["to_amount"], a, b)} if x["to_amount"] else "nothing would arrive for this amount"
def _request(place, r, now): f = r["fields"]; end = r["at"] + (f.get("days") or 1) * 86400; return {"state": f.get("state") or ("ended" if now >= end else "open"), "until": end}
WORKS = {"stock.transfers": _asked("stock:transfers.write"), "crm.tasks": _asked("crm:tasks.write"), "exchange.requests": _request, "storefront.deliveries": _delivery, "gate.passes": _asked("gate:passes.write"), "trace.shipments": _asked("trace:shipments.write"), "property.repairs": _asked("property:repairs.write"), "academy.courses": _course, "devices.connections": lambda place, r, now: {"state": r["fields"].get("state") or "connected"}, "pos.orders": _order, "stock.holds": _hold, "queue.tickets": _ticket, "storefront.listings": _listing, "voting.votes": _vote, "documents.documents": _paper, "ops.apps": _own_app, "ops.records": _own_row, "chat.conversations": _talk, "trace.passes": _pass, "check.codes": _seal, "check.checks": _checked, "rewards.points": _points, "map.places": _spot, "map.areas": _area, "invoicing.invoices": _invoice, "documents.files": _file, "checkout.paylinks": _link, "pos.sales": _sale, "stock.stock": _stock, "hr.leave": _leave, "projects.tasks": _task, "projects.projects": _project, "jobs.jobs": _job, "pos.catalog": _product}
EMPTY = {"text": "", "money": 0, "whole": 0, "yesno": False, "list": [], "object": {}}


def shown(place, r, now):
    """A practice record as a real business's API gives it: exactly the published fields. None when this kind has no list yet."""
    gives = F["gives"].get(reads(r["kind"]))
    if gives is None: return None
    n = {**r, "n": int(r["id"].split("-")[1])}; have = {"currency": place.get("currency") or FALLBACK_CURRENCY, **{k: v for k, v in r["fields"].items() if v is not None}, "made_at": r["at"], "changed_at": r["history"][-1]["at"], "id": r["id"], **WORKS.get(r["kind"], lambda *a: {})(place, n, now)}
    return {k: have[k] if have.get(k) is not None else None if t.endswith("?") else r["at"] if t == "time" else _utc(r["at"]).date().isoformat() if t == "day" else EMPTY[t] for k, t in gives.items()}


def listed_ways(f): return [w for w in WAYS_OF.get(f.get("category"), []) if not f.get("ways") or w in f["ways"]]
def listing_says(f):
    """Why an item cannot be listed, in the shop's own order of checks, or None. For real and practice alike."""
    return "this is not a product's barcode number: check each digit" if f.get("barcode") and not MK.product_code(f["barcode"]) else "a listing has a name and a whole price" if not str(f["name"]).strip() or f["price_minor"] < 0 else "a count is nothing or more" if (f.get("on_hand_thousandths") or 0) < 0 else "say how this item is received" if not listed_ways(f) else None
def product_says(f):
    """Why a product cannot be sold like this, or None: the same limits as the tills' own product events (contract ProductCreated)."""
    code = lambda k, most, least=1, more="": f.get(k) is None or least <= len(f[k]) <= most and all(c.isascii() and (c.isalnum() or c in "-" + more) for c in f[k])
    return "a product has a name of 1 to 120 characters" if not str(f["name"]).strip() or len(f["name"]) > 120 else "a price is nothing or more" if not 0 <= f["price"] <= 10**15 else "a barcode has 4 to 32 letters, digits and dashes" if not code("barcode", 32, 4) else "a sku has 1 to 32 letters, digits, dashes, dots and underscores" if not code("sku", 32, 1, "._") else None
def _held(place, product, now): return sum(x["fields"]["quantity_thousandths"] for x in place["records"] if x["kind"] == "stock.holds" and x["fields"]["product"] == product and _hold(place, x, now)["state"] == "held")
ORDER_WAYS = CHOICES["pos:orders.write way"]
KIT_WORDS = {"from", "class", "def", "import", "global", "return", "lambda", "pass", "raise", "yield", "with", "is", "in", "not", "and", "or", "if", "else", "for", "while", "try", "except", "del", "as", "async", "await", "break", "continue", "None", "True", "False"}          # Python's own words: a field of the kits' typed records never has one
ASKED_PARTS = {"week": [["sales", "lynkpos", True], ["payments", "lynkinv", False], ["owed", "lynkinv", True], ["bills", "lynkacc", False]], "owed": [["owed", "lynkinv", True], ["overdue", "lynkinv", True]], "due_soon": [["due_today", "lynkinv", False], ["bills", "lynkacc", False], ["drafts", "lynkflow", False]]}      # the parts of services/assist_connect.py KINDS
def instalments_say(n): return None if n is None or 2 <= n <= 12 else "a plan has 2 to 12 instalments"
def in_parts(owed, n):
    """An even split that adds up exactly: the first ones take what is left over."""
    a, b = divmod(owed, n); return [{"number": i + 1, "amount_minor": a + (i < b)} for i in range(n)]
def reachable(c): return "@" in c or sum(x.isdigit() for x in c) >= 6
def order_says(channel, ref, lines):
    """Why an order from another channel cannot be taken, or None. For real and practice alike."""
    return "a channel and an order number have 1 to 60 characters" if not all(x.strip() and len(x) <= 60 for x in (channel, ref)) else f"an order has 1 to {MK.ORDERS['most_lines']} lines" if not 0 < len(lines) <= MK.ORDERS["most_lines"] else "each line has a quantity above nothing and a price of nothing or more" if any(l["quantity_thousandths"] <= 0 or l["unit_minor"] < 0 for l in lines) else None
LANGUAGES = sorted(json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "design", "fonts", "scripts.v1.json"), encoding="utf-8"))["languages"])
def texts_say(b):
    """Why these texts cannot be translated, or None: LynkOmni's own languages, at most 100 texts and 20,000 characters at once."""
    return "source and to are LynkOmni's languages, such as en or fr" if b["to"] not in LANGUAGES or (b.get("source") or "en") not in LANGUAGES else "source and to are two different languages" if b["to"] == (b.get("source") or "en") else "1 to 100 texts, 20,000 characters together" if not 0 < len(b["texts"]) <= 100 or not all(isinstance(x, str) and x.strip() for x in b["texts"]) or sum(map(len, b["texts"])) > 20_000 else None
def choices_say(l): return None if all(isinstance(x, str) and x.strip() for x in l) and len(set(l)) == len(l) and len(l) >= 2 else "at least two different choices"
def refused(place, scope, body, id_=None):
    """What a real service would refuse although every field is right, in its own words, or None: (404 or 422, why)."""
    r = lambda kind, i: next((x for x in place["records"] if x["kind"] == kind and x["id"] == i), None)
    if scope == "assistant:drafts.write":
        v = next((x for x in place["records"] if x["kind"] == "invoicing.invoices" and x["id"] == body["invoice"]), None)
        if v is None: return 404, "there is no such invoice"
        if instalments_say(body.get("instalments")): return 422, instalments_say(body["instalments"])
        if shown(place, v, v["at"])["owed_minor"] <= 0: return 422, "nothing is owed on this invoice"
    if scope == "invoicing:credit_notes.write":
        v = r("invoicing.invoices", body["invoice"])
        if not v: return 404, "there is no such invoice"
        if not 0 < body["amount_minor"] <= shown(place, v, v["at"])["owed_minor"]: return 422, "a credit note cannot exceed what is still owed"
    if scope == "accounting:journal.draft" and (sum(l["debit_minor"] for l in body["lines"]) != sum(l["credit_minor"] for l in body["lines"]) or any(l["debit_minor"] < 0 or l["credit_minor"] < 0 or bool(l["debit_minor"]) == bool(l["credit_minor"]) for l in body["lines"])): return 422, "a journal must balance and name real accounts"
    if scope == "projects:tasks.write" and id_ is None and not r("projects.projects", body["project"]): return 404, "there is no such project"
    if scope == "projects:tasks.write" and id_ and body["state"] not in MOVES[_task(place, r("projects.tasks", id_), 0)["state"]]: return 422, "a task cannot move that way"
    if scope == "storefront:listings.write":
        why = listing_says({**(r("storefront.listings", id_)["fields"] if id_ else {}), **{k: v for k, v in body.items() if v is not None}})
        if why: return 422, why
    if scope == "pos:catalog.write":
        was = r("pos.catalog", id_)["fields"] if id_ else {}; f = {**was, **{k: v for k, v in body.items() if v is not None}}; why = product_says({**f, "price": f.get("price_minor") or 0})
        if not why and f.get("barcode") and any(x["kind"] == "pos.catalog" and x["id"] != id_ and x["fields"].get("barcode") == f["barcode"] for x in place["records"]): why = "another product has this barcode"
        if why: return 422, why
    if scope == "pos:orders.write":
        if id_: return None if _order(place, r("pos.orders", id_), place["records"][-1]["at"])["state"] in ("placed", "cancelled") else (422, "the shop has this order already: ask the shop")
        why = order_says(body["channel"], body["number"], body["lines"])
        if why: return 422, why
        if any(not r("pos.catalog", l["product"]) for l in body["lines"]): return 404, "there is no such product"
        if any(x["kind"] == "pos.orders" and (x["fields"]["channel"], x["fields"]["number"]) == (body["channel"], body["number"]) for x in place["records"]): return 422, "this channel sent this number already"
    if scope == "stock:holds.write" and id_ is None:
        if not r("pos.catalog", body["product"]): return 404, "there is no such product"
        if body["quantity_thousandths"] <= 0: return 422, "a quantity is a positive whole number of thousandths"
        now = max(x["at"] for x in place["records"]); free = sum(x["fields"].get("quantity_thousandths") or 0 for x in place["records"] if x["kind"] == "stock.stock" and x["fields"].get("product") == body["product"]) - _held(place, body["product"], now)
        if free < body["quantity_thousandths"]: return 422, f"not enough is free: {max(0, free)} thousandths"
    if scope == "queue:tickets.write":
        at = r("queue.places", body["place"]); same = lambda f: all(f.get(k) == body[k] for k in ("place", "section", "contact"))
        if not at: return 404, "there is no such place"
        why = "section" if body["section"] not in at["fields"].get("sections", []) else "one_waiting_ticket_per_phone" if any(x["kind"] == "queue.tickets" and same(x["fields"]) for x in place["records"]) else None
        if not why and "@" not in body["contact"] and sum(c.isdigit() for c in body["contact"]) < 6: why = "contact"
        if why: return 422, QUEUE_SAYS[why]
    if scope == "translation:texts.write" and texts_say(body): return 422, texts_say(body)
    if scope == "survey:surveys.write" and not reachable(body["contact"]): return 422, "a survey goes to an email address or a phone number"
    if scope == "voting:votes.write" and choices_say(body["choices"]): return 422, choices_say(body["choices"])
    if scope == "documents:documents.write" and id_:
        was = r("documents.documents", id_)["fields"].get("state")
        if was or body["state"] == "checked": return 422, f"this request is {was}" if was else "a document is checked only after it arrived"
    if scope == "hr:leave.write" and not r("hr.staff", body["staff"]): return 404, "there is no such person"
    if scope == "documents:files.write":
        try: raw = base64.b64decode(body["data"], validate=True)
        except Exception: return 422, "data is the file in base64"
        if FL.sniff(raw) in (None, "blocked"): return 422, "this type of file is not kept"
    if scope == "checkout:paylinks.write" and id_ is None and ((body["kind"] == "pay_link" and not (body.get("amount_minor") or 0) > 0) or not 1 <= (30 if body.get("days") is None else body["days"]) <= 90): return 422, "a link needs an amount above nothing and lasts 1 to 90 days"
    if scope == "projects:projects.write" and id_ and not CALENDAR.match(body["calendar"]): return 422, "this is not a calendar file"
    if scope == "trace:passes.write":
        if body.get("record") is not None or body.get("epcis") is not None: return 422, PASS_PRACTICE
        if id_ is None: return None if TP.goods_ok({k: v for k, v in body.items() if v is not None}) else (422, TP.REG["says"]["shape"])
        was = r("trace.passes", id_)["fields"].get("step")
        if not body.get("step"): return 422, "step is needed"
        if was and TP.STEPS[was]["ends"]: return 422, TP.REG["says"]["after_end"]
        if (body.get("to") is not None) != (body["step"] == "handed_over"): return 422, TP.REG["says"]["line"]
    if scope == "ops:records.write":
        try: ST.app_writes(own_apps(place), body, id_)
        except KeyError as e: return 404, e.args[0]
        except ValueError as e: return 422, e.args[0]
    if scope == "rewards:points.write" and id_ is None and body["member"] != F["samples"]["rewards:points.write"]["member"]: return 404, "there is no such member"
    if scope == "jobs:offers.write" and id_ is None and body["application"] != F["samples"]["jobs:offers.write"]["application"]: return 404, "there is no such record"
    if scope == "devices:connections.write" and id_ is None and not r("devices.devices", body["device"]): return 404, "there is no such record"
    if scope == "chat:statuses.write": return (404, "there is no such record") if not r("hr.staff", body["person"]) else (422, CHAT["says"]["custom"]) if body.get("custom") is not None else None
    if scope == "chat:notices.write": return (404, "there is no such record") if not r("hr.staff", body["person"]) else None if body["about"].strip() else (422, CHAT["says"]["empty"])
    if scope in ("chat:messages.write", "chat:conversations.write"):
        talk = r("chat.conversations", id_ or body.get("conversation")); state = talk and _talk(place, talk, talk["at"])["state"]
        if scope == "chat:messages.write" and not talk: return 404, "there is no such record"
        if id_ is None: why = "empty" if not body["text"].strip() else None if scope != "chat:messages.write" else "placeholder" if re.search(r"\{[A-Za-z0-9_]+\}", body["text"]) else "closed" if state == "closed" else None
        else: why = "closed" if state == "closed" else "solve_first" if body.get("state") == "closed" and state != "solved" else "note" if body.get("group") and not (body.get("note") or "").strip() else "group" if body.get("group") else None
        if why: return 422, CHAT["says"][why]
    if scope == "check:checks.write" and id_ is None:
        if (not body.get("question")) == (not body.get("flow")): return 422, "either question or flow is needed"
        if body.get("flow") and (not body.get("person") or not (body.get("purpose") or "").strip()): return 422, "a flow needs person and purpose"
    if scope == "stock:reorders.draft":
        why = draft_says(body)
        if why: return 422, why
    if scope == "bookings:bookings.write":
        if id_: return (422, BOOK_SAYS["state"]) if r("bookings.bookings", id_)["fields"].get("state") == "cancelled" else None
        if not r("bookings.availability", body["service"]): return 404, BOOK_SAYS["no_service"]
        why = "guests" if body["guests"] != 1 else "customer" if not body["customer"].strip() else "time" if body["start"] <= 0 else None
        if why: return 422, BOOK_SAYS[why]
    if scope == "exchange:quotes.write":
        x = _price(body)
        if isinstance(x, str): return 422, x
    if scope == "exchange:requests.write":
        why = ("this request is over" if _request(place, r("exchange.requests", id_), place["records"][-1]["at"])["state"] != "open" else None) if id_ else request_says(body)
        if why: return 422, why
    if scope == "storefront:deliveries.write":
        job = r("storefront.deliveries", id_); at = place["records"][-1]["at"]; why = DJ.problem(job["fields"].get("state") or "offered", body, at) or ("rider" if body.get("rider") not in (None, DJ_PRACTICE["rider"]) else "wrong" if body["to"] == "delivered" and body["code"] != DJ_PRACTICE["code"] else None)
        if why: return 422, DJ.SAYS[why]
    if scope in ASKS:
        from core import device_records as DR
        why = DR.ask_problem(scope, body)
        if why: return 422, DR.REG["asks"]["says"][why]
    if scope == "academy:courses.write":
        why = "lang" if body["lang"] not in LANGUAGES else AC.course_problem(body["title"], body["lessons"])
        if why: return 422, AC.SAYS[why]
    if scope == "check:codes.write" and id_ is None and (len(body["sha256"]) != 64 or set(body["sha256"]) - set("0123456789abcdef")): return 422, SEAL_SAYS["sha256"]
    if scope in ("map:places.write", "map:areas.write"):
        was = r(scope.split(":")[1].replace("places.write", "map.places").replace("areas.write", "map.areas"), id_) if id_ else None; f = {**(was["fields"] if was else {}), **{k: v for k, v in body.items() if v is not None}}
        if scope == "map:places.write":
            why = "place" if not MR.place_ok([f["latitude_udeg"], f["longitude_udeg"]]) else "name" if not 0 < len(f["name"].strip()) <= MR.MAP["places"]["name_max"] else "changed" if was and body["version"] != len(was["history"]) else None
        else: why = next(iter(MR.area_problems({**f, "points": [[x["latitude_udeg"], x["longitude_udeg"]] for x in f["points"]]})), None)
        if why: return 422, MAP_SAYS[why]
    return None


CALENDAR = re.compile(r"\ufeff?BEGIN:VCALENDAR\r?\n")
PASS_PRACTICE = "a practice place makes its own passes: send the goods, then one step after another"
SEAL_SAYS = {"sha256": "sha256 is the file's fingerprint: 64 characters, 0 to 9 and a to f"}


# Why a queue gives no ticket, for real and practice alike.
QUEUE_SAYS = {"section": "there is no such section at this place", "section_closed": "this section is closed now", "after_last_ticket_time": "the last ticket of the day was given", "free_limit_reached": "the plan's tickets for today are used up",
              "only_at_the_place": "this place gives tickets only at the door", "one_waiting_ticket_per_phone": "this person waits in this section already", "contact": "a ticket needs an email address or a phone number"}


# What LynkMap says when a place or an area cannot be kept, for real and practice alike.
MAP_SAYS = {"name": "a name has 1 to 80 characters", "points": "an area has 3 to 200 corners and its edge never crosses itself", "price": "a delivery area has a price and its currency, and no other area has one", "plan_areas": "the plan holds no more areas",
            "plan_places": "the plan holds no more places", "place": "a latitude goes to 90 degrees and a longitude to 180, in millionths of a degree", "changed": "it changed since you last read it"}


def kept(scope, body, was=None):
    """What a practice place keeps of a request: a file's mark, size and type, never the file; an own app's record with the fields it had; everything
    else as it was sent."""
    if scope == "ops:records.write" and was: return {"step": body["step"]} if body.get("step") is not None else {"fields": {**was["fields"].get("fields", {}), **body["fields"]}}
    if scope == "storefront:deliveries.write": return {"state": body["to"], **{k: body[k] for k in ("rider", "arrives_at", "reason") if body.get(k) is not None}}      # the buyer's code is never kept
    if scope != "documents:files.write": return body
    raw = base64.b64decode(body["data"]); return {**{k: v for k, v in body.items() if k != "data"}, "type": FL.sniff(raw), "size": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}


def answer(place, scope, r, now):
    """What a request that made or changed something gets back: the record, or the few fields some permissions give instead."""
    want = F["answers"].get(scope)
    if want is None: return shown(place, r, now)
    if scope == "checkout:paylinks.write": x = shown(place, r, now); return {**x, "url": f"https://pay.lynkomni.com/link#practice-{r['id']}"} if len(r["history"]) == 1 else x
    if scope == "projects:projects.write":
        one = len(r["history"]) == 1; return {**shown(place, r, now), "added": None if one else len(re.findall(r"BEGIN:V(?:TODO|EVENT)", r["fields"]["calendar"])), "already": None if one else 0, "unused": None if one else 0}
    if scope == "translation:texts.write": f = r["fields"]; return {"source": f.get("source") or "en", "to": f["to"], "texts": [{"text": f"[{f['to']}] {x}", "translated": True, "why": None} for x in f["texts"]], "characters": sum(map(len, f["texts"]))}
    if scope == "assistant:assist.ask": return {"question": r["fields"]["question"], "parts": [{"part": k, "count": 0, **({"total_minor": 0} if money else {}), "source": src} for k, src, money in ASKED_PARTS[r["fields"]["question"]]], "left_out": [], "label": "from the records"}
    if scope == "assistant:drafts.write": o = shown(place, next(x for x in place["records"] if x["id"] == r["fields"]["invoice"]), r["at"])["owed_minor"]; return {"invoice": r["fields"]["invoice"], "owed_minor": o, "instalments": in_parts(o, r["fields"].get("instalments") or 3), "state": "suggestion"}
    if scope == "stock:reorders.draft": return {"id": r["id"], "state": "draft", "lines": draft_lines({x["fields"]["product"]: x["fields"].get("quantity_thousandths") or 0 for x in place["records"] if x["kind"] == "stock.stock" and x["fields"].get("product")}, r["fields"])}
    if scope == "bookings:bookings.write":
        f, one = r["fields"], len(r["history"]) == 1; v = shown(place, next(x for x in place["records"] if x["id"] == f["service"]), now)
        return {"id": r["id"], "state": f.get("state") or "confirmed", "service": f["service"], "start": f["start"], "total_minor": v["price_minor"], "currency": v["currency"], "until": None, "code": f"PRACTICE-{r['id']}" if one else None, "url": None}
    if scope == "exchange:quotes.write": return {"id": r["id"], **r["fields"], **_price(r["fields"]), "until": r["at"] + EX_ENDS}
    if scope == "exchange:requests.write": return {**shown(place, r, now), "url": f"https://lynkomni.com/exchange#practice-{r['id']}" if len(r["history"]) == 1 else None}
    if scope == "survey:surveys.write": return {"survey": "practice", "code": f"PRACTICE-{r['id']}"}
    if scope == "check:checks.write": f, q = r["fields"], r["fields"].get("question"); return {"id": r["id"], "kind": q or f.get("flow") or "", "result": "waiting", "code": f"PRACTICE-{r['id']}" if q else None, "url": f"https://account.lynkomni.com/checks#practice-{r['id']}", "until": r["at"] + 600 if q else None}
    if scope == "check:helpers.ask": f = r["fields"]; w = f["shown"].removeprefix("practice-"); w = w if f["shown"].startswith("practice-") and w in HELPER_PRACTICE else "unknown"; good = w != "unknown"; return {"result": HELPER_PRACTICE[w], "why": w, "acts_for": "practice.shop" if good else None, "does": [f["act"]] if good else [], "most_minor": f.get("minor") if good else None, "currency": f.get("currency") if good else None, "until": r["at"] + 86400 if good else None}
    if scope in ASKS: return {"id": r["id"], "state": "asked"}
    if scope == "check:codes.write": return {**shown(place, r, now), "code": f"PRACTICE-{r['id']}" if len(r["history"]) == 1 else None}
    if scope == "chat:messages.write":
        mine = [x for x in place["records"] if x["kind"] == "chat.messages" and x["fields"].get("conversation") == r["fields"]["conversation"] and x["fields"].get("kind") != "note"]; return {"id": r["id"], "conversation": r["fields"]["conversation"], "answered": int(bool(mine) and mine[0]["id"] == r["id"]), "hidden": []}
    if scope == "chat:notices.write": f = r["fields"]; return {"id": f["about"], "person": f["person"], "state": "told_before" if any(x["kind"] == "chat.notices" and x["id"] != r["id"] and all(x["fields"][k] == f[k] for k in ("person", "kind", "about")) for x in place["records"]) else "taken"}
    if scope == "rewards:points.write": f = r["fields"]; return {"id": r["id"], "points": _points(place, r, now)["points"], "added": f["total_minor"] // 100 if len(r["history"]) == 1 else -((f.get("returned_minor") or 0) // 100), "voucher": f.get("voucher")}
    have = {**r["fields"], "id": r["id"], "state": "awaiting_approval"}
    if scope == "invoicing:credit_notes.write": have["owed_minor"] = shown(place, next(x for x in place["records"] if x["id"] == r["fields"]["invoice"]), r["at"])["owed_minor"]
    return {k: have[k] for k in want}


def problems():
    out = [f"sample {k}: {w}" for k, x in F["samples"].items() for w in wrong(k.split(" ")[0], x, k.endswith(" change")) or ()] + [f"{k}: no sample" for p, more in (("takes", ""), ("changes", " change")) for k in F[p] if k + more not in F["samples"]] + [f"{k}: no such permission" for part in ("gives", "takes", "changes", "answers") for k in F[part] if not D.known_scope(k)]
    out += [f"{k}: {t} is no type" for part in ("gives", "takes", "changes", "answers", "inside") for k, f in F[part].items() for t in f.values() if t.rstrip("?") not in {**IS, "time": 1}]
    out += [f"{k}: {n} is a word of a kit's language" for part in ("gives", "takes", "changes", "answers", "inside") for k, f in F[part].items() for n in f if n in KIT_WORDS]
    seen = {}
    for k in [x for x in F["takes"]]: seen.setdefault(k.rsplit(".", 1)[0], []).append(k)
    out += [f"{' and '.join(v)} share one address" for v in seen.values() if len(v) > 1]
    return out + [f"{k}: nothing to choose from" for k, v in CHOICES.items() if not v or not any(k.rsplit(" ", 1)[1] in F[p].get(k.rsplit(" ", 1)[0], {}) for p in ("takes", "changes", "inside"))]
