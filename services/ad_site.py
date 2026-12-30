"""Orders on a business's own website (LynkAds, ADS piece 6; improvement 183 and the visitors of 167). The business puts a small file there itself
(sdk/orders) or lets its own server speak. Without the visitor's yes nothing about an ad is taken. Of an order only its number (scrambled), its value,
its day and the ad's code are kept: never who, from where or with what. LynkOmni's own pages carry no such file."""
import json, re, secrets, time
from urllib.parse import urlsplit

from core.ad_formats import R as FORMATS
from core.secrethash import lookup_digest

R = FORMATS["website"]
HOST = re.compile(r"^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$")
KINDS = {"order": "sale", "sign_up": "sign_up", "basket": "basket", "form": "form", "call": "call"}                         # what a visitor did there
STATES = {"paid": "confirmed", "returned": "returned", "cancelled": "cancelled"}


def host(text):
    """The website's name, tidied, or "" when it is none. LynkOmni's own hosts are refused: no such file ever stands there."""
    t = text.strip().lower()
    try: h = (urlsplit(t if "//" in t else f"//{t}").hostname or "").encode("idna").decode()
    except ValueError: return ""
    h = h.removeprefix("www."); return h if HOST.match(h) and h != "lynkomni.com" and not h.endswith(".lynkomni.com") else ""


class AdSite:
    def __init__(self, outside): self.x, self.clock, self.sites, self.keys, self.calls, self.seen = outside, time.time, {}, {}, {}, {}

    # ---- the business sets it up
    def add(self, who, address):
        """One website: (its public code, or None, why not). The same website keeps its code."""
        org = self.x._org(who); self.x.control._may(who, "settings"); h = host(address)
        if not h: return None, "website"
        if had := next((k for k, s in self.sites.items() if s["org"] == org and s["host"] == h), None): return had, ""
        code = f"web_{secrets.token_urlsafe(12)}"; self.sites[code] = {"org": org, "host": h, "key": "", "last": None, "count": 0}; self.x._log("adsite.added", org=org); return code, ""

    def _own(self, who, code):
        s = self.sites.get(code)
        if not s or s["org"] != self.x._org(who): raise PermissionError("not_yours")
        self.x.control._may(who, "settings"); return s

    def drop(self, who, code): s = self._own(who, code); self.keys.pop(s["key"], None); del self.sites[code]; self.x._log("adsite.removed", org=s["org"])

    def connect(self, who, code):
        """A secret for the business's own server, shown this once and kept only scrambled. A new one ends the old one."""
        s = self._own(who, code); self.keys.pop(s["key"], None); k = f"lads_{secrets.token_urlsafe(32)}"; s["key"] = lookup_digest(k); self.keys[s["key"]] = code; self.x._log("adsite.connected", org=s["org"]); return k

    def disconnect(self, who, code):
        """The server is no longer asked; what only the page told us counts again from now on."""
        s = self._own(who, code); self.keys.pop(s["key"], None); s["key"] = ""

    def tag(self, who, platform, on):
        """The business says that this platform's own tag stands on its website and that visitors are asked first. Its own choice; LynkOmni puts none there."""
        org = self.x._org(who); self.x.control._may(who, "settings"); row = self.x._row(org)
        if platform not in row["accounts"] or platform in FORMATS["website"]["no_tag"]: raise ValueError("platform")
        t = set(row.get("tags", ())); row["tags"] = sorted(t | {platform} if on else t - {platform}); self.x.control._keep(org, who, "tag", "", int(platform in t), int(on), platform=platform)

    def state(self, who): org = self.x._org(who); return [{"code": k, "host": s["host"], "server": bool(s["key"]), "last": s["last"], "count": s["count"]} for k, s in self.sites.items() if s["org"] == org]

    # ---- what the website says
    def page(self, origin, text):
        """From the file on the page. origin: the browser's own word for where the page stands. Returns "" when taken, else why not; the page never hears why."""
        b = self._read(text)
        if b is None: return "form"
        s = self.sites.get(b.get("site"))
        if not s: return "site"
        if host(origin or "") != s["host"]: return "origin"
        if b.get("yes") is not True: return "yes"
        return self._take(b["site"], b, "page")

    def server(self, key, text):
        """From the business's own server, with its secret."""
        code = self.keys.get(lookup_digest(key or "")); b = self._read(text)
        if not code: return "key"
        if b is None or b.get("state", "paid") not in STATES: return "form"
        return self._take(code, b, "server")

    def _read(self, text):
        if not isinstance(text, str) or len(text) > 2_000: return None
        try: b = json.loads(text)
        except ValueError: return None
        return b if isinstance(b, dict) and isinstance(b.get("id"), str) and 0 < len(b["id"].strip()) <= 80 and isinstance(b.get("site", ""), str) and isinstance(b.get("what", "order"), str) and b.get("what", "order") in KINDS and isinstance(b.get("ad") or "", str) else None

    def _take(self, code, b, via):
        s, now = self.sites[code], int(self.clock()); m = self.calls.setdefault(code, [0, 0])
        if m[0] != now // 60: m[:] = [now // 60, 0]
        if m[1] >= R["a_minute"]: return "many"
        m[1] += 1; org = s["org"]; what = b.get("what", "order"); n = f"site:{lookup_digest(code + ':' + ('' if what == 'order' else what + ':') + b['id'].strip())[:32]}"; was = self.seen.get((org, n))
        o = was or {"day": now // 86400, "ad": "", "page": False, "server": None, "money": {}}
        if via == "server" and o["server"] in ("returned", "cancelled") and b.get("state", "paid") == "paid": return ""              # an old call that arrives late never brings an order back
        if b.get("yes") is True and not o["ad"] and self._ours(org, b.get("ad") or ""): o["ad"] = b["ad"]                       # the first ad said stays; without the yes there is none
        o[via] = STATES[b.get("state", "paid")] if via == "server" else True
        if what == "order" and (via == "server" or not o["money"]): o["money"] = self._money(b) or o["money"]
        self.seen[(org, n)] = o; s["last"] = now
        if not was: s["count"] += 1
        state = o["server"] or ("waiting" if s["key"] and what == "order" else "confirmed"); self.x.order(org, n, o["ad"], state, o["money"], kind=KINDS[what]); return ""

    def _ours(self, org, ad):
        i, _, k = ad.partition("."); c = self.x.camps.get(i); return bool(c and c["org"] == org and k in c["of"])

    def _money(self, b):
        """The value in US cents, rounded down; nothing where the currency has no rate or the number is no whole amount: never a guess."""
        v, cur = b.get("value"), b.get("currency")
        if type(v) is not int or not 0 <= v < 2 ** 53 or not isinstance(cur, str) or not self.x.p.c.fx.has(cur): return {}
        c = self.x.p.c.fx.try_convert(v, cur, "USD"); return {} if c is None else {"value": int(c)}
