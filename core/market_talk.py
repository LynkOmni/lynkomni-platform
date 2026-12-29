"""Reading reviews and public questions on an item of LynkMarket (catalog/market.v1.json talk). The same rules as ts/src/markettalk.ts;
contract/vectors/market.v1.json (talk) proves both agree."""
from core import market as M

T = M.MARKET["talk"]


def spread(reviews):
    """How many reviews gave each number of stars, the most stars first: [[5, n], ...]. Every review counts alike."""
    return [[n, sum(r["stars"] == n for r in reviews)] for n in range(M.REVIEWS["stars"], 0, -1)]


def pick(reviews, sort="newest", stars=0, pictures=False):
    """The reviews a reader asked for: ids in order. stars 0: all of them. Same stars: the newest first."""
    if sort not in T["sorts"]: sort = "newest"
    rows = [r for r in reviews if (not stars or r["stars"] == stars) and (not pictures or r["pictures"])]
    turn = {"newest": 0, "highest": -1, "lowest": 1}[sort]
    return [r["id"] for r in sorted(rows, key=lambda r: (turn * r["stars"], -r["at"], r["id"]))]


def words_problem(text, kind):
    """Why a question or an answer cannot be public, or None: short, long, contact_details."""
    text = str(text).strip(); n = len(text)
    if n < (T["question"]["shortest"] if kind == "question" else 1): return "short"
    if n > T[kind]["longest"]: return "long"
    return "contact_details" if M._CONTACT.search(text) else None


def order(questions):
    """The answered ones first, then the rest; the newest first in each part."""
    return [q["id"] for q in sorted(questions, key=lambda q: (not q["answers"], -q["at"], q["id"]))]
