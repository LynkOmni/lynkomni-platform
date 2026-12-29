"""Lines between the buyer and whoever brings the order of LynkMarket (catalog/market.v1.json carry). The same rules as
ts/src/marketcarry.ts; contract/vectors/market.v1.json (carry) proves both agree."""
from core import market as M

C = M.MARKET["carry"]
SIDES = ("buyer", "carrier")


def line_problem(by, line, step, said):
    """Why this line cannot be said now, or None: unknown, not_now, full, twice. said: [{by, line}] in order."""
    if by not in SIDES or line not in C[by]: return "unknown"
    if step != C["at"]: return "not_now"
    mine = [x for x in said if x["by"] == by]
    if len(mine) >= C["most_each"]: return "full"
    return "twice" if said and said[-1]["by"] == by and said[-1]["line"] == line else None
