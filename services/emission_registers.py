"""Two official vehicle registers behind services/gate_partners.py EmissionRegister (GATE UPDATE 90; section 9), ready for the day they are switched
on through the Partner Hub: the Dutch register's open data and the British vehicle enquiry service. Only the emission class is kept of an answer:
never the make, the colour, the tax or anything else about the vehicle, and nothing here can say whose it is. A class nobody gives is unknown, never
guessed. The plate is only in the question itself, never in a log, an error or an answer.

Shapes checked on 26 December 2026: the British one against its public description; the Dutch one against its public dataset (8ys7-d773). The Test
call in the Partner Hub proves both again before a country goes live. The network is a transport handed in, so tests never leave the machine."""
import json
import urllib.parse

from providers.connect import urllib_transport
from services.gate_partners import EmissionRegister, euro_class

RANK = ("zero", "low", "standard", "high")


def plain(plate):
    """A plate as registers take it: capitals and digits only."""
    return "".join(c for c in plate.upper() if c.isalnum() and c.isascii()) if isinstance(plate, str) else ""


class _Register(EmissionRegister):
    country, name = "", ""

    def __init__(self, key=None, transport=None):
        self._key, self._send = key, transport or urllib_transport            # key: a function that reads it from the secret store at the moment of the call

    def ask(self, country, plate):
        p = plain(plate)
        if country != self.country:
            return {"ok": False, "reason": "another_country"}
        if not 2 <= len(p) <= 12:
            return {"ok": False, "reason": "nothing_asked"}
        try:
            status, _, body = self._send(*self._question(p))
        except OSError:
            return {"ok": False, "reason": "no_answer"}
        if status == 429 or status >= 500:
            return {"ok": False, "reason": "try_later"}
        if status in (401, 403):
            return {"ok": False, "reason": "keys_refused"}
        try:
            data = json.loads(body or b"null") if status < 300 else None
        except ValueError:
            return {"ok": False, "reason": "no_answer"}
        return {"ok": True, "emission": self._class(data) if data else "unknown", "source": self.name}


class DutchRegister(_Register):
    """Open data: free, no key needed (an app token only lifts the shared limit). A vehicle with two fuels has two lines; the dirtier one counts, and
    a plug-in car is therefore never taken for an electric one."""
    country, name = "NL", "RDW"

    def _question(self, p):
        q = urllib.parse.urlencode({"kenteken": p, "$select": "brandstof_omschrijving,uitlaatemissieniveau,emissiecode_omschrijving"})
        h = {"Accept": "application/json", **({"X-App-Token": self._key()} if self._key else {})}
        return "GET", f"https://opendata.rdw.nl/resource/8ys7-d773.json?{q}", h, None

    def _class(self, rows):
        got = [euro_class(r.get("uitlaatemissieniveau") or r.get("emissiecode_omschrijving"), r.get("brandstof_omschrijving")) for r in rows if isinstance(r, dict)] if isinstance(rows, list) else []
        return "unknown" if not got or "unknown" in got else max(got, key=RANK.index)


class BritishRegister(_Register):
    """A key is needed, two questions a second at first. A plate it does not know (404) is unknown."""
    country, name = "GB", "DVLA"

    def __init__(self, key, transport=None, env="live"):
        super().__init__(key, transport)
        self._base = {"live": "https://driver-vehicle-licensing.api.gov.uk", "test": "https://uat.driver-vehicle-licensing.api.gov.uk"}[env]

    def _question(self, p):
        return "POST", f"{self._base}/vehicle-enquiry/v1/vehicles", {"Accept": "application/json", "Content-Type": "application/json", "x-api-key": self._key()}, json.dumps({"registrationNumber": p}).encode()

    def _class(self, v):
        fuel = str(v.get("fuelType") or "") if isinstance(v, dict) else ""
        return euro_class(v.get("euroStatus"), fuel) if isinstance(v, dict) else "unknown"
