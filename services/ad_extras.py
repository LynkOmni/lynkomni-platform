"""The extras of an ad in the cloud (LynkAds, ADS pieces 8 and 9): checked before it starts, sent only with the kinds of ad that carry them, and kept true while it runs:
a product that is sold out and an offer that ended leave by themselves the same moment. On core/ad_extras.py."""
import time

from core import ad_extras as X, ad_facts as AF
from core.ad_campaign import platform_of


class AdExtras:
    def __init__(self, outside): self.x, self.goods, self.offers, self.places = outside, {}, {}, {}

    def shelf(self, org, goods, offers, today=None):
        """The shop's own products {id: in stock} and offers {id: {name, off, first, last, goods}}, whenever they change (LynkStock, LynkPOS). Returns the ads touched."""
        self.goods[org], self.offers[org] = dict(goods), {k: dict(o) for k, o in offers.items()}
        return [i for i, c in list(self.x.camps.items()) if c["org"] == org and not c["over"] and self.follow(i, today)]

    def branches(self, org, places):
        """The shop's own places {id: country}, from its own addresses (LynkMap, LynkPOS)."""
        self.places[org] = dict(places)

    def wrong(self, org, c, extras, link, now=None):
        fs = [f for g in c["groups"] for f in g["formats"]]; ctx = {"goods": self.goods.get(org, {}), "offers": self.offers.get(org, {}), "places": self.places.get(org, {}), "first": c["start"], "last": c["end"], "now": int(time.time()) // 60 if now is None else now, "link": link}
        return [[-1, "extras", i, w] for i, v in (extras or {}).items() for w in (["place"] if i not in X.E or not X.fits(i, fs, c["goal"]) else X.wrong(i, v, ctx, extras))]

    def begin(self, c, extras, today=None): c["extras"] = dict(extras or {}); c["extras_now"] = X.standing(c["extras"], self.goods.get(c["org"], {}), self.offers.get(c["org"], {}), self._day(today))
    @staticmethod
    def _day(d): return int(time.time()) // 86400 if d is None else d

    def of(self, c, f):
        """What goes with one kind of ad: {extra: its value}, an offer as the shop wrote it."""
        return {i: ({**{k: self.offers[c["org"]][v][k] for k in ("name", "off", "first", "last")}} if X.E[i]["kind"] == "offer" else v) for i, v in c.get("extras_now", {}).items() if f in X.E[i]["formats"]}

    def answer(self, i, question, price):
        """What an ad that answers people says to this question, with the mark that it is AI: only from what stands of its facts now (core/ad_facts.py). The question is not kept."""
        facts = next((v for k, v in self.x.camps[i].get("extras_now", {}).items() if X.E[k]["kind"] == "facts"), []); goods = self.goods.get(self.x.camps[i]["org"], {}); a = AF.answer(facts, question, lambda p: price(p) if goods.get(p) else None)
        return {"ai": True, "text": a, "knows": a is not None}

    def follow(self, i, today=None):
        c = self.x.camps[i]
        if not c.get("extras"): return False
        was = c["extras_now"]; now = X.standing(c["extras"], self.goods.get(c["org"], {}), self.offers.get(c["org"], {}), self._day(today))
        if now == was: return False
        c["extras_now"] = now; gone = sorted(set(was) - set(now)); back = sorted(set(now) - set(was)); ps = {X.E[k]["platform"] for k in {*was, *now} if was.get(k) != now.get(k)}
        for k in c["refs"]:
            if platform_of(k) in ps and c["reach"]._live(k): self.x.steady.due(i, k)
        if any(X.E[k]["kind"] == "post" for k in gone): self.x.rest(i, "rights")                    # the creator's last day is over: the ad rests, nobody can let it run on
        self.x._log("adextras.changed", campaign=i, gone=gone, back=back); c["notes"] += [{"what": "extra_gone", "extra": k} for k in gone]; self.x.turn(i); return True
