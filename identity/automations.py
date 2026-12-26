"""The automations of the account (build section 2, with section 4C's additions (blueprint 45 E row 2), each registered in catalog/automations.v1.json and run by
LynkFlow (services/flow.py). Levels: six inform (tell), two draft (a person confirms). None moves money, changes a credential
or completes a recovery; LynkAssist only guides and watches, and every guide is labelled a suggestion."""
from identity.account import DAY

RECOVERY_STEPS = {"device": ["approve_on_other_device", "sign_in_on_new_device"],
                  "code": ["enter_recovery_code", "enter_sms_code", "wait_24_hours", "any_device_can_cancel", "new_device_restricted_24h"],
                  "assisted": ["id_document", "business_proof", "live_check", "wait_72_hours", "two_staff_approve", "new_device_restricted_24h"],
                  # section 4C point 5: the Can't sign in? hub's ways back in (identity/recover.py)
                  "other_device": ["approve_on_other_device", "sign_in_on_new_device", "restricted_24h", "security_checkup"],
                  "backup_code": ["enter_backup_code", "restricted_24h", "security_checkup"],
                  "recovery_code": ["enter_recovery_code", "restricted_24h", "security_checkup"],
                  "recovery_contacts": ["contacts_confirm", "wait_24_hours", "any_old_device_or_contact_can_cancel", "restricted_24h", "security_checkup"],
                  "email_and_phone": ["email_code", "phone_code", "wait_24_hours", "any_old_device_or_contact_can_cancel", "restricted_24h", "security_checkup"],
                  "id_check": ["id_document", "phone_owner_check", "wait_72_hours", "two_staff_approve", "restricted_24h", "security_checkup"]}
FIRST_PAID_STEPS = ["identity_check", "payout_details", "publish"]
START_STEPS = ["profile", "registration", "tax_number", "bank_account", "wait_for_the_authority"]
QUIET_DAYS, RENEWAL_DAYS, CONSENT_WARN_DAYS, DATA_WARN_DAYS = 14, 7, 7, 3


def register(flow, account, platform):
    acct, c = account, platform.c

    def sign_in_alert(f, person, payload, now):
        if not (payload.get("new_device") or payload.get("new_place")): return None
        f.emit(person, "SecurityAlertSent", {"lynkid": payload["lynkid"], "kind": "new_sign_in", "channels": ["push", "email"]}, "sign-in-alert", now)
        return {"alert": "new_sign_in", "links": False, "why": "a sign-in from a new device or place; the message carries no link and points to the Security Center"}

    def new_app_sign_in(f, person, payload, now):
        """Build section 11: the first time an app is signed in to, the person is told, so a yes that was not theirs is seen at once."""
        if not payload.get("first"): return None
        f.emit(person, "SecurityAlertSent", {"lynkid": payload["lynkid"], "kind": "new_app_sign_in", "channels": ["push", "email"]}, "new-app-sign-in", now)
        return {"alert": "new_app_sign_in", "links": False, "why": "the first sign-in to another company's app with this account"}

    def unused_apps(f, person, payload, now):
        did = acct.elsewhere.unused(person, now)
        return {"reminded": sum(w == "reminded" for _, w in did), "ended": sum(w == "ended" for _, w in did), "why": "an app was not signed in to for six months, or for a year"} if did else None

    def recovery_guide(f, person, payload, now):
        steps = RECOVERY_STEPS.get(payload.get("path"), [])
        f.emit(person, "GuideOffered", {"lynkid": payload["lynkid"], "topic": f"recovery_{payload.get('path')}", "steps": steps}, "recovery-guide", now)
        return {"topic": "recovery", "steps": len(steps), "labelled": "suggestion", "why": "a recovery started; LynkAssist shows the steps and the waiting time, and never completes recovery itself"}

    def consent_expiry(f, person, payload, now):
        ending, ended = acct.consents_ending(CONSENT_WARN_DAYS, now)
        did = 0
        for e in ending:
            if e["person"] != person: continue
            f.emit(person, "ConsentExpiring", {"lynkid": acct._lynkid(person), "locns": e["locns"], "expires_at": e["expires"]}, "consent-expiry", now); acct.mark_warned(e["locns"]); did += 1
        for e in ended:
            if e["person"] != person: continue
            f.emit(person, "ConsentExpired", {"lynkid": acct._lynkid(person), "locns": e["locns"]}, "consent-expiry", now); acct.withdraw_consent(person, e["locns"], "expiry", now); did += 1
        return {"consents": did, "why": "a data-sharing consent ends soon or has ended; nothing is shared past its end"} if did else None

    def data_request_timer(f, person, payload, now):
        due = [r for r in acct.data_requests_due(DATA_WARN_DAYS, now) if r["person"] == person]
        for r in due: f.emit(person, "DataRequestReminder", {"lynkid": payload.get("lynkid") or acct._lynkid(person), "request_id": r["request_id"], "due_at": r["due_at"]}, "data-request-timer", now)
        return {"reminders": len(due), "why": "a download-my-records request is due within three days"} if due else None

    def start_business_tracker(f, person, payload, now):
        f.emit(person, "GuideOffered", {"lynkid": payload["lynkid"], "topic": "start_business", "steps": START_STEPS}, "start-business-tracker", now)
        return {"topic": "start_business", "why": "an application was submitted; LynkAssist shows where it stands and what the authority still needs"}

    def churn_watch(f, org, payload, now):
        sales = c.store.of(org, "SaleRecorded")
        last = max([e["ts"] for e in sales], default=None)
        import calendar, time
        quiet = QUIET_DAYS if last is None else int((now - calendar.timegm(time.strptime(last, "%Y-%m-%dT%H:%M:%SZ"))) // DAY)
        if quiet < QUIET_DAYS or not sales: return None
        f.emit(org, "CheckInDrafted", {"lynkoid": platform.ids.public_for("OID", org) or org, "days_quiet": quiet}, "churn-watch", now)
        return {"draft": "support_check_in", "days_quiet": quiet, "why": f"no sale for {quiet} days; a support check-in is drafted for a person to confirm"}

    def renewal_reminder(f, person, payload, now):
        out = 0
        for sub in acct.subscriptions(person):
            for fam, v in sub["plans"].items():
                renews = _renews_at(c, sub["lynkoid"], fam, now)
                if renews is not None and 0 <= renews - now <= RENEWAL_DAYS * DAY:
                    f.emit(person, "RenewalReminderSent", {"lynkid": acct._lynkid(person), "family": fam, "tier": v["tier"], "renews_at": renews}, "renewal-reminder", now); out += 1
        return {"reminders": out, "why": "a paid plan renews within seven days"} if out else None

    def first_paid_listing(f, person, payload, now):
        """BIZZ & DEVICE: before a first paid Storefront offer goes live, guide the seller through the partner's identity check
        and payout details (draft: the seller confirms each step; free offers never need it)."""
        if payload.get("price_minor", 0) <= 0 or acct.identity_confirmed(person): return None
        f.emit(person, "GuideOffered", {"lynkid": acct._lynkid(person), "topic": "storefront_first_paid_offer", "steps": FIRST_PAID_STEPS}, "storefront-first-paid-listing", now)
        return {"draft": "identity_check", "steps": len(FIRST_PAID_STEPS), "labelled": "suggestion", "why": "a first paid Storefront offer needs the licensed partner's identity check; the offer waits until the partner confirms"}

    def number_confirm(f, person, payload, now):
        """Section 4C point 1: once a year the person is asked to confirm the number on the account is still theirs, since
        networks give old numbers out again. Inform only: nothing changes until the person answers."""
        if person not in acct.numbers_to_confirm(now): return None
        f.emit(person, "NumberConfirmDue", {"lynkid": acct._lynkid(person)}, "number-confirm-yearly", now); acct.mark_number_reminded(person, now)
        return {"reminder": "confirm_your_number", "why": "a year since the number on the account was confirmed; mobile networks give old numbers out again"}

    def recovery_wait_reminder(f, person, payload, now):
        """Section 4C point 5: while a recovery waits, old contacts and devices are reminded they can cancel it."""
        waiting = [r for r in acct.recover.recoveries(person) if r["state"] == "waiting" and r["ready_at"] > now]
        for r in waiting:
            f.emit(person, "RecoveryWaitReminder", {"lynkid": acct._lynkid(person), "recovery_id": r["rid"]}, "recovery-wait-reminder", now)
        return {"reminders": len(waiting), "why": "a recovery is waiting; anyone with an old device or contact can still cancel it"} if waiting else None

    def recovery_review(f, person, payload, now):
        missing = acct.ways.checkup(person, now)
        f.emit(person, "GuideOffered", {"lynkid": payload["lynkid"], "topic": "after_recovery", "steps": ["restricted_24h"] + missing}, "recovery-review", now)
        return {"topic": "after_recovery", "steps": len(missing) + 1, "labelled": "suggestion", "why": "the account was recovered; the checkup shows what to renew"}

    def checkup_yearly(f, person, payload, now):
        from core import ways_in
        left = acct.ways.backup_codes_left(person)
        seen = [e for e in c.store.of(person, "CheckupDue")]
        made = [e for e in c.store.of(person, "AccountCreated")]
        if not made: return None
        import calendar, time as _t
        last = max([calendar.timegm(_t.strptime(e["ts"], "%Y-%m-%dT%H:%M:%SZ")) for e in seen + made])
        reason = "backup_codes_low" if ways_in.backup_codes_left_note(left) and not seen else ("yearly" if now - last >= 365 * DAY else None)
        if not reason: return None
        f.emit(person, "CheckupDue", {"lynkid": acct._lynkid(person), "reason": reason}, "security-checkup-yearly", now)
        return {"reminder": "security_checkup", "why": "a year since the last checkup, or few backup codes left"}

    def history_auto_delete(f, person, payload, now):
        """LynkID: what is older than the person chose deletes itself, and sign-ins that ended more than a year ago."""
        n = acct.my_data.tick(person, now)
        return {"deleted": n, "why": "older than the time the person chose, or a sign-in that ended more than a year ago"} if n else None

    for aid, fn in (("history-auto-delete", history_auto_delete), ("recovery-wait-reminder", recovery_wait_reminder), ("recovery-review", recovery_review), ("security-checkup-yearly", checkup_yearly), ("number-confirm-yearly", number_confirm), ("storefront-first-paid-listing", first_paid_listing), ("sign-in-alert", sign_in_alert), ("new-app-sign-in", new_app_sign_in), ("unused-apps", unused_apps), ("recovery-guide", recovery_guide), ("consent-expiry", consent_expiry), ("data-request-timer", data_request_timer),
                    ("start-business-tracker", start_business_tracker), ("churn-watch", churn_watch), ("renewal-reminder", renewal_reminder)):
        flow.handle(aid, fn)


def _renews_at(c, lynkoid, family, now):
    """The next renewal: 30 days after the plan was last set (billing writes the real date with the provider's confirmation)."""
    import calendar, time
    for org in [r[0] for r in c.store.db.execute("select internal from orgs where lynkoid=?", (lynkoid,))]:
        ev = [e for e in c.store.of(org, "subscription.set") if e["payload"]["family"] == family]
        if ev:
            t = calendar.timegm(time.strptime(ev[-1]["ts"], "%Y-%m-%dT%H:%M:%SZ")); period = 30 * DAY
            return t + period * (int((now - t) // period) + 1)
    return None
