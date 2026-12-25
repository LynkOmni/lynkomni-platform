"""LynkCheck's sealed bids and fair draws in the cloud (CHECK UPDATE; section 7), on core/checksealed.py. The bidder's own device locks the bid;
LynkOmni keeps a box it cannot open and gives its part of the key only after closing time."""
import hashlib
import secrets
import time
import uuid
from itertools import combinations

from core import checkcodes as CC
from core import checksealed as Z
from core import checks as CK
from merchant.cloud import _ts
from services import sealing


def _now(n): return int(time.time() if n is None else n)


class CheckSealed:
    def __init__(s, platform): s.p, s.tenders, s.draws = platform, {}, {}

    def _may(s, m, role):
        if role not in ("owner", "manager"): raise PermissionError("the owner or a manager decides this")
        if not s.p.billing.entitlement(m, "lynkcheck")["sealed_bids_fair_draws"]: raise PermissionError("a higher plan has sealed bids and fair draws")

    # ---- sealed bids
    def tender(s, m, role, title, closes, openers, now=None):
        """A tender with its openers. Each pair of openers holds two parts; the third is LynkOmni's. Returns (id, each opener's parts), shown once."""
        s._may(m, role); t, openers = _now(now), sorted(set(openers))
        if len(openers) < CK.REGISTER["sealed"]["openers_least"] or closes <= t or not str(title).strip(): raise ValueError("a tender has a title, a closing time ahead and two openers")
        key, pub = sealing.generate_keypair(); tid = uuid.uuid4().hex; ours, theirs = {}, {o: {} for o in openers}
        for a, b in combinations(openers, 2): pa, pb, po = Z.split(key, 3, secrets.token_bytes); theirs[a][b], theirs[b][a], ours[(a, b)] = pa.hex(), pb.hex(), po
        s.tenders[tid] = {"merchant": m, "title": str(title).strip(), "opens_for": openers, "closes": closes, "public": pub.hex(), "ours": ours, "rows": [], "boxes": {}, "by": {}, "given": {}, "show": None}
        s.p.cloud.write(m, "CheckTenderSet", {"tender": tid, "closes_at": _ts(closes)}, now=t); return tid, theirs

    def bid(s, tid, bidder, box, now=None):
        """A locked bid arrives: a signed receipt, or why not. Nobody sees how many came or from whom before the opening. A bidder may send another
        one before closing; the last one counts, and the list still shows that the first arrived."""
        x, t = s.tenders[tid], _now(now)
        if t >= x["closes"]: return {"refused": "closed"}
        bid = uuid.uuid4().hex; row = {"bid": bid, "box": hashlib.sha256(box).hexdigest(), "at": t}; x["rows"].append(row); x["boxes"][bid] = box; x["by"].setdefault(bidder, []).append(bid)
        code = s.p.check_codes.issue(x["merchant"], "file", {"title": x["title"][:80], "number": bid[:12]}, file=Z.digest(bid, row["box"], str(t)), now=t, quiet=True); return {**row, "code": code["code"], "token": code["token"]}

    def give(s, tid, opener, part, other, now=None):
        """An opener gives the part they hold with `other`; refused before closing time, whoever asks."""
        x, t = s.tenders[tid], _now(now)
        if t < x["closes"]: raise PermissionError("not before closing time")
        if opener not in x["opens_for"] or other not in x["opens_for"]: raise PermissionError("only the named openers open the bids")
        pair = tuple(sorted((opener, other))); x["given"].setdefault(pair, {})[opener] = bytes.fromhex(part)
        if len(x["given"][pair]) < 2 or x["show"]: return None
        key = Z.join([*x["given"][pair].values(), x["ours"][pair]])
        show = {"title": x["title"], "closes": x["closes"], "public": x["public"], "key": key.hex(), "rows": x["rows"], "chain": Z.chain(x["rows"]), "boxes": {b: v.hex() for b, v in x["boxes"].items()}, "bids": {}, "counts": sorted(v[-1] for v in x["by"].values()), "openers": list(pair)}
        for b, box in x["boxes"].items():
            try: show["bids"][b] = sealing.unseal(box, key).decode()
            except Exception: show["bids"][b] = None
        if "key" in Z.opening_problems(show): del x["given"][pair]; raise ValueError("these parts do not fit: give them again")
        x["show"] = show; s.p.cloud.write(x["merchant"], "CheckTenderOpened", {"tender": tid, "bids": len(show["counts"])}, now=t); return show

    # ---- fair draws
    def draw(s, m, role, title, closes, prizes, now=None):
        s._may(m, role); t = _now(now)
        if closes <= t or prizes < 1: raise ValueError("a draw has a closing time ahead and something to win")
        did = uuid.uuid4().hex; secret = secrets.token_hex(32); s.draws[did] = {"merchant": m, "title": title, "closes": closes, "prizes": prizes, "secret": secret, "fixed": Z.digest(secret), "entries": [], "witnesses": [], "show": None}
        return {"draw": did, "fixed": s.draws[did]["fixed"]}

    def enter(s, did, entry, now=None):
        d = s.draws[did]
        if _now(now) >= d["closes"]: return False
        if entry not in d["entries"]: d["entries"].append(entry)
        return True

    def finish(s, did, witnesses, now=None):
        """After closing: the witnesses' own words, then the order. All of it is shown, so anyone works it out again."""
        d = s.draws[did]
        if _now(now) < d["closes"]: raise PermissionError("not before closing time")
        if len(witnesses) < CK.REGISTER["draws"]["witness_least"] or not all(str(w).strip() for w in witnesses): raise ValueError("a witness adds words of their own")
        if not d["show"]: d["show"] = {"title": d["title"], "fixed": d["fixed"], "secret": d["secret"], "entries": sorted(d["entries"]), "witnesses": list(witnesses), "winners": Z.order(d["secret"], d["entries"], list(witnesses))[:d["prizes"]]}
        return d["show"]
