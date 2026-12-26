"""What was still open in LynkAds, in the cloud (ADS piece 13; improvements 26, 52, 87, 89, 102, 108, 119, 121, 131, 133 and 153), on core/ad_more.py. Totals only; a comparison
joins only businesses that switched it on; false clicks are asked back by a person, and only the platform's own answer brings money; a kept report never changes."""
import csv, hashlib, io, json, time

from core import ad_formats as F, ad_learn as L, ad_more as M, ad_results as T
from core.ad_campaign import C as RULES, platform_of
from services.ad_platforms import AdPlatformDown

MINUTES = 7 * 1440


class AdMore:
    def __init__(self, outside): self.x, self.came, self.asks, self.reports, self.heard, self.kinds = outside, {}, {}, {}, {}, {}

    # ---- the best mix, and other shops
    def mix(self, who, total, today=None):
        """The best mix of the platforms this business has, from its own last days: {platform: cents}, or None when they say too little."""
        org = self.x._org(who); mine = {k for k, a in self.x._row(org)["accounts"].items() if a.get("ref")} | {"lynkomni"}
        return M.mix({p: v for p, v in L.base(self.x._runs(org), int(time.time()) // 86400 if today is None else today).items() if p in mine}, total, RULES["least"])

    def compare(self, who, kind, on=True):
        """The owner joins (or leaves) the comparison with shops of the same kind; nobody is in it who has not said so."""
        org = self.x._org(who); self.x.control._may(who, "budget"); self.kinds.pop(org, None)
        if on: self.kinds[org] = str(kind)
    def shops(self, who, a, b):
        """What one result costs here beside other shops of the same kind and country that joined too; None when they are too few or one could be told apart."""
        org = self.x._org(who); kind = self.kinds.get(org)
        if not kind: return None
        t = lambda o: T.total(self.x._runs(o), a, b)[:2]; land = self.x._row(org)["country"]  # noqa: E731
        return M.shops(t(org), [t(o) for o, k in self.kinds.items() if o != org and k == kind and self.x._row(o)["country"] == land])

    # ---- false clicks
    def clicks(self, i, k, rows):
        """Visits that began at an ad, as the business's own page counted them: [{id, at: minute, from}]. from is made one-way at once and everything is gone after a week."""
        word = self.x.camps[i].setdefault("clickword", hashlib.sha256(f"{i}{time.time_ns()}".encode()).hexdigest()); have = self.came.setdefault((i, k), {})
        for r in rows: have[str(r["id"])] = {"id": str(r["id"]), "at": int(r["at"]), "from": hashlib.sha256(f"{word}{r['from']}".encode()).hexdigest()[:16]}
        last = max((v["at"] for v in have.values()), default=0)
        for n in [n for n, v in have.items() if v["at"] < last - MINUTES]: del have[n]
    def odd(self, who, i):
        """{platform: how many clicks look false and were not asked back yet}."""
        self.x._mine(who, i); out = {}
        for (c, k), have in self.came.items():
            if c == i and (n := len(set(M.odd(list(have.values()))) - self._asked(i, k))): out[k] = n
        return out
    def _asked(self, i, k): return {n for a in self.asks.values() if a["campaign"] == i and a["platform"] == k for n in a["clicks"]}
    def ask_back(self, who, i, k):
        """A person asks this platform for the money of the clicks that look false, with their times as the proof. Returns the number of the request, or None when there is nothing to ask."""
        c = self.x._mine(who, i); self.x.control._may(who, "budget"); bad = sorted(set(M.odd(list(self.came.get((i, k), {}).values()))) - self._asked(i, k))
        if not bad or not c["refs"].get(k): return None
        n = len(self.asks) + 1; self.asks[n] = {"campaign": i, "platform": k, "clicks": bad, "state": "sent", "cents": 0, "times": [self.came[(i, k)][x]["at"] for x in bad]}; self.x._log("adclicks.asked", n=n, campaign=i, platform=k, clicks=len(bad)); self.hear(n); return n
    def hear(self, n):
        """What the platform says to it: only its own yes, with an amount, is money back; no answer is asked again under the same key."""
        a = self.asks[n]
        if a["state"] != "sent": return a["state"]
        k, c = a["platform"], self.x.camps[a["campaign"]]
        try: r = self.x.world[platform_of(k)].claim(c["refs"][k], f"claim-{n}", len(a["clicks"]), a["times"])
        except AdPlatformDown: return "sent"
        if r.get("wait"): return "sent"
        a.update(state="paid" if r.get("back") else "refused", cents=self.x._cents(c, k, r.get("back", 0)), why=r.get("why", "")); self.x._log("adclicks.answered", n=n, state=a["state"], cents=a["cents"]); return a["state"]

    # ---- reports that never change
    def keep(self, who, a, b):
        """The totals by platform from day a to day b, as they are now, with a fingerprint. At most 24 of one business."""
        org = self.x._org(who); self.x.control._may(who, "draft"); rows = {p: [s, n] for p, s, n, _ in self.x.results(who, a, b)["platform"]}; mine = self.reports.setdefault(org, [])
        r = {"n": (mine[-1]["n"] if mine else 0) + 1, "a": a, "b": b, "at": int(time.time()), "rows": rows, "print": hashlib.sha256(json.dumps([a, b, rows], sort_keys=True).encode()).hexdigest()}; mine.append(r); del mine[:-M.R["kept"]["most"]]; return r["n"]
    def kept(self, who):
        """Every kept report as it was, and beside it what the same days say now: [{n, a, b, rows, changed: [[platform, spent then, now, results then, now]]}]."""
        return [{**{k: r[k] for k in ("n", "a", "b", "at", "rows", "print")}, "changed": M.kept(r["rows"], {p: [s, n] for p, s, n, _ in self.x.results(who, r["a"], r["b"])["platform"]})} for r in self.reports.get(self.x._org(who), [])]
    def audit_link(self, who, a, b, days=30):
        """For the business's own auditor: every total and every change with its time and the role that made it, behind a link that ends by itself. Nothing can be changed there and nobody's name is in it."""
        org = self.x._org(who); self.x.control._may(who, "team"); shop = self.x._row(org)["shop"]
        if b < a or not 1 <= days <= 90: raise ValueError("days")
        cell = lambda v: "'" + str(v) if str(v)[:1] in "=+-@" and not str(v).lstrip("-").isdigit() else v  # noqa: E731
        f = io.StringIO(); w = csv.writer(f); r = self.x.results(who, a, b); w.writerow(["platform", "spent_cents", "results"]); [w.writerow([p, s, n]) for p, s, n, _ in r["platform"]]; w.writerow(["all", *r["total"][:2]]); w.writerow([]); w.writerow(["time", "role", "what", "was", "now"])
        for h in self.x.control.history(who): w.writerow([int(h["at"]), self.x.control.role(h["who"]), h["what"], cell(h["was"]), cell(h["now"])])
        did = self.x.p.files.store(shop, who, "other", f"adaudit:{len(f.getvalue())}:{int(time.time())}", "statement", f.getvalue().encode()); self.x._log("adreach.audit_shared", days=days); return (*self.x.p.files.share(shop, did, who, "view", days, None), did)

    # ---- nothing is locked in, and each connection's state
    def save(self, who):
        """Every campaign as rows that LynkAds and any spreadsheet read again: name; words; platforms; budget; first day; last day."""
        org = self.x._org(who); f = io.StringIO(); w = csv.writer(f, delimiter=";", lineterminator="\n"); name = {p["id"]: p["name"].split(",")[0] for p in F.R["platforms"]}; day = lambda d: time.strftime("%Y-%m-%d", time.gmtime(d * 86400))  # noqa: E731
        for c in self.x.camps.values():
            if c["org"] != org: continue
            days = next(iter(c["of"].values()))["days"] or [0, 0]; txt = (c["brief"]["words"].get("text") or [""])[0]
            w.writerow([" ".join(c["name"].split()), " ".join(txt.split()), ", ".join(sorted({name[platform_of(k)] for k in c["by"]})), f"{c['whole'] // 100}.{c['whole'] % 100:02d}", day(days[0]), day(days[1])])
        return f.getvalue()
    def answered(self, platform, at=None): self.heard[platform] = int(time.time()) if at is None else at
    def health(self, who):
        """Every connection of this business: [{platform, state: "ok" | "silent" | "never", last: when it answered last, waits: requests without an answer}]."""
        org = self.x._org(who); mine = [c for c in self.x.camps.values() if c["org"] == org and not c["over"]]; out = []
        for p in sorted(self.x._row(org)["accounts"]):
            late = any(v.get("late") for c in mine for k, v in c["seen"].items() if platform_of(k) == p); waits = sum(1 for c in mine for k in c["reach"].waiting() if platform_of(k) == p) + sum(1 for a in self.asks.values() if a["state"] == "sent" and platform_of(a["platform"]) == p and self.x.camps[a["campaign"]]["org"] == org)
            out.append({"platform": p, "state": "silent" if late else "ok" if p in self.heard else "never", "last": self.heard.get(p), "waits": waits})
        return out

    def energy(self, who, i):
        """About how much energy showing this ad took so far, in thousandths of a kWh, from the size of its files and how often it was seen; None when no platform says how often."""
        c = self.x._mine(who, i); size = max((f.get("bytes") or 0 for f in c["brief"]["files"]), default=0); seen = sum(v.get("seen") or 0 for v in c["seen"].values()); return M.energy(size, seen) if size and seen else None
    def twice(self, who, i):
        """[orders the platforms claim, orders there really were] when they claim more than there were: two of them count the same sale; else None."""
        self.x._mine(who, i); r = self.x.truth_of(i); return [r["claimed"], r["orders"]] if r["orders"] and r["claimed"] > r["orders"] else None
    def worth(self, who, orders, today=None):
        """What a new customer stays worth. The rows come from the shop's own records for this one question and are not kept (core/ad_more.py worth)."""
        self.x._org(who); return M.worth(orders, int(time.time()) // 86400 if today is None else today)
