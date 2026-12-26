"""LynkCheck's automations (CHECK UPDATE, blueprint 117.11; section 7), registered in catalog/automations.v1.json and run by LynkFlow on
services/check_cases.py, check_codes.py, check_papers.py and check_watch.py.

They tell, remind, prepare and tidy up. None decides a check, starts one without a person, moves money or accuses anyone. What must hold
whatever a business switches off (a withdrawn yes, a refused ticket, deleting on time, the answer to a dispute) is done by the services
themselves, never only here. The business hears through AlertSent with a record's id; the person and the asker through the message
engine; no event says who a check is about."""
import datetime
from zoneinfo import ZoneInfo

from core import checks as CK
from core.regions import GENERIC, country
from services.flow import REGISTER

DAY = 86400
TIERS = ("free", "plus", "pro", "max", "enterprise")


def register(flow, platform):
    K, C, P, W = platform.check_cases, platform.check_codes, platform.check_papers, platform.check_watch

    def day_of(m, now):
        """The business's own day, in whole days since 1970."""
        r = platform.business.db.execute("select country from biz where lynkoid=?", (m,)).fetchone(); tz = country(r[0] if r else None).get("tz") or GENERIC["tz"]
        return (datetime.datetime.fromtimestamp(now, ZoneInfo(tz)).date() - datetime.date(1970, 1, 1)).days

    def alert(f, m, aid, kind, ref, detail, now): f.emit(m, "AlertSent", {"kind": kind, "ref": ref, "detail": detail}, aid, now)
    def write(kind, person, m, key, now, facts=None, lang="en", record=None): return platform.notifier.notify(kind, person, key, now, facts=facts, record=record, lang=lang, business=m, contacts=("bell", "push", "email"))["state"] not in ("duplicate", "refused", "suppressed")

    # ---- papers, badges, accesses, inspections
    def paper_expiry(f, m, p, now):
        d = day_of(m, now); x = P.day(m, d)
        for r in x["remind"]: write("check_paper_ending", r["holder"], m, f"paper:{r['holder']}:{r['kind']}:{d + r['days']}:{r['days']}", now, {"paper": r["kind"], "days": r["days"]}, P.langs.get((m, r["holder"]), "en"))
        for r in x["gone"]: write("check_mark_removed", r["holder"], m, f"mark:{r['holder']}:{d}", now, {"papers": r["lacks"]}, P.langs.get((m, r["holder"]), "en"))
        n = {"ending": len(x["remind"]), "stopped": len(x["gone"]), "back": len(x["back"])}
        if not any(n.values()): return None
        alert(f, m, "check-paper-expiry", "check_papers", str(d), n, now); return {**n, "why": "papers end on their own day: the holder is reminded first, and the mark goes on the day, for that holder only"}

    def staff_leaves(f, m, p, now):
        last = (datetime.date.fromisoformat(p["last_day"]) - datetime.date(1970, 1, 1)).days if p.get("last_day") else None; d = day_of(m, now)
        sid = next((i for i, r in platform.hr.staff.items() if r["merchant"] == m and r["uuid"] == p["staff_id"]), None); who = [h for h in (p["staff_id"], sid) if h]
        n = sum(P.leaves(m, h, last, d) if last is not None else P.left(m, h) for h in who)
        return {"stopped": n, "last_day": p.get("last_day"), "why": "a person left or changed role: their badge and accesses stop at once, and on a last day that is still ahead they stop when it is over"}

    def access_review(f, m, p, now):
        if not any(a["merchant"] == m and a["state"] == "on" for a in P.access.values()) or any(r["merchant"] == m and r["open"] for r in P.rounds.values()): return None
        r = P.open_round(m, "owner", day_of(m, now)); asked = P.rounds[r]["ask"]; alert(f, m, "check-access-review", "check_access_round", r, {"accesses": len(asked), "managers": len(set(asked.values())), "answer_days": CK.REGISTER["access"]["answer_days"]}, now)
        return {"round": r, "accesses": len(asked), "why": "every quarter each manager says who still needs which access"}

    def close_rounds(m, now):
        """On the due day what nobody confirmed is paused, each holder is told, and a person restores it."""
        for i, r in P.rounds.items():
            if r["merchant"] == m and r["open"] and day_of(m, now) >= r["due"]:
                P.close_round(i, day_of(m, now))
                for a in r["paused"]: write("check_access_paused", P.access[a]["holder"], m, f"access:{i}:{a}", now, {"access": P.access[a]["what"]})

    def inspection_due(f, m, p, now):
        rows = P.remind_inspections(m, day_of(m, now)); late = [r for r in rows if r["mark"] == "overdue"]; soon = [r for r in rows if r["mark"] != "overdue"]
        for r in rows: alert(f, m, "check-inspection-due", "check_inspection_overdue" if r["mark"] == "overdue" else "check_inspection_due", r["item"], {"days": r["days"]}, now)
        return {"visits": [{"item": r["item"], "day": r["due_day"]} for r in soon], "overdue": [r["item"] for r in late], "why": "an inspection is due soon: the inspector's visit is drafted for a person to confirm; one that was missed says Inspection overdue"} if rows else None

    # ---- a check's answer
    def passed_next(f, m, p, now):
        got = [x for x in (W.follow(m, c) for c in K.untold.pop((m, "passed"), [])) if x]
        if not got: return None
        left = [y for x in got for y in x["left"]]
        if left: alert(f, m, "check-passed-next-step", "check_next_step_waits", p["check"], {"steps": sorted(set(left))}, now)
        return {"checks": len(got), "done": sum(len(x["done"]) for x in got), "left": len(left), "why": "a check passed, so the next step the business set beforehand started by itself"}

    def failed_fix(f, m, p, now):
        told = 0
        for c in K.untold.pop((m, "not_passed"), []):
            if c in K.cases and K.cases[c]["state"] == "not_passed" and not K.cases[c]["disputes"]: told += K.tell(c, "check_not_passed", "not_passed", now, {"fixes": K.fixes(c)})["state"] != "duplicate"
        return {"told": told, "why": "a check did not pass: the person is told which step, why, and what to do next"} if told else None

    def escalate(f, m, p, now):
        up = K.overdue(m, now)
        for x in up: alert(f, m, "check-please-check-escalate", "check_waits_too_long", x["check"], {"to": x["to"]}, now)
        return {"moved_up": len(up), "why": "a doubtful check waited past its promised time and went one level up; waiting never decides it"} if up else None

    def dispute(f, m, p, now):
        c = K.cases[p["check"]]; n = len(c["disputes"]); K.tell(p["check"], "check_dispute_open", f"open{n}", now, {"answer_by": c["review_by"]})
        alert(f, m, "check-dispute-opened", "check_dispute", p["check"], {"answer_by": c["review_by"], "not_by": len({d["by"] for d in c["decisions"]})}, now)
        return {"answer_by": c["review_by"], "why": "a person says a result is wrong: someone who did not decide it looks again, and the answer comes with its reason"}

    def withdrawn(f, m, p, now):
        c = K.cases.get(p["check"])
        if not c: return None
        K.tell(p["check"], "check_withdrawn", "withdrawn", now, person=c["asker"]); return {"check": p["check"], "delete_day": p["delete_day"], "why": "the person withdrew: sharing stopped at once, and the data goes on the day the law allows"}

    def not_me(f, m, p, now):
        c = K.cases.get(p["check"])
        if not c: return None
        K.tell(p["check"], "check_stopped", "stopped", now, person=c["asker"]); r = platform.safety.report("lynkcheck", "check_not_started_by_person", {"check": p["check"], "about": m})
        return {"check": p["check"], "report": r, "why": "the person did not start this check: it stopped at once and the safety desk looks at it"}

    def unusual(f, m, p, now):
        alert(f, m, "check-unusual-pattern", "check_shared", p["check"], {"signs": p["signs"], "together": sum(len(g["cases"]) if isinstance(g, dict) else len(g) for g in K.shared(m))}, now)
        return {"check": p["check"], "signs": p["signs"], "why": "several checks of this business share a device, number or face; a person looks, nobody is refused and nobody is accused"}

    # ---- papers of other people: codes, tickets, labels
    def changed(f, m, p, now): return {"ref": p["ref"], "state": p["state"], "devices": C.push(m), "why": "a document was replaced, cancelled or recalled: its page says so with the reason, and every device that is online heard it at once"}
    def used_twice(f, m, p, now):
        if not p.get("again"): return None
        alert(f, m, "check-ticket-used-twice", "check_ticket_again", p["ref"], {"where": p["where"]}, now); return {"ref": p["ref"], "where": p["where"], "why": "a ticket that was already used was scanned again; the first use stands and the manager is told"}
    def label(f, m, p, now): alert(f, m, "check-label-scanned-too-often", "check_label", p["ref"], {"scans": p["scans"]}, now); return {"ref": p["ref"], "scans": p["scans"], "why": "one label was scanned far more often than one item could be; the maker looks, and it is never a verdict"}
    def badge_copied(f, m, p, now): alert(f, m, "check-badge-copied", "check_badge_copied", f"{p['kind']}:{p['day']}", {"kind": p["kind"]}, now); return {"kind": p["kind"], "why": "several people were shown wrong numbers for one badge today: someone may be using a copy; give a new badge if you want to, and nobody is accused"}

    # ---- money and limits
    def fees(f, m, p, now):
        if not K.unbooked(m) or not platform.shared.link_on(m, "check-acc"): return None
        got = K.draft_fees(m, now); made, waits = [x for x in got if "bill" in x], [x for x in got if "waits" in x]
        for x in waits: alert(f, m, "check-partner-fee", "check_fees_wait", x["month"], {"why": x["waits"], "cents": x["cents"]}, now)
        return {"bills": [x["bill"] for x in made], "checks": sum(x["checks"] for x in made), "price_cents": sum(x["price_cents"] for x in made), "share_cents": sum(x["share_cents"] for x in made), "why": "the partners' fees that were agreed and really charged are drafted into LynkAcc; a person approves them"} if made else None
    def plan_limit(f, m, p, now): alert(f, m, "check-plan-limit", "check_plan_use", p["what"], {k: p[k] for k in ("percent", "used", "most")}, now); return {**p, "why": "this month's plan is nearly or fully used; what already started goes on"}
    def cap(f, m, p, now): alert(f, m, "check-spending-cap", "check_cap", p["check"], {"cap_cents": p["cap"], "spent_cents": p["spent"]}, now); return {"check": p["check"], "why": "the business's own cap for partner checks is reached; new paid steps wait for the owner's or a manager's yes"}
    def partner_down(f, m, p, now):
        n = [v["state"] for c in K.cases.values() if c["merchant"] == m and c["country"] == p["country"] and c["state"] == "running" for v in c["steps"].values()]
        alert(f, m, "check-partner-down", "check_partner_slow", p["country"], {"waiting": n.count("queued"), "with_another": n.count("sent")}, now)
        return {"country": p["country"], "waiting": n.count("queued"), "with_another": n.count("sent"), "why": "a partner is down: its checks went to the next one or wait in the queue, and LynkStatus says so; nothing is lost or sent twice"}

    # ---- re-checks, registry changes, updates, helpers
    def recheck(f, m, p, now):
        x = W.prepare(m, W.due(m, now), "schedule", now); return {"draft": x, "checks": len(W.drafts[x]["watch"]), "why": "these checks are due again by the business's own schedule; a person starts them and each person agrees again"} if x else None
    def registry(f, m, p, now):
        alert(f, m, "check-registry-change", "check_registry", p["watch"], {"what": p["what"]}, now); x = W.prepare(m, [p["watch"]], "registry_change", now)
        return {"draft": x, "what": p["what"], "why": "the registry says something changed at a business you watch; a new check is prepared and nothing is decided"}
    def yearly(f, m, p, now):
        x = W.prepare(m, [i for i, r in W.rows.items() if r["merchant"] == m], "yearly", now); return {"draft": x, "checks": len(W.drafts[x]["watch"]), "why": "the yearly round is prepared for everyone the business watches; a person starts it and each person agrees to their own check"} if x else None
    def chase(f, m, now):
        remind, over = W.chase(m, now)
        for c in remind: K.tell(c, "check_recheck_waiting", f"chase{(now - K.cases[c]['at']) // DAY}", now, {"purpose": K.cases[c]["purpose"]})
        for x in over: alert(f, m, "check-yearly-round" if x["reason"] == "yearly" else "check-recheck", "check_round_done", x["round"], {k: v for k, v in x.items() if k not in ("round", "reason")}, now)
    def update_once(f, person, p, now):
        x = W.updates[p["update"]]; n = len(set(x["cases"].values()))
        if not n: return None
        platform.notifier.notify("check_update_offer", person, p["update"], now, facts={"detail": x["detail"], "businesses": n}, contacts=("bell", "push", "email"))
        return {"update": p["update"], "businesses": n, "why": "you changed a detail: you choose which businesses hear that it changed, and none hears before you say so"}
    def helper(f, m, p, now): alert(f, m, "check-helper-past-permission", "check_helper", p["helper"], {"why": p["why"]}, now); return {"helper": p["helper"], "refused": p["why"], "why": "a software helper tried what it may not do: nothing happened, and its owner is told"}

    def presence(f, m, p, now):
        """A round that confirms everyone on a list: its owner hears when it nears its end, with how many are still open, and it closes on its day."""
        R = platform.check_rounds; out = {"told": 0, "closed": 0}
        for who, r, left, still in R.due(now):
            if who == m and still: alert(f, m, "check-presence-confirmation", "check_confirm_round", f"{r}:{left}", {"days": left, "open": still}, now); out["told"] += 1
        for r, x in list(R.rounds.items()):
            if x["merchant"] == m and not x["closed"] and now >= x["closes"]: alert(f, m, "check-presence-confirmation", "check_confirm_round", f"{r}:end", {"days": 0, **R.close(m, r, now)}, now); out["closed"] += 1
        return {**out, "why": "LynkOmni has no names, so you write to those who have not answered; nobody loses anything by itself"} if any(out.values()) else None

    # ---- time
    def quiet(f, m, p, now):
        x = K.tick(now, m, ("quiet",)); last = CK.REGISTER["cases"]["notice_days"]
        for c in x["told"]:
            K.tell(c, "check_quiet_closing", "quiet", now, {"days": last}); K.tell(c, "check_quiet_closing", "quiet", now, {"days": last}, person=K.cases[c]["asker"])
        return {"told": len(x["told"]), "closed": len(x["closed"]), "why": "nobody moved these checks: the person and the asker are told first, and a week later they close"} if x["told"] or x["closed"] else None
    def pictures(f, m, p, now):
        n = K.tick(now, m, ("pictures",))["pictures"]; return {"pictures": n, "why": "ID pictures go when their time ends; only the result stays"} if n else None
    def weekly(f, m, p, now):
        since, mine = now - 7 * DAY, [c for c in K.cases.values() if c["merchant"] == m]; d = day_of(m, now)
        n = {"asked": sum(c["at"] > since for c in mine), **{st: sum(c["state"] == st and c["moved"] > since for c in mine) for st in ("passed", "not_passed")}, "please_check": len(platform.checks.please_check(m, now)),
             "papers_ending": sum(x["merchant"] == m and x["state"] == "accepted" and d < x["until"] <= d + 30 for x in P.papers.values())}
        if not any(n.values()): return None
        alert(f, m, "check-weekly-summary", "check_week", str(d), n, now); return {**n, "why": "the week in counts, for the owner who asked for it; never who"}

    HANDLERS = {"check-paper-expiry": paper_expiry, "check-passed-next-step": passed_next, "check-failed-how-to-fix": failed_fix, "check-please-check-escalate": escalate, "check-recheck": recheck, "check-partner-down": partner_down,
                "check-document-changed": changed, "check-ticket-used-twice": used_twice, "check-consent-withdrawn": withdrawn, "check-dispute-opened": dispute, "check-unusual-pattern": unusual, "check-partner-fee": fees, "check-plan-limit": plan_limit,
                "check-weekly-summary": weekly, "check-inactive-close": quiet, "check-registry-change": registry, "check-update-once": update_once, "check-spending-cap": cap, "check-id-pictures-deleted": pictures, "check-not-me": not_me,
                "check-label-scanned-too-often": label, "check-badge-copied": badge_copied, "check-yearly-round": yearly, "check-inspection-due": inspection_due, "check-staff-leaves": staff_leaves, "check-access-review": access_review, "check-helper-past-permission": helper, "check-presence-confirmation": presence}

    def in_plan(aid, fn):
        """An automation of a higher plan does nothing below it."""
        need = TIERS.index(REGISTER[aid]["min_tier"]); return fn if need == 0 else lambda f, m, p, now: fn(f, m, p, now) if TIERS.index(platform.billing.tier(m, "lynkcheck")) >= need else None
    for aid, fn in HANDLERS.items(): flow.handle(aid, in_plan(aid, fn))

    def clock(kind, subjects, now):
        """What never waits for a switch: pictures and finished checks go on time, a round that is due closes, and people on a round are reminded."""
        if kind == "daily":
            K.tick(int(now), what=("pictures", "gone")); platform.check_yes.tick(int(now))
            for m in subjects:
                if flow.is_on(m, "check-access-review"): close_rounds(m, int(now))
                if flow.is_on(m, "check-recheck"): chase(flow, m, int(now))
                if flow.is_on(m, "check-presence-confirmation"): presence(flow, m, {}, int(now))
        return []
    flow.on_tick.append(clock)

    def follow(m, type_, payload, ts):
        """LynkHR and the shared roles write their facts straight to the log; each is offered to LynkFlow once."""
        if type_ == "StaffLeft": flow.on_event(m, {"id": f"check:left:{payload['staff_id']}:{payload.get('last_day')}", "type": "StaffLeft", "payload": dict(payload)})
        elif type_ == "role.set":
            had = [e["payload"]["role"] for e in platform.c.store.of(m, "role.set") if e["payload"]["person"] == payload["person"]]
            if any(x != payload["role"] for x in had[-2:]): P.left(m, payload["person"])                 # a new role starts with none of the old one's proofs
    platform.c.store.observers.append(follow)
