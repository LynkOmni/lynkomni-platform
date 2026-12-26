"""Booked places of all platforms in one calendar (LynkAds, ADS piece 12; improvement 229), on core/ad_better.py: the price, the last day to book and the last day to cancel.
Every last day to cancel is told in time, and again at once when the event it was booked for moves. Only the platform's own yes cancels a booking."""
import time

from core import ad_better as Z, ad_choices as CH, ad_formats as F
from core.ad_campaign import platform_of
from services.ad_platforms import AdPlatformDown


class AdBooked:
    def __init__(self, outside): self.x, self.rows = outside, {}

    def begin(self, i, seen):
        """An ad with booked places has started: seen, {platform: the price that was agreed, as the platform said it}."""
        c = self.x.camps[i]
        for k, fs in c["by"].items():
            p = platform_of(k); s = seen.get(p); mine = [f for f in fs if F.FORMAT[f]["buy"] == "booked"]
            if not mine or not s or "cancel_by" not in s: continue
            days = [s.get("first", c["of"][k]["days"][0]), s.get("last", c["of"][k]["days"][1])]
            self.rows[(i, k)] = {"org": c["org"], "formats": mine, "days": days, "cents": s["cents"], "book_by": s.get("book_by"), "cancel_by": s["cancel_by"], "told": [], "off": None, "state": "booked"}
            self.x._log("adbooked.booked", campaign=i, platform=k, cancel_by=s["cancel_by"])

    def _open(self, key): r = self.rows[key]; c = self.x.camps[key[0]]; return r["state"] == "booked" and not c["over"]

    def calendar(self, who, first, n, today=None):
        """What is booked and what could be booked: [{campaign or "", platform, formats, days, cents, book_by, cancel_by, off, state}], by day."""
        org = self.x._org(who); o = self.x._row(org); out = [{"campaign": i, "platform": k, **{f: r[f] for f in ("formats", "days", "cents", "book_by", "cancel_by", "off", "state")}} for (i, k), r in self.rows.items() if r["org"] == org]
        for p, a in o["accounts"].items():
            s = self.x.world[p].price(a["ref"], [f for f, x in F.FORMAT.items() if x["platform"] == p and x["buy"] == "booked"], [], 0)
            if s and "cancel_by" in s and "first" in s and not any(platform_of(r["platform"]) == p and r["days"] == [s["first"], s["last"]] for r in out): out.append({"campaign": "", "platform": p, "formats": [], "days": [s["first"], s["last"]], "cents": s["cents"], "book_by": s.get("book_by"), "cancel_by": s["cancel_by"], "off": None, "state": "offered"})
        return sorted([r for r in out if r["days"][0] < first + n and r["days"][1] >= first], key=lambda r: (r["days"], r["platform"], r["campaign"]))

    def tell(self, org, today=None):
        """Today's reminders of one business: [{campaign, platform, left (days until the last day to cancel), cancel_by, off}]. Each step once."""
        today = int(time.time()) // 86400 if today is None else today; rows = [{"id": k, "cancel_by": r["cancel_by"], "told": r["told"]} for k, r in self.rows.items() if r["org"] == org and self._open(k)]; out = []
        for key, left in Z.to_tell(rows, today): r = self.rows[key]; r["told"].append(today); out.append({"campaign": key[0], "platform": key[1], "left": left, "cancel_by": r["cancel_by"], "off": r["off"]})
        return out

    def follow(self, org, today=None):
        """Once a day: what each platform says now about the events this business's ads are for. An event that moved there is followed here. Returns those to be told."""
        out = []
        for p, a in self.x._row(org)["accounts"].items():
            mine = {e["id"]: e for c in self.x.camps.values() if c["org"] == org and not c["over"] for k, g in c["of"].items() if platform_of(k) == p for e in g["who"].get("events") or []}
            if not mine: continue
            try: says = self.x.world[p].events(a["ref"], [], 0, 10 ** 6)
            except AdPlatformDown: continue
            for e in says:
                if e["id"] in mine and [e["start"], e["end"]] != [mine[e["id"]]["start"], mine[e["id"]]["end"]]: out += self.event_moved(p, e["id"], e["start"], e["end"], today, org)
        return out

    def event_moved(self, platform, event, start, end, today=None, org=None):
        """A platform says that an event moved. Every ad for it follows there, inside its own days; every place booked in the same ad, which cannot follow by itself, is told
        at once with its last day to cancel and the days it would need. Returns those told."""
        today = int(time.time()) // 86400 if today is None else today; out = []
        for i, c in self.x.camps.items():
            if c["over"] or c["reach"].stopping or org not in (None, c["org"]): continue
            was = None
            for k, g in c["of"].items():
                for e in g["who"].get("events") or []:
                    if e["id"] == event and [e["start"], e["end"]] != [start, end]: was = was or [e["start"], e["end"]]
                if was and platform_of(k) == platform: c["of"][k] = {**g, "who": {**g["who"], "events": [{**e, "start": start, "end": end} if e["id"] == event else e for e in g["who"]["events"]]}}; shut = not self._runs(c, k)
                else: continue
                if shut: self.x.changed._leave(i, k); c["notes"].append({"what": "event_out", "platform": k})
                elif k in c["refs"]: self.x.steady.due(i, k)
            if not was: continue
            for (n, k), r in self.rows.items():
                if n != i or not self._open((n, k)): continue
                m = Z.moved(was, [start, end], r["days"]); r["off"] = None if m is True else m
                if r["off"]: r["told"].append(today); out.append({"campaign": i, "platform": k, "left": r["cancel_by"] - today, "cancel_by": r["cancel_by"], "off": r["off"]})
            c["notes"].append({"what": "event_moved", "event": event, "days": [start, end]}); self.x._log("adbooked.event_moved", campaign=i, platform=platform); self.x.turn(i)
        return out

    @staticmethod
    def _runs(c, k):
        d = c["of"][k]["days"]; ev = c["of"][k]["who"].get("events") or []
        if not d or not ev: return True
        a, b = CH.open_days(platform_of(k), ev, *d); return a <= b

    def answer(self, who, i, k, how):
        """keep: it stays as booked, nothing more is said until something changes. cancel: asked of the platform; only its yes counts. "" or "late", "waits", "nothing"."""
        c = self.x._mine(who, i); r = self.rows.get((i, k)); self.x.control._may(who, "budget")
        if not r or r["state"] != "booked": return "nothing"
        if how == "keep": r["off"] = None; r["told"] = [r["cancel_by"]]; return ""
        s = self.x.world[platform_of(k)].unbook(c["refs"].get(k), f"unbook:{i}:{k}")
        if not s.get("ok"): return "late" if s.get("refused") == "late" else "waits"
        r["state"] = "cancelled"; self.x.changed._leave(i, k); self.x.control._keep(c["org"], who, "unbooked", i, "", k, platform=k); self.x._log("adbooked.cancelled", campaign=i, platform=k)
        for _ in range(2): self.x.turn(i)
        return ""
