"""LynkAssist beside Pay a provider (blueprint 85.4; section 9): it points out what the person buys again and again, through the same
decisions and history as every account action (services/assist_account.py). It never buys, pays or sets anything up; the history says
only how many it showed."""
from services.assist_account import AccountAssist


class EssentialAssist(AccountAssist):
    def __init__(self, account, essential, billing=None):
        super().__init__(account, billing); self.essential = essential
        self.handlers["essential_regular_suggest"] = lambda person, now=None: self.essential.habits(person, now)

    def do(self, person, action_id, confirmed=False, stepup_token=None, now=None, **args):
        out = super().do(person, action_id, confirmed=confirmed, stepup_token=stepup_token, now=now, **args)
        if action_id == "essential_regular_suggest" and out["run"]:
            next(e for e in self.history[person] if e["id"] == out["entry"])["result"] = {"items": len(out["result"])}
        return out
