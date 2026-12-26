"""What LynkAttend and LynkQueue share: a place's own clock, and what an added device may do without a fresh sign-in."""
from datetime import date, datetime
from zoneinfo import ZoneInfo

from core import regions

EPOCH_DAY = date(1970, 1, 1).toordinal()


NO_ZONE = "UTC"      # the plain clock for a record whose place or country pack names no time zone


def zone_of(country, tz=None):
    """The time zone of a place: its own, or its country pack's. One nobody knows stops here."""
    zone = tz or regions.country(country).get("tz") or NO_ZONE
    ZoneInfo(zone)
    return zone


def local(tz, at):
    """The place's own day number (days since 1 January 1970 on its calendar) and minute of the day."""
    t = datetime.fromtimestamp(at, ZoneInfo(tz))
    return t.date().toordinal() - EPOCH_DAY, t.hour * 60 + t.minute


def midnight(tz, day, minutes=0):
    """The moment a place's clock shows this many minutes after midnight of a day; clocks going forward or back are followed."""
    d = date.fromordinal(EPOCH_DAY + day + minutes // 1440)
    return datetime(d.year, d.month, d.day, minutes % 1440 // 60, minutes % 60, tzinfo=ZoneInfo(tz)).timestamp()


def weekday(day):
    """0 is Monday, for a day number from local()."""
    return (EPOCH_DAY + day - 1) % 7


def hours_of(tz, day):
    """The hours of one day on the place's own clock: [hour shown, from, to] in whole seconds; 23 or 25 of them when the clocks change."""
    x, end, out = int(midnight(tz, day)), int(midnight(tz, day + 1)), []
    while x < end:
        out.append([local(tz, x)[1] // 60, x, min(x + 3600, end)]); x += 3600
    return out


def month_start(tz, at):
    t = datetime.fromtimestamp(at, ZoneInfo(tz))
    return datetime(t.year, t.month, 1, tzinfo=ZoneInfo(tz)).timestamp()


def added_device_may(box, command):
    """A door or a queue keeper is a device the manager added, not one person's session: its work never stops because the last
    person's offline sign-in ran out (days without internet). The device lock and the role still count, and a lost device is locked from
    the dashboard, which refuses all it sends."""
    kept, box.session_started = box.session_started, box.clock
    try:
        box._guard(command)
    finally:
        box.session_started = kept
