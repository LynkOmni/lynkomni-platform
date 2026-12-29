"""Lists of people who said yes (LynkAds; build section 12): the only way a person's own details ever reach an advertising platform, and only
as a scrambled mark (the standard one-way sum of the email or phone number that platforms match on), never the address itself.

The rules: a yes is for exactly this use and exactly these platforms, given by the person and kept with its day and the version of the words;
a list holds only such people; a no, here or in LynkCRM on any channel, takes the person off every list at every platform at once, and is asked
again until each platform has said yes; the business sees numbers, never who was matched; a list is never used in LynkOmni's own places, where
nobody is followed. The mark is kept only while the person is on a list, because taking them off needs it."""
import hashlib, time

from core import ad_campaign as K, ad_choices as CH
from core.ad_formats import R

L = R["lists"]


def mark(kind, value):
    """What platforms match on: the sum of the tidied email, or of the number in its worldwide form without the plus."""
    v = value.strip().lower() if kind == "email" else "".join(c for c in value if c.isdigit())
    return hashlib.sha256(v.encode()).hexdigest()


class AdLists:
    def __init__(self, outside): self.x, self.yes, self.lists, self.asks, self.accounts, self.off, self.n, self.at = outside, {}, {}, {}, {}, [], 0, {}; self.wait = []

    # ---- the person's own word
    def say(self, m, rid, platforms, given=True, words="", account=None, now=None):
        """The person says yes to exactly these platforms, in these words (their version), or no. account: their own LynkOmni account when they
        said it there, so that an order of theirs can be recognised."""
        if m != self.x.p.crm.recs[rid]["merchant"]: raise PermissionError("not_yours")
        now = time.time() if now is None else now; mine = self.yes.setdefault((m, rid), {})
        if given and not words: raise ValueError("words")
        for k in platforms:
            if k == "lynkomni" or k not in self.x.world: raise ValueError("platform")
            if given: mine[k] = {"at": now, "words": words}
            else: mine.pop(k, None)
        if account: self.accounts[(m, account)] = rid
        self.x._log("adlist.said", given=given, platforms=sorted(platforms))
        if not given: self.take_off(m, rid, platforms, now)

    def take_off(self, m, rid, platforms=None, now=None):
        """Off every list of this business at these platforms (None: all of them, with the yes itself). rid: one person, or many at once, who then
        leave each list with one request."""
        now = time.time() if now is None else now; rids = [rid] if isinstance(rid, str) else list(dict.fromkeys(rid)); all_ = set(rids)
        if platforms is None:
            for r in rids: self.yes.pop((m, r), None)
            self.accounts = {a: r for a, r in self.accounts.items() if a[0] != m or r not in all_}
        n = 0
        for i, l in self.lists.items():
            gone = [r for r in rids if r in l["people"]] if l["shop"] == m and (platforms is None or l["platform"] in platforms) else []
            if gone: self._move(i, [], gone); n += len(gone); new = [{"list": i, "platform": l["platform"], "asked": now, "done": None, "rid": r} for r in gone]; self.off += new; self.wait += new
        self.flush(now); return n

    # ---- the business's lists
    def make(self, who, name, platform, kind, rids, about="", now=None):
        """kind: show (shown to them) or leave (left out). Returns (id, {"on", "no_yes"}); people without a yes to this platform are left out."""
        org = self.x._org(who); o = self.x._row(org); shop = o["shop"]
        if platform not in o["accounts"]: raise ValueError("account")
        if kind not in ("show", "leave") or not name.strip(): raise ValueError("list")
        good = [r for r in dict.fromkeys(rids) if platform in self.yes.get((shop, r), {})]
        self.n += 1; i = f"list{self.n}"; self.lists[i] = {"org": org, "shop": shop, "name": name.strip(), "platform": platform, "kind": kind, "about": about, "people": {}, "ref": ""}
        self._move(i, good, []); self.flush(now); self.x._log("adlist.made", platform=platform, kind=kind, on=len(good)); return i, {"on": len(good), "no_yes": len(set(rids)) - len(good)}

    def _marks(self, rid):
        r, v = self.x.p.crm.recs[rid], self.x.p.vault
        return [mark(k, x) for k in ("email", "phone") if r.get(f"{k}_ref") and (x := v.get(r[f"{k}_ref"]))]

    def _move(self, i, on, off):
        l = self.lists[i]; add, gone = [], []
        for r in on:
            if r not in l["people"] and (m := self._marks(r)): l["people"][r] = m; add += m
        for r in off: gone += l["people"].pop(r, [])
        if add or gone: self.n += 1; self.asks[f"list:{self.n}"] = (i, add, gone)

    def flush(self, now=None):
        """Asks every platform what is still open, in order, with the same key until it answers; a mark is forgotten once its removal is confirmed."""
        from services.ad_platforms import AdPlatformDown
        now, stuck = time.time() if now is None else now, set()
        for key, (i, add, gone) in list(self.asks.items()):
            l = self.lists[i]
            if i in stuck: continue
            a = self.x._row(l["org"])["accounts"].get(l["platform"])
            try: r = self.x.world[l["platform"]].people(a["ref"] if a else "", key, l["ref"], l["kind"], add, gone)
            except AdPlatformDown: stuck.add(i); continue
            l["ref"] = r.get("ref") or l["ref"]; del self.asks[key]
        waiting = {i for i, _, gone in self.asks.values() if gone}
        done = [o for o in self.wait if o["list"] not in waiting]; self.wait = [o for o in self.wait if o["list"] in waiting]
        for o in done: o["done"] = now; o.pop("rid", None)
        for i, asked in dict.fromkeys((o["list"], o["asked"]) for o in done): self.x._log("adlist.off", platform=self.lists[i]["platform"], people=sum(o["list"] == i and o["asked"] == asked for o in done), minutes=int(now - asked) // 60)

    def empty(self, org, platform):
        """Takes everybody off this platform's lists before the business leaves it; True once the platform has confirmed it all."""
        mine = [i for i, l in self.lists.items() if l["org"] == org and l["platform"] == platform]
        for i in mine: self._move(i, [], list(self.lists[i]["people"]))
        self.flush()
        if any(k in mine for k, _, _ in self.asks.values()): return False
        for i in mine: del self.lists[i]
        return True

    def as_choices(self, who):
        """Who sees it, with the lists told apart: shown to these people, or these left out (catalog/ad-choices.v1.json)."""
        l = who.get("lists") or []; leave = [i for i in l if self.lists.get(i, {}).get("kind") == "leave"]
        return {**who, "lists": [i for i in l if i not in leave], "lists_out": leave}

    def turned(self, org, p, who, goal=""):
        """One audience for one platform (core/ad_choices.py turn), with what only this business's own connection knows: which of its lists live there,
        and which subjects that platform has. Returns (what it gets or None, what is less, what it cannot keep to). LynkOmni's own places follow nobody."""
        own, less, no = CH.turn(p, {**self.as_choices(who), "permits": [k for k, v in self.x._row(org).get("permits", {}).items() if v == "yes"]}, goal)
        if no: return own, less, no
        for f in ("lists", "lists_out", "similar"):
            if not own.get(f): own.pop(f, None); continue
            mine = [i for i in own[f] if i in self.lists and self.lists[i]["org"] == org and self.lists[i]["platform"] == p]
            if not mine: return None, [], [["left_out" if f == "lists_out" else f, "list"]]                 # another platform's list does not exist here: without it the ad would reach others
            own[f] = mine
        k = own.get("knows")
        if k and "website" in k["how"] and p not in self.x._row(org).get("tags", ()):                   # no tag of this platform on the business's website: it knows no visitors
            how = [h for h in k["how"] if h != "website"]
            if not how: return None, [], [["knows", "tag"]]
            own["knows"] = {**k, "how": how}; less = [*less, ["knows", "tag", how]]
        for f in ("interests", "jobs", "ready", "topics"):
            if not own.get(f): continue
            a = self.x._row(org)["accounts"].get(p); has = self.x.world[p].has(a["ref"] if a else "", f, own[f]); keep = [x for x in own[f] if x in has]
            if not keep: return None, [], [[f, "subject"]]
            if len(keep) < len(own[f]): less = [*less, [f, "subject", keep]]; own[f] = keep
        return own, less, []

    def ready(self, i): return len(self.lists[i]["people"]) >= L["least"]

    def wrong(self, who, c):
        """What is wrong with the lists a campaign names: another business's, too few people, another platform, or one of LynkOmni's own places."""
        org, out = self.x._org(who), []
        for n, g in enumerate(c["groups"]):
            for i in [*g["who"].get("lists", []), *g["who"].get("similar", [])]:
                l = self.lists.get(i)
                if not l or l["org"] != org: out.append([n, "who", "list"]); continue
                if not self.ready(i): out.append([n, "who", "list_few"])
        return out

    # ---- what happens elsewhere
    def follow(self, m, now):
        """LynkCRM's own events since the last look: a no on any channel there is a no here too. Returns how many people came off."""
        out = {}
        for e in self.x.p.c.store.since(m, self.at.get(m, 0)):
            self.at[m] = e["seq"]
            if e["type"] == "crm.consent" and not e["payload"]["given"] and (m, e["payload"]["record"]) in self.yes: out[e["payload"]["record"]] = 1
        if out: self.take_off(m, list(out), None, now)
        self.flush(now); return len(out)

    def bought(self, m, account, about):
        """Somebody on a list for this product just bought it: from "shown" to "left out", only where they said yes. Returns the lists they moved from."""
        rid, out = self.accounts.get((m, account)), []
        if not rid: return out
        for i, l in list(self.lists.items()):
            if l["shop"] != m or l["kind"] != "show" or l["about"] != about or not about or rid not in l["people"]: continue
            self._move(i, [], [rid]); out.append(i)
            j = next((j for j, q in self.lists.items() if q["shop"] == m and q["kind"] == "leave" and q["about"] == about and q["platform"] == l["platform"]), None)
            if j: self._move(j, [rid], [])
        self.flush(); return out

    def rows(self, who):
        """Numbers only: {name, platform, kind, on, ready, waits}."""
        org = self.x._org(who)
        return [{"id": i, "name": l["name"], "platform": l["platform"], "kind": l["kind"], "on": len(l["people"]), "ready": self.ready(i), "waits": sum(k == i for k, _, _ in self.asks.values())} for i, l in self.lists.items() if l["org"] == org]
