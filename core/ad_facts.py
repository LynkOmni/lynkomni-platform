"""What an ad that answers people may say (LynkAds, ADS piece 10; improvement 200): only the facts the business wrote and a person looked at. A price is never typed; it
stands as {price:product} and is read from the shop at that moment. No fact fits: it says that it does not know, and nothing is made up.
The page's twin is ts/src/adfacts.ts (contract/vectors/ad-facts.v1.json)."""
import re, unicodedata

PRICE = re.compile(r"\{price:([^{}\s]{1,80})\}")
MONEY = re.compile(r"(?:[$€£¥₦₹₵₱₩₫฿]|\b(?:usd|eur|gbp|xaf|xof|rwf|kes|ugx|tzs|ngn|ghs|zar|inr|cfa|fcfa|frw|ksh|ush|tsh)\b)\s*\d|\d\s*(?:[$€£¥₦₹₵₱₩₫฿%]|\b(?:usd|eur|gbp|xaf|xof|rwf|kes|ugx|tzs|ngn|ghs|zar|inr|cfa|fcfa|frw|ksh|ush|tsh)\b)", re.I)


def priced(fact): return PRICE.findall(fact)


def loose_price(fact):
    """An amount of money or a per cent typed by hand: it could be wrong tomorrow, so it is not taken."""
    return bool(MONEY.search(PRICE.sub(" ", fact)))


def words(text):
    """The words of a text, without marks; writing without spaces is taken two signs at a time."""
    out, run = set(), ""
    for ch in unicodedata.normalize("NFC", text).casefold() + " ":
        if unicodedata.category(ch)[0] in "LNM": run += ch; continue
        if run and any(ord(c) > 0x2E7F or 0xE00 <= ord(c) < 0xE80 for c in run): out |= {run[n:n + 2] for n in range(max(1, len(run) - 1))}
        elif len(run) > 2: out.add(run)
        run = ""
    return out


def answer(facts, question, price):
    """The fact that shares the most words with the question, with its prices read now, or None: then the ad says that it does not know. A word that most facts
    share decides nothing. price: a function of the product's id giving the shop's own price as text, or None when it is sold out or gone."""
    q, own = words(question), [words(PRICE.sub(" ", f)) for f in facts]; best, most = None, 0
    for f, w in zip(facts, own):
        n = sum(2 if sum(x in o for o in own) * 2 <= len(own) else 1 for x in q & w); telling = any(sum(x in o for o in own) * 2 <= len(own) for x in q & w)
        if telling and n > most and all(price(p) for p in priced(f)): best, most = f, n
    return PRICE.sub(lambda m: price(m[1]), best) if best else None
