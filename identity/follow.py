"""Choices that follow the person to every device, and their saved addresses (LynkID, build section 7; catalog/my-data.v1.json follow).

One place for a person's own choices: the last change wins on every device, whichever arrives first. A shared device never takes or gives
them, and the person may keep one device apart. A saved address lives only in the vault. The rules are core/my_data.py."""
import json, time, uuid

from core import my_data as D


def _now(n): return time.time() if n is None else n


class Follow:
    def __init__(s, account):
        s.a, s.db = account, account.db
        s.db.executescript("""
        create table if not exists fl_choices(person text, key text, value text, at real, device text, primary key(person, key));
        create table if not exists fl_apart(person text, device text, primary key(person, device));
        create table if not exists fl_addresses(id text primary key, person text, label text, ref text, at real);""")

    # ---- choices
    def follows(s, person, device): return s.db.execute("select 1 from fl_apart where person=? and device=?", (person, device)).fetchone() is None
    def keep_apart(s, person, device, apart=True, now=None):
        if apart: s.db.execute("insert or ignore into fl_apart values(?,?)", (person, device))
        else: s.db.execute("delete from fl_apart where person=? and device=?", (person, device))
        s.db.commit(); s.a.emit(person, "DeviceKeptApart", {"lynkid": s.a._lynkid(person), "apart": bool(apart)}, now)

    def put(s, person, device, key, value, at=None, shared=False, now=None):
        """A choice made on a device, perhaps earlier and offline. Says what counts now, so the device can follow it."""
        now = _now(now); bad = D.choice_problem(key, value)
        if bad: raise ValueError(bad)
        if shared: return {"kept": False, "why": "shared_device"}
        if not s.follows(person, device): return {"kept": False, "why": "this_device_only"}
        r = s.db.execute("select value,at,device from fl_choices where person=? and key=?", (person, key)).fetchone(); at = min(_now(at) if at is not None else now, now)
        if not D.newer(None if r is None else {"at": r[1], "device": r[2]}, at, device): return {"kept": False, "why": "a_later_change", "value": json.loads(r[0])}
        s.db.execute("insert or replace into fl_choices values(?,?,?,?,?)", (person, key, json.dumps(value, ensure_ascii=False), at, device)); s.db.commit(); return {"kept": True, "value": value}

    def pull(s, person, device, shared=False, since=0):
        """What a device takes when the person signs in or comes back online; nothing on a shared device or one kept apart."""
        if shared or not s.follows(person, device): return {}
        return {k: json.loads(v) for k, v in s.db.execute("select key,value from fl_choices where person=? and at>? order by key", (person, since))}
    def all(s, person): return {k: json.loads(v) for k, v in s.db.execute("select key,value from fl_choices where person=? order by key", (person,))}

    # ---- saved addresses
    def _open(s, ref):
        """An address kept before the details came is only its text."""
        v = s.a.p.vault.get(ref) or ""
        try: x = json.loads(v)
        except ValueError: x = v
        return x if isinstance(x, dict) and "text" in x else {"text": v, **D.address_details(None)}
    def addresses(s, person):
        """The person's addresses, the one used first on top."""
        return [{"id": i, "label": l, **s._open(ref), "at": at} for i, l, ref, at in s.db.execute("select id,label,ref,at from fl_addresses where person=? order by at, id", (person,))]
    def _told(s, person, now): s.a.emit(person, "SavedAddressesChanged", {"lynkid": s.a._lynkid(person), "count": len(s.addresses(person))}, now)
    def save_address(s, person, label, text, now=None, more=None, change=None):
        """Keeps a new address, or changes one (`change` is its id). ValueError names everything to fix, separated by spaces."""
        text = " ".join(str(text).split()); held = [x for x in s.addresses(person) if x["id"] != change]; more_ = D.address_details(more)
        same = None if change else next((x for x in held if text and x["text"].casefold() == text.casefold() and all(x[k] == more_[k] for k in more_ if more)), None)
        if same: return same["id"]                                                           # the same address twice is one
        bad = D.address_problems(label, text, more, len(held)) if more else [x for x in [D.address_problem(label, text, len(held))] if x]
        if bad: raise ValueError(" ".join(bad))
        kept = s.a.p.vault.put(person, "address", json.dumps({"text": text, **more_}, ensure_ascii=False))
        if change:
            r = s.db.execute("select ref from fl_addresses where id=? and person=?", (change, person)).fetchone()
            if not r: raise ValueError("unknown address")
            s.db.execute("delete from pii_vault where ref=?", r); s.db.execute("update fl_addresses set label=?, ref=? where id=?", (label, kept, change)); s.db.commit(); s._told(person, now); return change
        i = uuid.uuid4().hex; s.db.execute("insert into fl_addresses values(?,?,?,?,?)", (i, person, label, kept, _now(now))); s.db.commit()
        s._told(person, now); return i
    def use_first(s, person, i):
        """The address used first unless the person picks another."""
        first = s.db.execute("select min(at) from fl_addresses where person=?", (person,)).fetchone()[0]
        if not s.db.execute("update fl_addresses set at=? where id=? and person=?", ((first or 0) - 1, i, person)).rowcount: raise ValueError("unknown address")
        s.db.commit()
    def drop_address(s, person, i, now=None):
        r = s.db.execute("select ref from fl_addresses where id=? and person=?", (i, person)).fetchone()
        if not r: return False
        s.db.execute("delete from pii_vault where ref=?", r); s.db.execute("delete from fl_addresses where id=?", (i,)); s.db.commit()
        s._told(person, now); return True

    def gone(s, person):
        for t in ("fl_choices", "fl_apart", "fl_addresses"): s.db.execute(f"delete from {t} where person=?", (person,))
        s.db.commit()
