"""Ads, offers, travel partners' statements and plans that come through a layout (LL piece 10: E8, E9, E10, E11, E16, E17 and channels 3, 4 and 5; owner locked 26 December
2026; section 8; blueprint 64.12.12): the reference of ts/src/layoutads.ts (contract/vectors/layout-ads.v1.json, `python3 tools/layout_ads_vectors.py` after a change). Whole
minor units; each amount is rounded once and its parts add up to it exactly. An ad is paid before it shows and is income only as it is used."""
from core.books import round_div
from core.layout_money import LM, Bad, _whole

ADS = LM["ads"]


def may_show(earning, kind, answers=None, step="", tier="free", hosting=False, category="", allowed=(), lite=False, country_on=True):
    """Whether an ad or an offer may stand beside this layout. step: what is on the screen now, "" for nothing protected. allowed: the age-sensitive kinds that the country allows."""
    if earning not in ADS["places"]: raise Bad("earning")
    if step or lite or not country_on or kind in ADS["never_kinds"] or (answers or {}).get(ADS["never_when"].get(kind, "")): return False
    if category in ADS["adult_only"] and category not in allowed: return False
    if earning == "E9": return tier == "free"
    return bool(hosting) if earning == "E10" else True


def screens(seen, cpm, hall_bp=ADS["hall_bp"]):
    """The entrance screen: what the advertiser pays for the times it was really seen, the hall's part of it and LynkOmni's."""
    if not _whole(seen) or not _whole(cpm) or not _whole(hall_bp) or hall_bp > 10000: raise Bad("number")
    n = round_div(seen * cpm, 1000); hall = round_div(n * hall_bp, 10000); return {"pays": n, "hall": hall, "ours": n - hall}


def clicks(n, each):
    if not _whole(n) or not _whole(each): raise Bad("number")
    return {"pays": n * each, "hall": 0, "ours": n * each}


def offers(used, value, fee_bp):
    """An offer of a brand: the brand's money for the sellers is never LynkOmni's; only the fee beside it is."""
    if not _whole(used) or not _whole(value) or not _whole(fee_bp): raise Bad("number")
    n = used * value; fee = round_div(n * fee_bp, 10000); return {"pays": n + fee, "sellers": n, "ours": fee}


def by_day(amount, days):
    """A plan or a day's budget, earned day by day: whole cents, and together exactly the amount."""
    if not _whole(amount) or not _whole(days) or not days: raise Bad("number")
    out, was = [], 0
    for d in range(1, days + 1): now = amount * d // days; out.append(now - was); was = now
    return out


def match(ours, statement):
    """A travel partner's statement beside LynkOmni's own list. ours: {ref: commission}; statement: [[ref, commission]]. A booking that is missing is claimed; what LynkOmni does
    not know and what differs is shown, and nothing is hidden or made to fit."""
    said, twice = {}, []
    for ref, n in statement:
        if ref in said: twice.append(ref)
        else: said[ref] = n
    return {"ok": sorted(r for r, n in ours.items() if said.get(r) == n), "missing": sorted(r for r in ours if r not in said), "differs": sorted([r, n, said[r]] for r, n in ours.items() if r in said and said[r] != n),
            "unknown": sorted(r for r in said if r not in ours), "twice": sorted(set(twice))}
