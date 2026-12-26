"""Emails and texts beside a campaign in the cloud (LynkAds, ADS-36; build section 12), on core/ad_letters.py. The people are the business's own
contacts in LynkCRM; the partner gets the address by its place in the vault only, and the business pays the partner's price for texts, seen first."""
import time

from core import ad_letters as L
from core.locale import FMT, in_quiet_hours
from services.ad_platforms import AdPlatformDown


class LetterPartner:
    """The licensed senders behind one door. The same key is never sent twice."""
    def price(self, country): raise NotImplementedError                                # US cents for 100 texts
    def send(self, key, way, words, refs): raise NotImplementedError                   # refs: [vault reference]; {"ok": True} when taken
    def known(self, key): raise NotImplementedError                                    # whether a request with this key was taken


class SandboxLetterPartner(LetterPartner):
    def __init__(self, cents=200): self.cents, self.down, self.seen, self.out, self.asked = cents, False, set(), [], 0
    def price(self, country): return self.cents
    def send(self, key, way, words, refs):
        self.asked += 1
        if self.down == "before": raise AdPlatformDown()
        if key not in self.seen: self.seen.add(key); self.out.append((way, list(refs)))
        if self.down: raise AdPlatformDown()                                           # taken, but the answer is lost
        return {"ok": True}
    def known(self, key):
        if self.down: raise AdPlatformDown()
        return key in self.seen


class CrmPeople:
    """The business's contacts, read at the moment they are needed."""
    def __init__(self, crm, m): self.crm, self.m, self.home = crm, m, crm.p.c.profile(m)["country"]
    def rows(self):
        for r, x in list(self.crm.recs.items()):
            if x.get("merchant") == self.m: yield r, x.get("country") or self.home
    def yes(self, r): return {w: self.crm.recs[r][f"{f}_ref"] for w, f, c in (("email", "email", "email"), ("text", "phone", "sms")) if self.crm.recs[r].get(f"{f}_ref") and self.crm.may_message(self.m, r, c, marketing=True)}


class AdLetters:
    def __init__(self, outside, partner=None): self.x, self.partner, self.runs, self.post, self.n = outside, partner or SandboxLetterPartner(), {}, {}, 0

    def quote(self, who, people):
        """Before the yes: how many have said yes to each way and the most the texts can cost, {email, text, none, cents}."""
        self.x._org(who); out = {"email": 0, "text": 0, "none": 0}; lands = {}
        for r, land in people.rows():
            w = L.way(people.yes(r), True) or "none"; out[w] += 1
            if w == "text": lands[land] = lands.get(land, 0) + 1
        return {**out, "cents": sum(-(-n * self.partner.price(k) // 100) for k, n in lands.items()) * L.R["offer"]}

    def start(self, who, offer, people, words, most):
        """words: {email, text}. most: US cents for texts altogether; no text goes out beyond it."""
        org = self.x._org(who); self.x.control._may(who, "budget"); self.n += 1; i = f"letters-{self.n}"
        self.runs[i] = {"org": org, "offer": offer, "people": people, "words": dict(words), "most": most * 100, "used": 0, "bought": set(), "open": [], "n": 0, "sent": {"email": 0, "text": 0}, "over": False}; return i

    def bought(self, i, r): self.runs[i]["bought"].add(r)
    def stop(self, who, i):
        if self.runs[i]["org"] != self.x._org(who): raise PermissionError("not_yours")
        self.runs[i]["over"] = True

    def _settle(self, z, post):
        """A request without an answer is looked up, never sent again blindly: meanwhile somebody may have said no or gone to sleep. What the partner did
        not take is given back, and those people are picked afresh with every rule asked again."""
        for b in list(z["open"]):
            try: took = self.partner.known(b["key"])
            except AdPlatformDown: return False
            z["open"].remove(b)
            if took: z["sent"][b["way"]] += len(b["who"])
            else: [post.back(z["offer"], r, was) for r, was, _ in b["who"]]; z["used"] -= sum(c for _, _, c in b["who"])
        return True

    def tick(self, i, now):
        """One look: everybody who may hear it now does. {sent, asleep, often, soon, week, no_yes, bought, money}."""
        z = self.runs[i]; day, at = now // 86_400, time.strftime(FMT, time.gmtime(now)); out = dict.fromkeys(("sent", "asleep", "often", "soon", "week", "no_yes", "bought", "money"), 0); post = self.post.setdefault(z["org"], L.Post()); night, price, box = {}, {}, {}
        if z["over"] or not self._settle(z, post): return out
        def shut(w):
            who, refs = box.pop(w); z["n"] += 1; key = f"{i}:{z['n']}"
            try: self.partner.send(key, w, z["words"][w], refs)
            except AdPlatformDown: z["open"].append({"key": key, "way": w, "who": who}); return False
            z["sent"][w] += len(refs); out["sent"] += len(refs); return True
        for r, land in z["people"].rows():
            if land not in night: night[land] = not land or in_quiet_hours(at, land); price[land] = 0 if not land else self.partner.price(land)
            if night[land]: out["asleep"] += 1; continue                               # a person whose country is not known is never woken: nothing is sent
            if r in z["bought"]: out["bought"] += 1; continue
            if why := post.why(z["offer"], r, day): out[why] += 1; continue
            yes = z["people"].yes(r); w = L.way(yes, z["used"] + price[land] <= z["most"])
            if not w or not z["words"].get(w): out["money" if "text" in yes else "no_yes"] += 1; continue
            cost = price[land] if w == "text" else 0; z["used"] += cost; b = box.setdefault(w, ([], [])); b[0].append((r, post.got(z["offer"], r, day), cost)); b[1].append(yes[w])
            if len(b[1]) == L.R["batch"] and not shut(w): break
        for w in list(box): shut(w)
        self.x._log("adletters.sent", run=i, **{k: n for k, n in out.items() if n}); return out
