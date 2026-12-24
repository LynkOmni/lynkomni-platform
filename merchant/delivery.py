"""N8 Delivery and pickup (blueprint 44 I). From any order the merchant taps Deliver and picks a delivery partner's price and
time, or their own staff rider. Proof of delivery is a code or a photo of the parcel, never of a person. LynkOmni never employs
riders. The partner's price is shown before booking and paid to the partner through the licensed provider; the partner pays
LynkOmni 10% of the delivery fee on deliveries it matched (billing SERVICE_FEES delivery_share_bps; blueprint 104.7). Partners are SANDBOX adapters behind
DeliveryPartner (provider ledger: delivery_partners), and only a company or rider checked in full gets an order (services/deliverers.py,
blueprint 104.8); a partner's delivery is Delivered only on the customer's own hand-over code, with five tries. Pickup uses the same codes as the LynkPOS collection point."""
import hashlib, secrets, time

from core.secrethash import code_hash, code_matches
from contract.tools.validate_contract import uuid7
from services import billing

STATES = ("sent", "accepted", "picked_up", "delivered", "failed")
def _now(n): return time.time() if n is None else n


class DeliveryPartner:
    def quote(self, order): raise NotImplementedError      # {"price": minor, "eta_s": seconds}
    def book(self, delivery): raise NotImplementedError     # {"ok": True, "reference": str, "eta": "…Z"} or {"ok": False, "reason": code}


class SandboxDeliveryPartner(DeliveryPartner):
    """SANDBOX: a flat price and a fixed time; `fail_next` makes the next booking fail."""
    def __init__(self, partner_id, price=1500, eta_s=2700):
        self.id, self.price, self.eta_s, self.fail_next = partner_id, price, eta_s, None
    def quote(self, order): return {"price": self.price, "eta_s": self.eta_s}
    def book(self, delivery):
        if self.fail_next: r, self.fail_next = self.fail_next, None; return {"ok": False, "reason": r}
        return {"ok": True, "reference": "SBXD-" + hashlib.sha256(delivery["delivery_id"].encode()).hexdigest()[:10].upper(), "eta_s": self.eta_s}


class Deliveries:
    """N8 deliveries. Every step is also followed by the shared tracking engine (catalog/tracking.v1.json kind "delivery")."""
    def __init__(s, cloud, platform):
        s.cloud, s.p, s.db, s.partners = cloud, platform, platform.c.store.db, {}
        s.db.executescript("""
        create table if not exists dl(delivery_id text primary key, merchant text, order_id text, partner text, own_rider int, price int, currency text, state text, reference text, code_hash text, month text, created real);
        create table if not exists dl_riders(merchant text, rider text, primary key(merchant, rider));
        create table if not exists dl_ride(delivery_id text primary key, rider text, wrong int not null default 0);""")
    def add_partner(s, partner_id, gateway): s.partners[partner_id] = gateway
    def _ent(s, merchant):
        b = billing.Billing(s.p.c)
        pos, co = b.entitlement(merchant, "lynkpos"), b.entitlement(merchant, "lynkcheckout")
        def higher(k):   # the higher of LynkPOS or LynkCart (None = unlimited)
            a, c = pos.get(k), co.get(k)
            return None if a is None or c is None else max(a, c)
        return {"partner_deliveries_per_month": higher("partner_deliveries_per_month"), "own_riders": higher("own_riders"), "delivery_routing": bool(pos.get("delivery_routing") or co.get("delivery_routing"))}
    # ---- own riders (per tier)
    def add_rider(s, merchant, rider):
        limit = s._ent(merchant)["own_riders"]
        have = s.db.execute("select count(*) from dl_riders where merchant=?", (merchant,)).fetchone()[0]
        if limit is not None and have >= limit: raise PermissionError("rider_limit_for_tier")
        s.db.execute("insert or ignore into dl_riders(merchant, rider) values(?,?)", (merchant, rider))
    def riders(s, merchant): return [r[0] for r in s.db.execute("select rider from dl_riders where merchant=?", (merchant,))]
    # ---- quotes: several partners, cheapest or fastest, on Pro and Max (per outlet on Max)
    def quotes(s, merchant, order, prefer="cheapest", now=None):
        qs = [{"partner_id": pid, **gw.quote(order)} for pid, gw in s.partners.items() if s.p.deliverers.may_deliver(pid, now)]
        if not s._ent(merchant)["delivery_routing"]: return qs[:1]
        return sorted(qs, key=lambda q: q["price"] if prefer == "cheapest" else q["eta_s"])
    # ---- the request (the device's DeliveryRequested, online only) and the partner's answer
    def handle_request(s, merchant, evt, now=None):
        p, now = evt["payload"], _now(now); did = p["delivery_id"]; month = time.strftime("%Y-%m", time.gmtime(now))
        s.cloud.device_event(merchant, evt, now=now)          # the device's request joins the log (idempotent), so tracking starts at "requested"
        code = f"{secrets.randbelow(10**6):06d}"            # the customer's pickup or delivery code; only its hash is kept
        s.db.execute("insert or ignore into dl(delivery_id, merchant, order_id, partner, own_rider, price, currency, state, code_hash, month, created) values(?,?,?,?,?,?,?,'sent',?,?,?)",
                     (did, merchant, p["order_id"], p.get("partner_id"), int(p["own_rider"]), p["price"], p["currency"], code_hash(code), month, now))
        def fail(reason):
            s.db.execute("update dl set state='failed' where delivery_id=?", (did,))
            s.cloud.event(merchant, "DeliveryFailed", {"delivery_id": did, "reason_code": reason}, now=now, causes=[evt["event_id"]])
            return {"state": "failed", "reason": reason}
        if p["own_rider"]:
            if not s.riders(merchant): return fail("other")
            s.db.execute("update dl set state='accepted', reference='own-rider' where delivery_id=?", (did,))
            s.cloud.event(merchant, "DeliveryAccepted", {"delivery_id": did, "partner_reference": "own-rider"}, now=now, causes=[evt["event_id"]])
            return {"state": "accepted", "code": code}
        used = s.db.execute("select count(*) from dl where merchant=? and own_rider=0 and month=? and state!='failed' and delivery_id!=?", (merchant, month, did)).fetchone()[0]
        limit = s._ent(merchant)["partner_deliveries_per_month"]
        if limit is not None and used >= limit: return fail("limit_exceeded")
        gw = s.partners.get(p.get("partner_id"))
        if gw is None or not s.p.deliverers.may_deliver(p["partner_id"], now): return fail("partner_declined")
        ans = gw.book({"delivery_id": did, "order_id": p["order_id"], "price": p["price"]})
        if not ans.get("ok"): return fail(ans.get("reason", "provider_error"))
        eta = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now + ans.get("eta_s", 0)))
        s.db.execute("update dl set state='accepted', reference=? where delivery_id=?", (ans["reference"], did))
        s.cloud.event(merchant, "DeliveryAccepted", {"delivery_id": did, "partner_reference": ans["reference"], "eta": eta}, now=now, causes=[evt["event_id"]])
        return {"state": "accepted", "code": code, "eta": eta}
    # ---- steps: a partner reports them; own riders record them on the staff device (DeliveryPickedUp / DeliveryDelivered from the device)
    CODE_TRIES = 5
    def assign_rider(s, delivery_id, rider, now=None):
        """The company names the rider who carries this parcel: only one of its own who is checked in full."""
        r = s.db.execute("select partner, state from dl where delivery_id=? and own_rider=0", (delivery_id,)).fetchone()
        if not r or r[1] != "accepted": raise ValueError("no delivery waits for a rider")
        if not s.p.deliverers.may_ride(r[0], rider, now): raise PermissionError("this rider is not checked")
        s.db.execute("insert into dl_ride(delivery_id, rider) values(?,?) on conflict(delivery_id) do update set rider=excluded.rider", (delivery_id, rider))
    def _rider(s, delivery_id, now):
        """Who carries it: the rider the company named, or a rider who signed up alone. None when nobody checked does."""
        r = s.db.execute("select d.partner, x.rider from dl d left join dl_ride x on x.delivery_id=d.delivery_id where d.delivery_id=?", (delivery_id,)).fetchone()
        return next((x for x in (r[1], r[0]) if x and s.p.deliverers.may_ride(r[0], x, now)), None) if r else None
    def _their_code(s, delivery_id, code):
        """The customer's own code, five tries; then a person at the shop gives a new one (new_code)."""
        s.db.execute("insert or ignore into dl_ride(delivery_id) values(?)", (delivery_id,))
        if s.db.execute("select wrong from dl_ride where delivery_id=?", (delivery_id,)).fetchone()[0] >= s.CODE_TRIES: raise PermissionError("code_locked")
        if s.code_matches(delivery_id, code): return
        s.db.execute("update dl_ride set wrong=wrong+1 where delivery_id=?", (delivery_id,)); raise PermissionError("code_wrong")
    def new_code(s, merchant, delivery_id):
        r = s.db.execute("select merchant, state from dl where delivery_id=?", (delivery_id,)).fetchone()
        if not r or r[0] != merchant or r[1] in ("delivered", "failed"): raise ValueError("no such delivery")
        code = f"{secrets.randbelow(10**6):06d}"
        s.db.execute("update dl set code_hash=? where delivery_id=?", (code_hash(code), delivery_id)); s.db.execute("update dl_ride set wrong=0 where delivery_id=?", (delivery_id,))
        return code
    def partner_step(s, merchant, delivery_id, step, now=None, code=None):
        if step == "picked_up":
            if not s._rider(delivery_id, now): raise PermissionError("name a checked rider first")
            s.db.execute("update dl set state='picked_up' where delivery_id=?", (delivery_id,))
            s.cloud.event(merchant, "DeliveryPickedUp", {"delivery_id": delivery_id}, now=now)
        elif step == "delivered":
            s._their_code(delivery_id, code)
            s.db.execute("update dl set state='delivered' where delivery_id=?", (delivery_id,))
            s.cloud.event(merchant, "DeliveryDelivered", {"delivery_id": delivery_id, "proof": "code"}, now=now)
        else: raise ValueError("unknown step")
    def note_device_step(s, merchant, evt, now=None):
        st = {"DeliveryPickedUp": "picked_up", "DeliveryDelivered": "delivered"}[evt["type"]]
        s.cloud.device_event(merchant, evt, now=now)          # the rider's step joins the log (idempotent): tracking and customer messages follow
        s.db.execute("update dl set state=? where delivery_id=?", (st, evt["payload"]["delivery_id"]))
    def code_matches(s, delivery_id, code):
        r = s.db.execute("select code_hash from dl where delivery_id=?", (delivery_id,)).fetchone()
        return bool(r) and code_matches(code, r[0])
    # ---- what the customer sees (shop.lynkomni.com/track/(LODLV-), no account needed): the shared tracking engine
    def track(s, delivery_id, audience="customer", now=None):
        """The delivery's tracker from services/tracking.py: steps, the state chip, the promised time, lateness and live progress.
        The customer's view never holds an address, a phone number, the rider's identity or a position."""
        return s.p.tracking.view("delivery", delivery_id, audience, now)
    def share_progress(s, merchant, delivery_id, share, eta=None, rider_consent=False):
        """Live progress while the parcel is on its way: a partner reports it, or the shop's own rider shares it with consent for
        this trip only. Positions themselves never reach the log or the customer; progress ends with the trip."""
        r = s.db.execute("select own_rider, merchant from dl where delivery_id=?", (delivery_id,)).fetchone()
        if not r or r[1] != merchant: raise PermissionError("not this shop's delivery")
        if r[0] and not rider_consent: raise PermissionError("rider_consent_required")
        return s.p.tracking.t.set_progress("delivery", delivery_id, share, eta)
    @staticmethod
    def lynkomni_share_cents(fee_cents, matched=True):
        """LynkOmni's share of one delivery fee (whole cents, rounded down): only on a delivery by a company or rider signed up on
        LynkOmni; 0 on the seller's own riders or its outside company. Taken by the payment partner; an assumption until contracts."""
        if not isinstance(fee_cents, int) or fee_cents < 0: raise ValueError("fee_cents must be a whole number of minor units")
        return fee_cents * billing.SERVICE_FEES["delivery_share_bps"] // 10_000 if matched else 0
