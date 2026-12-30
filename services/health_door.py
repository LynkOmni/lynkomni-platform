"""The one door through which a health device asks the cloud (MED, blueprint section 121).

A device joins with a code that its owner or clinical lead makes: it works once and ten minutes. From then on the device's own key, whose
private half never leaves it, opens a session (identity/device_session.py), and every request is signed over its address, its time, a
number used once and the fingerprint of its body, so nothing can be copied, changed on the way or sent a second time. Each kind of device
has its own short list of things it may ask, each member of staff only what their role allows, checked again by the service that answers.
The cloud trusts the tablet for who typed their PIN, as it does for every entry of the record; so a lost tablet is ended at once with
end_device. Answers name a reason by one plain word. What was asked is counted by day, never written down."""
import base64
import binascii
import hashlib
import json
import logging
import secrets
import uuid
from datetime import datetime, timezone

from core import health_cloud as H
from core.secrethash import lookup_digest
from identity.device_session import PROOF_WINDOW_S, Sessions
from identity.offline import signature_ok

PATH, MINE = "/health/door/", "person:"
CODE_S, LONGEST, A_MINUTE = 600, 2_000_000, 240
GUESSES, GUESS_S = 5, 600                                     # wrong emergency codes from one device before it has to wait
LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ"
WORDS = {"role", "not_shared", "device", "answer", "unknown", "reason", "name", "note", "wait", "device_itself", "licence", "not_connected", "another_person", "changed", "private", "amount", "lines", "state", "not_theirs", "nothing", "decides_alone", "needs_an_end", "code", "needs_a_yes", "language", "sound"}


def address(what, body):
    """What the device signs: the call and the fingerprint of the exact bytes it sends."""
    return f"{PATH}{what}?body={hashlib.sha256(body.encode()).hexdigest()}"


def _short(person):
    """A person in the counts: never who it is."""
    return hashlib.sha256(f"health-door|{person}".encode()).hexdigest()[:16]


class HealthDoor:
    def __init__(s, platform):
        s.p, s.db, s.sessions = platform, platform.c.store.db, Sessions()
        s._seen, s._calls, s._wrong, s._account = {}, {}, {}, {}
        s.db.executescript("""
        create table if not exists hd_codes(code text primary key, place text, kind text, by text, name text, ends integer);
        create table if not exists hd_keys(device text primary key, place text, key text unique, name text, seen integer);
        create table if not exists hd_count(device text, day text, what text, outcome text, n integer, primary key(device, day, what, outcome));""")
        h, a, l = (lambda: platform.health), (lambda: platform.health_auto), (lambda: platform.health_links)
        me = lambda d, x: h().holder(d["place"], x["who"])       # the person's own record, or a child's that they hold
        staff, both, desk, any_, own = ("staff",), ("staff", "kiosk"), ("desk",), ("staff", "desk"), ("person",)
        s.calls = {                                            # what: (which devices, the fields it takes, the service that answers)
            "take": (both, {"entries": list}, lambda d, t, x: h().take(d["id"], x["entries"], now=t)),
            "give": (staff, {"after": int}, lambda d, t, x: h().give(d["id"], x["after"], now=t)),
            "rules": (both, {}, lambda d, t, x: h().rules_for(d["id"], now=t)),
            "hand_name": (both, {"p": str, "name": str, "born": str}, lambda d, t, x: h().hand_name(d["id"], x["p"], x["name"], x["born"], now=t)),
            "names": (staff, {}, lambda d, t, x: h().names(d["id"], now=t)),
            "hand_details": (staff, {"by": str, "p": str, "details": dict}, lambda d, t, x: h().hand_details(d["id"], x["by"], x["p"], x["details"], now=t)),
            "pay_link": (staff, {"by": str, "p": str, "bill": str}, lambda d, t, x: h().desk_pay(d["id"], x["by"], x["p"], x["bill"], now=t)),
            "booked": (staff, {"by": str, "start": int, "until": int}, lambda d, t, x: h().booked(d["place"], x["by"], x["start"], x["until"], now=t)),
            "staff": (staff, {"by": str}, lambda d, t, x: h().staff(d["place"], x["by"], now=t)),
            "staff_set": (staff, {"by": str, "person": str, "role": str}, lambda d, t, x: h().staff_set(d["place"], x["by"], x["person"], x["role"], now=t)),
            "details": (staff, {"by": str}, lambda d, t, x: h().details(d["id"], x["by"], now=t)),
            "asides": (staff, {"by": str}, lambda d, t, x: h().set_aside(d["place"], x["by"], now=t)),
            "settle": (staff, {"by": str, "ref": str, "take_in": bool}, lambda d, t, x: h().settle_aside(d["place"], x["by"], x["ref"], x["take_in"], now=t)),
            "person_code": (staff, {"by": str, "p": str}, lambda d, t, x: h().person_code(d["place"], x["by"], x["p"], now=t)),
            "elsewhere": (staff, {"by": str, "p": str}, lambda d, t, x: h().from_elsewhere(d["place"], x["by"], x["p"], now=t)),
            "emergency": (staff, {"by": str, "code": str, "why": str}, s._emergency),
            "tasks": (staff, {"by": str}, lambda d, t, x: a().tasks(d["place"], x["by"], t)),
            "finish": (staff, {"by": str, "task": str, "note": str}, lambda d, t, x: a().finish(d["place"], x["by"], x["task"], x["note"], t)),
            "devices": (any_, {"by": str}, lambda d, t, x: s.devices(d["place"], x["by"], now=t)),
            "device_invite": (any_, {"by": str, "kind": str, "name": str}, lambda d, t, x: s.invite(d["place"], x["by"], x["kind"], x["name"], now=t)),
            "device_end": (any_, {"by": str, "device": str}, lambda d, t, x: s.end(d, x["by"], x["device"], t)),
            "listen": (staff, {"by": str, "lang": str, "said_yes": bool, "sound": str}, s._listen),
            # letters between a place and its insurer or supplier: each side only its own steps, by somebody whose work it is
            "inbox": (any_, {"by": str, "after": int}, s._inbox),
            "send": (any_, {"by": str, "kind": str, "to": str, "body": dict}, s._send),
            "answer": (any_, {"by": str, "kind": str, "id": str, "other": str, "to": str, "d": dict}, s._answer),
            "recall": (desk, {"by": str, "batch": str, "item": str, "why": str}, s._recall),
            "pay_prepare": (desk, {"by": str, "place": str}, lambda d, t, x: s._right(d, x["by"], "pay", t) and h().prepare_pay(d["place"], x["place"], x["by"], now=t)),
            "pay_release": (desk, {"by": str, "ref": str}, lambda d, t, x: s._right(d, x["by"], "release", t) and h().release_pay(d["place"], x["ref"], x["by"], now=t)),
            "cover_put": (desk, {"by": str, "plans": list, "members": list}, s._cover_put),
            "cover_list": (desk, {"by": str, "after": int}, s._cover_list),
            "cover_check": (staff, {"by": str, "insurer": str, "member": str, "code": str}, s._cover_check),
            "pay_runs": (desk, {"by": str}, s._runs),
            "person_set": (desk, {"by": str, "person": str, "role": str}, lambda d, t, x: h().set_person(d["place"], x["person"], x["role"] or None, x["by"], now=t)),
            # the person's own phone: their own record, and only theirs
            "mine": (own, {"who": str}, lambda d, t, x: h().mine(me(d, x), now=t)),
            "my_looks": (own, {"who": str}, lambda d, t, x: h().looks(me(d, x), now=t)),
            "my_ask": (own, {"who": str, "place": str, "by": str, "at": int}, lambda d, t, x: h().ask_why(me(d, x), x["place"], x["by"], x["at"], now=t)),
            "my_all": (own, {"who": str}, lambda d, t, x: h().my_all(me(d, x), now=t)),
            "my_find": (own, {"who": str, "name": str}, lambda d, t, x: h().find_place(me(d, x), x["name"], now=t)),
            "my_cover": (own, {"who": str}, lambda d, t, x: h().my_cover(me(d, x), now=t)),
            "my_look": (own, {"who": str, "place": str, "claim": str}, lambda d, t, x: h().ask_look(me(d, x), x["place"], x["claim"], now=t)),
            "my_more": (own, {"who": str, "place": str, "rx": str}, lambda d, t, x: h().ask_more(me(d, x), x["place"], x["rx"], now=t)),
            "my_pay": (own, {"who": str, "place": str, "bill": str}, lambda d, t, x: h().my_pay(me(d, x), x["place"], x["bill"], now=t)),
            "my_mend": (own, {"who": str, "place": str, "entry": str, "why": str}, lambda d, t, x: h().ask_mend(me(d, x), x["place"], x["entry"], x["why"], now=t)),
            "my_shares": (own, {"who": str}, lambda d, t, x: h().shares(me(d, x), now=t)),
            "my_link": (own, {"code": str, "guardian": bool}, s._link),
            "my_share": (own, {"who": str, "to": str, "until": int, "topics": list}, lambda d, t, x: h().share(me(d, x), x["to"], x["until"], x["topics"], now=t)),
            "my_stop": (own, {"who": str, "to": str}, lambda d, t, x: h().stop(me(d, x), x["to"], now=t)),
            "my_card": (own, {"who": str}, lambda d, t, x: h().emergency_code(me(d, x))),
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
        if kind not in (("desk",) if s.p.health.org_kind(place) else ("staff", "kiosk")):
            raise ValueError("unknown kind of device")
        if not s.p.health.leads(place, by, t):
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
        code = s.p.health.add_desk(r[0], device, r[2], now=t) if r[1] == "desk" else s.p.health.add_device(r[0], device, r[1], r[2], now=t)      # refused when who made the code has left meanwhile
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
        if not r or not signature_ok(r[0], {"what": "hello", "device": x["device"], "ts": x["ts"], "nonce": x["nonce"]}, x["sig"]):
            raise PermissionError("not_this_device")
        s._once(x["nonce"], t)
        s._connected(x["device"], t)
        s.db.execute("update hd_keys set seen=? where device=?", (t, x["device"]))
        return {"token": s.sessions.start(x["device"], r[0], now=t)}

    def _my(s, x, t):
        """A person's own phone: who they are is what their account says, and the session belongs to this phone's own key."""
        if set(x) != {"session", "key", "ts", "nonce", "sig"} or type(x["ts"]) is not int or not all(isinstance(x[k], str) for k in ("session", "key", "nonce", "sig")):
            raise ValueError("not_right")
        if abs(t - x["ts"]) > PROOF_WINDOW_S:
            raise PermissionError("proof_too_old")
        if not signature_ok(x["key"], {"what": "my", "session_tail": x["session"][-8:], "ts": x["ts"], "nonce": x["nonce"]}, x["sig"]):
            raise PermissionError("not_this_device")
        person = s.p.account.auth.validate_session(x["session"], "account", t)
        if person is None:
            raise PermissionError("signed_out")
        s._once(x["nonce"], t)
        token = s.sessions.start(f"{MINE}{person}", x["key"], now=t)
        s._account[token] = x["session"]
        return {"token": token}

    def _once(s, nonce, t):
        s._seen = {k: e for k, e in s._seen.items() if e > t}
        if nonce in s._seen:
            raise PermissionError("proof_replayed")
        s._seen[nonce] = t + 2 * PROOF_WINDOW_S

    def _still(s, token, person, t):
        """Signed out in the account means signed out here, at the very next request."""
        if s.p.account.auth.validate_session(s._account.get(token, ""), "account", t) != person:
            s.sessions.revoke(token)
            raise PermissionError("signed_out")
        return {"id": f"{MINE}{_short(person)}", "place": person, "kind": "person", "code": ""}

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
            if what in ("join", "hello", "my"):
                return 200, {"ok": {"join": s._join, "hello": s._hello, "my": s._my}[what](x, t)}
            if type(ts) is not int or not all(isinstance(v, str) and len(v) <= 200 for v in (token, nonce, sig)):
                raise ValueError("not_right")
            r = s.sessions.check(token, "POST", address(what, body), ts, nonce, sig, now=t)
            if not r["ok"]:
                return 401, {"why": r["why"], "now": t}
            who = r["person"]
            d = s._still(token, who[len(MINE):], t) if who.startswith(MINE) else s._connected(who, t)
            device = d["id"]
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
            proof = w in ("signed_out", "not_this_device", "proof_too_old", "proof_replayed")
            status, answer = 401 if proof else 429 if w == "wait" else 403, {"why": w if proof or w in WORDS else "role", "now": t}
            if w.startswith("Coming to your country"):
                status, answer = 403, {"why": "soon", "now": t}
            elif w == "this code does not work":
                status, answer = 404, {"why": "unknown"}
            elif w.startswith("this ") and w.endswith("is not connected"):
                status, answer = 403, {"why": "not_connected", "now": t}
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

    def _guess(s, d, t, go, wrong_is):
        """A wrong code may be a slip; many are guessing. After five the device waits ten minutes."""
        wrong = [w for w in s._wrong.get(d["id"], []) if w > t - GUESS_S]
        if len(wrong) >= GUESSES:
            raise PermissionError("wait")
        try:
            return go()
        except (KeyError, PermissionError) as e:
            if wrong_is(e):
                s._wrong[d["id"]] = [*wrong, t]
            raise

    def _emergency(s, d, t, x):                               # the paper card still helps while the device waits
        return s._guess(d, t, lambda: s.p.health.emergency(d["place"], x["by"], x["code"], x["why"], now=t), lambda e: isinstance(e, KeyError))

    def _link(s, d, t, x):
        return s._guess(d, t, lambda: s.p.health.link(d["place"], x["code"], x["guardian"], now=t), lambda e: "does not work" in str(e))

    def _listen(s, d, t, x):
        try:
            sound = base64.b64decode(x["sound"], validate=True)
        except binascii.Error:
            raise ValueError("sound") from None
        return s.p.health.listen(d["id"], x["by"], x["lang"], x["said_yes"], sound, now=t)

    # ---- letters
    def _side(s, d, by, t):
        """(place, insurer or supplier; this person's role there)"""
        side = s.p.health.org_kind(d["place"]) if d["kind"] == "desk" else "place"
        role = s.p.health.org_role_at(d["place"], by, t) if d["kind"] == "desk" else s.p.health.role_at(d["place"], by, t)
        if role is None:
            raise PermissionError("role")
        return side, role

    def _right(s, d, by, right, t):
        if not H.has_right(*s._side(d, by, t), right):
            raise PermissionError("role")
        return True

    def _inbox(s, d, t, x):
        side, role = s._side(d, x["by"], t)
        r = s.p.health.inbox(d["place"], x["after"], now=t)
        return {"letters": [y for y in r["letters"] if H.may_read(side, role, y["kind"])], "at": r["at"]}

    def _send(s, d, t, x):
        if x["kind"] not in H.LETTERS or x["kind"] == "recall":     # a recall goes by itself to every place that got the batch
            raise ValueError("unknown kind")
        if d["kind"] != "staff":
            raise PermissionError("not_theirs")
        s._right(d, x["by"], H.letter_right(x["kind"], None, None), t)
        return s.p.health.send(d["place"], x["kind"], x["to"], x["body"], now=t)

    def _answer(s, d, t, x):
        if x["kind"] not in H.LETTERS or "by" in x["d"]:       # who answers is who is signed in, never what the letter says
            raise ValueError("not_right")
        h = s.p.health
        y = h._letter(x["kind"], x["id"], d["place"], x["other"]) or h._letter(x["kind"], x["id"], x["other"], d["place"])
        if not y:
            raise KeyError("unknown")
        s._right(d, x["by"], H.letter_right(x["kind"], y["state"], x["to"]), t)
        return h.answer(d["place"], x["kind"], x["id"], x["other"], x["to"], {**x["d"], "by": x["by"]}, now=t)

    def _cover_put(s, d, t, x):
        for k, right in (("plans", "plan"), ("members", "issue")):
            if x[k]:
                s._right(d, x["by"], right, t)
        return s.p.health.cover_put(d["place"], x["plans"], x["members"], now=t)

    def _cover_list(s, d, t, x):
        side, role = s._side(d, x["by"], t)
        if side != "insurer" or not any(H.has_right(side, role, r) for r in H.REG["cover"]["read_org"]):
            raise PermissionError("role")
        return s.p.health.cover_list(d["place"], x["after"], now=t)

    def _cover_check(s, d, t, x):
        """A number the insurer does not know may be a slip; many are guessing, and then the device waits."""
        def go():
            a = s.p.health.cover_check(d["place"], x["by"], x["insurer"], x["member"], x["code"], now=t)
            if a["state"] == "unknown":
                raise KeyError("no such member", a)
            return a
        try:
            return s._guess(d, t, go, lambda e: len(e.args) == 2)
        except KeyError as e:
            if len(e.args) == 2:
                return e.args[1]
            raise

    def _runs(s, d, t, x):
        side, role = s._side(d, x["by"], t)
        if not (H.has_right(side, role, "pay") or H.has_right(side, role, "release")):
            raise PermissionError("role")
        return s.p.health.pay_runs(d["place"])

    def _recall(s, d, t, x):
        s._right(d, x["by"], "recall", t)
        return s.p.health.recall(d["place"], x["batch"], x["item"], x["why"], now=t)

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
        if not s.p.health.leads(place, by, t):
            raise PermissionError("role")
        return [{"device": r[0], "kind": r[1], "since": r[2], "seen": r[3], "name": r[4], "code": r[5]} for r in
                s.db.execute("select d.device, d.kind, d.starts, k.seen, k.name, d.code from hc_devices d join hd_keys k on k.device=d.device where d.place=? and (d.ends is null or d.ends>?) order by d.starts, d.code", (place, t))]

