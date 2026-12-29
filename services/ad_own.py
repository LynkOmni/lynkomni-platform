"""What a business brings and sets itself (LynkAds, EVERY OPTION piece 3), on core/ad_own.py: the products of an ad by a rule, its own products and sales from a
file, figures of its own, and the details for its invoices. A file is read first and shown; nothing joins before a person says so."""
import time

from core import ad_own as O
from core.ad_media import M
from core.money import CURRENCIES
from core.regions import COUNTRIES, business_currency

MOST = M["products"][1]


class AdOwn:
    def __init__(self, outside): self.x, self.shelf, self.rules, self.figs, self.bills = outside, {}, {}, {}, {}

    def _money(self, org):
        """The business's own currency and how many decimals it has."""
        cur = business_currency(None, self.x._row(org)["country"]); return cur, CURRENCIES[cur]

    # ---- products
    def goods(self, who, rows, go=False):
        """A file of products for a business whose shop is not on LynkOmni. {good, bad}; go: these are its products from now on, the ones that are gone too."""
        x = self.x; org = x._org(who); x.control._may(who, "settings"); cur, dec = self._money(org); good, bad = O.goods(rows, dec)
        if go and good:
            old = {g["id"] for g in self.shelf.get(org, ())}; self.shelf[org] = good; now = {g["id"]: g for g in good}
            for k in [k for k in x._row(org)["accounts"] if k != "lynkomni"]:
                s = x.stock(org, k)
                for i, g in now.items():
                    if g["cents"] is not None: s.set(i, g["cents"], 1 if g["left"] is None else g["left"])
                for i in old - set(now): s.set(i, 0, None)
                x.send_goods(org, k)
            x.extras.shelf(org, {g["id"]: g["left"] != 0 for g in good}, x.extras.offers.get(org, {})); x._log("adown.goods", org=org, products=len(good), wrong=len(bad), currency=cur); self.day(org)
        return {"good": good, "bad": bad}

    def rule(self, who, i, rule):
        """The products of this ad follow a rule from now on; None: they stay as they are. (products, how many fit), or what is wrong with the rule."""
        x = self.x; c = x.control._here(who, i); x.control._may(who, "draft")
        if rule is None: self.rules.pop(i, None); return [], 0
        if bad := O.rule_wrong(rule): raise ValueError(bad[0])
        self.rules[i] = dict(rule); x._log("adown.rule", campaign=i); self._follow(i); return O.pick(self.shelf.get(c["org"], []), rule, MOST)

    def _follow(self, i):
        x = self.x; c = x.camps[i]; got, _ = O.pick(self.shelf.get(c["org"], []), self.rules[i], MOST)
        if len(got) < M["products"][0] or got == c["brief"]["products"]: return False                          # too few fit: the ad keeps the ones it has, and a sold-out one rests as ever
        c["brief"] = {**c["brief"], "products": got}; x._log("adown.followed", campaign=i, products=len(got))
        for k in c["refs"]:
            if c["reach"]._live(k): x.steady.due(i, k, True)
        x.turn(i); return True

    def day(self, org):
        """Every day, and whenever the products change: each ad with a rule takes the products that fit now. Returns the ads that changed."""
        return [i for i in list(self.rules) if self.x.camps[i]["org"] == org and not self.x.camps[i]["over"] and not self.x.camps[i]["reach"].stopping and self._follow(i)]

    # ---- sales on paper or in another till
    def codes(self, org):
        """What may stand in the column with the ad: the ad's own code at a platform, or the name of a printed code when only one has it."""
        out, twice = {}, set()
        for i, c in self.x.camps.items():
            if c["org"] != org: continue
            for k in c["refs"]: out[f"{i}.{k}"] = f"{i}.{k}"
            for r in self.x.codes.codes.values():
                if r["camp"] == i: n = r["name"].casefold(); out[r["code"]] = r["code"]; twice |= {n} & set(out); out.setdefault(n, r["code"])
        return {k: v for k, v in out.items() if k not in twice}

    def sales(self, who, rows, go=False, day_first=True, today=None):
        """Sales from a file. {good, bad, unsaid (sales whose amount has no known rate)}; go: they count, each once."""
        x = self.x; org = x._org(who); x.control._may(who, "settings"); cur, dec = self._money(org); today = int(time.time()) // 86400 if today is None else today
        good, bad = O.sales(rows, self.codes(org), list(x.orders.get(org, {})), today, dec, day_first); fx = x.p.c.fx; unsaid = 0
        for s in good:
            c = None if s["value"] is None else fx.try_convert(s["value"], cur, "USD"); unsaid += s["value"] is not None and c is None
            if go: x.order(org, s["id"], s["code"], money={} if c is None else {"value": int(c)})
        if go and good: x._log("adown.sales", org=org, sales=len(good), wrong=len(bad))
        return {"good": good, "bad": bad, "unsaid": unsaid}

    # ---- a figure of its own
    def figure(self, who, f):
        """Adds one; "" or why not."""
        org = self.x._org(who); self.x.control._may(who, "settings"); mine = self.figs.setdefault(org, [])
        if bad := O.made_wrong(f, [m["name"] for m in mine]): return bad
        mine.append({k: f[k].strip() if k == "name" else f[k] for k in ("name", "a", "how", "b")}); self.x._log("adown.figure", org=org, a=f["a"], how=f["how"], b=f["b"]); return ""

    def drop(self, who, name): org = self.x._org(who); self.x.control._may(who, "settings"); self.figs[org] = [m for m in self.figs.get(org, []) if m["name"] != name]

    def table(self, who, by, a, b):
        """{platform or ad: {the figure's name: its value}} between two days."""
        from core import ad_change as G
        x = self.x; org = x._org(who); look = G.looks([{"id": i, "days": c.get("by_seen", {})} for i, c in x.camps.items() if c["org"] == org], by, a, b)
        def row(r): s, p = look.get(r[0], [None, None]); v = {"spent": r[1], "results": r[2], "seen": s, "clicks": p}; return {m["name"]: O.made(m["a"], m["how"], m["b"], v) for m in self.figs.get(org, [])}
        return {r[0]: row(r) for r in x.results(who, a, b)[by]}

    # ---- the invoice
    def bill(self, who, b=None):
        """The details that stand on the invoices from now on, kept in the vault; without b: as they are, or None."""
        x = self.x; org = x._org(who); v = x.p.vault
        if b is None:
            x.control._may(who, "budget"); r = self.bills.get(org); return {k: v.get(ref) for k, ref in r.items()} if r else None
        x.control._may(who, "settings")
        if bad := O.bill_wrong(b, COUNTRIES): return bad
        self.bills[org] = {k: v.put(f"adbill:{org}", k, b[k].strip()) for k in ("name", "address", "country", "tax")}; x._log("adown.bill", org=org); return []

    def on_bill(self, org):
        """The places in the vault that one invoice keeps: those of its day, whatever changes later."""
        return dict(self.bills.get(org, {}))
