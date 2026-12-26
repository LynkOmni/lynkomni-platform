"""How long a saved layout stays (locked as LL, owner 26 December 2026; catalog/layouts.v1.json saving; section 8; blueprint 64.12.12). The reference of ts/src/plansaved.ts
(contract/vectors/layouts.v1.json, `python3 tools/layouts_vectors.py` after a change). Nothing is ever deleted that is still needed, that nobody was told about, or while a
device that may have used it has not joined again. Bookings, tickets and money records are never touched here."""
import calendar
import datetime

from core.layouts import LAYOUTS

S, DAY = LAYOUTS["saving"], 86400
TIERS = ("free", "plus", "pro", "max")


def months(t, n):
    """The same day n months later; the last day of a month that is shorter."""
    d = datetime.datetime.fromtimestamp(t, datetime.timezone.utc); m = d.month - 1 + n; y = d.year + m // 12; m = m % 12 + 1
    return int(calendar.timegm(d.replace(year=y, month=m, day=min(d.day, calendar.monthrange(y, m)[1])).utctimetuple()))


def after(t, tier):
    k = S["keep"][tier]; return t + k["days"] * DAY if "days" in k else months(t, k["months"])


def price(tier, yearly=False):
    """What No Deletion costs, in US cents, for all layouts together."""
    return S["no_deletion_cents"][tier] * (S["year_months"] if yearly else 1)


def booked_until(event_end):
    """F1: a layout through which a supplier or a hall was booked is kept free for a year after its event."""
    return months(event_end, S["booked_free_months"])


NAMES_GO = ("booked", "present")                                                        # kept for its shape, not for an event that is still to come


def _needed(x, now):
    if x.get("booked") and now < booked_until(x["booked"]): return "booked"
    if (x.get("event_end") or 0) > now: return "coming"
    return next((w for w in S["needed"] if w in (x.get("needed") or [])), "")


def state(x, org, now):
    """x: last (its last use), event_end, booked (the end of an event it was booked for), needed (reasons), provider, told7, gone.
    org: tier, lower (when it went to a lower tier), forever (No Deletion is on), ended (when it stopped or was not paid)."""
    if x.get("provider"): return {"state": "provider"}
    if x.get("gone"):
        until = x["gone"] + S["restore_days"] * DAY
        return {"state": "deleted", "until": until} if now < until else {"state": "purged"}
    why = _needed(x, now)
    # names, food and who sits apart go at the end of the tier's period after the event, with No Deletion too, and also while the layout itself is still kept
    guests = after(max(x["last"], x.get("event_end") or 0, x.get("booked") or 0, org.get("lower") or 0), org["tier"])
    if why in NAMES_GO and not {"sale", "organiser", "offline"} & set(x.get("needed") or []): return {"state": "needed", "why": why, "guests": guests}
    if why: return {"state": "needed", "why": why}
    start = max(x["last"], x.get("event_end") or 0, booked_until(x["booked"]) if x.get("booked") else 0, org.get("lower") or 0)
    if org.get("forever"): return {"state": "forever", "guests": guests}
    if org.get("ended"): start = max(start, org["ended"] + S["grace_days"] * DAY)
    week, one = (d * DAY for d in S["tell_days"]); due, told = after(start, org["tier"]), x.get("told7")
    date = max(due, (told or now) + week) if now >= due - week else due      # told late: the person still has the whole week
    tell = 7 if now >= due - week and not told else 1 if told and not x.get("told1") and now >= date - one else 0
    return {"state": "delete" if told and x.get("told1") and now >= max(date, x["told1"] + one) else "soon" if now >= due - week else "dated", "date": date, "tell": tell, "guests": guests}
