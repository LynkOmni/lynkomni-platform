"""Outside advertising platforms (LynkAds, owner 25 December 2026; build section 12): Facebook and Instagram, Google and YouTube, TikTok and
every other platform of catalog/ad-formats.v1.json sit behind this one interface. A new platform is a new connection, never new pages.
Until a platform is signed (ledger ad_platforms, country flag ads_outside) its places say Coming to your country soon.

Rules every connection keeps: the business's own account at the platform is used and the platform charges the business directly, so
LynkOmni pays nothing and holds nothing; every request carries a key and the same key never does a thing twice; only the platform's own
answer counts; a refusal comes back as a reason code; nothing about a customer is sent; keys are kept only as references."""


class AdPlatformDown(Exception):
    """No answer. The request may or may not have arrived: the same key is asked again."""


class AdPlatform:
    def join(self, org, account_ref):
        """The business connects its own account there: {"ok", "currency", "per_cent": [smallest units, US cents]}."""
        raise NotImplementedError

    def put(self, account_ref, key, adverts, limit):
        """Create the campaign with its adverts [{format, words, files, link}] and its limit for the whole time, in the account's own smallest
        units. {"ref"} when taken; {"refused": code} when not."""
        raise NotImplementedError

    def set_limit(self, ref, key, limit):
        """A new limit; 0 stops it. {"ok": True} or {"refused": code}."""
        raise NotImplementedError

    def look(self, ref):
        """What the platform says now: {"limit", "spent", "results", "claimed", "state": "checking"|"running"|"refused"|"stopped"|"blocked", "why", "adverts": {format: reason code}}."""
        raise NotImplementedError


class SandboxAdPlatform(AdPlatform):
    """SANDBOX: no platform is connected yet. A small world of its own that takes campaigns, spends no money and can be told to be down, late,
    refuse or block, so every hard day can be practised."""
    def __init__(self, name, currency="USD", per_cent=(1, 1)):
        self.name, self.currency, self.per_cent = name, currency, list(per_cent)
        self.camps, self.done, self.down, self.refuse, self.no_words, self.lose_answers, self.asked = {}, {}, False, "", {}, 0, 0

    def _once(self, key, do):
        if self.down: raise AdPlatformDown(self.name)
        self.asked += 1
        if key not in self.done: self.done[key] = do()
        if self.lose_answers > 0: self.lose_answers -= 1; raise AdPlatformDown(self.name)       # it did the work, and the answer got lost
        return self.done[key]

    def join(self, org, account_ref):
        if self.down: raise AdPlatformDown(self.name)
        return {"ok": bool(account_ref), "currency": self.currency, "per_cent": self.per_cent, "status": "sandbox"}

    def put(self, account_ref, key, adverts, limit):
        def do():
            if self.refuse: return {"refused": self.refuse}
            ref = f"{self.name}-{len(self.camps) + 1}"
            self.camps[ref] = {"limit": limit, "spent": 0, "results": 0, "claimed": 0, "state": "running", "why": "", "adverts": {a["format"]: self.no_words.get(a["format"], "") for a in adverts}, "sent": adverts}
            return {"ref": ref}
        return self._once(key, do)

    def set_limit(self, ref, key, limit):
        def do():
            c = self.camps[ref]
            if c["state"] == "blocked": return {"refused": "blocked"}
            c["limit"] = limit; c["state"] = "stopped" if not limit else "running"
            return {"ok": True}
        return self._once(key, do)

    def look(self, ref):
        if self.down: raise AdPlatformDown(self.name)
        return {k: v for k, v in self.camps[ref].items() if k != "sent"}

    # ---- the practice world
    def spend(self, units, results=0, claimed=None):
        """Every running campaign spends up to its limit there, never above."""
        for c in self.camps.values():
            if c["state"] == "running": c["spent"] = min(c["limit"], c["spent"] + units); c["results"] += results; c["claimed"] += results if claimed is None else claimed

    def block(self):
        for c in self.camps.values(): c.update(state="blocked", why="account_blocked")
