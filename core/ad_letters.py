"""Emails and texts beside ads, to a business's own people who said yes (LynkAds, ADS-36; build section 12). Nobody gets one without a yes for that
very way, asked again at the moment of sending; never between 21:00 and 7:00 on the person's own clock; one offer comes at most twice; at most three
advertising messages in seven days whatever the offer; who bought, or answered no, hears nothing more. Working values."""

R = {"offer": 2, "week": 3, "gap": 3, "batch": 10_000}                                 # times one offer, messages in 7 days, days between the offer and its one reminder, people in one request


class Post:
    """What each person got, small enough for millions: the last days are kept in one whole number."""
    def __init__(s): s.days, s.times = {}, {}

    def week(s, r, day):
        n, x = 0, s.days.get(r, 0)
        while x: n += day - (x & 0xFFFF) < 7; x >>= 16
        return n
    def got(s, offer, r, day):
        s.days[r] = (s.days.get(r, 0) << 16 | day) & 0xFFFFFFFFFFFF; t = s.times.setdefault(offer, {}); was = t.get(r, (0, 0)); t[r] = (was[0] + 1, day); return was
    def back(s, offer, r, was):
        """The partner never took it: as if it had not been picked."""
        s.days[r] >>= 16
        if was[0]: s.times[offer][r] = was
        else: del s.times[offer][r]
    def why(s, offer, r, day):
        """'' when this person may get this offer today, else the reason."""
        n, last = s.times.get(offer, {}).get(r, (0, 0))
        return "often" if n >= R["offer"] else "soon" if n and day - last < R["gap"] else "week" if s.week(r, day) >= R["week"] else ""


def way(yes, texts_left):
    """Email first because it costs nothing more; a text only with its own yes and while the money agreed for texts lasts."""
    return "email" if "email" in yes else "text" if "text" in yes and texts_left else ""
