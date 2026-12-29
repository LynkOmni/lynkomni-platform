"""The LynkRewards stand on a counter (emulator rewards.stand; catalog/rewards.v1.json stand): a member sees their points and takes a reward
without asking anybody. ts/src/rewardstand.ts is the port; contract/vectors/rewards.v1.json proves both agree.

The stand shows a code; the member's own phone reads it and says yes there. Nothing is typed on the stand, and it never shows a name. A person
with no phone takes a paper card: a secret code of its own, kept only as a digest, and worth what is on it, like cash."""
import copy

from core import rewards as W

S = W.R["stand"]
ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789"


def clean(text):
    """A card's code as typed or read: capitals, no spaces or dashes; None when it cannot be one."""
    x = "".join(c for c in str(text or "").upper() if c not in " -")
    return x if len(x) == S["card_letters"] and all(c in ALPHABET for c in x) else None


def shown(code):
    """A card's code as it is printed: in groups of four."""
    return "-".join(code[i:i + 4] for i in range(0, len(code), 4))


def code_open(made, used, now):
    """Is the code on the stand still good? It opens one visit and lives for a short time."""
    return not used and made <= now < made + S["code_seconds"]


def visit_over(last, now):
    return now >= last + S["idle_seconds"]


def locked(wrong, now):
    """Too many cards that do not exist: the stand reads no card for a while. `wrong`: when each was tried."""
    new = [t for t in wrong if t > now - S["wrong_minutes"] * 60]
    return len(new) >= S["wrong_most"]


def join_card(to, card, programme, day):
    """What a member has after a paper card is put into their own account: every lot as it was, stamps added, a full card gives its reward.
    Returns (lots, stamps, debt, rewards)."""
    lots, stamps, full = copy.deepcopy(to["lots"]) + copy.deepcopy(card["lots"]), dict(to["stamps"]), []
    for c in programme.get("stamps") or []:
        n = to["stamps"].get(c["id"], 0) + card["stamps"].get(c["id"], 0)
        full += [c["reward"]] * (n // c["need"]); stamps[c["id"]] = n % c["need"]
    debt = to["debt"] + card["debt"]
    pay = min(debt, W.balance(lots, day))
    if pay: W.take(lots, pay, day)
    return lots, stamps, debt - pay, full
