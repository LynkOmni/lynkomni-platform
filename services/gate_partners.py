"""Partners of LynkGate (GATE UPDATE, blueprint 90; section 9). Private gates and car parks need none: the gate works everywhere on its
own site's rules. Only these parts need a partner per country, each behind its interface with a working sandbox, and each stays
"Coming to your country soon." until its partner is signed (providers/registry.v1.json):

- toll_network: one tag or account on another operator's roads, through the toll network both belong to;
- emission_register: a vehicle's official emission class, for zones that charge or allow by it.

Rules every adapter keeps: a trip is sent once, whatever is repeated; only the network's own answer pays it; a tag goes only to the
network that issued it; a plate asked about is never kept or logged; an answer nobody can give is "unknown", which is never a reason to
charge more by itself; and LynkOmni never holds the money."""
from core.gate import REG


class TollNetwork:
    """A network of toll operators: whose customer a tag is, and what its home operator says about each trip."""
    def home(self, tag):
        """The operator the tag belongs to, or known False."""
        raise NotImplementedError

    def trip(self, home, trip_id, amount, currency, t):
        """One trip of another operator's customer, in whole minor units. The same trip_id again gives the same answer."""
        raise NotImplementedError

    def answers(self, since_t):
        """What the home operators answered: each trip paid or refused, with the reason."""
        raise NotImplementedError


class SandboxTollNetwork(TollNetwork):
    """SANDBOX: knows the tags that start with SAMPLE, and pays nothing: a real answer comes only from the network."""
    def __init__(self):
        self.sent = {}

    def home(self, tag):
        return {"known": True, "home": "Sample toll road", "status": "sandbox"} if isinstance(tag, str) and tag.startswith("SAMPLE") else {"known": False}

    def trip(self, home, trip_id, amount, currency, t):
        if not (home and trip_id) or type(amount) is not int or amount <= 0:
            return {"state": "failed", "reason": "not_whole"}
        had = self.sent.get(trip_id)
        if had and had != (home, amount, currency):
            return {"state": "failed", "reason": "already_sent_differently"}
        self.sent[trip_id] = (home, amount, currency)
        return {"state": "sent", "trip": trip_id, "status": "sandbox"}

    def answers(self, since_t):
        return []


class EmissionRegister:
    """An official vehicle register, or its licensed partner: only the emission class of one vehicle, never whose it is."""
    def ask(self, country, plate):
        raise NotImplementedError


class SandboxEmissionRegister(EmissionRegister):
    """SANDBOX: a labelled sample class for plates that start with SAMPLE, and unknown for every other one."""
    def ask(self, country, plate):
        if not (isinstance(country, str) and len(country) == 2 and isinstance(plate, str) and plate.strip()):
            return {"ok": False, "reason": "nothing_asked"}
        p = plate.replace(" ", "").upper()
        cls = "low" if p.startswith("SAMPLE") else "unknown"
        assert cls in REG["emissions"]
        return {"ok": True, "emission": cls, "source": "Sample", "status": "sandbox"}


def euro_class(euro, fuel):
    """LynkGate's own word for what a register writes ("EURO 6", "6", "Euro VI d", "Z"): zero, low, standard, high or unknown.
    Electric and hydrogen are zero; Euro 6 is low, 4 and 5 are standard, 0 to 3 are high; anything else is unknown, never guessed."""
    f = (fuel or "").strip().lower()
    if f in ("electric", "electricity", "elektriciteit", "hydrogen", "waterstof"):
        return "zero"
    w = (euro or "").upper().replace("EURO", "").replace("-", " ").split()
    n = {"VI": 6, "V": 5, "IV": 4, "III": 3, "II": 2, "I": 1}.get(w[0]) if w else None
    if n is None and w and w[0][0].isdigit() and (len(w[0]) == 1 or w[0][1:].isalpha()):
        n = int(w[0][0])
    return "unknown" if n is None or n > 6 else "low" if n == 6 else "standard" if n >= 4 else "high"
