"""The LynkRewards stand in the cloud (emulator rewards.stand), on core/reward_stand.py and services/rewards.py. A stand holds one visit at a
time and never learns who somebody is: it gets points, stamps and rewards, never a name, a contact or a member's number. A stand's code and a
card's code are kept only as lookup digests. No event carries either."""
import secrets, time
from datetime import datetime, timezone

from core import reward_stand as C, rewards as W
from core.secrethash import lookup_digest


def _now(n): return time.time() if n is None else n
def _day(t): return datetime.fromtimestamp(t, timezone.utc).date().isoformat()


class RewardStand:
    def __init__(s, platform):
        s.p = platform; s.codes, s.visits, s.wrong, s.made = {}, {}, {}, {}              # digest -> {m, stand, at, used}; stand -> {m, person, last}; stand -> [when]; (shop, day) -> cards given

    @staticmethod
    def _secret(n): return "".join(secrets.choice(C.ALPHABET) for _ in range(n))

    # ---- the member's own phone
    def code(s, m, stand, now=None):
        """The code this stand shows. The one before it stops."""
        t = _now(now)
        if s.p.rewards.home(m) not in s.p.rewards.programmes: raise ValueError("this shop has no programme")
        s.codes = {k: v for k, v in s.codes.items() if v["stand"] != stand and C.code_open(v["at"], v["used"], t)}
        c = s._secret(24); s.codes[lookup_digest(c)] = {"m": m, "stand": stand, "at": t, "used": False}; return c

    def read(s, person, code, now=None):
        """What the phone asks its owner: which shop, and whether they are a member there. Nothing is shown on the stand yet."""
        v = s.codes.get(lookup_digest(str(code)))
        if not v or not C.code_open(v["at"], v["used"], _now(now)): return None
        return {"shop": s.p.market.shop_name(v["m"]), "member": (s.p.rewards.home(v["m"]), person) in s.p.rewards.by}

    def say_yes(s, person, code, yes, lang="en", now=None):
        """The person's yes on their own phone: joins them if they were not a member, and opens their visit on that stand."""
        t = _now(now); v = s.codes.get(lookup_digest(str(code)))
        if yes is not True: raise PermissionError("showing points on a stand needs the person's own yes")
        if not v or not C.code_open(v["at"], v["used"], t): raise ValueError("over")
        s.p.rewards.join(person, v["m"], True, lang, t); v["used"] = True; s.visits[v["stand"]] = {"m": v["m"], "person": person, "last": t}

    # ---- a paper card
    def new_card(s, m, stand, now=None):
        """A card for a person with no phone, printed once. Its code is worth what is on it, like cash."""
        t, day = _now(now), _day(_now(now)); k = (m, day)
        if s.made.get(k, 0) >= C.S["cards_a_day"]: raise ValueError("cards")
        code = s._secret(C.S["card_letters"]); person = f"card:{lookup_digest(code)}"
        s.p.rewards.join(person, m, True, now=t); s.made[k] = s.made.get(k, 0) + 1; s.visits[stand] = {"m": m, "person": person, "last": t}
        return C.shown(code)

    def _card(s, m, text): c = C.clean(text); who = c and f"card:{lookup_digest(c)}"; return who if who and (s.p.rewards.home(m), who) in s.p.rewards.by else None

    def read_card(s, m, stand, text, now=None):
        t = _now(now); w = s.wrong.setdefault(stand, [])
        if C.locked(w, t): raise ValueError("locked")
        who = s._card(m, text)
        if not who: w.append(t); raise ValueError("card")
        s.visits[stand] = {"m": m, "person": who, "last": t}

    def keep_card(s, person, m, text, yes, now=None):
        """A card's points go into the person's own account; the card is empty afterwards and cannot be used again."""
        t, R = _now(now), s.p.rewards; h = R.home(m)
        if yes is not True: raise PermissionError("this needs the person's own yes")
        who = s._card(m, text)
        if not who: raise ValueError("card")
        R.join(person, m, True, now=t); card, x = R.members[R.by[(h, who)]], R.members[R.by[(h, person)]]
        x["lots"], x["stamps"], x["debt"], full = C.join_card(x, card, R.programmes[h], _day(t)); card["lots"] = []; x["log"] = [*x.get("log", []), *card.get("log", [])][-W.R["log"]["most"]:]
        for v in R.vouchers.values():
            if v["member"] == card["id"]: v["member"] = x["id"]
        for v in R.sales.values():
            if v["member"] == card["id"]: v["member"] = x["id"]
        for what in full: R._voucher(x, what, "stamps", W.add_days(_day(t), W.R["stamps"]["reward_days"]))
        R.leave(who, m); s.visits = {k: v for k, v in s.visits.items() if v["person"] != who}

    # ---- the visit
    def _visit(s, stand, t):
        v = s.visits.get(stand)
        if v and C.visit_over(v["last"], t): s.visits.pop(stand); v = None
        return v

    def view(s, stand, now=None):
        """What the stand shows: never who it is."""
        t = _now(now); v = s._visit(stand, t)
        if not v: return None
        R, day = s.p.rewards, _day(t); x = R._of(v["person"], v["m"]); p = R.programmes[x["m"]]; have = R.balance(v["person"], v["m"], t)
        return {"points": have, "card": v["person"].startswith("card:"), "level": p["levels"][W.level_now(x, p.get("levels", []), day)]["name"] if W.level_now(x, p.get("levels", []), day) >= 0 else None, "stamps": [{"reward": c["reward"], "have": x["stamps"].get(c["id"], 0), "need": c["need"]} for c in p.get("stamps") or []],
                "rewards": [{"id": r["id"], "name": r["name"], "cost": r["cost"], "enough": have >= r["cost"]} for r in p.get("rewards") or []],
                "vouchers": [{"id": i, "what": y["what"], "until": y["until"]} for i, y in R.vouchers.items() if y["member"] == x["id"] and not y["used"] and y["until"] >= day]}

    def take(s, stand, reward, now=None):
        """One reward for points; the voucher is handed over at the counter."""
        t = _now(now); v = s._visit(stand, t)
        if not v: raise ValueError("over")
        v["last"] = t; return s.p.rewards.redeem(v["person"], v["m"], reward, t)

    def still_here(s, stand, now=None):
        v = s._visit(stand, _now(now))
        if v: v["last"] = _now(now)
        return bool(v)

    def end(s, stand): s.visits.pop(stand, None)
