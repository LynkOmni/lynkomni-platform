"""Finding a lost thing through phones of people who chose to help (LynkGuard, section 7B; rules in catalog/protection.v1.json finder,
read through core/finder.py). Three sides that never know more than they need:

- The tag calls out a number that changes and says nothing about its owner (Tag, on the owner's own device: the tag's secret and the
  key that opens its places stay there).
- The phone of someone who helps locks its place with the public key the tag calls out and hands in the number and the locked box, on
  a line that carries no account (Helper). It keeps no list of what it heard after sending.
- The cloud (Finder) keeps the box under the number and cannot open it. It gives boxes only to the owner or a manager, only while the
  thing is marked as lost, writes every look down, and deletes each box after seven days.

The locking is services/sealing.py (the published X25519, HKDF and ChaCha20-Poly1305 of the `cryptography` library) and the number is
HMAC-SHA-256. Nothing here is invented. Before release: the outside security review, real tags and phones, and a proof that a box comes from
a real LynkOmni app without saying whose (ledger later item finder_network)."""
import hashlib
import hmac
import json
import secrets
import time

from core import finder as R
from core import secrethash
from services import sealing

SIZE = R.RULES["box_max"]


class Tag:
    """On the owner's own device. `call(t, apart)` is what the tag's radio says: the number and the key to lock a place with."""

    def __init__(s, seed=None):
        s.seed, (s._open, s.pub) = seed or secrets.token_bytes(32), sealing.generate_keypair()

    def number(s, period):
        return hmac.new(s.seed, b"lynkomni-finder-v1|" + period.encode(), hashlib.sha256).hexdigest()[:32]

    def call(s, t, apart):
        return s.number(R.period(t, apart)), s.pub

    def numbers(s, since, now):
        return [s.number(p) for p in R.periods(since, now)]

    def open(s, box):
        """One place, or None for a box that is not ours or was changed on the way."""
        try:
            x = json.loads(sealing.unseal(box, s._open).rstrip(b" "))
            return {k: int(x[k]) for k in ("t", "lat", "lon", "acc_m")}
        except Exception:
            return None


class Helper:
    """On the phone of someone who chose to help. Off until they switch it on."""

    def __init__(s, send):
        s.on, s.private, s.send, s.waiting, s._last, s._along, s.warned = False, [], send, [], {}, {}, None

    def notice(s, number, apart, fix):
        """For the person whose phone it is, also when they do not help: whether a tag that is not theirs goes along with them. Only this
        phone knows; the warning itself is services/move_automations.py tag_seen."""
        if not apart or fix is None or fix["acc_m"] > R.RULES["acc_max_m"]:
            return "still"
        s._along = {k: v for k, v in s._along.items() if fix["t"] - v["t"] <= R.RULES["old_s"]}
        s._along[number], how = R.goes_along(s._along.get(number), fix)
        if how != "still":
            s.waiting = [w for w in s.waiting if w["number"] != number]          # nobody learns where this person is
        if how == "travels":
            s.warned, s.waiting = number, []
        return how

    def looked_into(s):
        """The person found the tag, knows whose it is or reported it: the phone may help again."""
        s.warned, s._along = None, {}

    def own_place(s, lat, lon, m):
        if not R.private_ok(m):
            raise ValueError("a place of your own is between 100 and 1,000 metres")
        s.private.append({"lat": lat, "lon": lon, "m": m})

    def heard(s, number, pub, apart, fix, now, follows=False, battery=None, online=True):
        """Kept on the phone for ten minutes first, then handed in by the next `heard` or `hand_in`."""
        follows = s.notice(number, apart, fix) != "still" or follows or s.warned is not None
        why = R.helps(s.on, apart, follows, fix, battery, s.private, now)
        if why != "yes":
            return why
        if now - s._last.get(number, -R.RULES["again_s"]) < R.RULES["again_s"]:
            return "just_sent"
        s._last = {k: v for k, v in s._last.items() if now - v < R.RULES["again_s"]} | {number: now}
        plain = json.dumps({"t": fix["t"], "lat": fix["lat"], "lon": fix["lon"], "acc_m": fix["acc_m"]}, separators=(",", ":")).encode()
        s.waiting.append({"id": secrets.token_hex(8), "t": now, "number": number, "box": sealing.seal(plain.ljust(128), pub)})   # one length, so a length says nothing
        if online:
            s.hand_in(now)                                                       # what has waited long enough
        return "yes"

    def hand_in(s, now):
        s.waiting = R.queue(s.waiting, now)
        while s.waiting and now - s.waiting[0]["t"] >= R.RULES["hold_s"]:
            s.send(s.waiting[0]["number"], s.waiting[0]["box"], now)
            s.waiting.pop(0)

    def stop(s):
        """One tap: nothing is heard for others any more, and what still waited is thrown away."""
        s.on, s.waiting, s._last = False, [], {}


class Finder:
    """The cloud. It never holds a tag's secret, a key that opens a box, or who handed a box in."""

    def __init__(s, platform):
        s.p, s.db = platform, platform.c.store.db
        s.db.executescript("""
        create table if not exists fnd_boxes(number text, box blob, came integer);
        create index if not exists fnd_by_number on fnd_boxes(number);
        create table if not exists fnd_lost(merchant text, unit text, since integer, by text, told integer, primary key(merchant, unit));
        create table if not exists fnd_wait(number text, merchant text, unit text, primary key(number, merchant, unit));
        create table if not exists fnd_looks(merchant text, unit text, who text, t integer, ok integer);""")

    def hand_in(s, number, box, now=None):
        """From any phone, with no account: the number, the locked box and the hour it came. More boxes than the rule allows are left out."""
        now = int(time.time() if now is None else now)
        if not (isinstance(number, str) and len(number) == 32 and set(number) <= set("0123456789abcdef")) or not isinstance(box, bytes) or not 60 <= len(box) <= SIZE:
            return False
        n = secrethash.lookup_digest(number)
        if s.db.execute("select count(*) from fnd_boxes where number=? and came=?", (n, now // 3600)).fetchone()[0] >= R.RULES["hour_max"]:
            return False
        s.db.execute("insert into fnd_boxes values(?,?,?)", (n, box, now // 3600))
        for m, unit in s.db.execute("select merchant, unit from fnd_wait where number=?", (n,)).fetchall():
            told = s.db.execute("select told from fnd_lost where merchant=? and unit=?", (m, unit)).fetchone()
            if told and now - (told[0] or 0) >= R.RULES["told_s"]:
                s.db.execute("update fnd_lost set told=? where merchant=? and unit=?", (now, m, unit))
                s.p.cloud.signal(m, "LostThingSeen", {"unit": unit}, now=now)
        return True

    def _may(s, m, unit, who, role, now):
        ok = role in R.RULES["look"]
        s.db.execute("insert into fnd_looks values(?,?,?,?,?)", (m, unit, who, now, int(ok)))
        if not ok:
            raise PermissionError("only the owner or a manager looks for a lost thing")

    def lost(s, merchant, unit, who, role, numbers, now=None):
        """The owner's device names the numbers the tag calls out in the coming days, so that the cloud can say that it was seen."""
        now = int(time.time() if now is None else now)
        s._may(merchant, unit, who, role, now)
        if len(numbers) > R.RULES["keep_days"] + 1:
            raise ValueError("a week of numbers at a time")
        s.db.execute("insert or ignore into fnd_lost values(?,?,?,?,null)", (merchant, unit, now, who))
        s.db.executemany("insert or ignore into fnd_wait values(?,?,?)", [(secrethash.lookup_digest(n), merchant, unit) for n in numbers])

    def look(s, merchant, unit, who, role, numbers, now=None):
        """The locked boxes of a lost thing's numbers. Only the owner's device can open them."""
        now = int(time.time() if now is None else now)
        s._may(merchant, unit, who, role, now)
        if not s.db.execute("select 1 from fnd_lost where merchant=? and unit=?", (merchant, unit)).fetchone():
            raise PermissionError("only a thing that is marked as lost is looked for")
        mine = {r[0] for r in s.db.execute("select number from fnd_wait where merchant=? and unit=?", (merchant, unit)).fetchall()}
        asked = [d for d in map(secrethash.lookup_digest, numbers) if d in mine]
        return [bytes(r[0]) for d in asked for r in s.db.execute("select box from fnd_boxes where number=? order by came", (d,)).fetchall()]

    def found(s, merchant, unit, who, role, now=None):
        """It is back: the looking ends. The boxes nobody can open go by themselves; another business can never delete them."""
        s._may(merchant, unit, who, role, int(time.time() if now is None else now))
        s.db.execute("delete from fnd_wait where merchant=? and unit=?", (merchant, unit))
        s.db.execute("delete from fnd_lost where merchant=? and unit=?", (merchant, unit))

    def tick(s, now):
        s.db.execute("delete from fnd_boxes where came<=?", (now // 3600 - R.RULES["keep_days"] * 24,))
