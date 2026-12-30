"""Running many adverts (LynkAds; build section 12): the one true reason why a campaign shows or does not, what a result may cost, and rows
pasted from a spreadsheet, each checked before anything joins. Python reference; ts/src/admanage.ts must agree on
contract/vectors/ad-manage.v1.json. Whole US cents."""
import datetime, re

from core.ad_campaign import C, on_now
from core.enterprise import parse_amount, parse_date

ROWS = 200


def state(c, today, minute):
    """c: {start, end, total, spent, out (the money let go so far, when its days or a ceiling hold the rest), stopping, why: [reasons to rest], rows: [{state, hours}]}; minute of the week. The first true reason:
    stopped, ended, later, used, rests, refused, now (the money for now is used), waits, hours, shows."""
    live = [r for r in c["rows"] if r["state"] == "confirmed"]
    if c["stopping"]: return "stopped"
    if today > c["end"]: return "ended"
    if today < c["start"]: return "later"
    if c["spent"] >= c["total"]: return "used"
    if c["why"]: return "rests"
    if all(r["state"] in ("failed", "stopped") for r in c["rows"]): return "refused"
    if live and c["spent"] >= c.get("out", c["total"]): return "now"
    if not live: return "waits"
    return "shows" if any(on_now(r["hours"], minute) for r in live) else "hours"


def too_dear(spent, results, most):
    """Is one result dearer than the business wants? Silent until at least the price of one is spent."""
    return most is not None and spent > most * max(1, results)


def cells(line):
    """One line as cells: by tabs when a spreadsheet was copied, else by semicolons or commas, where "..." keeps them together."""
    if "\t" in line: return [x.strip() for x in line.split("\t")]
    sep, out, cur, inside, k = ";" if ";" in re.sub(r'"[^"]*"', "", line) else ",", [], "", False, 0
    while k < len(line):
        ch = line[k]
        if ch == '"':
            if inside and line[k + 1:k + 2] == '"': cur += '"'; k += 1
            else: inside = not inside
        elif ch == sep and not inside: out.append(cur.strip()); cur = ""
        else: cur += ch
        k += 1
    return [*out, cur.strip()]


def rows(text, known, today):
    """Pasted rows: name, words, platforms, budget, first day, last day. known: {name in small letters: platform}. Returns [{row, name, words,
    places, total, first, last, wrong}]; a first line of titles is passed over, and nothing is guessed."""
    out = []
    for n, line in enumerate(text.replace("\r", "").split("\n"), 1):
        if not line.strip(): continue
        x = (cells(line) + [""] * 6)[:6]; total, first, last = parse_amount(x[3], 2), parse_date(x[4]), parse_date(x[5])
        if not out and total is None and first is None and last is None and x[3] and x[4]: continue
        names = [p.strip().lower() for p in re.split(r"[,;/+&|]", x[2]) if p.strip()]; places, wrong = [], []
        for p in names:
            if p in known: places += [known[p]] if known[p] not in places else []
            elif "known" not in wrong: wrong.append("known")
        if not x[0]: wrong.append("name")
        if not x[1]: wrong.append("words")
        if not names: wrong.append("platform")
        if total is None or total < C["least"] * max(1, len(places)): wrong.append("least")
        a, b = ((datetime.date.fromisoformat(d) - datetime.date(1970, 1, 1)).days if d else None for d in (first, last))
        if a is None or b is None: wrong.append("date")
        elif a < today: wrong.append("past")
        elif b < a: wrong.append("order")
        elif b - a >= C["longest"]: wrong.append("longest")
        out.append({"row": n, "name": x[0], "words": x[1], "places": places, "total": total or 0, "first": first or "", "last": last or "", "wrong": wrong})
        if len(out) >= ROWS: break
    return out
