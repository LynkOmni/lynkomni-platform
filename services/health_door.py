"""The one door through which a health device asks the cloud (MED, blueprint section 121).

A device joins with a code that its owner or clinical lead makes: it works once and ten minutes. From then on the device's own key, whose
private half never leaves it, opens a session (identity/device_session.py), and every request is signed over its address, its time, a
number used once and the fingerprint of its body, so nothing can be copied, changed on the way or sent a second time. Each kind of device
has its own short list of things it may ask, each member of staff only what their role allows, checked again by the service that answers.
The cloud trusts the tablet for who typed their PIN, as it does for every entry of the record; so a lost tablet is ended at once with
end_device. Answers name a reason by one plain word. What was asked is counted by day, never written down."""
import hashlib
import json
import logging
import secrets
import uuid
from datetime import datetime, timezone

from core.secrethash import lookup_digest
from identity.device_session import PROOF_WINDOW_S, Sessions
from identity.offline import signature_ok

PATH = "/health/door/"
CODE_S, LONGEST, A_MINUTE = 600, 2_000_000, 240
GUESSES, GUESS_S = 5, 600                                     # wrong emergency codes from one device before it has to wait
LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ"
WORDS = {"role", "not_shared", "device", "answer", "unknown", "reason", "name", "note", "wait", "device_itself"}


def address(what, body):
    """What the device signs: the call and the fingerprint of the exact bytes it sends."""
    return f"{PATH}{what}?body={hashlib.sha256(body.encode()).hexdigest()}"


class HealthDoor:
    def __init__(s, platform):
        s.p, s.db, s.sessions = platform, platform.c.store.db, Sessions()
        s._seen, s._calls, s._wrong = {}, {}, {}
        s.db.executescript("""
        create table if not exists hd_codes(code text primary key, place text, kind text, by text, name text, ends integer);
        create table if not exists hd_keys(device text primary key, place text, key text unique, name text, seen integer);
        create table if not exists hd_count(device text, day text, what text, outcome text, n integer, primary key(device, day, what, outcome));""")
        h, a, l = (lambda: platform.health), (lambda: platform.health_auto), (lambda: platform.health_links)
        staff, both = ("staff",), ("staff", "kiosk")
        s.calls = {                                            # what: (which devices, the fields it takes, the service that answers)
            "take": (both, {"entries": list}, lambda d, t, x: h().take(d["id"], x["entries"], now=t)),
            "give": (staff, {"after": int}, lambda d, t, x: h().give(d["id"], x["after"], now=t)),
            "rules": (both, {}, lambda d, t, x: h().rules_for(d["id"], now=t)),
            "hand_name": (both, {"p": str, "name": str, "born": str}, lambda d, t, x: h().hand_name(d["id"], x["p"], x["name"], x["born"], now=t)),
            "names": (staff, {}, lambda d, t, x: h().names(d["id"], now=t)),
            "asides": (staff, {"by": str}, lambda d, t, x: h().set_aside(d["place"], x["by"], now=t)),
            "settle": (staff, {"by": str, "ref": str, "take_in": bool}, lambda d, t, x: h().settle_aside(d["place"], x["by"], x["ref"], x["take_in"], now=t)),
            "person_code": (staff, {"by": str, "p": str}, lambda d, t, x: h().person_code(d["place"], x["by"], x["p"], now=t)),
            "elsewhere": (staff, {"by": str, "p": str}, lambda d, t, x: h().from_elsewhere(d["place"], x["by"], x["p"], now=t)),
            "emergency": (staff, {"by": str, "code": str, "why": str}, s._emergency),
            "tasks": (staff, {"by": str}, lambda d, t, x: a().tasks(d["place"], x["by"], t)),
            "finish": (staff, {"by": str, "task": str, "note": str}, lambda d, t, x: a().finish(d["place"], x["by"], x["task"], x["note"], t)),
            "devices": (staff, {"by": str}, lambda d, t, x: s.devices(d["place"], x["by"], now=t)),
            "device_invite": (staff, {"by": str, "kind": str, "name": str}, lambda d, t, x: s.invite(d["place"], x["by"], x["kind"], x["name"], now=t)),
            "device_end": (staff, {"by": str, "device": str}, lambda d, t, x: s.end(d, x["by"], x["device"], t)),
            "links": (staff, {"by": str}, lambda d, t, x: l().overview(d["place"], x["by"], now=t)),
            "link_switch": (staff, {"by": str, "link": str, "on": bool}, lambda d, t, x: l().switch(d["place"], x["by"], x["link"], x["on"], now=t)),
            "link_pair": (staff, {"by": str, "kind": str, "theirs": str, "ours": str}, lambda d, t, x: l().pair(d["place"], x["by"], x["kind"], x["theirs"], x["ours"], now=t)),
            "link_not": (staff, {"by": str, "kind": str, "theirs": str}, lambda d, t, x: l().not_ours(d["place"], x["by"], x["kind"], x["theirs"], now=t)),
            "link_undo": (staff, {"by": str, "kind": str, "theirs": str}, lambda d, t, x: l().unpair(d["place"], x["by"], x["kind"], x["theirs"], now=t)),
        }

    def _t(s, now):
        return int(s.p.health.now() if now is None else now)

    # ---- a device joins
    def invite(s, place, by, kind, name="", now=None):
        """name says where the device stands, such as "Room 2"; it is for the place's own list only."""
        t, name = s._t(now), " ".join(name.split())
        if len(name) > 40:
            raise ValueError("name")
        if kind not in ("staff", "kiosk"):
            raise ValueError("unknown kind of device")
        if s.p.health.role_at(place, by, t) not in ("owner", "clinical_lead"):
            raise PermissionError("role")
        code = "".join(secrets.choice(LETTERS) for _ in range(10))
        s.db.execute("delete from hd_codes where ends<=?", (t,))
        s.db.execute("insert into hd_codes values(?,?,?,?,?,?)", (lookup_digest(code), place, kind, by, name, t + CODE_S))
        s.db.commit()
        return code

    def _join(s, x, t):
        if set(x) != {"code", "key", "sig"} or not all(isinstance(v, str) for v in x.values()) or not signature_ok(x["key"], {"what": "join", "code": x["code"]}, x["sig"]):
            raise PermissionError("not_this_device")          # the device shows that it holds the private half
        c = lookup_digest(x["code"].replace(" ", "").replace("-", "").upper())
        r = s.db.execute("select place, kind, by, name from hd_codes where code=? and ends>?", (c, t)).fetchone()
        if not r:
            raise KeyError("unknown")
        s.db.execute("delete from hd_codes where code=?", (c,))
        device = f"hd-{uuid.uuid4().hex}"
        code = s.p.health.add_device(r[0], device, r[1], r[2], now=t)      # refused when who made the code has left meanwhile
        s.db.execute("insert into hd_keys values(?,?,?,?,?)", (device, r[0], x["key"], r[3], t))
        s.db.commit()
        return {"device": device, "code": code, "kind": r[1]}

    def _hello(s, x, t):
        """The device shows its key and gets a session. A clock that is wrong is told the right time instead of being shut out."""
        if set(x) != {"device", "ts", "nonce", "sig"} or not isinstance(x["ts"], int) or not all(isinstance(x[k], str) for k in ("device", "nonce", "sig")):
            raise ValueError("not_right")
        if abs(t - x["ts"]) > PROOF_WINDOW_S:
            raise PermissionError("proof_too_old")
        r = s.db.execute("select key from hd_keys where device=?", (x["device"],)).fetchone()
        s._seen = {k: e for k, e in s._seen.items() if e > t}
        if not r or not signature_ok(r[0], {"what": "hello", "device": x["device"], "ts": x["ts"], "nonce": x["nonce"]}, x["sig"]):
            raise PermissionError("not_this_device")
        if x["nonce"] in s._seen:
            raise PermissionError("proof_replayed")
        s._seen[x["nonce"]] = t + 2 * PROOF_WINDOW_S
        s._connected(x["device"], t)
        s.db.execute("update hd_keys set seen=? where device=?", (t, x["device"]))
        return {"token": s.sessions.start(x["device"], r[0], now=t)}

    def _connected(s, device, t):
        try:
            return {"id": device, **s.p.health._device(device, t)}
        except PermissionError:
            raise PermissionError("device") from None

    # ---- one request
    def handle(s, what, body, token="", ts=0, nonce="", sig="", now=None):
        """(status, answer). body is the exact text that arrived; everything else comes from the request's headers."""
        t, device = s._t(now), None
        try:
            if len(body.encode()) > LONGEST:
                raise ValueError("too_big")
            try:
                x = json.loads(body)
            except ValueError:
                raise ValueError("not_right") from None
            if not isinstance(x, dict):
                raise ValueError("not_right")
            if what in ("join", "hello"):
                return 200, {"ok": s._join(x, t) if what == "join" else s._hello(x, t)}
            if type(ts) is not int or not all(isinstance(v, str) and len(v) <= 200 for v in (token, nonce, sig)):
                raise ValueError("not_right")
            r = s.sessions.check(token, "POST", address(what, body), ts, nonce, sig, now=t)
            if not r["ok"]:
                return 401, {"why": r["why"], "now": t}
            device = r["person"]
            d = s._connected(device, t)
            s._pace(device, t)
            c = s.calls.get(what)
            if c is None:
                raise KeyError("unknown")
            if d["kind"] not in c[0]:
                raise PermissionError("device")
            if set(x) != set(c[1]) or any(type(x[k]) is not v for k, v in c[1].items()):
                raise ValueError("not_right")
            s.db.execute("update hd_keys set seen=? where device=?", (t, device))
            out = c[2](d, t, x)
            status, answer = 200, {"ok": out}
        except PermissionError as e:
            w = str(e.args[0]) if e.args else ""
            proof = w in ("not_this_device", "proof_too_old", "proof_replayed")
            status, answer = 401 if proof else 429 if w == "wait" else 403, {"why": w if proof or w in WORDS else "role", "now": t}
        except KeyError:
            status, answer = 404, {"why": "unknown"}
        except ValueError as e:
            w = str(e.args[0]) if e.args else ""
            status, answer = 400, {"why": w if w in WORDS | {"too_big"} else "not_right"}
        except Exception:                                      # noqa: BLE001 - ours, never the person's; the log has a number and no content
            ref = secrets.token_hex(4)
            logging.getLogger("lynkomni.health").error("the health door failed, number %s, call %s", ref, what if what in s.calls else "other")
            status, answer = 500, {"why": "ours", "ref": ref}
        if device:
            s.db.execute("insert into hd_count values(?,?,?,?,1) on conflict(device, day, what, outcome) do update set n=n+1",
                         (device, datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d"), what if what in s.calls else "other", "ok" if status == 200 else answer["why"]))
        s.db.commit()
        return status, answer

    def _pace(s, device, t):
        m, n = s._calls.get(device, (0, 0))
        n = n + 1 if m == t // 60 else 1
        s._calls[device] = (t // 60, n)
        if n > A_MINUTE:
            raise PermissionError("wait")

    def _emergency(s, d, t, x):
        """A wrong code may be a slip; many are guessing. After five the device waits ten minutes, and the paper card still helps meanwhile."""
        wrong = [w for w in s._wrong.get(d["id"], []) if w > t - GUESS_S]
        if len(wrong) >= GUESSES:
            raise PermissionError("wait")
        try:
            return s.p.health.emergency(d["place"], x["by"], x["code"], x["why"], now=t)
        except KeyError:
            s._wrong[d["id"]] = [*wrong, t]
            raise

    # ---- for the owner
    def end(s, d, by, device, t):
        """A lost, sold or broken device. The one in somebody's hands is never ended from itself, so nobody shuts themselves out by a slip."""
        if device == d["id"]:
            raise PermissionError("device_itself")
        if device not in {x["device"] for x in s.devices(d["place"], by, now=t)}:
            raise KeyError("unknown")
        s.p.health.end_device(d["place"], device, by, now=t)

    def devices(s, place, by, now=None):
        t = s._t(now)
        if s.p.health.role_at(place, by, t) not in ("owner", "clinical_lead"):
            raise PermissionError("role")
        return [{"device": r[0], "kind": r[1], "since": r[2], "seen": r[3], "name": r[4], "code": r[5]} for r in
                s.db.execute("select d.device, d.kind, d.starts, k.seen, k.name, d.code from hc_devices d join hd_keys k on k.device=d.device where d.place=? and (d.ends is null or d.ends>?) order by d.starts, d.code", (place, t))]

