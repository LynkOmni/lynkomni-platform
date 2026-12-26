"""LynkOmni's own side of LynkRian's server (staff only; catalog/rian-choice.v1.json ceiling and off): the most it may cost in a month, which only the
owner sets, and the safety switches of the quality desk turned into what core/rian_choice.py reads. Whole cents."""
from core.rian_choice import CHOICE

SWITCHED = ("flex", "volt", "crux")                                           # Zap is never off


class Ceiling:
    def __init__(self):
        self.limit, self.spent, self.log = None, {}, []

    def set(self, who, role, cents, at):
        """"" when done, otherwise "role" or "amount". 0 is a limit too: nothing for free chats."""
        if role != "owner":
            return "role"
        if type(cents) is not int or not 0 <= cents <= 10 ** 11:
            return "amount"
        self.log.append({"who": who, "at": at, "from": self.limit, "to": cents})
        self.limit = cents
        return ""

    def spend(self, month, cents):
        """What the server cost, as its own meter tells it."""
        if type(cents) is not int or cents < 0:
            raise ValueError("not whole cents")
        self.spent[month] = self.spent.get(month, 0) + cents

    def now(self, month):
        """For core/rian_choice.py choose()."""
        return {"limit": self.limit, "used": self.spent.get(month, 0)}

    def state(self, month):
        used = self.spent.get(month, 0)
        if self.limit is None:
            return "none"
        return "reached" if used >= self.limit else "near" if used * 10_000 >= self.limit * CHOICE["meter"]["notice_bp"] else "fine"


def off(targets):
    """The desk's switches ("all", "model:volt", "language:sw", "country:RW") as core/rian_choice.py reads them. A LynkOmni service's own switch does not
    touch open chat."""
    out = []
    for t in targets:
        kind, _, which = t.partition(":")
        if t == "all" or kind == "country" or kind == "model" and which in SWITCHED:
            out.append(t)
        elif kind == "language":
            out.append("lang:" + which)
    return sorted(out)
