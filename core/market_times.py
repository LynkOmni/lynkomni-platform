"""The days and times a shop of LynkMarket offers, the days it is away, and changing an order (catalog/market.v1.json wishes). The same rules
as ts/src/markettimes.ts; contract/vectors/market.v1.json (times) proves both agree. Days are whole days since 1970 and minutes are
minutes of the day, both in the shop's own clock."""
from core import market as M

W = M.MARKET["wishes"]


def weekday(day):
    """1 Monday to 7 Sunday."""
    return (day + 3) % 7 + 1


def times_problem(x):
    """Why a shop's times cannot be kept, or None: hours, slot, ahead, lead, most. x: {hours: {"1": [[from, to], ...]}, slot, ahead, lead, most?}."""
    if not isinstance(x.get("hours"), dict) or not any(x["hours"].values()): return "hours"
    for d, spans in x["hours"].items():
        if d not in "1234567" or len(d) != 1 or len(spans) > W["hours_most"]: return "hours"
        end = -1
        for a, b in spans:
            if not (M.whole(a) and M.whole(b) and end < a < b <= 1440): return "hours"
            end = b
    if x.get("slot") not in W["slot_minutes"]: return "slot"
    if x.get("ahead") not in W["days_ahead"]: return "ahead"
    if not M.whole(x.get("lead")) or x["lead"] > 1440 * 2: return "lead"
    return "most" if x.get("most") is not None and (not M.whole(x["most"]) or not 1 <= x["most"] <= W["per_slot_most"]) else None


def away_problem(a, today):
    """Why these days away cannot be kept, or None: days. a: {from, to}, both days included."""
    return None if M.whole(a.get("from")) and M.whole(a.get("to")) and today <= a["to"] and a["from"] <= a["to"] and a["to"] - a["from"] < W["away_longest_days"] and a["from"] <= today + W["away_ahead_days"] else "days"


def back_on(away, day):
    """The day the shop is there again, or None when it is not away on this day."""
    return away["to"] + 1 if away and away["from"] <= day <= away["to"] else None


def slots(x, away, day, minute, taken=None):
    """Every time a buyer may choose now: [[day, from, to], ...] in order. Full ones, those too soon and those while the shop is away are left
    out. taken: {"day:from": orders}."""
    out, taken = [], taken or {}
    if not x: return out
    for d in range(day, day + x["ahead"] + 1):
        if back_on(away, d): continue
        for a, b in x["hours"].get(str(weekday(d)), []):
            for s in range(a, b - x["slot"] + 1, x["slot"]):
                if (d - day) * 1440 + s < minute + x["lead"]: continue
                if x.get("most") is not None and taken.get(f"{d}:{s}", 0) >= x["most"]: continue
                out.append([d, s, s + x["slot"]])
    return out


def words_problem(note, gift):
    """Why a note or a gift's words cannot be kept, or None: note, gift."""
    return "note" if len(str(note or "").strip()) > W["note_longest"] else "gift" if len(str(gift or "").strip()) > W["gift_longest"] else None


def change_answer(step, pay, paid, new_total):
    """What changing an order to this total means: {why} (not_now, dearer) or {back}: how much goes back at once."""
    if step not in W["change_steps"]: return {"why": "not_now"}
    if pay == "online" and new_total > paid: return {"why": "dearer"}
    return {"back": paid - new_total if pay == "online" else 0}
