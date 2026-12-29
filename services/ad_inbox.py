"""The one inbox of LynkAds in the cloud (build section 12), on core/ad_inbox.py: every comment and message under the business's adverts, on
every platform. Hiding, showing again and answering are asked with a key and asked again until the platform says yes; until then the page says
that it still waits. The log holds which campaign, platform and reason, never the words or the writer. What nobody needs any more goes after
90 days."""
import time

from core import ad_campaign as K, ad_inbox as B


class AdInbox:
    def __init__(self, outside): self.x, self.items, self.asks, self.words, self.n = outside, {}, {}, {}, 0

    def _set(self, org): return self.words.setdefault(org, {"hold": [], "first": {}, "hosts": []})

    def settings(self, who, hold=None, first=None, hosts=None):
        """The business's own words to hold, the first answer its owner approved ({language: words}) and its own websites."""
        s = self._set(self.x._org(who))
        if first is not None:
            bad = next((r for v in first.values() if (r := B.reply_wrong(v))), "")
            if bad: return bad
            s["first"] = {k: v.strip() for k, v in first.items()}
        if hold is not None: s["hold"] = [w.strip() for w in hold if w.strip()][:B.B["own_words"]]
        if hosts is not None: s["hosts"] = list(hosts)
        return ""

    def gather(self, i, now=None):
        """Takes in what is new at each platform, and asks again what was not answered yet."""
        x, c, now = self.x, self.x.camps[i], time.time() if now is None else now; s = self._set(c["org"])
        from services.ad_platforms import AdPlatformDown
        for k, ref in c["refs"].items():
            try: rows = x.world[K.platform_of(k)].comments(ref)
            except AdPlatformDown: continue
            for r in rows:
                m = f"{i}.{k}:{r['id']}"
                if m in self.items or now - r["at"] > B.B["keep_days"] * 86400: continue
                near = [o["text"] for o in self.items.values() if o["org"] == c["org"] and abs(r["at"] - o["at"]) <= B.B["same_hours"] * 3600]
                host = c["link"].split("//")[-1].split("/")[0] if c["link"] else ""
                self.items[m] = {**r, "id": m, "there": r["id"], "org": c["org"], "campaign": i, "key": k, "hidden": False, "answered": False, "done": False, "looked": False,
                                 "why": [] if r["kind"] == "message" else B.reasons(r["text"], [*s["hosts"], host] if host else s["hosts"], s["hold"], near)}      # a message is private already: nothing to hide
                x._log("adinbox.came", campaign=i, platform=k, kind=r["kind"], why=self.items[m]["why"])
                x.p.flow.on_event(x._row(c["org"])["shop"], {"id": f"talk:{m}", "type": "AdCommentReceived", "payload": {"comment": m}}, now=now)
        self.flush(i)

    def flush(self, i=None):
        from services.ad_platforms import AdPlatformDown
        for key, (m, what, v) in list(self.asks.items()):
            it = self.items.get(m)
            if it is None: del self.asks[key]; continue
            if i is not None and it["campaign"] != i: continue
            there, ref = self.x.world[K.platform_of(it["key"])], self.x.camps[it["campaign"]]["refs"][it["key"]]
            try: a = there.hide(ref, key, it["there"], v) if what == "hide" else there.reply(ref, key, it["there"], v)
            except AdPlatformDown: continue
            del self.asks[key]; ok = "refused" not in a
            if ok: it["hidden" if what == "hide" else "answered"] = v if what == "hide" else True
            else: it["no"] = a["refused"]
            self.x._log("adinbox.answered", campaign=it["campaign"], platform=it["key"], asked=what, ok=ok)

    def _ask(self, m, what, v):
        for key, (o, w, _) in list(self.asks.items()):
            if o == m and w == what == "hide": del self.asks[key]                      # only the last word on hiding counts
        self.n += 1; self.items[m].pop("no", None); self.asks[f"talk:{self.n}"] = (m, what, v); self.flush(self.items[m]["campaign"])

    def hold(self, m): self._ask(m, "hide", True)

    def _mine(self, who, m):
        it = self.items.get(m)
        if not it or it["org"] != self.x._org(who): raise PermissionError("not_yours")
        return it

    def look(self, who, m, show):
        """The person decides about a hidden one: show it again, or keep it hidden. Any comment can be hidden this way too."""
        it = self._mine(who, m); it["looked"] = True
        if it["hidden"] == show or self.waits(m): self._ask(m, "hide", not show)

    def reply(self, who, m, text):
        self._mine(who, m); bad = B.reply_wrong(text)
        if not bad: self._ask(m, "reply", text.strip())
        return bad

    def finish(self, who, m): it = self._mine(who, m); it["done"] = it["looked"] = True
    def waits(self, m): return [w for o, w, _ in self.asks.values() if o == m]

    def first_answer(self, i, k, there, now, lang="en"):
        """The owner's approved words to somebody who just wrote, once, and only in the first minutes; "" when asked."""
        m = f"{i}.{k}:{there}"; self.gather(i, now); it = self.items.get(m); words = self._set(it["org"])["first"] if it else {}
        if not it or it["answered"] or it.get("first") or "reply" in self.waits(m): return "nothing"
        if not words: return "words"
        if now - it["at"] > B.B["first_answer_minutes"] * 60: return "late"
        it["first"] = True; self._ask(m, "reply", words.get(lang) or next(iter(words.values()))); return ""

    def rows(self, who, now=None):
        """Every comment and message of this business, what needs a person first."""
        org, now = self.x._org(who), time.time() if now is None else now
        for m in [m for m, o in self.items.items() if now - o["at"] > B.B["keep_days"] * 86400]: del self.items[m]
        return [{**m, "waits": self.waits(m["id"])} for m in B.ordered([o for o in self.items.values() if o["org"] == org])]
