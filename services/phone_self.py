"""A person's own things on a phone with no apps (blueprint 103.9 and 69.14; build section 9): what others see, a typing mistake in the
legal name, the leave days left at work, and an invoice held on paper (rent, school fees, a bill) paid by its 12 digits. The menu is
identity/basic_phone.py; this is its cloud side.

- The legal name goes to the vault with the request and never comes back to the phone; what others see follows the account's own rules.
- Leave is read from LynkHR only for the person's own staff record, and only days: never the reason for an absence.
- An invoice is found by its number through services/short_pay.py: the same few facts anyone holding the paper sees, and the same wait
  after wrong numbers. Paying asks the licensed provider; it is paid only on the provider's answer, and a second press never asks twice.
- After a duress PIN nothing is changed and nothing is paid, and the person on the phone sees the same words."""
import time

from core import hr as H
from core import ids, short_pay as S, ways_in


def _now(n): return time.time() if n is None else n


class PhoneSelf:
    def __init__(s, platform): s.p = platform

    # ---- what the menu shows
    def names(s, person, now=None):
        a, t = s.p.account, _now(now); seen = a.shown_as(person, now)
        if not seen: return None
        at = (a.db.execute("select at from acct_signup where person=?", (person,)).fetchone() or [0])[0] or 0
        changes = [r[0] for r in a.db.execute("select at from acct_display_names where person=? and first=0", (person,))]
        return {"shown": seen["name"], "username": seen["username"], "fix": t - at <= ways_in.SIGN_UP["legal_name"]["change"]["typo_fix_days"] * 86400,
                "often": not ways_in.display_change_allowed(changes, t),
                "asked": s.p.name_help.asked(person, now)}

    def leave(s, person):
        """[(kind, half days left)] of the person's own staff records: only kinds they were given days for."""
        hr, out = s.p.hr, []
        for sid, r in hr.staff.items():
            if r.get("person") != person or r.get("left"): continue
            for kind in H.HR["leave"]["kinds"]:
                if hr.bal.get(f"{sid}|{kind}"): out.append((kind, hr.balance(r["merchant"], sid, kind)))
        return out

    def bill(s, person, digits, now=None):
        """An invoice by the 12 digits on the paper: its few facts, None, or the minutes to wait after too many wrong numbers."""
        t = _now(now); d = "".join(ch for ch in str(digits) if ch.isdecimal())
        got = s.p.short_pay.open(f"person:{person}", S.address(ids.fmt("INV", d)) if len(d) == 12 and ids.luhn_ok(d) else "", t)
        if got["state"] == "wait": return max(1, -(-(got["until"] - int(t)) // 60))
        if got["state"] != "open": return None
        f = got["shows"]
        return {"id": ids.fmt("INV", d), "who": f["shop"], "amount": f["due"] or f["amount"], "currency": got["currency"], "until": f["due_on"], "payable": got["pay_ready"]}

    # ---- what the person asked for
    def act(s, person, action, contact_ref=None, lang="en", now=None):
        """One action of the menu. {"ok": True} or {"ok": False, "why"}; the phone has already said its words, so a refusal comes as a message."""
        quiet = action.get("duress")
        try:
            if "show_name" in action:
                if not quiet: s.p.account.set_display_name(person, action["show_name"], now=now)
            elif "fix_legal" in action:
                if not quiet: s.p.account.fix_legal_name(person, action["fix_legal"], s.p.vault.put(person, "legal_name", action["fix_legal"]), now)
            elif "name_answer" in action:                                                          # a name typed at a shop or agent point waits for this person's own word
                x = action["name_answer"]; s.p.name_help.answer(person, x["id"], x["yes"], x.get("pin") or "", now, bool(quiet))
            elif "pay_bill" in action:
                if quiet: return {"ok": True}
                s.p.account.idp.sign_in_pin(person, action.get("pin") or "", "ussd", now)            # the account itself checks the PIN and counts a wrong one
                return {"ok": True, "payment": s._pay(person, action["pay_bill"], contact_ref, lang, _now(now))}
            else: raise ValueError("unknown action")
        except (PermissionError, ValueError) as e: return {"ok": False, "why": str(e)}
        return {"ok": True}

    def _pay(s, person, invoice, contact_ref, lang, t):
        """One request to the provider for one invoice: while an answer is awaited a second press gives the same request."""
        co = s.p.checkout
        for p in co.pays.values():
            if p["state"] == "asked" and s.p.short_pay.links.get(p["link"], (None, None))[1] == invoice: return p["id"]
        made = s.p.short_pay.pay(f"person:{person}", S.address(invoice), t)
        return co.ask(made["code"], contact_ref=contact_ref, channel="ussd", lang=lang, now=t)
