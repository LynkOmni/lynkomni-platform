"""Partners of LynkMotion and LynkGuard (NEW UPDATE 1, owner approved 2026-11-10, master blueprint section 49 M).

The shared location core of LynkMotion, LynkTrace, LynkGuard and LynkSentry (LOCATION UPDATE, 2026-11-26; LynkGPS retired) needs no partner: the phone is the tracker, maps are LynkOmni's own, and the
service "movement" works in every country. Only these parts need a licensed partner per country, each behind its interface with a
working sandbox, and each stays "Coming to your country soon." until its partner is signed (providers/registry.v1.json):

- vehicle_data: connected-car data from a carmaker or its licensed data partner, only with the owner's consent;
- monitoring: a 24/7 monitoring centre that watches LynkGuard Max alerts, only with the owner's consent;
- transport_data: licensed ship-position and flight-status data;
- satellite: satellite messaging for SOS and trackers where there is no network;
- iot_sim: data plans for trackers, seals and sensors bought on demand.
- weather_data: wind and wave forecasts for a voyage or a flight (LOCATION UPDATE, section 7B);
- official_warnings: flood, storm, fire and other warnings from national services, for LynkSentry (section 7B);
- drone_zones: official no-fly and restricted zones for drones (LOCATION UPDATE, section 7B).
- vehicle_register: is a vehicle in the business's name and not reported stolen (CHECK UPDATE, section 7B; services/vehicle_checks.py).

Rules every adapter keeps: no adapter ever returns or stores a customer's position; a partner answer is a fact only when the
partner confirms it; nothing here moves money; and LynkSentry never contacts police by itself (the owner sends the report pack).
"""


class VehicleDataProvider:
    """Connected-car data (ignition, motion, odometer, alerts) for a vehicle whose owner consented."""
    def link(self, vehicle_ref, owner_consent_id):
        raise NotImplementedError

    def unlink(self, link_id):
        raise NotImplementedError

    def readings(self, link_id):
        """The vehicle's own positions as the maker's JSON, and how its fields are named (core/tracker_in.py source "fields")."""
        raise NotImplementedError


class SandboxVehicleData(VehicleDataProvider):
    """SANDBOX: no carmaker is connected yet; a link is refused without consent and answered "sandbox" otherwise."""
    def __init__(self):
        self.links = set()

    def link(self, vehicle_ref, owner_consent_id):
        if not owner_consent_id:
            return {"ok": False, "reason": "consent_missing"}
        self.links.add(f"sandbox-{vehicle_ref}")
        return {"ok": True, "link_id": f"sandbox-{vehicle_ref}", "status": "sandbox"}

    def unlink(self, link_id):
        self.links.discard(link_id)
        return {"ok": True, "link_id": link_id, "status": "sandbox"}

    def readings(self, link_id):
        if link_id not in self.links:
            raise PermissionError("the owner's link has ended")
        return ('[{"at":"2026-12-24T08:15:30Z","pos":{"lat":-1.944,"lon":30.0619},"kmh":42.5,"ignition":true}]',
                {"names": {"lat": "pos.lat", "lon": "pos.lon", "t": "at", "speed": "kmh", "engine_on": "ignition"}, "speed": "kmh", "time": "iso"})


class MonitoringCentre:
    """A licensed 24/7 monitoring centre that receives LynkGuard alerts the owner chose to share."""
    def hand_over(self, incident_id, alert_kind, owner_consent_id):
        raise NotImplementedError


class SandboxMonitoring(MonitoringCentre):
    """SANDBOX: accepts the hand-over and answers that a person will call the owner; never contacts police."""
    def hand_over(self, incident_id, alert_kind, owner_consent_id):
        if not owner_consent_id:
            return {"ok": False, "reason": "consent_missing"}
        return {"ok": True, "incident_id": incident_id, "next": "partner_calls_owner", "status": "sandbox"}


class TransportData:
    """Licensed ship-position and flight-status data for a journey leg (never a person's position)."""
    def leg_status(self, mode, carrier_ref):
        raise NotImplementedError

    def around(self, kind, south, west, north, east):
        """What ships ("vessel") or aircraft ("aircraft") broadcast about themselves inside a box, satellites included, as
        (source, text) for core/broadcasts.py. It is shown live and never kept."""
        raise NotImplementedError


class SandboxTransportData(TransportData):
    """SANDBOX: a fixed, clearly labelled sample status for road, rail, sea or air."""
    MODES = ("road", "rail", "sea", "air")

    def leg_status(self, mode, carrier_ref):
        if mode not in self.MODES:
            raise ValueError(f"unknown mode {mode}")
        return {"mode": mode, "carrier_ref": carrier_ref, "step": "on_the_way", "status": "sandbox"}

    def around(self, kind, south, west, north, east):
        if kind not in ("vessel", "aircraft") or not all(isinstance(x, int) for x in (south, west, north, east)) or south >= north or west >= east:
            raise ValueError("a kind and a box in whole micro-degrees")
        lat, lon = (south + north) // 2, (west + east) // 2
        if kind == "aircraft":
            return "aircraft_json", '{"aircraft":[{"hex":"000001","flight":"SAMPLE","alt_baro":10000,"gs":250,"track":90,"lat":%d.%06d,"lon":%d.%06d}]}' % (*divmod(abs(lat), 10**6), *divmod(abs(lon), 10**6)) if lat >= 0 and lon >= 0 else '{"aircraft":[]}'
        return "ais", "!AIVDM,1,1,,B,177KQJ5000G?tO`K>RA1wUbN0TKH,0*5C"


class SatelliteMessaging:
    """Short satellite messages (SOS, a tracker's last report) where no network exists."""
    def send(self, device_id, kind, size_bytes):
        raise NotImplementedError


class SandboxSatellite(SatelliteMessaging):
    """SANDBOX: refuses anything over the short-message size and anything that is not SOS or a report."""
    MAX_BYTES = 160

    def send(self, device_id, kind, size_bytes):
        if kind not in ("sos", "last_report", "alert"):
            return {"ok": False, "reason": "kind_not_allowed"}
        if size_bytes > self.MAX_BYTES:
            return {"ok": False, "reason": "too_long"}
        return {"ok": True, "device_id": device_id, "status": "sandbox"}


class IotSim:
    """Data plans for trackers, seals and sensors bought on demand."""
    def activate(self, device_id, plan):
        raise NotImplementedError


class SandboxIotSim(IotSim):
    """SANDBOX: activates a labelled sample plan; real plans and prices come from the partner."""
    def activate(self, device_id, plan):
        return {"ok": True, "device_id": device_id, "plan": plan, "status": "sandbox"}


class WeatherData:
    """Wind and wave forecasts along a planned way, hour by hour, for LynkMotion Sea and Air. Whole numbers only: seconds,
    millimetres a second and millimetres. The answer always carries its source and the time it was made; LynkMotion reads it
    against the owner's own limits and never calls anything safe. LynkMap asks for the rain (MAP 46) at places of a way, in
    thousandths of a millimetre for each hour: only places and hours are asked about, never a person or a vehicle."""
    def forecast(self, way, from_t, to_t):
        raise NotImplementedError

    def rain(self, places, from_t, to_t):
        raise NotImplementedError


class SandboxWeather(WeatherData):
    """SANDBOX: a calm, clearly labelled sample for each hour asked about; a real forecast comes only from the partner."""
    MAX_HOURS = 72

    def forecast(self, way, from_t, to_t):
        if not way or to_t <= from_t:
            return {"ok": False, "reason": "nothing_asked"}
        if any(not (isinstance(a, int) and isinstance(b, int) and abs(a) <= 90_000_000 and abs(b) <= 180_000_000) for a, b in way):
            return {"ok": False, "reason": "place"}
        hours = min(self.MAX_HOURS, (to_t - from_t + 3599) // 3600)
        return {"ok": True, "source": "Sample", "made": from_t, "status": "sandbox",
                "hours": [{"t": from_t + h * 3600, "wind_mms": 4000, "wave_mm": 500} for h in range(hours + 1)]}

    def rain(self, places, from_t, to_t):
        if not places or to_t <= from_t:
            return {"ok": False, "reason": "nothing_asked"}
        if any(not (isinstance(a, int) and isinstance(b, int) and abs(a) <= 90_000_000 and abs(b) <= 180_000_000) for a, b in places):
            return {"ok": False, "reason": "place"}
        first = from_t - from_t % 3600; hours = min(self.MAX_HOURS, (to_t - first + 3599) // 3600)
        return {"ok": True, "source": "Sample", "made": from_t, "status": "sandbox",
                "cells": [{"at": [a, b], "hours": [{"t": first + h * 3600, "um": 2000 if h < 2 else 0} for h in range(hours)]} for a, b in places]}


class DroneZones:
    """Official no-fly and restricted zones for drones inside a box, with their heights and times. The answer always carries
    its source and the time it was made; LynkMotion says "in a zone", "none known" or "unknown", never "allowed"."""
    def zones(self, south, west, north, east):
        raise NotImplementedError


class SandboxDroneZones(DroneZones):
    """SANDBOX: one clearly labelled sample zone in the middle of the box asked about; real zones come only from the partner."""
    def zones(self, south, west, north, east):
        if not all(isinstance(x, int) for x in (south, west, north, east)) or south >= north or west >= east:
            return {"ok": False, "reason": "box"}
        return {"ok": True, "source": "Sample", "made": 0, "status": "sandbox",
                "zones": [{"id": "sample-1", "name": "Sample zone", "from_m": 0, "to_m": 120, "starts": None, "ends": None,
                           "zone": {"shape": "circle", "lat": (south + north) // 2, "lon": (west + east) // 2, "radius_m": 500}}]}


class OfficialWarnings:
    """Warnings of national services in the open Common Alerting Protocol. The answer is the messages as they were published;
    core/hazards.py reads them. Nothing about who asks, or where their places are, is ever sent: a whole country is asked for."""
    def messages(self, country, since_t):
        raise NotImplementedError


class SandboxWarnings(OfficialWarnings):
    """SANDBOX: one clearly labelled sample flood warning; real ones come only from the official services."""
    def messages(self, country, since_t):
        if not (isinstance(country, str) and len(country) == 2 and isinstance(since_t, int) and since_t >= 0):
            return {"ok": False, "reason": "country"}
        import datetime as dt
        at = lambda s: dt.datetime.fromtimestamp(since_t + s, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00")  # noqa: E731
        return {"ok": True, "status": "sandbox", "messages": [
            f'<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>sample-1</identifier><sender>sample@example.org</sender><sent>{at(0)}</sent>'
            "<status>Actual</status><msgType>Alert</msgType><scope>Public</scope><info><language>en</language><category>Met</category><event>Flood</event>"
            f"<severity>Severe</severity><effective>{at(0)}</effective><expires>{at(14400)}</expires><senderName>Sample weather service</senderName>"
            "<headline>Flood warning</headline><instruction>Move to higher ground.</instruction><area><areaDesc>Sample area</areaDesc><circle>0,0 5</circle></area></info></alert>"]}


class TrafficData:
    """Live speeds from a traffic partner (MAP): asked about an area and roads, never about a person or a vehicle. The answer gives whole
    millimetres a second for each road and direction with its source and time; services/map_cloud.py keeps LynkOmni's own speeds first."""
    def speeds(self, south, west, north, east, roads, now):
        raise NotImplementedError


class SandboxTraffic(TrafficData):
    """SANDBOX: a clearly labelled slow sample speed for each road asked about; real speeds come only from the partner."""
    def speeds(self, south, west, north, east, roads, now):
        if not all(isinstance(x, int) for x in (south, west, north, east)) or south >= north or west >= east:
            return {"ok": False, "reason": "box"}
        return {"ok": True, "source": "Sample", "made": now, "status": "sandbox", "speeds": [{"road": r, "on": True, "mms": 4_000} for r in roads]}


class VehicleRegister:
    """An official vehicle register, or a licensed partner of it (CHECK UPDATE, blueprint 117): is this vehicle in this business's
    name, and is it reported stolen. The answer is yes, no or not known, never the owner's name, address or number. The vehicle's
    and the business's own numbers go only as vault references."""
    def ask(self, lover, country, vehicle_ref, holder_ref):
        raise NotImplementedError


class SandboxVehicleRegister(VehicleRegister):
    """SANDBOX: accepts the question and answers "pending"; the register's answer is written by the cloud alone, never claimed here."""
    def ask(self, lover, country, vehicle_ref, holder_ref):
        if not (lover and vehicle_ref and holder_ref):
            return {"ok": False, "reason": "nothing_asked"}
        return {"ok": True, "lover": lover, "state": "pending", "status": "sandbox"}
