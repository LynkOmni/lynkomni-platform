"""LynkAssist helps a person shop on LynkMarket (blueprint 104.6 and 54; section 7): finding, buying again and filling in a problem
form, through the same decisions, history and Undo as every account action (services/assist_account.py).

The rules are core/market.py help_* on catalog/market.v1.json "helper": it reads only the shops' own listings, in the finding order
that money never moves, and never says what a listing does not say. Buying again only hands back what goes in the basket, after the
person's yes; the person orders and pays. A problem form is filled in and never sent. What was asked is kept nowhere: the history
says only what was done and how many items it showed."""
import json, os, time
from core import market as M
from core import market_page as MG
from services.assist_account import AccountAssist
from services.assist_business import BusinessAssist

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SELLER_ACTIONS = ("market_item_words",)
MARKET_ACTIONS = ("market_find", "market_reorder", "market_report")
_WORDS = {}


def market_words(lang):
    """LynkMarket's own words in the reader's language (web/market), English where a language has none."""
    if lang not in _WORDS:
        path = os.path.join(ROOT, "web", "market", "i18n", f"{lang}.json")
        with open(path if os.path.exists(path) else os.path.join(ROOT, "web", "market", "strings.en.json"), encoding="utf-8") as f:
            d = json.load(f)
        _WORDS[lang] = d.get("texts", d)
    return _WORDS[lang]


class MarketAssist(AccountAssist):
    def __init__(self, account, market, billing=None):
        super().__init__(account, billing)
        self.market = market
        self.handlers.update({"market_find": self._find, "market_reorder": self._reorder, "market_report": self._report})

    def do(self, person, action_id, confirmed=False, stepup_token=None, now=None, **args):
        out = super().do(person, action_id, confirmed=confirmed, stepup_token=stepup_token, now=now, **args)
        if action_id in MARKET_ACTIONS and out["run"]:
            entry = next(e for e in self.history[person] if e["id"] == out["entry"])
            entry["result"] = {"items": len(out["result"]["items"])}          # what was asked and shown is the person's, not the history's
        return out

    def _find(self, person, text, currency, decimals=2, lang="en", now=None):
        w, all_ = market_words(lang), list(self.market.listings.values())
        labels = {c: w[f"mk_c_{c}"] for c in M.open_categories()}
        read = M.help_read(text, all_, labels, {k: w[f"mk_w_{k}"] for k in M.MARKET["ways"]}, decimals)
        r = M.help_suggest(all_, read, currency, labels)
        rows = [self.market.listings[i] for i in r["ids"]]
        return {"read": read, "mode": r["mode"], "label": "suggestion",
                "items": [{"listing": x["id"], "name": x["name"], "shop": self.market.shop_name(x["merchant"]), "price": x["price"], "currency": x["currency"], "source": "the shop's own listing"} for x in rows]}

    def _reorder(self, person, order, now=None):
        rows = self.market.buy_again(person, order)
        return {"items": [{"listing": x["listing"], "qty_milli": x["qty_milli"], "price": x["price"], "then": x["then"]} for x in rows if x["state"] in ("same", "lower", "higher")],
                "left_out": [{"listing": x["listing"], "why": x["state"]} for x in rows if x["state"] not in ("same", "lower", "higher")], "ordered": False}

    def _report(self, person, order, text, lang="en", now=None):
        o, w = self.market._own(person, order), market_words(lang)
        kinds = M.problem_kinds(o["step"], o["received_at"] or o["placed_at"], time.time() if now is None else now)
        return {**M.help_report(text, o["lines"], kinds, {k: w[f"mk_k_{k}"] for k in M.PROBLEMS["kinds"]}), "sent": False}


class SellerAssist(BusinessAssist):
    """LynkAssist for the shop's side: words for an item made only from what the shop filled in, always a suggestion the shop reads first."""
    def __init__(self, platform, merchant, owner, **kw): super().__init__(merchant, owner, **kw); self.p, self.m = platform, merchant

    def _run(self, action_id, args):
        if action_id not in SELLER_ACTIONS: return super()._run(action_id, args)
        w = market_words(args.get("lang", "en")); return self.p.market_page.draft(self.m, args["listing"], {k: w["mko_size" if k == "size" else f"mkp_{k}"] for k in MG.R["details"]}), None
