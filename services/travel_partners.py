"""Travel booking partners inside LynkBooking (owner 2026-12-01, master blueprint 64.12, build table 64.12).

Flights, stays, cars, tours and activities, rail and bus, travel eSIMs and travel cover each come from a supplier behind one of the
interfaces below, and every order LynkOmni approves is checked by a fraud partner. Each stays "Coming to your country soon." until
its supplier is signed in that country (providers/registry.v1.json; core.regions.enabled checks it). Partner names live only in the
ledger, never here.

Who takes the traveller's money (owner decision 2026-12-01, option A with B as backup). LynkOmni never holds customer funds:
- A: where the airline, hotel or supplier can take the card, it is the merchant of record and owes every fare refund;
- B: where it cannot, a licensed payment or travel partner holds the money and pays the supplier ("travel_partner_pay");
- otherwise the offer is not sold. LynkOmni's own service fee is charged separately through its licensed payment engine.
Rules every adapter and the booking core keep:
- an order is confirmed only by the supplier's ticket number or booking reference, and a payment counts only when the provider
  confirms it; both are written by the cloud alone, and a repeated answer changes nothing;
- paid but not delivered (the supplier failed, or no ticket inside the ticketing wait) is refund_due, never "confirmed";
- passenger details travel only as vault references the adapter resolves inside the supplier call;
- money is whole minor units of the currency the supplier quotes (taken from the search, never written here); totals include
  every tax and fee from the first price shown; terms (refundable, change fee, bags) come from the supplier's rules.
"""

KINDS = ("flights", "stays", "cars", "activities", "rail", "esim")
SERVICE = {k: f"travel_{k}" for k in KINDS}
ROUTES = ("supplier", "partner")                       # who takes the traveller's money; never LynkOmni
TICKETING_WAIT_S = 1800                                # PLACEHOLDER: the longest wait for a ticket after the payment is confirmed; set per supplier contract
STATES = ("queued", "sent", "accepted", "confirmed", "failed")


def _ref(x):
    return isinstance(x, str) and x.startswith("vault:")


def _whole(x):
    return isinstance(x, int) and not isinstance(x, bool) and x >= 0


def money_route(offer, partner_pay_ready):
    """Who takes this offer's money: the supplier (A), else the licensed partner (B) when it is signed, else nobody (not sold)."""
    if offer.get("supplier_takes_card"):
        return "supplier"
    if partner_pay_ready:
        return "partner"
    return None


def contribution(total_minor, supplier_cost_minor, fees_minor):
    """What LynkOmni keeps from one order, in whole minor units (section 4 of the travel plan); None for anything that is not whole."""
    if not all(_whole(x) for x in (total_minor, supplier_cost_minor, fees_minor)):
        return None
    return total_minor - supplier_cost_minor - fees_minor


def may_confirm(offer, partner_pay_ready, total_minor, supplier_cost_minor, fees_minor, floor_minor, fraud):
    """(True, route) when an order may go to the supplier: a money route exists, its contribution is not below the floor and the
    fraud partner approved it."""
    route = money_route(offer, partner_pay_ready)
    if route is None:
        return False, "no_money_route"
    c = contribution(total_minor, supplier_cost_minor, fees_minor)
    if c is None or not _whole(floor_minor):
        return False, "amounts_must_be_whole"
    if c < floor_minor:
        return False, "below_floor"
    if fraud != "approved":
        return False, "fraud_check"
    return True, route


def order_state(order, now):
    """The order's state from what the providers confirmed (never from what the device or the person said).
    - confirmed: payment confirmed and a ticket number or booking reference from the supplier;
    - refund_due: payment confirmed and the supplier failed, or no ticket inside TICKETING_WAIT_S;
    - accepted: payment confirmed, waiting for the ticket; sent: waiting for the payment; failed: the payment failed."""
    if order.get("payment") == "failed":
        return "failed"
    if order.get("payment") != "confirmed":
        return "sent"
    if order.get("supplier_ref"):
        return "confirmed"
    if order.get("supplier") == "failed" or now - order["paid_at"] > TICKETING_WAIT_S:
        return "refund_due"
    return "accepted"


class TravelSupplier:
    """A supplier of one kind of travel: its offers with full prices and terms, holds, orders, changes and cancelling."""
    kind = None

    def search(self, query):
        raise NotImplementedError

    def hold(self, offer_id):
        raise NotImplementedError

    def order(self, hold_id, route, traveller_refs, payment_ref):
        raise NotImplementedError

    def cancel(self, order_id):
        raise NotImplementedError


class CoverPartner:
    """A licensed insurer's travel cover and refund protection: quote, then cover only on the insurer's confirmation."""
    def quote(self, order_ref, total_minor, currency):
        raise NotImplementedError

    def bind(self, quote_id, traveller_refs):
        raise NotImplementedError

    def claim(self, quote_id, amount_minor):
        """What the business kept after a cancelled booking; the insurer decides and pays the traveller."""
        raise NotImplementedError

    def cancel(self, quote_id):
        raise NotImplementedError


class FraudPartner:
    """Checks an order before payment; its approval carries the partner's chargeback guarantee."""
    def check(self, order_ref, total_minor, currency, traveller_refs):
        raise NotImplementedError


class TravelMoneyPartner:
    """Option B: a licensed payment or travel partner that takes the traveller's money, pays the supplier and LynkOmni's share."""
    def collect(self, order_ref, total_minor, currency, payment_ref):
        raise NotImplementedError

    def refund(self, order_ref, amount_minor):
        raise NotImplementedError


class SandboxTravelSupplier(TravelSupplier):
    """SANDBOX: labelled sample offers in the searched currency; holds and orders wait for the cloud, nothing is ever ticketed here."""
    def __init__(self, kind, supplier_takes_card=True):
        if kind not in KINDS:
            raise ValueError(kind)
        self.kind, self.takes_card, self.holds, self._n = kind, supplier_takes_card, {}, 0

    def search(self, query):
        currency = query.get("currency")
        if not currency:
            return {"ok": False, "reason": "currency_from_the_search"}
        return {"ok": True, "offers": [{"offer_id": f"sample-{self.kind}-{i}", "sample": True, "total_minor": 10000 * i + 2500,
                                        "currency": currency, "supplier_takes_card": self.takes_card,
                                        "terms": {"refundable": i > 1, "change_fee": i < 3, "bags": i > 2}} for i in (1, 2, 3)]}

    def hold(self, offer_id):
        self._n += 1
        hid = f"sample-hold-{self._n}"
        self.holds[hid] = offer_id
        return {"ok": True, "hold_id": hid, "state": "sent", "sample": True}

    def order(self, hold_id, route, traveller_refs, payment_ref):
        if route not in ROUTES:
            return {"ok": False, "reason": "lynkomni_never_takes_the_fare"}
        if hold_id not in self.holds:
            return {"ok": False, "reason": "hold_expired"}
        if not traveller_refs or not all(_ref(r) for r in traveller_refs):
            return {"ok": False, "reason": "travellers_must_be_vault_references"}
        return {"ok": True, "state": "sent", "status": "sandbox", "sample": True}    # the ticket number comes only from the cloud

    def cancel(self, order_id):
        return {"ok": True, "state": "sent", "status": "sandbox"}                 # the refund is the supplier's, confirmed later


class SandboxCoverPartner(CoverPartner):
    """SANDBOX: a labelled sample quote; cover is never bound here."""
    def quote(self, order_ref, total_minor, currency):
        if not _whole(total_minor):
            return {"ok": False, "reason": "amounts_must_be_whole"}
        return {"ok": True, "quote_id": f"sample-cover-{order_ref}", "price_minor": total_minor // 20, "currency": currency, "name": "Sample insurer", "sample": True}

    def bind(self, quote_id, traveller_refs):
        if not all(_ref(r) for r in traveller_refs):
            return {"ok": False, "reason": "travellers_must_be_vault_references"}
        return {"ok": True, "state": "sent", "status": "sandbox"}

    def claim(self, quote_id, amount_minor):
        return {"ok": _whole(amount_minor), "state": "sent", "status": "sandbox"}

    def cancel(self, quote_id):
        return {"ok": True, "state": "sent", "status": "sandbox"}


class SandboxFraudPartner(FraudPartner):
    """SANDBOX: answers "pending"; never approves by itself (the answer is written by the cloud)."""
    def check(self, order_ref, total_minor, currency, traveller_refs):
        if not all(_ref(r) for r in traveller_refs):
            return {"ok": False, "reason": "travellers_must_be_vault_references"}
        return {"ok": True, "decision": "pending", "status": "sandbox"}


class SandboxTravelMoneyPartner(TravelMoneyPartner):
    """SANDBOX: takes no money; a payment and a refund are only "sent" until the partner confirms them."""
    def collect(self, order_ref, total_minor, currency, payment_ref):
        if not _whole(total_minor):
            return {"ok": False, "reason": "amounts_must_be_whole"}
        return {"ok": True, "state": "sent", "status": "sandbox"}

    def refund(self, order_ref, amount_minor):
        if not _whole(amount_minor):
            return {"ok": False, "reason": "amounts_must_be_whole"}
        return {"ok": True, "state": "sent", "status": "sandbox"}
