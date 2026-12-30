"""LynkRewards' automations for the shop that wants more (section 14), registered in catalog/automations.v1.json, run by LynkFlow on
services/reward_offers.py. Nothing is taken away by itself, and a member is written to only by LynkOmni's own free ways."""


def register(flow, platform):
    r, w = platform.reward_offers, platform.rewards

    def note(message, member, ref, now, m, **kw):
        x = w.members.get(member)
        return bool(x) and platform.reward_run.may_tell(m, message) and not x["person"].startswith("card:") and platform.notifier.notify(message, x["person"], ref, now, business=m, record=member, lang=x["lang"], **kw)["state"] not in ("refused", "suppressed", "duplicate")

    def friends(f, m, p, now):
        due = r.referrals_due(m, now) if m in r.referral else []
        for d in due:
            for i in (d["by"], d["friend"]): note("friend_points_given", i, f"friend:{d['friend']}:{i}", now, m)
        return {"given": len(due), "why": "a friend's first purchase is past its days and was kept, so both get the points the shop promised"} if due else None

    def close(f, m, p, now):
        due = r.close_by(m, now) if m in w.programmes else []
        told = sum(note("reward_nearly", d["member"], f"nearly:{d['member']}:{int(now // 86400)}", now, m, consent=True, facts={k: d[k] for k in ("what", "name", "left")}) for d in due)
        return {"told": told, "why": "really close to a level, a reward or the end of a challenge; only members who agreed to messages, once in thirty days"} if due else None

    def check(f, m, p, now):
        new = [c for c in w.checks if c["m"] == m and c["state"] == "please_check" and not c.get("said")]
        for c in new: c["said"] = True
        return {"please_check": [{"member": c["member"], "why": c["why"]} for c in new], "why": "worth a look by the owner, never an accusation; no points are taken away by it"} if new else None

    for aid, fn in {"friend-points-given": friends, "reward-nearly-there": close, "rewards-cheating-check": check}.items(): flow.handle(aid, fn)
