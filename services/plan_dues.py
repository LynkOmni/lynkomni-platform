"""LynkOmni's own plan payments that failed (platform.plan_dues; automation dunning, build section 12), on core/plan_dues.py. The licensed
provider takes the money (PlanCollector, ledger card_acquirer and the local ways to pay); only answer(), written by the cloud from the provider's notice, says paid or
failed, and the same notice twice changes nothing. Selling is never touched: no device, till or offline sale reads anything here. The log
holds the bill's own number, amounts, plain reason codes and steps, never a card, a name or an address."""
import time

from core import plan_dues as R


class PlanCollector:
    """The licensed provider's door for LynkOmni's own bills. ask() starts one payment under the account's own saved way to pay and
    returns nothing: the answer comes later, by the provider's notice. ref is LynkOmni's own key, so a repeat is never a second charge."""
    def ask(self, ref, account, amount, currency): raise NotImplementedError


class SandboxPlanCollector(PlanCollector):
    """SANDBOX: keeps what it was asked; a test gives the answers."""
    def __init__(self): self.asked = []
    def ask(self, ref, account, amount, currency): self.asked.append((ref, account, amount, currency))


class PlanDues:
    def __init__(self, platform, collector=None):
        self.p, self.c, self.door = platform, platform.c, collector or SandboxPlanCollector()
        self.open, self.done = {}, {}              # account -> the one open bill; (account, period) -> how it ended

    def _log(self, account, type_, **more): self.c.store.append(account, "server", type_, more)

    def _tell(self, account, kid, key, now, **facts):
        return self.p.notifier.notify(kid, account, key, int(now), role="owner", record=facts.get("period"), facts=facts)

    def failed(self, account, period, amount, currency, code, now=None):
        """The month's first try failed (the provider said so). The bill opens once; a repeated notice changes nothing."""
        now = int(time.time() if now is None else now); R.whole(amount)
        if (account, period) in self.done or (account in self.open and self.open[account]["period"] == period): return None
        d = self.open.get(account)
        if d: d["amount"] += amount; d["periods"].append(period); return d          # a second month while one is open: one bill, asked for once
        d = self.open[account] = {"period": period, "periods": [period], "amount": amount, "currency": currency, "failed_at": now, "tries": 0, "asking": None, "why": R.reason(code)}
        self.p.flow.on_event(account, self._event(account, "SubscriptionPaymentFailed", {"period": period, "amount": amount, "currency": currency, "reason": d["why"], "tries_left": len(R.R["tries_after_days"])}), now=now)
        return d

    def _event(self, account, type_, payload):
        import uuid
        eid = uuid.uuid4().hex
        self.c.store.append(account, "server", type_, payload, id_=eid)
        return {"id": eid, "type": type_, "payload": payload}

    def told_failed(self, account, now):
        d = self.open.get(account)
        if d is None: return None
        n = d["tries"]; left = len(R.R["tries_after_days"]) - n
        self._tell(account, R.R["told"]["failed"], f"plan-dues:{account}:{d['period']}:{n}", now, period=d["period"], amount_minor=d["amount"], currency=d["currency"], reason=d["why"], tries_left=left)
        return {"told": 1, "tries_left": left, "why": "a plan payment failed: the owner is told why and how to pay, and selling goes on"}

    def tick(self, now):
        """The clock's side: ask again when a try is due, or move to Free when the last one failed."""
        ran = []
        for account, d in sorted(self.open.items()):
            what = R.step(d, now)
            if what == "ask":
                d["tries"] += 1; d["asking"] = f"{account}:{d['period']}:{d['tries']}"
                self._log(account, "plan_dues.asked", period=d["period"], n=d["tries"], amount=d["amount"], currency=d["currency"])
                self.door.ask(d["asking"], account, d["amount"], d["currency"]); ran.append((account, "ask", d["tries"]))
            elif what == "free":
                self._free(account, now); ran.append((account, "free", d["tries"]))
        return ran

    def answer(self, ref, paid, code="", now=None):
        """Cloud only, from the provider's signed notice. A notice for a try that is not being asked changes nothing."""
        now = int(time.time() if now is None else now)
        hit = next(((a, d) for a, d in self.open.items() if d["asking"] == ref), None)
        if hit is None:                                                                  # already paid another way: this money goes back
            if paid: self._late(ref, now)
            return None
        account, d = hit; d["asking"] = None
        if paid: self._end(account, "paid", now); return "paid"
        d["why"] = R.reason(code); self._log(account, "plan_dues.failed_again", period=d["period"], n=d["tries"], reason=d["why"])
        if d["tries"] < len(R.R["tries_after_days"]): self.told_failed(account, now)
        return "failed"

    def _late(self, ref, now):
        account = ref.rsplit(":", 2)[0]
        if not any(e["payload"].get("ref") == ref for e in self.c.store.of(account, "plan_dues.refund_due")): self._log(account, "plan_dues.refund_due", ref=ref)

    def paid_another_way(self, account, now=None):
        """The provider confirmed a payment the owner made themselves for this bill: nothing more is asked."""
        if account in self.open: self._end(account, "paid", int(time.time() if now is None else now)); return True
        return False

    def chose_free(self, account, now=None):
        if account in self.open: self._free(account, int(time.time() if now is None else now)); return True
        return False

    def _end(self, account, how, now):
        d = self.open.pop(account)
        for p in d["periods"]: self.done[(account, p)] = how
        self._log(account, "plan_dues.ended", period=d["period"], how=how)
        return d

    def _free(self, account, now):
        """Every paid plan becomes Free; nothing is deleted and nothing is added to the bill."""
        b = self.p.billing
        for fam, tier in sorted(b._held(account).items()):
            if tier != "free": b.cancel(account, fam)
        if b.storefront_tier(account) != "free": b.set_storefront_plan(account, "free")
        d = self._end(account, "free", now)
        self._tell(account, R.R["told"]["free"], f"plan-dues:{account}:{d['period']}:free", now, period=d["period"])


def register(flow, platform):
    dues = platform.plan_dues
    flow.handle("dunning", lambda f, account, p, now: dues.told_failed(account, now))
    flow.on_tick.append(lambda kind, subjects, now: dues.tick(int(now)) and [] if kind in ("hourly", "daily") else [])
