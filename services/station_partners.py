"""Partners of LynkStation (STATION UPDATE, blueprint 88; section 9). A station needs none of them: it sells for cash, on its customers'
accounts and with its own fleet cards everywhere. These parts need a partner per country, each behind its interface with a working sandbox,
and each stays "Coming to your country soon." until its partner is signed (providers/registry.v1.json):

- pay_at_pump: a card at the pump or a wash that has its own reader: an amount is held, and only what was filled is taken;
- charge_roaming: drivers of other charging networks, through a roaming hub, in the open standard OCPI (core/ocpi.py);
- plug_and_charge: a car that says by itself whose contract pays, in the open standard ISO 15118;
- fleet_cards: fuel cards that another company gives out;
- fuel_suppliers: orders for fuel, and the delivery note before the tanker comes.

Rules every adapter keeps: our own request number goes with every request, so nothing is held, charged or ordered twice; an answer that
is not clear is "unknown", never a yes; money is whole minor units and never passes through LynkOmni; a card, a contract or a driver is
only ever the partner's own reference, never a number or a name."""
from core.station import whole

ANSWERS = ("yes", "no", "unknown")


def _said(plan, asked, key, body, make):
    """One request number, one answer: the same request again gives it again, a changed one is refused. An unclear one stays open."""
    had = asked.get(key)
    if had and had[0] != body: return {"state": "no", "why": "asked_differently"}
    if had and had[1]["state"] != "unknown": return dict(had[1])
    state = plan.pop(0) if plan else "yes"
    asked[key] = (body, {"state": state, "status": "sandbox", **(make() if state == "yes" else {})}); return dict(asked[key][1])


class PumpPayment:
    def hold(self, request_id, amount, currency, place):
        """Hold an amount on the card at this place: {"state": yes, no or unknown}."""
        raise NotImplementedError
    def take(self, request_id, amount):
        """Take what was filled, never more than was held; the rest of the hold ends. 0 lets all of it go."""
        raise NotImplementedError


class SandboxPumpPayment(PumpPayment):
    """SANDBOX: `plan` says what the next holds answer (yes by default). No card is ever read."""
    def __init__(self, plan=()): self.plan, self.asked, self.taken = list(plan), {}, {}
    def hold(self, request_id, amount, currency, place):
        if not whole(amount) or not amount: return {"state": "no", "why": "not_whole"}
        return _said(self.plan, self.asked, request_id, (amount, currency, place), dict)
    def take(self, request_id, amount):
        had = self.asked.get(request_id)
        if not had or had[1]["state"] != "yes" or not whole(amount) or amount > had[0][0]: return {"state": "no", "why": "nothing_held"}
        if self.taken.setdefault(request_id, amount) != amount: return {"state": "no", "why": "asked_differently"}
        return {"state": "yes", "status": "sandbox"}


class ChargeRoaming:
    def may_charge(self, request_id, token, place):
        """Whether the driver's own network says yes, for this charge point."""
        raise NotImplementedError
    def finished(self, request_id, record):
        """The finished charge, once, to the network that pays it (core/ocpi.py record)."""
        raise NotImplementedError


class SandboxChargeRoaming(ChargeRoaming):
    """SANDBOX: knows only tokens that start with SAMPLE."""
    def __init__(self, plan=()): self.plan, self.asked, self.records = list(plan), {}, {}
    def may_charge(self, request_id, token, place):
        if not str(token).startswith("SAMPLE"): return {"state": "no", "why": "not_known"}
        return _said(self.plan, self.asked, request_id, (token, place), lambda: {"ref": f"SAMPLE-{request_id}"})
    def finished(self, request_id, record):
        had = self.records.setdefault(request_id, record); return {"state": "yes", "status": "sandbox"} if had == record else {"state": "no", "why": "asked_differently"}


class PlugAndCharge:
    def contract(self, request_id, contract, place):
        """Whether the contract a car showed is good now. The charger itself checks the car's certificates."""
        raise NotImplementedError


class SandboxPlugAndCharge(PlugAndCharge):
    """SANDBOX: a labelled answer for contracts that start with SAMPLE."""
    def __init__(self, plan=()): self.plan, self.asked = list(plan), {}
    def contract(self, request_id, contract, place):
        if not str(contract).startswith("SAMPLE"): return {"state": "no", "why": "not_known"}
        return _said(self.plan, self.asked, request_id, (contract, place), dict)


class FleetCards:
    def may_fill(self, request_id, card, ask):
        """ask: {"grade", "place", "odometer"}. A yes may name the most this fill may take, in thousandths of the unit."""
        raise NotImplementedError
    def filled(self, request_id, grade, qty, amount, currency):
        """What was filled, once; the card's company pays the station."""
        raise NotImplementedError


class SandboxFleetCards(FleetCards):
    """SANDBOX: cards that start with SAMPLE, at most 100 units a fill."""
    MOST = 100_000
    def __init__(self, plan=()): self.plan, self.asked, self.sales = list(plan), {}, {}
    def may_fill(self, request_id, card, ask):
        if not str(card).startswith("SAMPLE"): return {"state": "no", "why": "not_known"}
        return _said(self.plan, self.asked, request_id, (card, ask["grade"], ask["place"]), lambda: {"most": self.MOST})
    def filled(self, request_id, grade, qty, amount, currency):
        had = self.asked.get(request_id)
        if not had or had[1]["state"] != "yes" or not whole(qty, amount) or qty > self.MOST or grade != had[0][1]: return {"state": "no", "why": "not_allowed"}
        return {"state": "yes", "status": "sandbox"} if self.sales.setdefault(request_id, (qty, amount, currency)) == (qty, amount, currency) else {"state": "no", "why": "asked_differently"}


class FuelSuppliers:
    def order(self, request_id, supplier, lines, day):
        """lines: [{"grade", "qty"}]. The supplier's own yes or no; unknown until it says."""
        raise NotImplementedError
    def note(self, request_id):
        """The delivery note by compartment, [{"id", "grade", "qty", "tenths"}], or None while there is none."""
        raise NotImplementedError


class SandboxFuelSuppliers(FuelSuppliers):
    """SANDBOX: accepts an order, and `send` writes a labelled sample note."""
    def __init__(self, plan=()): self.plan, self.asked, self.notes = list(plan), {}, {}
    def order(self, request_id, supplier, lines, day):
        if not lines or not all(whole(x["qty"]) and x["qty"] for x in lines): return {"state": "no", "why": "not_whole"}
        return _said(self.plan, self.asked, request_id, (supplier, tuple((x["grade"], x["qty"]) for x in lines), day), lambda: {"ref": f"SAMPLE-{request_id}"})
    def send(self, request_id, comps): self.notes[request_id] = comps
    def note(self, request_id): return self.notes.get(request_id)
