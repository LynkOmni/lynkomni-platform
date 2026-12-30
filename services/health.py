"""LynkMedix in the cloud (MED, blueprint section 121; rules in catalog/health-cloud.v1.json, read through core/health_cloud.py).

One safe record for a place's reception, doctors, nurses, pharmacy, laboratory, ward and home visits, and letters between a place and
an insurer or a supplier.

- What comes in: entries from a place's own devices, made with or without internet. The cloud checks who wrote each one and whether that
  person had the right at that moment, adds it once, and never changes it. What does not fit is set aside for a person, never dropped.
- How it is kept: encrypted (AES-256-GCM), each person's entries under a key of their own, itself locked by the store's master key. The
  table shows a place and a count, never who or what. Every entry is chained to the one before, so a change is found.
- Who gets it: the place's own staff devices, so they work with no internet; another place only while the person lets it; the person
  themself; in an emergency only what saves a life. Kiosks and waiting-room screens get nothing. Every look is written down.
- Letters: an insurer or a supplier gets a letter with listed fields only, never the record. Each side writes only its own answers, and
  only the payment partner says that a claim is paid.
- The cloud never decides about care, and no event carries a name, an illness, a medicine or a result.
- Real patients wait for the ledger's later item medix_first_patient and the country's own health lawyer (core/health_rules.py); until then
  every place is for practice."""
import datetime
import hashlib
import json
import logging
import os
import secrets
import time

from contract.tools.validate_contract import uuid7
from core import health_cloud as H
from core import health_rules as HR
from core import regions
from core.secrethash import lookup_digest
from services import speech

DAY = 86_400


def master_key():
    """The store's master key. PLACEHOLDER: from the environment, or new for this run; the real one is held by a key service
    (ledger later item health_store_keys)."""
    k = os.environ.get("LYNK_HEALTH_KEY")
    return bytes.fromhex(k) if k else secrets.token_bytes(32)


class Rail:
    """Pays a clinic from the insurer's own account through a licensed payment partner (ledger bank_transfer)."""
    def pay(self, ref, insurer, place, cents):
        raise NotImplementedError


class SandboxRail(Rail):
    """SANDBOX: takes the payment and answers "pending"; the partner's answer comes only through HealthCloud.partner_paid."""
    def pay(self, ref, insurer, place, cents):
        return {"ok": bool(ref) and cents > 0, "state": "pending", "status": "sandbox"}


def _day(t):
    return datetime.datetime.fromtimestamp(t, datetime.timezone.utc).date().isoformat()


def _h(x):
    return hashlib.sha256(x if isinstance(x, bytes) else x.encode()).hexdigest()


class HealthCloud:
    def __init__(s, p, key=None, now=time.time, rail=None, countries=None, first_patient=None, stores=(), ears=None):
        s.p, s.db, s.now, s._key, s._cipher, s.rail = p, p.c.store.db, now, key, None, rail or SandboxRail()
        s.countries = countries                            # only for tests: country -> its confirmed answers; otherwise the country packs (core/health_rules.py)
        s.on_erase = []
        s.followers = []                                     # the health automations read what is new, after it is kept (services/health_automations.py)
        s.ears = ears or speech.SandboxSpeech()            # LynkOmni's own speech engine once it is installed (ledger later item visit_speech_engine)
        s.stores = frozenset(stores)                       # the countries in which LynkOmni keeps health records; none before the cloud account
        s._first = first_patient
        s.db.executescript("""
        create table if not exists hc_places(place text primary key, merchant text, country text, practice integer, code text unique);
        create table if not exists hc_staff(place text, person text, role text, starts integer, ends integer);
        create table if not exists hc_devices(device text primary key, place text, kind text, code text unique, starts integer, ends integer);
        create table if not exists hc_keys(owner text primary key, locked blob);
        create table if not exists hc_fresh(n integer primary key autoincrement, owner text, box blob);
        create table if not exists hc_rows(place text, n integer, oid text, owner text, box blob, bh text, chain text, primary key(place, n), unique(place, oid));
        create table if not exists hc_names(place text, p text, box blob, primary key(place, p));
        create table if not exists hc_claimed(place text, claim text, p text, bill text, line integer, primary key(place, claim));
        create table if not exists hc_pay(link text primary key, place text, p text, bill text);
        create table if not exists hc_details(place text, p text, box blob, primary key(place, p));
        create table if not exists hc_joined(place text, gone text, keep text, at integer, dev text, num integer, primary key(place, gone));
        create table if not exists hc_moved(place text, oid text, owner text, box blob, primary key(place, oid));
        create table if not exists hc_parted(place text, p text, primary key(place, p));
        create table if not exists hc_aside(id text primary key, place text, device text, at integer, why text, box blob, settled text);
        create table if not exists hc_codes(code text primary key, place text, p text, ends integer);
        create table if not exists hc_links(account text, place text, p text, guardian integer, primary key(account, place, p));
        create table if not exists hc_shares(account text, place text, ends integer, topics text, primary key(account, place));
        create table if not exists hc_cards(code text primary key, account text);
        create table if not exists hc_looks(place text, person text, role text, owner text, account text, at integer, what text, why blob);
        create table if not exists hc_orgs(org text primary key, kind text, country text, licence_to integer, yes text);
        create table if not exists hc_people(org text, person text, role text, starts integer, ends integer);
        create table if not exists hc_letters(kind text, id text, sender text, receiver text, state text, box blob, bh text, changed integer, primary key(kind, id, sender, receiver));
        create table if not exists hc_runs(ref text primary key, insurer text, place text, ids text, cents integer, prepared text, released text, state text);
        create table if not exists hc_cover(insurer text, kind text, k text, box blob, n integer, primary key(insurer, kind, k));
        create table if not exists hc_used(insurer text, k text, claim text, place text, day integer, cents integer, primary key(insurer, claim, place));
        create table if not exists hc_asked(insurer text, k text, place text, person text, at integer);
        create table if not exists hc_family(account text, child text, primary key(account, child));
        create table if not exists hc_titles(id text primary key, name text);
        create table if not exists hc_count(what text primary key, n integer);
        create index if not exists hc_rows_owner on hc_rows(place, owner);
        create index if not exists hc_letters_to on hc_letters(receiver, changed);""")

    # ---- keys and boxes
    def _aes(s, key):
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        return AESGCM(key)

    def _master(s):
        if s._cipher is None:
            s._cipher = s._aes(s._key or master_key())
        return s._cipher

    def _owner_key(s, owner, make=False):
        r = s.db.execute("select locked from hc_keys where owner=?", (owner,)).fetchone()
        if r:
            return s._master().decrypt(r[0][:12], r[0][12:], owner.encode())
        if not make:
            return None
        k, n = secrets.token_bytes(32), secrets.token_bytes(12)
        s.db.execute("insert into hc_keys values(?,?)", (owner, n + s._master().encrypt(n, k, owner.encode())))
        return k

    def _lock(s, owner, text):
        n = secrets.token_bytes(12)
        return n + s._aes(s._owner_key(owner, True)).encrypt(n, text.encode(), owner.encode())

    def _open(s, owner, box):
        k = s._owner_key(owner) if box else None
        return None if k is None else s._aes(k).decrypt(box[:12], box[12:], owner.encode()).decode()

    def _next(s, what):
        s.db.execute("insert into hc_count values(?,1) on conflict(what) do update set n=n+1", (what,))
        return s.db.execute("select n from hc_count where what=?", (what,)).fetchone()[0]

    def _t(s, now):
        return int(s.now() if now is None else now)

    def _say(s, org, what, **d):
        s.p.c.store.append(org, "server", f"health.{what}", d)

    # ---- places, people and devices
    def real_ok(s, country):
        """A real patient's record waits for every named person and yes of the ledger's medix_first_patient, and for the country."""
        if s._first is None:
            import providers
            s._first = any(x["id"] == "medix_first_patient" and x["status"] == "done" for x in providers.registry()["later"])
        return s._first and HR.may_open(s._law(country), country in s.stores) is None

    def _law(s, country):
        return HR.of_country(country) if s.countries is None else s.countries.get(country, {})

    def allows(s, place, what):
        """Whether this place's country lets it use this part. A practice place has every part, on invented people only."""
        pl = s._place(place)
        return HR.allows(None if pl["practice"] else s._law(pl["country"]), what)

    def _need(s, place, what):
        if not s.allows(place, what):
            raise PermissionError("Coming to your country soon.")

    def rules_for(s, device, now=None):
        """What a place's own device may use, for its work with no internet: None in a practice place, else the confirmed answers."""
        dev = s._device(device, s._t(now))
        pl = s._place(dev["place"])
        return None if pl["practice"] else {k: v for k, v in s._law(pl["country"]).items()}

    def open_place(s, merchant, country, practice=True):
        if not practice and not s.real_ok(country):
            raise PermissionError("Coming to your country soon.")
        place = uuid7()
        s.db.execute("insert into hc_places values(?,?,?,?,?)", (place, merchant, country, int(practice), f"k{s._next('place')}"))
        s.db.commit()
        s._say(merchant, "place_opened", place=place, practice=practice)
        return place

    def _place(s, place):
        r = s.db.execute("select merchant, country, practice, code from hc_places where place=?", (place,)).fetchone()
        if not r:
            raise KeyError("no such place")
        return {"merchant": r[0], "country": r[1], "practice": bool(r[2]), "code": r[3]}

    def add_staff(s, place, person, role, by, now=None):
        """Only the owner of the place gives a role, and never to themself; the first owner comes with the place."""
        t = s._t(now)
        s._place(place)
        if role not in H.CARE["roles"]:
            raise ValueError("unknown role")
        first = s.db.execute("select 1 from hc_staff where place=?", (place,)).fetchone() is None
        if not (first and role == "owner") and (s.role_at(place, by, t) != "owner" or by == person):
            raise PermissionError("the owner gives roles, and never to themself")
        s.db.execute("update hc_staff set ends=? where place=? and person=? and ends is null", (t, place, person))
        s.db.execute("insert into hc_staff values(?,?,?,?,null)", (place, person, role, t))
        s.db.commit()
        s._say(s._place(place)["merchant"], "role_given", place=place, role=role)

    def end_staff(s, place, person, by, now=None):
        t = s._t(now)
        if s.role_at(place, by, t) != "owner" or by == person:
            raise PermissionError("another owner does this")
        s.db.execute("update hc_staff set ends=? where place=? and person=? and ends is null", (t, place, person))
        s.db.commit()

    def staff(s, place, by, now=None):
        """Who works here now, for the owner: each by the display name and the username they chose, never the legal name."""
        t = s._t(now)
        if s.role_at(place, by, t) != "owner":
            raise PermissionError("role")
        a = getattr(s.p, "account", None)
        at = {o["owner"]: u for u, o in a.usernames.owners.items()} if a else {}
        rows = s.db.execute("select person, role, min(starts) from hc_staff where place=? and ends is null group by person", (place,)).fetchall()
        return sorted(({"person": p, "role": r, "since": f, "name": s._shown_as(p), "username": at.get(p)} for p, r, f in rows), key=lambda x: (x["name"] or "", x["person"]))

    def staff_set(s, place, by, person, role, now=None):
        """The owner adds somebody by their username ("@ama"), changes a role, or ends it (role ""). The person is told; what they wrote stays."""
        t = s._t(now)
        if s.role_at(place, by, t) != "owner":
            raise PermissionError("role")
        if person.startswith("@"):
            from core.usernames import normalize
            o = s.p.account.usernames.owners.get(normalize(person))
            if not o or o["kind"] != "person":
                raise KeyError("unknown")
            person = o["owner"]
        elif s.role_at(place, person, t) is None:
            raise KeyError("unknown")
        if person == by:
            raise PermissionError("role")
        if role:
            s.add_staff(place, person, role, by, now=t)
        else:
            s.end_staff(place, person, by, now=t)
        s.p.notifier.notify("staff_role_changed", person, f"health-role|{place}|{person}|{t}", t, business=s._place(place)["merchant"])

    def role_at(s, place, person, t):
        r = s.db.execute("select role from hc_staff where place=? and person=? and starts<=? and (ends is null or ends>?) order by rowid desc", (place, person, t, t)).fetchone()
        return r[0] if r else None

    def add_device(s, place, device, kind, by, now=None):
        """Gives the device its own short code: every entry it writes carries it, so two devices never make the same number."""
        t = s._t(now)
        s._place(place)
        if kind not in H.REG["device_kinds"]:
            raise ValueError("unknown kind of device")
        if s.role_at(place, by, t) not in ("owner", "clinical_lead"):
            raise PermissionError("role")
        if s.db.execute("select 1 from hc_devices where device=?", (device,)).fetchone():
            raise ValueError("this device already belongs to a place")
        code = f"d{s._next('device')}"
        s.db.execute("insert into hc_devices values(?,?,?,?,?,null)", (device, place, kind, code, t))
        s.db.commit()
        return code

    def end_device(s, place, device, by, now=None):
        """A lost or sold device gets nothing more. What it wrote before stays."""
        t = s._t(now)
        if not s.leads(place, by, t):
            raise PermissionError("role")
        s.db.execute("update hc_devices set ends=? where place=? and device=? and ends is null", (t, place, device))
        s.db.commit()

    def _device(s, device, t):
        r = s.db.execute("select place, kind, code from hc_devices where device=? and (ends is null or ends>?)", (device, t)).fetchone()
        if not r:
            raise PermissionError("this device is not connected")
        return {"place": r[0], "kind": r[1], "code": r[2]}

    # ---- entries in
    def _owner(s, place, p):
        return f"{place}/{p}"

    def _add(s, place, op):
        owner, text = s._owner(place, op["p"]), H.text(op)
        whose = s._whose(place, op)                            # after two records were parted, an entry may belong to the other one
        box = s._lock(whose or owner, text)
        last = s.db.execute("select n, chain from hc_rows where place=? order by n desc limit 1", (place,)).fetchone() or (0, "")
        n, bh = last[0] + 1, _h(box)
        s.db.execute("insert into hc_rows values(?,?,?,?,?,?,?)", (place, n, op["id"], owner, None if whose else box, bh, _h(f"{last[1]}|{n}|{op['id']}|{bh}")))
        if whose:
            s.db.execute("insert or replace into hc_moved values(?,?,?,?)", (place, op["id"], whose, box))
        if op["kind"] in ("joined", "parted"):
            gone, key = str(op["d"].get("gone")), H.order(op)
            old = s.db.execute("select at, dev, num from hc_joined where place=? and gone=?", (place, gone)).fetchone()
            if not old or tuple(old) < key:                    # a tablet that was offline for days never undoes what a person did later
                s.db.execute("insert or replace into hc_joined values(?,?,?,?,?,?)", (place, gone, op["p"] if op["kind"] == "joined" else None, *key))
            if op["kind"] == "parted":
                s._part(place, op, gone)
        if op["kind"] in ("cash", "back", "bill_off", "covered"):      # what is owed has changed, so an address that asks for the old amount stops
            s._stop_links(place, str(op["d"].get("bill")), op["by"], s._t(None))
        if op["kind"] == "bill" and isinstance(op["d"].get("lines"), list):
            for i in range(min(len(op["d"]["lines"]), H.CARE["chart"]["bills"]["most_lines"])):
                s.db.execute("insert or ignore into hc_claimed values(?,?,?,?,?)", (place, H.claim_of(op["id"], i), op["p"], op["id"], i))
        s._new(place, "entry", place, op)
        return n

    def _new(s, owner, *what):
        """Written in the same step as the entry itself, so that a dangerous result is still told when the server stops in between."""
        if s.followers:
            s.db.execute("insert into hc_fresh(owner, box) values(?,?)", (owner, s._lock(f"fresh/{owner}", json.dumps(what))))

    def flush(s, now=None):
        """Tells whoever follows what is new. One that fails is kept and tried again each minute; it never harms the record or the others."""
        t = s._t(now)
        for n, owner, box in s.db.execute("select n, owner, box from hc_fresh order by n").fetchall():
            try:
                for f in s.followers:
                    f(*json.loads(s._open(f"fresh/{owner}", box)), now=t)
            except Exception:                                 # noqa: BLE001 - reported by number only: the words may be somebody's record
                logging.getLogger("lynkomni.health").error("a follower failed on new item %s; it is tried again", n)
                continue
            s.db.execute("delete from hc_fresh where n=?", (n,))
        s.db.commit()

    def _whose(s, place, op):
        """None, or the owner a new entry belongs to instead: named when two records were parted, or by the entry it refers to."""
        r = s.db.execute("select owner from hc_moved where place=? and oid=?", (place, op["id"])).fetchone()
        if r:
            return r[0]
        if not s.db.execute("select 1 from hc_parted where place=? and p=?", (place, op["p"])).fetchone():
            return None
        for v in op["d"].values():
            r = s.db.execute("select coalesce(m.owner, r.owner) from hc_rows r left join hc_moved m on m.place=r.place and m.oid=r.oid where r.place=? and r.oid=?", (place, v)).fetchone() if isinstance(v, str) else None
            if r and s.db.execute("select 1 from hc_parted where place=? and p=?", (place, r[0].rsplit("/", 1)[1])).fetchone():
                return r[0] if r[0] != s._owner(place, op["p"]) else None
        return None

    def _part(s, place, op, gone):
        """Every entry goes under the key of the person it belongs to, so that erasing one of the two never touches the other."""
        two = {p: s._owner(place, p) for p in (op["p"], gone)}
        for p in two:
            s.db.execute("insert or ignore into hc_parted values(?,?)", (place, p))
        said = {**{i: gone for i in op["d"].get("gone_too", [])}, **{i: op["p"] for i in op["d"].get("keep_too", [])}}
        rows = [(json.loads(x), o) for p, o in two.items() for _, _, x in s._raw(place, o) if x is not None]
        whose = {}
        for e, o in sorted(rows, key=lambda r: H.order(r[0])):
            now = o.rsplit("/", 1)[1]
            p = said.get(e["id"]) or H.follows(e, whose) or now
            whose[e["id"]] = p
            if p != now:
                s.db.execute("insert or replace into hc_moved values(?,?,?,?)", (place, e["id"], two[p], s._lock(two[p], H.text(e))))
                s.db.execute("update hc_rows set box=null where place=? and oid=?", (place, e["id"]))
        for i, p in said.items():                              # an entry another tablet has not brought yet
            if i not in whose:
                s.db.execute("insert or replace into hc_moved values(?,?,?,null)", (place, i, two[p]))
        calls = getattr(s.p, "plan_calls", None)
        if calls:
            for p in two:                                      # a call must never read one person's medicines to the other
                calls.parted(place, p, op["at"] * 60)
        linked = s.db.execute("select count(*) from hc_links where place=? and p in (?,?)", (place, *two)).fetchone()[0]
        s._say(s._place(place)["merchant"], "records_parted", place=place, seen_by_a_person=bool(linked))

    def _aside(s, place, device, op, why, t):
        text = json.dumps(op, ensure_ascii=False, sort_keys=True, default=str)[: 2 * H.ENTRY["most_bytes"]]
        ref = _h(f"{place}|{why}|{text}")[:32]
        if not s.db.execute("select 1 from hc_aside where id=?", (ref,)).fetchone():
            s.db.execute("insert into hc_aside values(?,?,?,?,?,?,null)", (ref, place, device, t, why, s._lock(f"aside/{place}", text)))

    def take(s, device, entries, now=None):
        """What a device brings. The answer names every entry the cloud has, so the device can let its own copy of the queue go; one that
        was set aside is named with its reason and is never lost."""
        t = s._t(now)
        dev = s._device(device, t)
        place = dev["place"]
        if not isinstance(entries, list) or len(entries) > H.ENTRY["most_in_a_batch"]:
            raise ValueError("too many at once")
        got, aside, added = [], [], 0
        known = {r[0] for r in s.db.execute("select distinct owner from hc_rows where place=?", (place,))}
        for op in entries:
            why = H.shape(op) or s._why(place, dev, op, known)
            if why == "same":
                got.append(op["id"])
            elif why:
                s._aside(place, device, op, why, t)
                aside.append({"id": op.get("id") if isinstance(op, dict) else None, "why": why})
            else:
                s._add(place, op)
                known.add(s._owner(place, op["p"]))
                got.append(op["id"])
                added += 1
        if added and s.db.execute("select 1 from hc_aside where place=? and why='person_unknown' and settled is null", (place,)).fetchone():
            added += s._found(place, known)
        s.db.commit()
        if added or aside:
            s._say(s._place(place)["merchant"], "entries_taken", place=place, added=added, set_aside=len(aside))
        s.flush(t)
        ahead = max((op["at"] for op in entries if isinstance(op, dict) and isinstance(op.get("at"), int)), default=0) - t // 60
        return {"got": got, "aside": aside, "clock_ahead": ahead > H.ENTRY["clock_ahead_minutes"]}

    def _found(s, place, known):
        """Entries that came before the person they belong to are taken in by themselves once that person is here."""
        n = 0
        for ref, box in s.db.execute("select id, box from hc_aside where place=? and why='person_unknown' and settled is null order by rowid", (place,)).fetchall():
            op = json.loads(s._open(f"aside/{place}", box))
            if s._owner(place, op["p"]) in known:
                why = s._why(place, {"kind": "staff"}, op, known)
                if why is None:
                    s._add(place, op)
                    n += 1
                if why in (None, "same"):
                    s.db.execute("update hc_aside set settled='by itself' where id=?", (ref,))
        return n

    def _why(s, place, dev, op, known):
        r = s.db.execute("select coalesce(m.owner, r.owner), case when m.oid is null then r.box else m.box end from hc_rows r left join hc_moved m on m.place=r.place and m.oid=r.oid where r.place=? and r.oid=?", (place, op["id"])).fetchone()
        if r:
            return "same" if s._open(r[0], r[1]) in (H.text(op), None) else "changed"
        # the writing device must be, or have been, one of this place; a colleague's tablet may carry its entries here
        w = s.db.execute("select kind from hc_devices where place=? and code=?", (place, op["id"].rsplit(":", 1)[0])).fetchone()
        if not w or (dev["kind"] != "staff" and op["id"].rsplit(":", 1)[0] != dev["code"]):
            return "device"
        if op["p"] and op["kind"] != "patient" and s._owner(place, op["p"]) not in known:
            return "person_unknown"
        if H.KINDS[op["kind"]].get("by") == "person":
            return "not_the_person"
        return None if H.may_write(op, w[0], s.role_at(place, op["by"], op["at"] * 60)) else "role"

    def listen(s, device, by, lang, said_yes, sound, now=None):
        """A piece of a visit's sound becomes sentences for the clinician's own device. The sound and the words are kept nowhere here; only
        how many seconds were heard is counted, for the plan. The device forgets the words when the note is signed (ts/src/medjourney.ts)."""
        t = s._t(now)
        dev = s._device(device, t)
        if dev["kind"] != "staff" or s.role_at(dev["place"], by, t) not in H.CARE["can"]["note"]:
            raise PermissionError("role")
        s._need(dev["place"], "listening")
        if said_yes is not True:
            raise PermissionError("needs_a_yes")
        if not speech.may_listen(lang, s._place(dev["place"])["practice"]):
            raise PermissionError("language")
        seconds = -(-len(sound) // (2 * speech.RATE))
        if not seconds or len(sound) % 2 or seconds > speech.REG["sound"]["most_at_once_s"]:
            raise ValueError("sound")
        out = s.ears.sentences(sound, lang)
        s.db.execute("insert into hc_count values(?,?) on conflict(what) do update set n=n+?", (f"heard/{dev['place']}/{_day(t)[:7]}", seconds, seconds))
        s.db.commit()
        return out

    def heard_minutes(s, place, month):
        """Whole minutes listened to in one month (YYYY-MM), for the plan and its extras."""
        r = s.db.execute("select n from hc_count where what=?", (f"heard/{place}/{month}",)).fetchone()
        return -(-(r[0] if r else 0) // 60)

    def set_aside(s, place, by, now=None):
        """For the clinical lead: what did not fit, and why. The oldest first."""
        if s.role_at(place, by, s._t(now)) not in ("owner", "clinical_lead"):
            raise PermissionError("role")
        return [{"ref": r[0], "at": r[1], "why": r[2], "entry": json.loads(s._open(f"aside/{place}", r[3]))}
                for r in s.db.execute("select id, at, why, box from hc_aside where place=? and settled is null order by at, rowid", (place,))]

    def settle_aside(s, place, by, ref, take_in, now=None):
        """A named clinical lead takes it in as it is, or leaves it out. A changed entry is never taken in over the first one."""
        t = s._t(now)
        if s.role_at(place, by, t) != "clinical_lead":
            raise PermissionError("role")
        r = s.db.execute("select why, box from hc_aside where id=? and place=? and settled is null", (ref, place)).fetchone()
        if not r:
            raise KeyError("unknown")
        if take_in:
            if r[0] not in ("role", "person_unknown"):
                raise ValueError("this one cannot be taken in")
            op = json.loads(s._open(f"aside/{place}", r[1]))
            if not s.db.execute("select 1 from hc_rows where place=? and oid=?", (place, op["id"])).fetchone():
                s._add(place, op)
        s.db.execute("update hc_aside set settled=? where id=?", (f"{by}:{'in' if take_in else 'out'}", ref))
        s.db.commit()

    # ---- entries out
    def _rows(s, place, after=0, most=None, owner=None):
        if owner:
            return sorted(((n, json.loads(x)) for n, _, x in s._raw(place, owner) if x is not None and n > after), key=lambda r: r[0])
        q = "select r.n, coalesce(m.owner, r.owner), case when m.oid is null then r.box else m.box end from hc_rows r left join hc_moved m on m.place=r.place and m.oid=r.oid where r.place=? and r.n>? order by r.n" + (f" limit {int(most)}" if most else "")
        return [(n, json.loads(x)) for n, o, b in s.db.execute(q, (place, after)).fetchall() if (x := s._open(o, b)) is not None]

    def _raw(s, place, owner):
        """(number, entry id, text) of everything that belongs to this owner now; the text is None once it was erased."""
        rows = s.db.execute("select n, oid, box from hc_rows r where owner=? and place=? and not exists(select 1 from hc_moved m where m.place=r.place and m.oid=r.oid)", (owner, place)).fetchall()
        rows += s.db.execute("select r.n, r.oid, m.box from hc_moved m join hc_rows r on r.place=m.place and r.oid=m.oid where m.place=? and m.owner=?", (place, owner)).fetchall()
        return [(n, i, s._open(owner, b)) for n, i, b in rows]

    def give(s, device, after=0, now=None):
        """Everything of its own place that the device does not have yet, in the cloud's order. Kiosks and screens get nothing."""
        dev = s._device(device, s._t(now))
        if dev["kind"] != "staff":
            return {"entries": [], "at": after, "more": False}
        most = H.ENTRY["most_in_an_answer"]
        rows = s._rows(dev["place"], after, most)
        end = s.db.execute("select max(n) from hc_rows where place=?", (dev["place"],)).fetchone()[0] or 0
        at = s.db.execute("select max(n) from (select n from hc_rows where place=? and n>? order by n limit ?)", (dev["place"], after, most)).fetchone()[0] or after
        return {"entries": [op for _, op in rows], "at": at, "more": at < end}

    def verify(s, place):
        """True while nothing in the place's log was changed, taken out or put in between. An entry that went to its right person when two
        records were parted stands under that person's key, and is missed when it is gone."""
        last = ""
        moved = {i for i, in s.db.execute("select oid from hc_moved where place=?", (place,))}
        keys = {o for o, in s.db.execute("select owner from hc_keys")}
        for i, (n, oid, owner, box, bh, chain) in enumerate(s.db.execute("select n, oid, owner, box, bh, chain from hc_rows where place=? order by n", (place,)).fetchall(), 1):
            if n != i or chain != _h(f"{last}|{n}|{oid}|{bh}") or (box is not None and _h(box) != bh) or (box is None and oid not in moved and owner in keys):
                return False
            last = chain
        return True

    def _record(s, place, p):
        """Everything of one person here. Records that a named person joined are one record."""
        up = dict(s.db.execute("select gone, keep from hc_joined where place=? and keep is not null", (place,)).fetchall())

        def root(x):
            seen = set()
            while x in up and x not in seen:
                seen.add(x)
                x = up[x]
            return x
        same = {p} | {x for x in set(up) | set(up.values()) if root(x) == root(p)}
        return [op for _, op in sorted(((n, dict(op, p=x)) for x in same for n, op in s._rows(place, owner=s._owner(place, x))), key=lambda r: r[0])]

    def _root(s, place, p):
        """The record that was kept, when this one was joined to another."""
        up, seen = dict(s.db.execute("select gone, keep from hc_joined where place=? and keep is not null", (place,)).fetchall()), set()
        while p in up and p not in seen:
            seen.add(p)
            p = up[p]
        return p

    # ---- names, beside the record and never in it
    def hand_name(s, device, p, name, born="", now=None):
        """A device hands in the name of a person it registered. The answer is always the same, so a kiosk never learns who is known. When
        somebody here may be the same person, the place's desk is asked; nothing is joined by itself."""
        t = s._t(now)
        dev = s._device(device, t)
        place, name = dev["place"], " ".join(str(name or "").split())
        if dev["kind"] == "screen" or (dev["kind"] == "kiosk" and not str(p).startswith(dev["code"] + "-")):
            raise PermissionError("device")
        if not name or len(name) > H.REG["names"]["longest"]:
            raise ValueError("name")
        ops = s._record(place, p)
        if not ops:
            raise KeyError("unknown")
        first = not s.db.execute("select 1 from hc_names where place=? and p=?", (place, p)).fetchone()
        if not first and dev["kind"] == "kiosk":
            return {"ok": True}                            # a kiosk writes a name once and never changes one
        s.db.execute("insert or replace into hc_names values(?,?,?)", (place, p, s._lock(s._owner(place, p), name)))
        mine, same = (name, s._born(place, p) or born), {op["p"] for op in ops}
        like = [] if not first else [q for q, n in s._names(place).items() if q not in same and H.may_be_same(mine, (n, s._born(place, q)))][: H.REG["names"]["most"]]
        if like:
            s._own(place, "machine", p, "maybe_same", {"with": sorted(like)}, t)
        s.db.commit()
        return {"ok": True}

    def _names(s, place):
        up = dict(s.db.execute("select gone, keep from hc_joined where place=? and keep is not null", (place,)).fetchall())
        out = {}
        for p, b in sorted(s.db.execute("select p, box from hc_names where place=? order by p", (place,)).fetchall(), key=lambda r: r[0] in up):
            x = s._open(s._owner(place, p), b)
            while p in up:
                p = up[p]
            if x is not None:
                out.setdefault(p, x)                       # the name of the record that was kept comes first
        return out

    def names(s, device, now=None):
        """The names of the place's own people, for its staff devices only."""
        dev = s._device(device, s._t(now))
        if dev["kind"] != "staff":
            raise PermissionError("device")
        return s._names(dev["place"])

    # ---- details, beside the record and never in it
    def _staff_may(s, device, by, act, t):
        dev = s._device(device, t)
        if dev["kind"] != "staff" or s.role_at(dev["place"], by, t) not in H.CARE["can"][act]:
            raise PermissionError("role")
        return dev["place"]

    def hand_details(s, device, by, p, details, now=None):
        """Phone, address, numbers and the person to call: {field: {"v": words, "at": when}}. The newest of each wins, so a tablet that was
        offline for days never puts an old number back. An empty one takes it away."""
        t, R = s._t(now), H.CARE["chart"]
        place = s._staff_may(device, by, H.REG["details"]["act"], t)
        if not s._record(place, p):
            raise KeyError("unknown")
        for f, x in details.items():
            if f not in R["details"] or not isinstance(x, dict) or set(x) != {"v", "at"} or not isinstance(x["v"], str) or len(x["v"]) > R["longest"] or type(x["at"]) is not int:
                raise ValueError("details")
        r = s.db.execute("select box from hc_details where place=? and p=?", (place, p)).fetchone()
        have = json.loads((r and s._open(s._owner(place, p), r[0])) or "{}")
        for f, x in details.items():
            at = min(x["at"], (t + 600) * 1000)                # a clock that runs far ahead never wins for ever
            if f not in have or have[f]["at"] <= at:
                have[f] = {"v": " ".join(x["v"].split()), "at": at}
        s.db.execute("insert or replace into hc_details values(?,?,?)", (place, p, s._lock(s._owner(place, p), json.dumps(have))))
        s.db.commit()
        return {"ok": True}

    def _details(s, place, only=None):
        """Of records that were joined, the newest of each detail counts."""
        out = {}
        for p, b in s.db.execute("select p, box from hc_details where place=? order by p", (place,)).fetchall():
            root = s._root(place, p)
            if only is not None and root != only:
                continue
            for f, y in json.loads(s._open(s._owner(place, p), b) or "{}").items():
                if f not in out.setdefault(root, {}) or out[root][f]["at"] < y["at"]:
                    out[root][f] = y
        return out

    def details(s, device, by, now=None):
        """Only for a role that writes them down; the pharmacy and the laboratory never get them."""
        return s._details(s._staff_may(device, by, H.REG["details"]["act"], s._t(now)))

    # ---- the person
    def person_code(s, place, by, p, now=None):
        """Reception hands the person a code, on paper or on their own phone. It works once and not for long."""
        t = s._t(now)
        role = s.role_at(place, by, t)
        if role not in H.CARE["can"]["register"]:
            raise PermissionError("role")
        if not s.db.execute("select 1 from hc_rows where place=? and owner=?", (place, s._owner(place, p))).fetchone():
            raise KeyError("unknown")
        code = "".join(secrets.choice("23456789ABCDEFGHJKMNPQRSTVWXYZ") for _ in range(10))
        s.db.execute("insert into hc_codes values(?,?,?,?)", (lookup_digest(code), place, p, t + 60 * H.REG["person"]["code_minutes"]))
        s.db.commit()
        return code

    def _born(s, place, p):
        """The birth day staff wrote last, or None."""
        return next((op["d"].get("value") for op in reversed(s._record(place, p)) if op["kind"] == "field" and op["d"].get("field") == "born"), None)

    def _decides_alone(s, place, p, t):
        pl = s._place(place)
        return HR.decides_alone({} if pl["practice"] else s._law(pl["country"]), s._born(place, p), _day(t), HR.adult_age(pl["country"]))

    def link(s, account, code, guardian=False, now=None):
        """The person's own LynkOmni account and this place's record of them belong together from now on. A parent or guardian holds a
        child's record only until the child decides alone; then it is the young person's, with a code of their own."""
        d = lookup_digest(str(code).strip().upper())
        r = s.db.execute("select place, p, ends from hc_codes where code=?", (d,)).fetchone()
        s.db.execute("delete from hc_codes where code=?", (d,))
        if not r or r[2] < s._t(now):
            s.db.commit()
            raise PermissionError("this code does not work")
        if guardian and s._decides_alone(r[0], r[1], s._t(now)):
            s.db.commit()
            raise PermissionError("decides_alone")
        key = s._child_key(account, r[0], r[1]) if guardian else account
        s.db.execute("insert or ignore into hc_links values(?,?,?,?)", (key, r[0], r[1], int(bool(guardian))))
        s.db.commit()
        return r[0]

    # A child's record is never mixed with the parent's: its links, shares, emergency card and looks stand under a key of its own,
    # "account#child". One parent may hold several children, and one child may have records at several places.
    def _child_key(s, account, place, p):
        """The child of this parent whose name and birth day are the same, else a new one."""
        me = (s._names(place).get(p) or "", s._born(place, p))
        for c, in s.db.execute("select child from hc_family where account=? order by rowid", (account,)).fetchall():
            for a, q in s.db.execute("select place, p from hc_links where account=?", (f"{account}#{c}",)).fetchall():
                if (a, q) == (place, p) or H.may_be_same(me, (s._names(a).get(q) or "", s._born(a, q))):
                    return f"{account}#{c}"
        c = secrets.token_hex(6)
        s.db.execute("insert into hc_family values(?,?)", (account, c))
        return f"{account}#{c}"

    def holder(s, account, who=""):
        """The key under which this person's phone reads: their own, or that of a child they hold. Anybody else is unknown."""
        if not who:
            return account
        if not s.db.execute("select 1 from hc_family where account=? and child=?", (account, who)).fetchone():
            raise KeyError("unknown")
        return f"{account}#{who}"

    def family(s, account, now=None):
        """The children this person holds, by the name the clinic wrote. A child who decides alone is not in it any more."""
        t, out = s._t(now), []
        for c, in s.db.execute("select child from hc_family where account=? order by rowid", (account,)).fetchall():
            links = s._links(f"{account}#{c}", t)
            if links:
                out.append({"who": c, "name": next((n for a, p in links if (n := s._names(a).get(p))), None)})
        return out

    def _links(s, account, t):
        """t is None only when a life is at risk: then a grown child's record still answers."""
        return [(a, p) for a, p, g in s.db.execute("select place, p, guardian from hc_links where account=? order by rowid", (account,)).fetchall()
                if not g or t is None or not s._decides_alone(a, p, t)]

    def mine(s, account, now=None):
        """The person's own record from every place that is linked. A dangerous result says that a person will call, until one has."""
        out = []
        for place, p in s._links(account, s._t(now)):
            ops = s._record(place, p)
            wait = H.not_told(ops)
            out.append({"place": place, "p": p, "entries": [x for op in ops if (x := H.for_person(op, wait)) is not None]})
        return out

    def _own(s, place, by, p, kind, d, t):
        op = {"id": f"{s._place(place)['code']}:{s._next('own/' + place)}", "at": t // 60, "by": by, "p": p, "kind": kind, "d": d}
        s._add(place, op)
        return op

    def _may_cross(s, place, to):
        """A real record is read in another country only where the law of the country it was written in says yes."""
        return s._place(place)["country"] == s._place(to)["country"] or s.allows(place, "records_abroad")

    def share(s, account, to, until, topics=(), now=None):
        """Only the person lets another place read, until a day, and may stop it at any time. Extra-locked notes need their own yes."""
        t = s._t(now)
        s._place(to)
        if not t < until <= t + H.REG["other_place"]["most_days"] * DAY:
            raise ValueError("needs_an_end")
        if set(topics) - set(H.CARE["locked_topics"]):
            raise ValueError("unknown topic")
        if not s._links(account, t):
            raise KeyError("no record is linked")
        if not all(s._may_cross(place, to) for place, _ in s._links(account, t)):
            raise PermissionError("Coming to your country soon.")
        s.db.execute("insert or replace into hc_shares values(?,?,?,?)", (account, to, int(until), json.dumps(sorted(topics))))
        for place, p in s._links(account, t):
            if place != to:
                s._own(place, f"person:{p}", p, "share", {"place": to, "until": int(until) // 60}, t)
        s.db.commit()
        s._say(s._place(to)["merchant"], "shared_with", place=to)

    def stop(s, account, to, now=None):
        t = s._t(now)
        if s.db.execute("delete from hc_shares where account=? and place=?", (account, to)).rowcount:
            for place, p in s._links(account, t):
                if place != to:
                    s._own(place, f"person:{p}", p, "unshare", {"place": to}, t)
        s.db.commit()

    def _look(s, place, by, role, p, account, t, what, why=None):
        s.db.execute("insert into hc_looks values(?,?,?,?,?,?,?,?)", (place, by, role, s._owner(place, p) if p else None, account, t, what,
                                                                     s._lock(f"look/{account}", why) if why else None))

    def from_elsewhere(s, place, by, p, now=None):
        """What the person's other places wrote, for one member of staff, while the person lets this place read. Only the parts that
        person's role may see, and the look is written down. After the share ends there is nothing new to read."""
        t = s._t(now)
        role = s.role_at(place, by, t)
        parts = set(H.CARE["roles"].get(role, []))
        r = s.db.execute("select l.account, h.topics from hc_links l join hc_shares h on h.account=l.account and h.place=l.place where l.place=? and l.p=? and h.ends>?", (place, p, t)).fetchone()
        if not parts - {"admin"} or not r:
            raise PermissionError("not_shared" if parts else "role")
        topics, out = json.loads(r[1]), []
        for other, q in s._links(r[0], t):
            if other != place and s._may_cross(other, place):
                out.append({"place": other, "p": q, "entries": [op for op in s._record(other, q) if H.for_other_place(op, topics) and
                                                               ("locked" if H.locked(op) else H.KINDS[op["kind"]]["part"]) in parts]})
        s._look(place, by, role, p, r[0], t, "elsewhere")
        s.db.commit()
        return out

    def emergency_code(s, account):
        """Printed on the person's emergency card. A new one ends the old one."""
        code = "".join(secrets.choice("23456789ABCDEFGHJKMNPQRSTVWXYZ") for _ in range(16))
        s.db.execute("delete from hc_cards where account=?", (account,))
        s.db.execute("insert into hc_cards values(?,?)", (lookup_digest(code), account))
        s.db.commit()
        return code

    def emergency(s, place, by, code, why, now=None):
        """A life is at risk and the person cannot say yes: only allergies, medicines and the card's own facts, with a reason, and the
        person sees who looked and why."""
        t = s._t(now)
        role = s.role_at(place, by, t)
        if role not in H.CARE["can"]["break_glass"]:
            raise PermissionError("role")
        if not str(why or "").strip():
            raise ValueError("reason")
        r = s.db.execute("select account from hc_cards where code=?", (lookup_digest(str(code).strip().upper()),)).fetchone()
        if not r:
            raise KeyError("unknown")
        E, allergies, medicines, facts = H.REG["emergency"], set(), set(), {}
        for other, q in s._links(r[0], None):
            for op in s._record(other, q):
                if op["kind"] == "allergy":
                    allergies.add(op["d"]["to"])
                elif op["kind"] == "rx":
                    medicines.add(op["d"]["item"])
                elif op["kind"] == "field" and op["d"]["field"] in E["fields"]:
                    facts.setdefault(op["d"]["field"], set()).add(op["d"]["value"])
            root = s._root(other, q)
            d = s._details(other, root).get(root, {})
            call = " · ".join(d[f]["v"] for f in ("call_name", "call_who", "call_phone") if d.get(f, {}).get("v"))
            if call:
                facts.setdefault("contact", set()).add(call)
        s._look(place, by, role, None, r[0], t, "emergency", str(why).strip())
        s.db.commit()
        s._tell_opened(r[0], t)
        s._say(s._place(place)["merchant"], "emergency_look", place=place)
        return {"allergies": sorted(allergies), "medicines": sorted(medicines), **{k: sorted(v) for k, v in facts.items()}}

    def _tell_opened(s, account, t):
        """The person hears at once that their card was opened: not who, where or what, which only the page Who looked says. A message that
        does not go out never stops the help."""
        msgs = getattr(s.p, "messages", None) or getattr(s.p, "notifier", None)
        if hasattr(msgs, "notify"):
            try:
                msgs.notify("health_card_opened", account.split("#")[0], f"health_card|{_h(account)[:16]}|{t}", t)
            except Exception:
                s._say("lynkomni", "message_failed", kind="health_card_opened")

    def shares(s, account, now=None):
        """Who may read this person's record now, and until when."""
        return [{"place": p, "until": e, "topics": json.loads(x)} for p, e, x in s.db.execute("select place, ends, topics from hc_shares where account=? and ends>? order by ends", (account, s._t(now)))]

    def looks(s, account, now=None):
        """Everybody who looked: in the person's own places, from another place, and in an emergency with its reason. The newest first."""
        out = []
        for place, p in s._links(account, s._t(now)):
            ops = s._record(place, p)
            ties = {(op["by"], op["at"] // 1440) for op in ops if op["kind"] != "look"}      # who did anything for this person that day (ts/src/medcare.ts looks)
            out += [{"place": place, "by": op["by"], "role": s.role_at(place, op["by"], op["at"] * 60), "at": op["at"] * 60, "what": "emergency" if op["d"].get("glass") else "record", "why": op["d"].get("glass"),
                     "odd": not op["d"].get("glass") and (op["by"], op["at"] // 1440) not in ties} for op in ops if op["kind"] == "look"]
        out += [{"place": r[0], "by": r[1], "role": r[5], "at": r[2], "what": r[3], "why": s._open(f"look/{account}", r[4]) if r[4] else None, "odd": False}
                for r in s.db.execute("select place, person, at, what, why, role from hc_looks where account=?", (account,))]
        return [{**x, "name": s._shown_as(x["by"])} for x in sorted(out, key=lambda x: -x["at"])]

    def _shown_as(s, person):
        """The display name a member of staff chose, as everybody else sees it; never the legal name."""
        a = getattr(s.p, "account", None)
        d = a.display_name(person) if a else None
        return d["name"] if d else None

    def ask_why(s, account, place, by, at, now=None):
        """The person asks why somebody looked. It goes to that place's privacy lead, once for each look; only a look that really was."""
        t = s._t(now)
        x = next((x for x in s.looks(account, now=t) if (x["place"], x["by"], x["at"]) == (place, by, at)), None)
        if not x:
            raise KeyError("unknown")
        p = next((p for a, p in s._links(account, t) if a == place), None)
        s.p.health_auto.task(place, "please_check_looks", "privacy", f"why/{lookup_digest(account)[:16]}/{by}/{at}", "health-odd-looks", t, by=by, records=1, **({"p": p} if p else {}))
        s.db.commit()
        return None

    # ---- keeping and erasing
    def erase(s, place, p, asked, approved, now=None):
        """Two different people. A practice record goes at once. A real one is kept as long as the country's law says, and while that law
        is not confirmed it is not deleted. The person's key goes, so nothing readable is left, and the chain still proves the rest."""
        t, pl = s._t(now), s._place(place)
        for x in (asked, approved):
            if s.role_at(place, x, t) not in ("owner", "privacy", "clinical_lead"):
                raise PermissionError("role")
        if asked == approved:
            raise PermissionError("another_person")
        if not pl["practice"]:
            last = max((op["at"] for op in s._record(place, p)), default=0) * 60
            until = HR.keep_until(s._law(pl["country"]), _day(last), s._born(place, p))
            if until is None or _day(t) < until:
                raise PermissionError("kept_by_law")
        owners = {s._owner(place, op["p"]) for op in s._record(place, p)}
        for o in owners:
            s.db.execute("update hc_rows set box=null where owner=?", (o,))
            s.db.execute("update hc_moved set box=null where owner=?", (o,))
            s.db.execute("delete from hc_keys where owner=?", (o,))
            for table in ("hc_names", "hc_details", "hc_claimed", "hc_pay"):
                s.db.execute(f"delete from {table} where place=? and p=?", (place, o.rsplit("/", 1)[1]))
        s.db.execute("delete from hc_links where place=? and p=?", (place, p))
        for f in s.on_erase:
            f(place, {o.rsplit("/", 1)[1] for o in owners} | {p})
        s.db.commit()
        s._say(pl["merchant"], "record_erased", place=place)
        return len(owners)

    # ---- insurers and suppliers
    # ---- names of places and organisations, as they call themselves
    def title(s, id_, name):
        name = " ".join(str(name).split())
        if not 0 < len(name) <= 80:
            raise ValueError("name")
        s.db.execute("insert or replace into hc_titles values(?,?)", (id_, name))

    def name_of(s, id_):
        """The name this place or organisation gave itself, else its business's own name; None when there is none, and then no page makes
        one up."""
        r = s.db.execute("select name from hc_titles where id=?", (id_,)).fetchone()
        if r:
            return r[0]
        m = s.db.execute("select merchant from hc_places where place=?", (id_,)).fetchone()
        b = getattr(s.p, "business", None)
        r = b.db.execute("select name from biz where lynkoid=?", (m[0],)).fetchone() if m and b else None
        return r[0] if r else None

    def find_place(s, account, asked, now=None):
        """A person looks for a health place by its name, to let it read. Only places with a working staff tablet are found, by name alone:
        nothing says who is a patient where. The place's own country comes with it."""
        t, R = s._t(now), H.REG["person"]
        if len(H.plain_name(asked).replace(" ", "")) < R["find_letters"]:
            raise ValueError("name")
        out = []
        for place, country in s.db.execute("select p.place, p.country from hc_places p where exists(select 1 from hc_devices d where d.place=p.place and d.kind='staff' and (d.ends is null or d.ends>?))", (t,)).fetchall():
            name = s.name_of(place)
            if name and H.finds(name, asked):
                out.append({"place": place, "name": name, "country": country})
        return sorted(out, key=lambda x: (len(x["name"]), x["name"], x["place"]))[:R["find_most"]]

    def coming(s, account, now=None):
        """The person's next visits, from the appointments LynkBooking told their places about: when and where, never why."""
        t, out = s._t(now), []
        for place, p in s._links(account, t):
            who = s.p.health_auto.ref(place, p)
            out += [{"place": place, "at": b["at"]} for b in s.p.health_auto._facts(place, "BookingMade") if b["who"] == who and b["at"] > t]
        return sorted(out, key=lambda x: x["at"])

    def booked(s, place, by, start, until, now=None):
        """What LynkBooking brought into these days, for the place's own calendar beside its own lines: when, and who if the person is known here."""
        t = s._t(now)
        if s.role_at(place, by, t) not in H.CARE["can"]["arrivals"]:
            raise PermissionError("role")
        own = {r for r, in s.db.execute("select oid from hc_rows where place=?", (place,))}
        return [{"at": b["at"], **s.p.health_auto._person(place, b["who"])} for b in s.p.health_auto._facts(place, "BookingMade") if start <= b["at"] < until and b["ref"] not in own]

    def my_all(s, account, now=None):
        """Everything the person's phone shows, in one answer, so a weak connection asks once: with the names of the places, the insurers and
        the people who cared for them, each by the display name they chose."""
        t = s._t(now)
        r = {"records": s.mine(account, now=t), "looks": s.looks(account, now=t), "shares": s.shares(account, now=t), "cover": s.my_cover(account, now=t), "coming": s.coming(account, now=t)}
        ids = {x["place"] for k in ("records", "looks", "shares", "coming") for x in r[k]} | {x["place"] for x in r["cover"]["claims"]} | {x["insurer"] for k in ("covers", "claims") for x in r["cover"][k]}
        r["names"] = {i: n for i in sorted(ids) if (n := s.name_of(i))}
        r["family"] = s.family(account, now=t) if "#" not in account else []
        r["people"] = {f"{x['place']}|{o['by']}": {"name": s._shown_as(o["by"]), "role": s.role_at(x["place"], o["by"], o["at"] * 60)} for x in r["records"] for o in x["entries"] if not o["by"].startswith("person:") and o["by"] != "machine"}
        return r

    def org_asks(s, org, kind, country, licence_to, name=None):
        if kind not in H.REG["organisations"] or kind == "approve_people":
            raise ValueError("unknown kind")
        s.db.execute("insert or replace into hc_orgs values(?,?,?,?,'[]')", (org, kind, country, int(licence_to)))
        if name:
            s.title(org, name)
        s.db.commit()

    def org_yes(s, org, staff):
        """Two different people at LynkOmni read the licence before any letter goes to or from it."""
        r = s.db.execute("select yes from hc_orgs where org=?", (org,)).fetchone()
        if not r:
            raise KeyError("unknown")
        yes = sorted(set(json.loads(r[0])) | {staff})
        s.db.execute("update hc_orgs set yes=? where org=?", (json.dumps(yes), org))
        s.db.commit()
        return len(yes) >= H.REG["organisations"]["approve_people"]

    def org_kind(s, org):
        r = s.db.execute("select kind from hc_orgs where org=?", (org,)).fetchone()
        return r[0] if r else None

    def org_role_at(s, org, person, t):
        r = s.db.execute("select role from hc_people where org=? and person=? and starts<=? and (ends is null or ends>?) order by rowid desc", (org, person, t, t)).fetchone()
        return r[0] if r else None

    def leads(s, place, person, t):
        """Who adds devices and ends lost ones: a place's owner and clinical lead, an organisation's senior people."""
        return s.role_at(place, person, t) in ("owner", "clinical_lead") or s.org_role_at(place, person, t) == "senior"

    def set_person(s, org, person, role, by, now=None):
        """Adds somebody at an insurer or a supplier, changes their role, or ends it (role None). Nobody changes their own."""
        t = s._t(now)
        r = s.db.execute("select kind, yes from hc_orgs where org=?", (org,)).fetchone()
        if not r:
            raise KeyError("unknown")
        if role is not None and role not in H.DESKS[r[0]]:
            raise ValueError("unknown role")
        seniors = {p for p, in s.db.execute("select person from hc_people where org=? and role='senior' and starts<=? and (ends is null or ends>?)", (org, t, t))}
        first = not seniors and role == "senior" and by in json.loads(r[1]) and len(json.loads(r[1])) >= H.REG["organisations"]["approve_people"]
        if person == by or not (first or by in seniors):
            raise PermissionError("role")
        s.db.execute("update hc_people set ends=? where org=? and person=? and ends is null", (t, org, person))
        if role is not None:
            s.db.execute("insert into hc_people values(?,?,?,?,null)", (org, person, role, t))
        s.db.commit()

    def add_desk(s, org, device, by, now=None):
        t = s._t(now)
        if s.org_role_at(org, by, t) != "senior":
            raise PermissionError("role")
        s._org(org, s.org_kind(org), t)
        if s.db.execute("select 1 from hc_devices where device=?", (device,)).fetchone():
            raise ValueError("this device already belongs to a place")
        code = f"d{s._next('device')}"
        s.db.execute("insert into hc_devices values(?,?,'desk',?,?,null)", (device, org, code, t))
        s.db.commit()
        return code

    def _org(s, org, kind, t):
        r = s.db.execute("select kind, licence_to, yes from hc_orgs where org=?", (org,)).fetchone()
        if not r or r[0] != kind or len(json.loads(r[2])) < H.REG["organisations"]["approve_people"]:
            raise PermissionError(f"this {kind} is not connected")
        if r[1] < t:
            raise PermissionError("licence")

    def _side(s, org, what, t):
        if what == "place":
            s._place(org)
        else:
            s._org(org, what, t)

    def _letter(s, kind, lid, sender, receiver):
        r = s.db.execute("select state, box from hc_letters where kind=? and id=? and sender=? and receiver=?", (kind, lid, sender, receiver)).fetchone()
        return None if not r else {"state": r[0], **json.loads(s._open(f"letter/{sender}", r[1]))}

    def _write(s, kind, lid, sender, receiver, state, x, t):
        text = H.text({"body": x["body"], "history": x["history"]})
        s.db.execute("insert or replace into hc_letters values(?,?,?,?,?,?,?,?)", (kind, lid, sender, receiver, state, s._lock(f"letter/{sender}", text), _h(text), s._next("letter")))
        if kind == "claim":                                   # what counts towards the member's yearly limit, kept beside the letter
            s.db.execute("delete from hc_used where insurer=? and claim=? and place=?", (receiver, lid, sender))
            for k in ("claim_needs",) if state == "sent" else ("claim_refused", "claim_asked") if state == "appealed" else ():
                s.p.health_auto.closed(sender, k, lid, x["history"][-1]["d"].get("by"))     # done by the step itself, so nobody does it twice
            if state in ("approved", "part_approved", "paid"):
                pays = next((h["d"]["pays"] for h in reversed(x["history"]) if "pays" in h["d"]), 0)
                s.db.execute("insert into hc_used values(?,?,?,?,?,?)", (receiver, s._member(receiver, x["body"]["member"]), lid, sender, x["body"]["day"], pays))
        s._new(sender, "letter", kind, lid, sender, receiver, state, x)
        s._say(sender, "letter_moved", kind=kind, state=state)

    def send(s, sender, kind, receiver, body, now=None):
        """A letter goes once. Sent again by a device that was offline it changes nothing; with other words it is refused."""
        t = s._t(now)
        why = H.letter_problem(kind, body)
        if why:
            raise ValueError(why)
        L = H.LETTERS[kind]
        s._side(sender, L["from"], t)
        s._side(receiver, L["to"], t)
        if kind != "recall":                                  # a warning about a bad batch always arrives
            s._need(sender if L["from"] == "place" else receiver, "insurer_link" if "insurer" in (L["from"], L["to"]) else "supplier_link")
        old = s._letter(kind, body["id"], sender, receiver)
        if old:
            if old["body"] != body:
                raise ValueError("changed")
            return {"state": old["state"], "again": True}
        s._write(kind, body["id"], sender, receiver, L["start"], {"body": body, "history": [{"state": L["start"], "at": t, "by": None, "d": {}}]}, t)
        s.db.commit()
        s.flush(t)
        return {"state": L["start"], "again": False}

    def answer(s, org, kind, lid, other, to, d, now=None):
        """The next step of a letter, by the side whose step it is. The payment partner's step is never written here."""
        t, L = s._t(now), H.LETTERS[kind]
        for sender, receiver, side in ((org, other, "from"), (other, org, "to")):
            x = s._letter(kind, lid, sender, receiver)
            if x:
                break
        else:
            raise KeyError("unknown")
        s._side(org, L["from"] if side == "from" else L["to"], t)
        last = x["history"][-1]
        if x["state"] == to and last["d"] == d:
            return {"state": to, "again": True}
        why = H.answer_problem(kind, x["state"], to, side, d, x["body"], [(h["state"], h["by"]) for h in x["history"]])
        if why:
            raise ValueError(why)
        x["history"].append({"state": to, "at": t, "by": d.get("by"), "d": d})
        s._write(kind, lid, sender, receiver, to, x, t)
        if kind == "claim" and to in ("approved", "part_approved"):       # the person owes only what the insurer does not pay
            r = s.db.execute("select p, bill, line from hc_claimed where place=? and claim=?", (sender, lid)).fetchone()
            if r:
                s._own(sender, "cloud", r[0], "covered", {"bill": r[1], "line": r[2], "cents": d["pays"], "claim": lid}, t)
        s.db.commit()
        s.flush(t)
        return {"state": to, "again": False}

    def inbox(s, org, after=0, now=None):
        """Every letter to or from this organisation that changed since, each once, as it stands now."""
        out = []
        for kind, lid, a, b, state, box, n in s.db.execute("select kind, id, sender, receiver, state, box, changed from hc_letters where (sender=? or receiver=?) and changed>? order by changed", (org, org, after)).fetchall():
            x = json.loads(s._open(f"letter/{a}", box))
            out.append({"n": n, "kind": kind, "id": lid, "from": a, "to": b, "state": state, "body": x["body"], "history": x["history"]})
        return {"letters": out, "at": out[-1]["n"] if out else after}

    # ---- is this member covered today
    @staticmethod
    def _member(insurer, member):
        return lookup_digest(f"{insurer}|{str(member).strip().upper()}")

    def _cover(s, insurer, kind, k):
        r = s.db.execute("select box from hc_cover where insurer=? and kind=? and k=?", (insurer, kind, k)).fetchone()
        return json.loads(s._open(f"cover/{insurer}", r[0])) if r else None

    def cover_put(s, insurer, plans, members, now=None):
        """The insurer's own plans and members, as its desk has them. `was` is the version the desk knew: when another of its computers
        changed the same one meanwhile, nothing is overwritten, and the desk is told which."""
        t = s._t(now)
        s._org(insurer, "insurer", t)
        most = H.REG["cover"]["most_at_once"]
        if len(plans) + len(members) > most:
            raise ValueError("too_big")
        rows = [("plan", x, H.plan_ok) for x in plans] + [("member", x, H.member_ok) for x in members]
        if any(not isinstance(x, dict) or set(x) != {"was", "x"} or type(x["was"]) is not int or not ok(x["x"]) for _, x, ok in rows):
            raise ValueError("not_right")
        known = {x["x"]["id"] for x in plans}
        if any(x["x"]["plan"] not in known and not s._cover(insurer, "plan", x["x"]["plan"]) for x in members):
            raise ValueError("not_right")
        kept, changed = {}, []
        for kind, y, _ in rows:
            x = y["x"]
            name = x["id"] if kind == "plan" else x["member"]
            k = name if kind == "plan" else s._member(insurer, name)
            r = s.db.execute("select n, box from hc_cover where insurer=? and kind=? and k=?", (insurer, kind, k)).fetchone()
            if r and json.loads(s._open(f"cover/{insurer}", r[1])) == x:
                kept[f"{kind}/{name}"] = r[0]
            elif (r[0] if r else 0) != y["was"]:
                changed.append(f"{kind}/{name}")
            else:
                n = kept[f"{kind}/{name}"] = s._next("cover")
                s.db.execute("insert or replace into hc_cover values(?,?,?,?,?)", (insurer, kind, k, s._lock(f"cover/{insurer}", H.text(x)), n))
        s.db.commit()
        return {"kept": kept, "changed": changed}

    def cover_list(s, insurer, after=0, now=None):
        """For the insurer's other computers: what changed since, a part at a time."""
        s._org(insurer, "insurer", s._t(now))
        r = s.db.execute("select kind, box, n from hc_cover where insurer=? and n>? order by n limit ?", (insurer, after, H.REG["cover"]["most_at_once"])).fetchall()
        return {"rows": [{"kind": k, "n": n, "x": json.loads(s._open(f"cover/{insurer}", box))} for k, box, n in r], "at": r[-1][2] if r else after}

    def cover_check(s, place, by, insurer, member, code, now=None):
        """One member at a time, by somebody whose work it is, and the look is written down. The place learns nothing about why."""
        t = s._t(now)
        if s.role_at(place, by, t) not in H.CARE["can"]["cover"]:
            raise PermissionError("role")
        s._need(place, "insurer_link")
        s._org(insurer, "insurer", t)
        k, day = s._member(insurer, member), t // 86400
        m = s._cover(insurer, "member", k)
        s.db.execute("insert into hc_asked values(?,?,?,?,?)", (insurer, k, place, by, t))
        s.db.execute("delete from hc_asked where at<?", (t - H.REG["cover"]["keep_looks_days"] * 86400,))
        used = s._used(insurer, k, m, day)
        s.db.commit()
        return H.cover_answer(insurer, m, s._cover(insurer, "plan", m["plan"]) if m else None, code, day, used)

    def _used(s, insurer, k, m, day):
        """What this member's plan has paid in the cover year of this day."""
        if not m or day < m["from"]:
            return 0
        y = H.cover_year(m["from"], day)
        return sum(c for d, c in s.db.execute("select day, cents from hc_used where insurer=? and k=?", (insurer, k)) if d >= m["from"] and H.cover_year(m["from"], d) == y)

    def my_cover(s, account, now=None):
        """The person's own cover, as their places wrote its number down, and the claims made from their own bills, with the insurer's
        answer and the display name of who gave it. A person cannot type a number here, so nobody can look at somebody else's cover."""
        t, covers, claims = s._t(now), {}, []
        for place, p in s._links(account, t):
            ops = s._record(place, p)
            link = next((op["d"] for op in reversed(ops) if op["kind"] == "cover_link"), None)
            if link and s.allows(place, "insurer_link"):
                insurer, member = str(link.get("insurer")), str(link.get("member"))
                covers.setdefault((insurer, member.strip().upper()), {"insurer": insurer, "member": member, **s._my_state(insurer, member, t)})
            for lid in s._claims_of(ops):
                claims += s._my_claims(place, lid)
        return {"covers": list(covers.values()), "claims": sorted(claims, key=lambda c: (-c["day"], c["id"]))}

    def _my_state(s, insurer, member, t):
        """None for everything while the insurer is not connected: then the page says nothing about the cover rather than something old."""
        try:
            s._org(insurer, "insurer", t)
        except PermissionError:
            return {"state": None, "paid_to": None, "left_cents": None}
        k, day = s._member(insurer, member), t // DAY
        m = s._cover(insurer, "member", k)
        a = H.cover_answer(insurer, m, s._cover(insurer, "plan", m["plan"]) if m else None, "", day, s._used(insurer, k, m, day))
        return {"state": a["state"], "paid_to": m["paid_to"] if m else None, "left_cents": a["left_cents"]}

    @staticmethod
    def _claims_of(ops):
        return [H.claim_of(op["id"], i) for op in ops if op["kind"] == "bill" for i in range(len(op["d"].get("lines") or [0]))]

    # ---- paying a bill: the person pays the place through its licensed payment partner, never LynkOmni
    def pay_link(s, place, by, p, bill, now=None):
        """A pay link for what is still owed on one bill. It carries an amount and the place's name, never for whom or for what. The code is
        in the address only; an older link of the same bill stops, unless a payment on it still waits for the partner."""
        t = s._t(now)
        left = H.bill_left(s._record(place, p), bill)
        if left is None:
            raise KeyError("unknown")
        if left <= 0:
            raise ValueError("nothing")
        m = s._place(place)["merchant"]
        if not s._stop_links(place, bill, by, t):
            raise ValueError("wait")
        r = s.p.checkout.make(m, "pay_link", by, amount=left, ref=f"HB-{secrets.token_hex(6)}", now=t)
        s.db.execute("insert into hc_pay values(?,?,?,?)", (r["link"], place, p, bill))
        s.db.commit()
        return {"url": r["url"], "cents": left, "ready": bool(regions.enabled(s._place(place)["country"], "paylinks"))}

    def _stop_links(s, place, bill, by, t):
        """False while a payment on one of them still waits for the partner's answer."""
        co, free = getattr(s.p, "checkout", None), True
        for link, in s.db.execute("select link from hc_pay where place=? and bill=?", (place, bill)).fetchall():
            if any(x["link"] == link and x["state"] == "asked" for x in co.pays.values()):
                free = False
            elif link in co.links and co.state(link, t) in ("open", "part_paid"):
                co.stop(s._place(place)["merchant"], link, by, now=t)
        return free

    def desk_pay(s, device, by, p, bill, now=None):
        return s.pay_link(s._staff_may(device, by, "bill", s._t(now)), by, p, bill, now)

    def my_pay(s, account, place, bill, now=None):
        """The same from the person's own phone, only for a bill of their own record."""
        t = s._t(now)
        for a, p in s._links(account, t):
            if a == place:
                op = next((o for o in s._record(a, p) if o["kind"] == "bill" and o["id"] == bill), None)
                if op:
                    return s.pay_link(place, "person", op["p"], bill, now)
        raise KeyError("unknown")

    def paid(s, pay, t):
        """The payment partner said yes (services/checkout.py on_answer). Written once, by the cloud alone."""
        r = s.db.execute("select place, p, bill from hc_pay where link=?", (pay["link"],)).fetchone()
        if r and pay["state"] == "confirmed":
            s._own(r[0], "cloud", r[1], "paid", {"bill": r[2], "cents": pay["amount"], "ref": pay["id"]}, int(t))
            s.db.commit()
            s.flush(int(t))

    def _my_claims(s, place, lid):
        out = []
        for insurer, in s.db.execute("select receiver from hc_letters where kind='claim' and id=? and sender=?", (lid, place)).fetchall():
            x = s._letter("claim", lid, place, insurer)
            said = next((h for h in reversed(x["history"]) if h["state"] in ("approved", "part_approved", "refused")), None)
            d = said["d"] if said else {}
            out.append({"place": place, "insurer": insurer, "id": lid, "code": x["body"]["code"], "day": x["body"]["day"], "cents": x["body"]["cents"], "state": x["state"],
                        "pays": d.get("pays"), "why": d.get("why"), "name": s._shown_as(said["by"]) if said else None,
                        "asked": x["state"] == "refused" and s.p.health_auto.waits(place, "claim_asked", lid)})
        return out

    def ask_look(s, account, place, claim, now=None):
        """The person asks for a refused claim to be looked at again. Only their place sends an appeal, so it goes to that place's billing,
        once while it waits."""
        t = s._t(now)
        for a, p in s._links(account, t):
            if a == place and claim in s._claims_of(s._record(a, p)):
                break
        else:
            raise KeyError("unknown")
        x = next(iter(s._my_claims(place, claim)), None)
        if not x:
            raise KeyError("unknown")
        if x["state"] != "refused":
            raise ValueError("state")
        s.p.health_auto.task(place, "claim_asked", "billing", claim, "health-claim-refused", t, p=p, why=x["why"], cents=x["cents"])
        s.db.commit()
        return None

    def ask_more(s, account, place, rx, now=None):
        """The person asks for more of a medicine that was handed out. It becomes the same question to the doctor as the pharmacist's own,
        once; the doctor decides, and the person reads the answer and its reason."""
        t = s._t(now)
        for a, p in s._links(account, t):
            ops = s._record(a, p) if a == place else []
            if any(op["id"] == rx and op["kind"] == "rx" for op in ops):
                if any(op["kind"] == "again" and op["d"]["rx"] == rx for op in ops):
                    return None
                if not any(op["kind"] == "dispensed" and op["d"].get("rx") == rx for op in ops):
                    raise ValueError("state")
                s._own(place, f"person:{p}", p, "again", {"rx": rx}, t)
                s.db.commit()
                return None
        raise KeyError("unknown")

    def ask_mend(s, account, place, entry, why, now=None):
        """Something in the record is wrong. The person points at an entry and says in which of three ways; no words are typed. It is a task
        for the clinical lead. Nothing changes by itself, and the old entry always stays readable beside its correction."""
        t = s._t(now)
        if why not in H.REG["person"]["wrong"]:
            raise ValueError("reason")
        for a, p in s._links(account, t):
            op = next((x for x in s._record(a, p) if x["id"] == entry), None) if a == place else None
            if op and H.for_person(op, set()) is not None:
                s.p.health_auto.task(place, "please_correct", "clinical_lead", f"mend/{lookup_digest(account)[:16]}/{entry}", "health-odd-looks", t, p=p, wrong=why, entry_day=op["at"] * 60)
                s.db.commit()
                return None
        raise KeyError("unknown")

    def cover_looks(s, insurer, member):
        """Who asked about this member, for the insurer's own answer to the member."""
        return [{"place": r[0], "by": r[1], "at": r[2]} for r in s.db.execute("select place, person, at from hc_asked where insurer=? and k=? order by at", (insurer, s._member(insurer, member)))]

    def recall(s, supplier, batch, item, why, now=None):
        """A letter to every place this supplier sent the batch to, from the cloud's own list of what was sent."""
        t = s._t(now)
        s._org(supplier, "supplier", t)
        places = set()
        for place, lid, box in s.db.execute("select sender, id, box from hc_letters where kind='supply' and receiver=?", (supplier,)).fetchall():
            for h in json.loads(s._open(f"letter/{place}", box))["history"]:
                if any(b.get("batch") == batch for b in h["d"].get("batches", [])):
                    places.add(place)
        for place in sorted(places):
            s.send(supplier, "recall", place, {"id": f"{batch}", "batch": batch, "item": item, "why": why}, now=t)
        return sorted(places)

    def recall_open(s, supplier, batch):
        """The places that have not answered yet. A recall is never finished while there is one."""
        return [r[0] for r in s.db.execute("select receiver from hc_letters where kind='recall' and sender=? and id=? and state<>'kept' order by receiver", (supplier, batch))]

    def prepare_pay(s, insurer, place, by, now=None):
        """Every approved claim of one place that is in no other run, as one payment."""
        s._org(insurer, "insurer", s._t(now))
        busy = {i for r in s.db.execute("select ids from hc_runs where insurer=? and place=? and state<>'failed'", (insurer, place)) for i in json.loads(r[0])}
        ids, cents = [], 0
        for lid, box in s.db.execute("select id, box from hc_letters where kind='claim' and sender=? and receiver=? and state in ('approved','part_approved') order by id", (place, insurer)).fetchall():
            if lid not in busy:
                ids.append(lid)
                cents += json.loads(s._open(f"letter/{place}", box))["history"][-1]["d"]["pays"]
        if not ids or not by:
            raise ValueError("nothing")
        ref = f"HP-{s._next('run')}"
        s.db.execute("insert into hc_runs values(?,?,?,?,?,?,null,'prepared')", (ref, insurer, place, json.dumps(ids), cents, by))
        s.db.commit()
        return {"ref": ref, "claims": ids, "cents": cents}

    def release_pay(s, insurer, ref, by, now=None):
        s._org(insurer, "insurer", s._t(now))
        r = s.db.execute("select place, cents, prepared, state from hc_runs where ref=? and insurer=?", (ref, insurer)).fetchone()
        if not r or r[3] != "prepared":
            raise KeyError("unknown")
        if not by or by == r[2]:
            raise PermissionError("another_person")
        if not s.rail.pay(ref, insurer, r[0], r[1])["ok"]:
            raise RuntimeError("the payment partner did not take it")
        s.db.execute("update hc_runs set released=?, state='released' where ref=?", (by, ref))
        s.db.commit()

    def pay_runs(s, insurer):
        """Every payment run of this insurer as it stands now, so each of its computers shows the same."""
        return [{"ref": r[0], "place": r[1], "claims": json.loads(r[2]), "cents": r[3], "by": r[4], "released": r[5], "state": r[6]} for r in
                s.db.execute("select ref, place, ids, cents, prepared, released, state from hc_runs where insurer=? order by rowid", (insurer,))]

    def partner_paid(s, ref, ok, now=None):
        """The payment partner's own answer, once. Only this makes a claim paid; a failed payment frees its claims."""
        t = s._t(now)
        r = s.db.execute("select insurer, place, ids, state from hc_runs where ref=?", (ref,)).fetchone()
        if not r or r[3] == "prepared":
            raise KeyError("unknown")
        if r[3] != "released":
            return r[3]
        state = "paid" if ok else "failed"
        s.db.execute("update hc_runs set state=? where ref=?", (state, ref))
        for lid in json.loads(r[2]) if ok else []:
            x = s._letter("claim", lid, r[1], r[0])
            x["history"].append({"state": "paid", "at": t, "by": None, "d": {}})
            s._write("claim", lid, r[1], r[0], "paid", x, t)
        s.db.commit()
        return state
