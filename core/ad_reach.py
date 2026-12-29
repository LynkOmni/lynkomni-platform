"""One campaign over many platforms, inside and outside LynkOmni (LynkAds, owner 25 December 2026; build section 12), on the reach block
of catalog/ad-formats.v1.json: one budget that can never be passed, moves between platforms, stopping everywhere, and one honest count of
orders. Python reference; ts/src/adreach.ts must agree on contract/vectors/ad-reach.v1.json. Money is whole US cents; a platform that bills
in another currency gets its limit rounded down."""
from core.ad_formats import R

RULE = R["reach"]


def split(total, weights):
    """The total shared by weight, to the last cent: {platform: cents}."""
    w = sum(weights.values())
    if w <= 0 or total <= 0: return {p: 0 for p in weights}
    out = {p: total * n // w for p, n in weights.items()}
    for p, _ in sorted(weights.items(), key=lambda x: (-(total * x[1] % w), x[0]))[:total - sum(out.values())]: out[p] += 1
    return out


def abroad(cents, rate):
    """The limit in a platform's own currency; rate is [its smallest units, US cents]. Rounded down, so it is never above the budget."""
    return cents * rate[0] // rate[1]


def lately(days, k):
    """What the latest results of a platform cost: [spent, results] of its last days, going back until there are judge_results of them (all days
    when there are fewer). days: {day: {platform: [spent, results] since the start}}. A platform that was cheap at first and is full now shows
    it here long before its average does."""
    at = [days[d][k] for d in sorted(days) if k in days[d]]
    if not at: return [0, 0]
    for was in [*reversed(at[:-1]), [0, 0]]:
        if at[-1][1] - was[1] >= RULE["judge_results"]: return [at[-1][0] - was[0], at[-1][1] - was[1]]
    return list(at[-1])


class Reach:
    """Limits asked of and confirmed by each platform. An unanswered question counts at its highest: that is what keeps the promise."""
    def __init__(s, total, wanted):
        s.total, s.p, s.stopping, s.kept, s.goal, s.off, s.top = total, {}, False, None, None, set(), {}
        for k, n in wanted.items(): s.p[k] = {"want": n, "has": 0, "asked": None, "spent": 0, "state": "queued", "why": ""}
        if sum(wanted.values()) > total: raise ValueError("over the budget")

    def held(s, k):
        x = s.p[k]
        return max(x["has"], x["asked"] or 0, x["spent"])

    def ask(s):
        """What to ask the platforms now, as [platform, limit]; 0 with "stop" when everything stops. Less is always asked first; more only out
        of what nobody holds."""
        out = []
        for k, x in s.p.items():
            if x["asked"] is not None or x["state"] in ("failed", "stopped"): continue
            goal = 0 if s.stopping or k in s.off else max(x["want"], x["spent"])
            if s.stopping and x["state"] == "queued": x["state"] = "stopped"; continue
            if goal < x["has"] or s.stopping: x["asked"] = goal; out.append([k, goal])
        if s.stopping: return out
        free = s.total - sum(s.held(k) for k in s.p)
        for k, x in s.p.items():
            if x["asked"] is not None or k in s.off or x["state"] in ("failed", "stopped") or x["want"] <= x["has"]: continue
            n = min(x["want"], s.held(k) + free)
            if n <= x["has"]: continue
            free -= max(0, n - s.held(k))
            x["asked"] = n; x["state"] = "sent" if x["state"] == "queued" else x["state"]; out.append([k, n])
        return out

    def answer(s, k, ok, why=""):
        """The platform's own answer. A refusal keeps the old limit; a platform that never ran and refuses gives its money back to the rest."""
        x = s.p[k]
        if x["asked"] is None: return "nothing_asked"
        n, x["asked"] = x["asked"], None
        if ok: x["has"], x["state"], x["why"] = n, "stopped" if s.stopping and not n else "confirmed", ""
        elif x["has"] == 0 and x["state"] == "sent": x["state"], x["why"] = "failed", why; s._share(k)
        else: x["why"] = why
        s._settle(); return ""

    def resize(s, total):
        """A new budget for the whole campaign: "" or "spent" when more than that is gone already. More counts at once; less counts only as the
        platforms confirm lower limits, so what the page calls the most it can cost is true at every moment (total; goal is where it goes)."""
        if s.stopping: return "stopping"
        live = [k for k in s.p if s._live(k)]; rest = total - sum(s.p[k]["spent"] if k in live else s.held(k) for k in s.p)
        if rest < 0 or total <= 0 or not live: return "spent"
        now = s.kept if s.kept is not None else {k: x["want"] for k, x in s.p.items()}
        for k, n in split(rest, {k: max(1, now[k] - s.p[k]["spent"]) for k in live}).items():
            if s.kept is None: s.p[k]["want"] = s.p[k]["spent"] + n
            else: s.kept[k] = s.p[k]["spent"] + n
        s.goal = total; s._level(); s._settle(); return ""

    # ---- areas a person unticks and ticks again (the one button)
    def _live(s, k): return s.p[k]["state"] not in ("failed", "stopped") and k not in s.off
    def _plan(s): return s.kept if s.kept is not None else {k: x["want"] for k, x in s.p.items()}
    def _set(s, new):
        for k, n in new.items():
            if s.kept is None: s.p[k]["want"] = n
            else: s.kept[k] = n

    def drop(s, k):
        """Unticked: nothing more is spent there, and what it did not use goes to the others once it has said so."""
        if not s._live(k) or s.stopping: return "nothing"
        s.off.add(k); now = s._plan(); gone = now[k] - s.p[k]["spent"]; new = {k: s.p[k]["spent"]}
        for p, n in split(max(0, gone), {p: max(1, now[p]) for p in s.p if s._live(p)}).items(): new[p] = now[p] + n
        s._set(new); s._level(); return ""

    def add(s, k, cents):
        """Ticked, new or again: it starts with cents, taken from what the others have not used, never beside the budget."""
        return "nothing" if s.stopping or (k in s.p and k not in s.off) else s.join({k: cents})

    def join(s, parts):
        """Several at once, {place: cents}: together they take from those that were there before, never from each other; too little is shared by their parts."""
        if s.stopping or any(k in s.p and k not in s.off for k in parts): return "nothing"
        for k in parts:
            s.off.discard(k)
            if k in s.p: continue
            s.p[k] = {"want": 0, "has": 0, "asked": None, "spent": 0, "state": "queued", "why": ""}
            if s.kept is not None: s.kept[k] = 0
        now = s._plan(); others = {p: max(0, now[p] - s.p[p]["spent"]) for p in s.p if p not in parts and s._live(p)}
        idle = max(0, (s.total if s.goal is None else s.goal) - sum(now[p] if s._live(p) else s.held(p) for p in s.p if p not in parts) - sum(s.p[k]["spent"] for k in parts))
        take = min(sum(parts.values()), sum(others.values()) + idle); less = split(max(0, take - idle), others); got = split(take, parts)
        s._set({**{p: now[p] - n for p, n in less.items()}, **{k: s.p[k]["spent"] + n for k, n in got.items()}}); s._level(); return ""

    def most(s, k, cents):
        """The most this one may ever take (what was paid ahead, or what its owner says), None for no such limit. What is above it goes to the others."""
        if cents is None: s.top.pop(k, None)
        else: s.top[k] = max(cents, s.p[k]["spent"] if k in s.p else 0)
        s._level()

    def _level(s):
        """Nobody is meant to have more than its own most; what no one may take stays with the business."""
        for _ in range(len(s.top)):
            now = s._plan(); over = {k: now[k] - n for k, n in s.top.items() if k in now and k not in s.off and now[k] > n}
            if not over: return
            new = {k: s.top[k] for k in over}; room = {p: max(1, now[p]) for p in s.p if s._live(p) and p not in over and (p not in s.top or now[p] < s.top[p])}
            for p, n in split(sum(over.values()), room).items(): new[p] = now[p] + n
            s._set(new)

    def _settle(s):
        if s.goal is not None:
            s.total = max(s.goal, sum(s.held(k) for k in s.p))
            if s.total == s.goal: s.goal = None

    def spent(s, k, cents):
        """A platform's own total so far; it only ever grows here."""
        s.p[k]["spent"] = max(s.p[k]["spent"], cents)

    def lose(s, k, why):
        """The platform is down or the account is closed: it may still have spent up to its limit, so only what it surely has not used moves on."""
        x = s.p[k]; x.update(state="failed", why=why, has=max(x["has"], x["asked"] or 0), asked=None); s._share(k)

    def back(s, k):
        """It answers again: it starts with what it holds, and nothing is doubled."""
        x = s.p[k]
        if x["state"] == "failed": x.update(state="confirmed" if x["has"] else "queued", why="", want=x["has"])

    def _share(s, k):
        x = s.p[k]; was = x["want"] if s.kept is None else s.kept[k]; gone = was - s.held(k); x["want"] = s.held(k)
        rest = {p: max(1, y["want"]) for p, y in s.p.items() if p != k and s._live(p)}
        if gone > 0:
            for p, n in split(gone, rest).items():
                if s.kept is None: s.p[p]["want"] += n
                else: s.kept[p] += n
        if s.kept is not None: s.kept[k] = s.held(k)
        s._level()

    def move(s, results, late=None):
        """A day's move from the dearest to the cheapest result, or None: [from, to, cents]. It changes only what is wanted; ask() makes it safe.
        late: {platform: [spent, results]} of its latest results (lately()), which say what the next one costs better than the average does."""
        judged = []
        if s.kept is not None: return None
        for k, x in s.p.items():
            n = results.get(k, 0)
            if x["state"] != "confirmed" or x["asked"] is not None or not x["spent"] or k in s.off: continue
            if n >= RULE["judge_results"] or x["spent"] * 100 >= x["has"] * RULE["judge_spent_pct"]: judged.append((k, *(late or {}).get(k, (x["spent"], n))))
        if len(judged) < 2: return None
        def dear(a, b): return (a[1] * max(1, b[2]) > b[1] * max(1, a[2])) - (a[1] * max(1, b[2]) < b[1] * max(1, a[2]))
        import functools
        order = sorted(judged, key=functools.cmp_to_key(lambda a, b: dear(a, b) or (a[0] > b[0]) - (a[0] < b[0])))
        best, worst = order[0], order[-1]
        if not best[2] or worst[1] * best[2] * 100 < best[1] * max(1, worst[2]) * RULE["dearer_pct"]: return None
        n = (s.p[worst[0]]["want"] - s.p[worst[0]]["spent"]) * RULE["step_pct"] // 100
        if best[0] in s.top: n = min(n, s.top[best[0]] - s.p[best[0]]["want"])
        if n <= 0: return None
        s.p[worst[0]]["want"] -= n; s.p[best[0]]["want"] += n
        return [worst[0], best[0], n]

    def rest(s, on=True):
        """Rest (sold out, too busy) and wake: every limit goes down to what is spent, and later back to what it was."""
        if on and s.kept is None and not s.stopping:
            s.kept = {k: x["want"] for k, x in s.p.items()}
            for x in s.p.values(): x["want"] = x["spent"]
        elif not on and s.kept is not None:
            for k, n in s.kept.items(): s.p[k]["want"] = max(n, s.p[k]["spent"])
            s.kept = None

    def stop(s):
        s.stopping = True

    def waiting(s): return [k for k, x in s.p.items() if x["asked"] is not None]


def truth(orders, claims):
    """One honest count. orders: [{id, by, state}] from LynkOmni's own confirmed sales, by: the platform in the link's code or "". claims:
    {platform: how many orders it says it brought}. Returned and cancelled orders are taken off; the same order never counts twice."""
    seen, own, by, off = set(), 0, {p: 0 for p in claims}, 0
    for o in orders:
        if o["id"] in seen: continue
        seen.add(o["id"])
        if o["state"] != "confirmed": off += 1; continue
        own += 1
        if o["by"] in by: by[o["by"]] += 1
    rows = {p: {"claimed": claims[p], "counted": by[p], "over": claims[p] - by[p]} for p in claims}
    return {"orders": own, "taken_off": off, "not_from_adverts": own - sum(by.values()), "claimed": sum(claims.values()), "platforms": rows}
