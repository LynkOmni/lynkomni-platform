"""How many different people saw a campaign over TV, sound, street screens and social (LynkAds, ADS-32; build section 12). Partners that allow it each give a small
sample: the lowest marks of their viewers, scrambled with a word made for this one campaign and thrown away after it. No list of people is ever exchanged, and
nobody can be found from it. A partner that does not allow it stands beside the total, never inside it. An estimate, and said so."""
K = 4_096                                                                              # marks in a sample: about 2 of 100 off
TOP = 1 << 60


def sample(marks): return sorted(set(marks))[:K]


def count(s): return len(s) if len(s) < K else (K - 1) * TOP // s[K - 1]


def together(rows):
    """rows: {partner: {seen, marks or None}}. {people, added: the sum if everybody were counted for each partner, sure: 2 of 100 either way or None, beside: {partner: times shown}}."""
    own = {k: r["marks"] for k, r in rows.items() if r.get("marks") is not None}; whole = sorted({m for s in own.values() for m in s}); full = all(len(s) < K for s in own.values())
    return {"people": len(whole) if full else count(whole[:K]), "added": sum(count(s) for s in own.values()), "exact": full, "beside": {k: r["seen"] for k, r in rows.items() if k not in own}}


def agreed(offers, yes, now):
    """Booked places start only at the price that was seen. offers: {partner: {id, cents, until}} as they stand now; yes: {partner: id said yes to}.
    [[partner, why]]: none (no yes yet), changed, late."""
    return [[k, "none" if k not in yes else "changed" if yes[k] != o["id"] else "late"] for k, o in sorted(offers.items()) if yes.get(k) != o["id"] or now > o["until"]]
