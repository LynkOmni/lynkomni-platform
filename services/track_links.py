"""Private tracking links and requests from the tracker, in the cloud (rules: core/track_links.py, catalog/track-links.v1.json).

A link is made by the business or the buyer for one tracked item and one role. Its code is shown once and kept only as a lookup
digest. Opening it gives the customer's view of the item (a receiver: the delivery only) and what may be asked. A request waits for
the business's answer and never moves a step. No signal carries a code, a place, a name or a contact."""
import json
import secrets
import time
import uuid

from core.secrethash import lookup_digest
from core.track_links import LINKS, choice_problem, link_state, offered, why_not

HOST = "https://shop.lynkomni.com"


class TrackLinks:
    def __init__(s, platform):
        s.p, s.vault, s.db = platform, platform.vault, platform.c.store.db
        s.db.executescript("""
        create table if not exists track_link(link_id text primary key, digest text unique, owner text, kind text, record text, role text, made real, stopped real);
        create table if not exists track_ask(ask_id text primary key, link_id text, owner text, kind text, record text, action text, choice text, state text, asked real, answered real, by text);
        create table if not exists track_take(owner text primary key, settings text);""")

    # ---- what the business takes
    def settings(s, owner):
        r = s.db.execute("select settings from track_take where owner=?", (owner,)).fetchone()
        return json.loads(r[0]) if r else {}

    def take(s, owner, action, on, role):
        """The owner or a manager switches one kind of request on or off; reporting a problem stays on."""
        if role not in ("owner", "manager"): raise PermissionError("the owner or a manager chooses this")
        if action not in LINKS["actions"]: raise ValueError("unknown request")
        if LINKS["actions"][action].get("always_on") and not on: raise ValueError("reporting a problem is always open")
        new = {**s.settings(owner), action: bool(on)}
        s.db.execute("insert or replace into track_take values(?,?)", (owner, json.dumps(new, sort_keys=True))); s.db.commit()
        return new

    # ---- links
    def _rec(s, kind, record): return s.p.tracking.t.recs.get((kind, record))

    def _ended_at(s, kind, record):
        r = s._rec(kind, record)
        if not r or not s.p.tracking.t._ended(kind, r): return None
        return max((x or 0) for x in r["reached"].values())

    def make(s, owner, kind, record, role, now=None):
        """A new link for one item and one role: {link_id, url}. The code is in this answer only."""
        now = time.time() if now is None else now
        r = s._rec(kind, record)
        if kind not in LINKS["kinds"] or not r or r["owner"] != owner: raise LookupError("no such item")
        if role not in LINKS["link"]["roles"]: raise ValueError("a link is for the buyer or the receiver")
        ended = s._ended_at(kind, record)
        live = [x for x in s.db.execute("select made from track_link where kind=? and record=? and stopped is null", (kind, record)) if link_state(x[0], now, ended) == "open"]
        if len(live) >= LINKS["link"]["most_links"]: raise ValueError("too many links: stop one first")
        if link_state(now, now, ended) != "open": raise ValueError("the item ended too long ago")
        code, link_id = secrets.token_urlsafe(LINKS["link"]["code_bytes"]), str(uuid.uuid4())
        s.db.execute("insert into track_link values(?,?,?,?,?,?,?,null)", (link_id, lookup_digest(code), owner, kind, record, role, now)); s.db.commit()
        s.p.cloud.signal(owner, "TrackingLinkMade", {"link_id": link_id, "kind": kind, "record": record, "role": role}, now=now)
        return {"link_id": link_id, "url": f"{HOST}{LINKS['link']['path']}#{code}"}

    def stop(s, owner, link_id, now=None):
        now = time.time() if now is None else now
        done = s.db.execute("update track_link set stopped=? where link_id=? and owner=? and stopped is null", (now, link_id, owner)).rowcount
        s.db.commit()
        if done: s.p.cloud.signal(owner, "TrackingLinkStopped", {"link_id": link_id}, now=now)
        return bool(done)

    def _open(s, code, now):
        r = s.db.execute("select link_id, owner, kind, record, role, made, stopped from track_link where digest=?", (lookup_digest(code or ""),)).fetchone()
        if not r: return None
        link = dict(zip(("link_id", "owner", "kind", "record", "role", "made", "stopped"), r))
        return link if link_state(link["made"], now, s._ended_at(link["kind"], link["record"]), link["stopped"] is not None) == "open" else None

    def _subject(s, link):
        """What the holder follows: a receiver of an order follows its delivery, never the order."""
        if link["role"] == "receiver" and link["kind"] == "order":
            kid = next((c for c in s._rec("order", link["record"])["children"] if c[0] == "delivery"), None)
            return tuple(kid) if kid else None
        return link["kind"], link["record"]

    def open(s, code, now=None):
        """What the page shows: {role, view, can, asks}; None for a wrong, stopped or ended link (the same answer for all three)."""
        now = time.time() if now is None else now
        link = s._open(code, now)
        if not link: return None
        sub = s._subject(link)
        asks = [{"action": a, "state": st} for a, st in s.db.execute("select action, state from track_ask where link_id=? order by asked", (link["link_id"],))]
        if not sub: return {"role": link["role"], "view": None, "can": [], "asks": asks}
        view = s.p.tracking.t.view(sub[0], sub[1], "customer", now)
        return {"role": link["role"], "view": view, "can": offered(sub[0], view["step"], link["role"], s.settings(link["owner"]), s._waiting(link)), "asks": asks}

    # ---- requests
    def _waiting(s, link):
        return {r[0] for r in s.db.execute("select action from track_ask where owner=? and kind=? and record=? and state='sent'", (link["owner"], link["kind"], link["record"]))}

    def ask(s, code, action, choice, points=(), now=None):
        """Sends one request to the business. {ok, ask_id} or {ok: False, why}. `points` are the pickup points it offers."""
        now = time.time() if now is None else now
        link = s._open(code, now)
        if not link: return {"ok": False, "why": "ended"}
        sub = s._subject(link)
        if not sub: return {"ok": False, "why": "too_late"}
        step = s.p.tracking.t._current(sub[0], s._rec(*sub))
        why = why_not(action, sub[0], step, link["role"], s.settings(link["owner"]), True, s._waiting(link)) or choice_problem(action, choice)
        if not why and LINKS["actions"][action]["input"] == "point" and choice not in points: why = "choose_point"
        if why: return {"ok": False, "why": why}
        kept = choice.strip()
        if LINKS["actions"][action]["input"] == "place":
            kept = s.vault.put(link["link_id"], "address", kept)
        ask_id = str(uuid.uuid4())
        s.db.execute("insert into track_ask values(?,?,?,?,?,?,?,?,?,null,null)", (ask_id, link["link_id"], link["owner"], link["kind"], link["record"], action, kept, "sent", now)); s.db.commit()
        s.p.cloud.signal(link["owner"], "TrackingRequestMade", {"ask_id": ask_id, "kind": link["kind"], "record": link["record"], "action": action}, now=now)
        return {"ok": True, "ask_id": ask_id}

    def waiting(s, owner):
        """The business's own list: what customers asked and nobody has answered yet, oldest first."""
        rows = s.db.execute("select ask_id, kind, record, action, choice, asked from track_ask where owner=? and state='sent' order by asked", (owner,))
        return [dict(zip(("ask_id", "kind", "record", "action", "choice", "asked"), r)) for r in rows]

    def answer(s, owner, ask_id, agreed, by, now=None):
        """The business answers once. The tracker does not move here: the change itself is its own event."""
        now = time.time() if now is None else now
        state = LINKS["states"]["agreed" if agreed else "refused"]
        done = s.db.execute("update track_ask set state=?, answered=?, by=? where ask_id=? and owner=? and state='sent'", (state, now, by, ask_id, owner)).rowcount
        s.db.commit()
        if done: s.p.cloud.signal(owner, "TrackingRequestAnswered", {"ask_id": ask_id, "agreed": bool(agreed)}, now=now)
        return bool(done)
