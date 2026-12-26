"""The European Central Bank's daily reference rates (ledger fx_rates), for books and reports only: the bank publishes them for information and
strongly advises against using them for transactions, so they never price an exchange, a bill or a plan. One file a day, about 16:00 in Frankfurt on
working days, free and without a key. A rate is kept exactly as written, as two whole numbers; a currency the file does not have has no rate."""
import datetime
import re
import xml.etree.ElementTree as ET
from fractions import Fraction

import providers
from core.money import CURRENCIES
from providers.connect import urllib_transport
from services.improvements import Table

URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"
OLDEST_DAYS, MOST_BYTES = 5, 200_000                  # a long weekend and a holiday; a file is about 2 KB
RATE = re.compile(r"\d{1,9}(\.\d{1,9})?")


def read(body):
    """(day, {currency: Fraction for 1 euro}) from the file's own bytes. Anything that does not look like the file is refused whole, never half used."""
    if len(body) > MOST_BYTES or b"<!DOCTYPE" in body or b"<!ENTITY" in body:
        raise ValueError("not a file of reference rates")
    try:
        root = ET.fromstring(body)
    except ET.ParseError:
        raise ValueError("not a file of reference rates") from None
    days = [x for x in root.iter() if x.tag.rsplit("}", 1)[-1] == "Cube" and x.get("time")]
    if len(days) != 1:
        raise ValueError("a daily file has one day")
    day, out = datetime.date.fromisoformat(days[0].get("time")), {"EUR": Fraction(1)}
    for x in days[0]:
        cur, rate = x.get("currency") or "", x.get("rate") or ""
        if not re.fullmatch("[A-Z]{3}", cur) or cur in out or not RATE.fullmatch(rate) or not Fraction(rate):
            raise ValueError("a line of the file cannot be read")
        out[cur] = Fraction(rate)
    if len(out) < 10:
        raise ValueError("the file is not complete")
    return day.isoformat(), out


class ReferenceRates:
    def __init__(self, transport=None, db=None):
        self._send, self._kept = transport or urllib_transport, Table(db, "ref_rates") if db else {}

    def _put(self, day, rates):
        v = {c: f"{f.numerator}/{f.denominator}" for c, f in rates.items()}
        self._kept.put(day, v) if isinstance(self._kept, Table) else self._kept.update({day: v})

    def day(self, day):
        v = self._kept.get(day); return {c: Fraction(x) for c, x in v.items()} if v else None

    def fetch(self):
        """Takes today's file. A day that is already kept never changes; a file that cannot be read changes nothing."""
        try:
            status, _, body = self._send("GET", URL, {"Accept": "application/xml"}, None)
            day, rates = read(body) if status == 200 else (None, None)
        except (OSError, ValueError):
            return None
        if day:
            if not self._kept.get(day): self._put(day, rates)
        return day

    def tick(self, kind, subjects, now):
        """Every hour of a working day until that day's file is in; only once the ledger's item is switched on (it is not yet)."""
        item = next(i for i in providers.items() if i["id"] == "fx_rates")
        if kind == "hourly" and item["status"] in providers.OK_STATUS and not self._kept.get(datetime.datetime.fromtimestamp(now, datetime.timezone.utc).date().isoformat()):
            self.fetch()
        return []

    def on(self, frm, to, day):
        """The rate of that day in whole numbers for the smallest units (minor of `to` for one minor of `frm`), with its source and its own day: that day's,
        or the last one up to five days before (a weekend, a holiday). None when there is none; never one from after the day, never a guess."""
        want = datetime.date.fromisoformat(day)
        for back in range(OLDEST_DAYS + 1):
            d = (want - datetime.timedelta(days=back)).isoformat(); r = self.day(d)
            if r:
                if frm not in r or to not in r or frm not in CURRENCIES or to not in CURRENCIES:
                    return None
                f = r[to] / r[frm] * Fraction(10) ** (CURRENCIES[to] - CURRENCIES[frm])
                return {"num": f.numerator, "den": f.denominator, "day": d, "source": "European Central Bank"}
        return None
