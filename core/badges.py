"""Is this agent real? (CHECK UPDATE, blueprint 117.18 rows 81 and 83; section 9; catalog/checks.v1.json badges): the rules alone.

A badge has a number that stays, printed on it, and 6 numbers on the person's phone that change. Anyone can copy the first, so it alone is
never a yes. Whoever asks learns the business and the kind of work, never a name and never why not."""
from core import checks as CK
from core.ids import luhn_digit, luhn_ok

R = CK.REGISTER["badges"]
KIND = "person.works_here"


def tidy(text):
    """The digits of what a person typed, or None. Spaces and hyphens are fine; int() reads digits in any script."""
    t = "".join(c for c in str(text or "") if not c.isspace() and c != "-")
    return "".join(str(int(c)) for c in t) if t and all(c.isdecimal() for c in t) else None


def number(n):
    """A badge's number from any whole number: its digits and one that catches a wrong key."""
    d = R["number_digits"] - 1; p = f"{10 ** (d - 1) + n % (9 * 10 ** (d - 1)):0{d}d}"; return p + luhn_digit(p)


def written_right(num):
    return num is not None and len(num) == R["number_digits"] and luhn_ok(num)


def answer(works, proof):
    """works: does this number belong to someone who works there today? proof: None nothing typed, else whether the changing numbers were right."""
    if not works: return "not_here"
    return "number_only" if proof is None else "here" if proof else "wrong_proof"


def copied(wrong_askers):
    """Several different people were shown wrong changing numbers for one badge on one day: someone may be using a copy of it."""
    return wrong_askers >= R["copied_after"]
