"""Many countries by wave, and what the head office locks (LynkAds; build section 12), on the world block of catalog/ad-formats.v1.json: the next
countries start on their day only when the ones before went well, and every advert keeps the brand's words, websites and limits by country.
Python reference; ts/src/adworld.ts must agree on contract/vectors/ad-world.v1.json. Whole US cents, days counted since 1970."""
import re

from core.ad_campaign import C
from core.ad_formats import R
from core.ad_manage import too_dear
from core.ad_reach import split

W = R["world"]


def money(total, waves): return split(total, {n: w["weight"] for n, w in enumerate(waves)})


def waves_wrong(waves, total, days):
    """waves: [{countries, after (days after the start), weight}]; days: how long the campaign runs. What is wrong, as [wave or -1, code]."""
    out, seen = [], set()
    if not 1 <= len(waves) <= W["waves"]: out.append([-1, "many"])
    for n, w in enumerate(waves):
        if not w["countries"]: out.append([n, "countries"])
        if seen & set(w["countries"]) or len(set(w["countries"])) < len(w["countries"]): out.append([n, "twice"])
        seen |= set(w["countries"])
        if (n == 0 and w["after"] != 0) or (n and w["after"] <= waves[n - 1]["after"]): out.append([n, "order"])
        if w["after"] >= days: out.append([n, "late"])
        if w["weight"] < 1: out.append([n, "weight"])
    if waves and all(w["weight"] > 0 for w in waves) and min(money(total, waves).values()) < C["least"]: out.append([-1, "least"])
    return out


def went(x, most):
    """How a wave that started went. x: {spent, results, states (of its platforms), stopped}; most: what one result may cost, None for any price.
    "" is well; else stopped (by a person or for safety), refused (by every platform), silent (nothing has shown), dear."""
    if x["stopped"]: return "stopped"
    if x["states"] and all(s == "failed" for s in x["states"]): return "refused"
    if not x["spent"] and not x["results"]: return "silent"
    return "dear" if too_dear(x["spent"], x["results"], most) else ""


def step(waves, started, start, today, last, anyway):
    """What happens to the next wave. started: how many have; last: how the newest one went; anyway: a person let this one go on.
    ["done"|"wait"|"held"|"open", why]"""
    if started >= len(waves): return ["done", ""]
    if last and not anyway: return ["held", last]
    return ["open", ""] if anyway or today >= start + waves[started]["after"] else ["wait", ""]


def host(link):
    """The website of a link, "" when it is not a plain https address; a name before @ hides where it really goes, so that is "" too."""
    m = re.match(r"https://([a-z0-9.-]+)(:[0-9]+)?([/?#]|$)", link.strip().lower()); return m[1] if m else ""


def brand_wrong(brand, texts, link, countries, total, running):
    """Everything in an advert that breaks what the head office locked, as [code, what]. brand: {must: [words in every advert], never: [words],
    sites: [own websites], most: {country: cents}}; running: {country: cents of its other adverts}. An advert for several countries counts in
    full for each of them."""
    say = " ".join(texts).lower(); out = [["must", w] for w in brand["must"] if w.lower() not in say] + [["never", w] for w in brand["never"] if w.lower() in say]
    h = host(link) if link else ""
    if link and brand["sites"] and not any(h == s or h.endswith("." + s) for s in brand["sites"]): out.append(["site", h])
    return out + [["most", c] for c in countries if c in brand["most"] and running.get(c, 0) + total > brand["most"][c]]


def words(lines):
    """What the owner typed, one on each line: trimmed, once each, at most W["words"]."""
    return list(dict.fromkeys(x for x in (y.strip() for y in lines.split("\n")) if x))[:W["words"]]
