"""LynkAssist beside the people who check (CHECK UPDATE, blueprint 117; section 7): it explains one open check and drafts a flow, through the
same decisions, history and off switches as every business action (services/assist_business.py).

The rules are core/checkcases.py explain and draft_flow on catalog/checks.v1.json "helper". It never says yes or no, scores nobody and
decides nothing about a person. Opening a check through it is written down like any other look, and a check the person may not see is not
explained either. A drafted flow is kept only when an owner or a manager saves it."""
from core import checkcases as K
from services.assist_business import BusinessAssist

CHECK_ACTIONS = ("check_explain", "check_draft_flow")


class CheckAssist(BusinessAssist):
    def __init__(self, platform, merchant, owner, acting_as, check_role, branch=None, **kw):
        super().__init__(merchant, owner, **kw)
        self.p, self.m, self.by, self.check_role, self.branch = platform, merchant, acting_as, check_role, branch

    def _run(self, action_id, args):
        k = self.p.check_cases
        if action_id == "check_explain" and self.check_role == "person":           # the checked person: only their own, and only what they can do
            mine = next((x for x in k.mine(self.by, args.get("at")) if x["check"] == args["check"]), None)
            if mine is None: raise PermissionError("this check is not yours")
            return {"label": "explains", "decides": "person", "state": mine["state"], "fix": k.fixes(args["check"])}, None
        if action_id == "check_explain":
            seen = k.see(self.m, self.by, self.check_role, args["check"], self.branch, args.get("at"))
            if "steps" not in seen: return {"label": "explains", "decides": "person", "state": seen["state"]}, None
            c = k.cases[args["check"]]
            now = k._round(c)                                              # on a split, the bigger side counts: two must say the same
            told = K.explain([(x, v["result"]) for x, v in seen["steps"].items()], seen["signs"], bool(c["disputes"] and not c["disputes"][-1]["answer"]), max(sum(d["yes"] for d in now), sum(not d["yes"] for d in now)))
            return {"label": "explains", "decides": "person", **told}, None
        if action_id == "check_draft_flow":
            plan = self.p.billing.entitlement(self.m, "lynkcheck")
            return {"label": "draft", "kept": False, **K.draft_flow(args["template"], args.get("needs", ()), plan["risk_levels_compare_partners"])}, None
        return super()._run(action_id, args)
