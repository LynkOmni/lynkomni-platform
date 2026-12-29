"""The open language chargers speak, OCPP 1.6 (JSON) and 2.0.1 (STATION UPDATE, blueprint 88.5): what a charger says becomes the plain facts
LynkStation's chargers work with (ts/src/stationcharge.ts, core/station.py), and what the station wants becomes a message the charger
understands. No partner is needed: any charger that keeps the open standard connects.

A charger's own meter is only read, in whole watt-hours; a value that is not whole is cut down to what was certainly given, never up. What a
charger recorded while it had no network comes later with its own times and counts once, also when it is said again. A charge that already
happened is always taken in, even when its card turns out to be unknown: the energy was given. One question is asked at a time, as the
standard wants, and the emergency stop goes before everything else that waits."""
import datetime
import json
import re

VERSIONS = ("ocpp1.6", "ocpp2.0.1")
ENERGY = "Energy.Active.Import.Register"
MOST = 200_000                      # a message is never larger
ANSWER_S = 30
STATES16 = {"Available": "free", "Preparing": "plugged_in", "Charging": "charging", "SuspendedEV": "charging", "SuspendedEVSE": "waiting_power", "Finishing": "idle", "Reserved": "reserved", "Unavailable": "out_of_order", "Faulted": "out_of_order"}
STATES201 = {"Available": "free", "Occupied": "plugged_in", "Reserved": "reserved", "Unavailable": "out_of_order", "Faulted": "out_of_order"}


def when(text):
    """Seconds since 1970 from the standard's own time, or None."""
    try:
        t = datetime.datetime.fromisoformat(str(text).replace("Z", "+00:00"))
    except ValueError:
        return None
    return int((t if t.tzinfo else t.replace(tzinfo=datetime.timezone.utc)).timestamp())


def said(t):
    return datetime.datetime.fromtimestamp(t, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def watt_hours(value, unit="Wh", ten=0):
    """Whole watt-hours from the text of a meter value, cut down; None when it is no number of energy."""
    m = re.fullmatch(r"(\d{1,12})(?:\.(\d{1,12}))?(?:[eE]\+?(\d))?", str(value).strip())
    if not m or unit not in ("Wh", "kWh") or not isinstance(ten, int) or not -9 <= ten <= 9:
        return None
    move = (3 if unit == "kWh" else 0) + ten + int(m[3] or 0); part = m[2] or ""
    digits, places = int(m[1] + part), len(part) - move
    return digits * 10 ** -places if places <= 0 else digits // 10 ** places


def energy(values, version):
    """The register's readings [(t, Wh)] in a list of meter values, in their own order; anything else a meter says is left out."""
    out = []
    for mv in values or []:
        t = when(mv.get("timestamp"))
        for s in mv.get("sampledValue") or []:
            if s.get("measurand", ENERGY) != ENERGY or s.get("phase") or s.get("location", "Outlet") != "Outlet":
                continue
            u = s.get("unitOfMeasure") or {} if version == "ocpp2.0.1" else {"unit": s.get("unit", "Wh")}
            w = watt_hours(s.get("value"), u.get("unit", "Wh"), int(u.get("multiplier", 0)))
            if t is not None and w is not None:
                out.append((t, w))
    return out


class ChargePoint:
    """One charger. hear(text, now) gives (what to answer, the facts); the station's own wishes wait in line and go out through next()."""

    def __init__(self, version, card_ok=lambda tag, t: "Accepted", first_id=1):
        if version not in VERSIONS:
            raise ValueError("a version LynkStation knows")
        self.v, self.card_ok, self.tx, self.seen = version, card_ok, {}, set()
        self.n, self.asked, self.line, self.last_id = 0, None, [], first_id - 1

    def keep(self):
        """What must outlive a restart: the charges and what was already said about them. Never a card."""
        return {"v": self.v, "last_id": self.last_id, "tx": [[i, {**x, "key": list(x["key"]) if isinstance(x["key"], tuple) else x["key"]}] for i, x in self.tx.items()], "seen": sorted(map(list, self.seen))}

    def back(self, kept):
        self.last_id = kept["last_id"]; self.seen = {tuple(x) for x in kept["seen"]}
        self.tx = {i: {**x, "key": tuple(x["key"]) if isinstance(x["key"], list) else x["key"], "last": tuple(x["last"])} for i, x in kept["tx"]}
        return self

    # ---- what the charger says ----------------------------------------------------------------------------------------------------
    def hear(self, text, now):
        if len(text) > MOST:
            return None, []
        try:
            m = json.loads(text, parse_float=str)
            kind, mid = m[0], m[1]
            if kind not in (2, 3, 4) or not isinstance(mid, str) or len(mid) > 36:
                raise ValueError
        except (ValueError, TypeError, IndexError, KeyError, RecursionError):
            return None, []                                                                     # nothing that can be answered
        if kind != 2:
            return None, self._answered(mid, kind == 3, m[2] if len(m) > 2 else None, now)
        action, p = (m[2], m[3]) if len(m) == 4 and isinstance(m[2], str) and isinstance(m[3], dict) else (None, None)
        fn = getattr(self, f"_{action}", None) if action and re.fullmatch(r"[A-Z][A-Za-z]{2,40}", action) else None
        if fn is None:
            return self._no(mid, "NotImplemented" if action else "FormationViolation" if self.v == "ocpp1.6" else "FormatViolation"), []
        try:
            back, facts = fn(p, now)
        except (KeyError, TypeError, ValueError, AttributeError):
            return self._no(mid, "FormationViolation" if self.v == "ocpp1.6" else "FormatViolation"), []
        return json.dumps([3, mid, back], separators=(",", ":")), facts

    @staticmethod
    def _no(mid, code):
        return json.dumps([4, mid, code, "", {}], separators=(",", ":"))

    def _card(self, tag, t):
        r = self.card_ok(tag, t)
        return r if r in ("Accepted", "Blocked", "Expired", "Invalid", "ConcurrentTx") else "Invalid"

    def _BootNotification(self, p, now):
        box = p if self.v == "ocpp1.6" else p["chargingStation"]
        name = (box.get("chargePointVendor") or box.get("vendorName"), box.get("chargePointModel") or box.get("model"))
        return {"currentTime": said(now), "interval": 300, "status": "Accepted"}, [{"kind": "here", "t": now, "maker": str(name[0])[:50], "model": str(name[1])[:50]}]

    def _Heartbeat(self, p, now):
        return {"currentTime": said(now)}, [{"kind": "alive", "t": now}]

    def _StatusNotification(self, p, now):
        if self.v == "ocpp1.6":
            n, state = p["connectorId"], STATES16[p["status"]]
        else:
            n, state = p["evseId"], STATES201[p["connectorStatus"]]
        if type(n) is not int or n < 0:
            raise ValueError
        code = p.get("errorCode", "NoError")
        return {}, [{"kind": "state", "t": when(p.get("timestamp")) or now, "point": n, "state": state, "fault": None if code == "NoError" else str(code)[:50]}] if n else []

    def _Authorize(self, p, now):
        ok = self._card(p["idTag"] if self.v == "ocpp1.6" else p["idToken"]["idToken"], now)
        return {"idTagInfo" if self.v == "ocpp1.6" else "idTokenInfo": {"status": ok}}, []

    def _StartTransaction(self, p, now):
        n, t, w = p["connectorId"], when(p["timestamp"]), p["meterStart"]
        if type(n) is not int or n < 1 or t is None or type(w) is not int or w < 0:
            raise ValueError
        ok, key = self._card(p["idTag"], t), ("start", n, t, w)
        old = next((i for i, x in self.tx.items() if x["key"] == key), None)
        if old is not None:                                                                    # said again after a lost answer: the same charge
            return {"transactionId": old, "idTagInfo": {"status": ok}}, []
        self.last_id += 1; i = self.last_id
        self.tx[i] = {"key": key, "point": n, "last": (t, w), "on": True}
        return {"transactionId": i, "idTagInfo": {"status": ok}}, [{"kind": "start", "t": t, "point": n, "charge": str(i), "wh": w, "card": p["idTag"], "card_ok": ok == "Accepted"}]

    def _readings(self, i, got):
        """Only what goes on: a register never goes back, and a reading that came already counts once."""
        x, out = self.tx.get(i), []
        for t, w in got if x else []:
            if t >= x["last"][0] and w >= x["last"][1] and (t, w) != x["last"]:
                x["last"] = (t, w); out.append({"kind": "meter", "t": t, "point": x["point"], "charge": str(i), "wh": w})
        return out

    def _MeterValues(self, p, now):
        return {}, self._readings(p.get("transactionId"), energy(p["meterValue"], self.v)) if self.v == "ocpp1.6" else []

    def _StopTransaction(self, p, now):
        i, t, w = p["transactionId"], when(p["timestamp"]), p["meterStop"]
        if t is None or type(w) is not int or w < 0:
            raise ValueError
        back = {"idTagInfo": {"status": self._card(p["idTag"], t)}} if p.get("idTag") else {}
        x = self.tx.get(i)
        if x is None:
            return back, [{"kind": "unknown_end", "t": t, "charge": str(i), "wh": w}]             # a person looks at it; it is never thrown away
        if not x["on"]:
            return back, []
        facts = self._readings(i, energy(p.get("transactionData"), self.v)); x["on"] = False
        return back, facts + [{"kind": "end", "t": max(t, x["last"][0]), "point": x["point"], "charge": str(i), "wh": max(w, x["last"][1]), "why": str(p.get("reason", "Local"))[:30]}]

    def _TransactionEvent(self, p, now):
        i, t, kind = p["transactionInfo"]["transactionId"], when(p["timestamp"]), p["eventType"]
        if t is None or kind not in ("Started", "Updated", "Ended") or not isinstance(i, str) or type(p["seqNo"]) is not int:
            raise ValueError
        tag = (p.get("idToken") or {}).get("idToken"); ok = self._card(tag, t) if tag else None
        back = {"idTokenInfo": {"status": ok}} if ok else {}
        if (i, p["seqNo"]) in self.seen:
            return back, []
        self.seen.add((i, p["seqNo"])); got = energy(p.get("meterValue"), self.v); facts = []
        if i not in self.tx:
            point = (p.get("evse") or {}).get("id")
            if type(point) is not int or point < 1:
                self.seen.discard((i, p["seqNo"])); raise ValueError
            w = got[0][1] if got else None
            self.tx[i] = {"key": i, "point": point, "last": (t, w if w is not None else 0), "on": True}
            facts.append({"kind": "start", "t": t, "point": point, "charge": i, "wh": w, "card": tag, "card_ok": ok == "Accepted"})      # wh None: its first reading is still to come
        elif tag:
            facts.append({"kind": "card", "t": t, "charge": i, "card": tag, "card_ok": ok == "Accepted"})
        facts += self._readings(i, got); x = self.tx[i]
        if kind == "Ended" and x["on"]:
            x["on"] = False
            facts.append({"kind": "end", "t": max(t, x["last"][0]), "point": x["point"], "charge": i, "wh": x["last"][1], "why": str(p["transactionInfo"].get("stoppedReason", "Local"))[:30]})
        return back, facts

    def _open(self, p, now):
        return {}, []
    _FirmwareStatusNotification = _DiagnosticsStatusNotification = _LogStatusNotification = _SecurityEventNotification = _NotifyReport = _NotifyEvent = _open

    # ---- what the station wants ---------------------------------------------------------------------------------------------------
    def ask(self, what, first=False, **o):
        """start (point, card, no), stop (charge), power (point, charge, watts), hold (point, no, card, until), let_go (no), shut or open_ (point)."""
        old = self.v == "ocpp1.6"; n = o.get("point"); token = lambda: {"idToken": o["card"], "type": "Central"}
        plan = lambda: {"chargingRateUnit": "W", "chargingSchedulePeriod": [{"startPeriod": 0, "limit": o["watts"]}]}
        if what == "power" and (type(o["watts"]) is not int or o["watts"] < 0):
            raise ValueError("whole watts")
        action, p = {
            "start": lambda: ("RemoteStartTransaction", {"connectorId": n, "idTag": o["card"]}) if old else ("RequestStartTransaction", {"evseId": n, "remoteStartId": o["no"], "idToken": token()}),
            "stop": lambda: ("RemoteStopTransaction", {"transactionId": int(o["charge"])}) if old else ("RequestStopTransaction", {"transactionId": o["charge"]}),
            "power": lambda: ("SetChargingProfile", {"connectorId": n, "csChargingProfiles": {"chargingProfileId": n, "transactionId": int(o["charge"]), "stackLevel": 0, "chargingProfilePurpose": "TxProfile", "chargingProfileKind": "Relative", "chargingSchedule": plan()}}) if old
            else ("SetChargingProfile", {"evseId": n, "chargingProfile": {"id": n, "stackLevel": 0, "chargingProfilePurpose": "TxProfile", "chargingProfileKind": "Relative", "transactionId": o["charge"], "chargingSchedule": [{"id": n, **plan()}]}}),
            "hold": lambda: ("ReserveNow", {"connectorId": n, "expiryDate": said(o["until"]), "idTag": o["card"], "reservationId": o["no"]}) if old else ("ReserveNow", {"id": o["no"], "expiryDateTime": said(o["until"]), "idToken": token(), "evseId": n}),
            "let_go": lambda: ("CancelReservation", {"reservationId": o["no"]}),
            "shut": lambda: ("ChangeAvailability", {"connectorId": n, "type": "Inoperative"} if old else {"evse": {"id": n}, "operationalStatus": "Inoperative"}),
            "open_": lambda: ("ChangeAvailability", {"connectorId": n, "type": "Operative"} if old else {"evse": {"id": n}, "operationalStatus": "Operative"}),
        }[what]()
        if what == "power":                                                                    # only the newest share counts
            self.line = [x for x in self.line if not (x[0] == "power" and x[3] == n)]
        self.n += 1; row = (what, action, p, n, f"s{self.n}")
        if first:
            self.line.insert(0, row)
        else:
            self.line.append(row)
        return row[4]

    def stop_all(self):
        """The emergency stop: everything that waits is dropped, and every running charge is stopped first of all."""
        self.line = []
        for i, x in self.tx.items():
            if x["on"]:
                self.ask("stop", charge=str(i))

    def next(self, now):
        """The next message to send, or None. A question without an answer after 30 seconds is given up."""
        if self.asked and now - self.asked[1] < ANSWER_S or not self.line:
            return None
        self.asked = (self.line.pop(0), now); _, action, p, _, mid = self.asked[0]
        return json.dumps([2, mid, action, p], separators=(",", ":"))

    def _answered(self, mid, ok, back, now):
        if not self.asked or self.asked[0][4] != mid:
            return []
        what, n = self.asked[0][0], self.asked[0][3]; self.asked = None
        return [{"kind": "answer", "t": now, "to": what, "point": n, "id": mid, "done": bool(ok) and isinstance(back, dict) and back.get("status", "Accepted") in ("Accepted", "Scheduled")}]
