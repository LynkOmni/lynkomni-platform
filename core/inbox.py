"""LynkChat's one inbox and contact centre: the Python reference of ts/src/inboxlive.ts (rules in catalog/service.v1.json inbox and contact_centre;
the same stories run on both in contract/vectors/inbox.v1.json). Conversations on every channel, notes only the organisation's people see, the
collision guard, one answer per customer message, one status for a person across channels, capacity per channel, queues with skills, offers that pass
on, hand-overs, and service levels in business minutes. Times are whole minutes since 1970 (UTC). A message's words stay here and never go into an
event. Routing never reads a customer's value."""
import glob, json, os, re

from core import bizcal
from core import chat_desk as D
from core import chat_visit as VI
from core.chat import mask

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def _read(*path):
    with open(os.path.join(ROOT, *path), encoding="utf-8") as f: return json.load(f)
def code_words():
    """The words a code or password may hide behind, per language, from LynkChat's own word packs (ch_code_words)."""
    packs = {"en": _read("web", "chat", "strings.en.json"), **{os.path.basename(p)[:-5]: _read("web", "chat", "i18n", os.path.basename(p)) for p in sorted(glob.glob(os.path.join(ROOT, "web", "chat", "i18n", "*.json")))}}
    return {k: [w.strip() for w in re.split("[,،、፣]", d.get("texts", d)["ch_code_words"]) if w.strip()] for k, d in packs.items()}


SERVICE = _read("catalog", "service.v1.json")
IN, CC, CHANNELS, WORDS = SERVICE["inbox"], SERVICE["contact_centre"], SERVICE["channels"], code_words()
METRICS, OPEN, ASSISTANT, FAR = list(CC["metrics"]), ("new", "open", "on_hold"), "assistant", 2 ** 53 - 1
RANK = {k: i for i, k in enumerate(CC["priorities"])}
live = lambda ch: ch in CC["live_channels"]
base = lambda l: l.lower().split("-")[0]
no = lambda why, **more: {"ok": False, "why": why, **more}
LEFT = re.compile(r"\{([A-Za-z0-9_]+)\}")


class Inbox:
    def __init__(s, targets=None):
        s.convs, s.saved, s.agents, s.queues, s.calendars, s.custom = {}, [], {}, [], [bizcal.ALWAYS], []
        s.targets = json.loads(json.dumps(targets or CC["targets"]))
        s.msgs, s.by_msg, s.refs, s.seen, s.lists, s.named, s.states, s.n = {}, {}, {}, {}, [], [], [], 0
        s.label_words = []
    def _id(s, p): s.n += 1; return f"{p}-{s.n}"
    def _hide(s, c, text): r = mask(text, [*(WORDS.get(c["lang"]) or WORDS.get(base(c["lang"])) or []), *WORDS["en"]]); return r["text"], r["found"]
    def _keep(s, m): s.by_msg[m["id"]] = m; s.msgs.setdefault(m["conv"], []).append(m)
    def of(s, conv): return s.msgs.get(conv, [])
    def _mark(s, c, at, what, by): c["history"].append({"at": at, "what": what, "by": by})
    @staticmethod
    def _give(c, assignee, offered=None): c["assignee"], c["offered"] = assignee, offered

    # ---- conversations
    def open(s, channel, customer, org, lang, subject, at, priority="normal", tags=(), group=None, calendar=None):
        if channel not in CHANNELS: return no("channel")
        i = s._id("cv")
        s.convs[i] = {"id": i, "seq": len(s.convs), "channel": channel, "customer": customer, "org": org, "lang": lang, "assignee": None, "subject": subject, "opened": at, "last": at, "state": "new", "priority": priority,
                      "tags": list(tags), "group": group, "calendar": calendar or s.calendars[0]["id"], "offered": None, "declined": [], "waiting_since": at, "log": [{"state": "new", "at": at}], "solved_at": None,
                      "history": [{"at": at, "what": "opened", "by": "customer"}], "handed": None, "follows": None, "own": None}
        return {"ok": True, "id": i}
    def assign(s, conv, person, at=None):
        c = s.convs.get(conv)
        if not c: return no("conversation")
        a = s.agents.get(person)
        if a and (a["role"] == "observer" or a["gone"]): return no("agent")
        if person is None and c["assignee"] and at is not None: c["waiting_since"] = s._wait(conv, at)
        s._give(c, person)
        if a and at is not None: a["last_assigned"][c["channel"]] = at
        return {"ok": True}
    def _wait(s, conv, at): u = s.unanswered(conv); return u[0]["at"] if u else at
    def from_customer(s, conv, text, at, channel=None, ref=None, files=()):
        """The customer writes. The channel's own number (ref) delivered twice changes nothing; a closed conversation opens a new one that names it."""
        c = s.convs.get(conv)
        if not c: return no("conversation")
        if c.get("joined"): return s.from_customer(c["joined"], text, at, channel, ref, files)     # the chat went into another one
        if not text.strip() and not files: return no("empty")
        if len(files) > D.RULE["files_max"]: return no("files")
        key = (channel or c["channel"], ref) if ref else None; had = s.refs.get(key) if key else None
        if had: return {"ok": True, "id": had["id"], "conv": had["conv"]}
        if c["state"] == "closed" or (c["state"] == "solved" and at - (at if c["solved_at"] is None else c["solved_at"]) > CC["reopen_days"] * 1440):
            to = next((x["id"] for x in s.convs.values() if x["follows"] == conv and x["state"] != "closed"), None) or s.open(channel or c["channel"], c["customer"], c["org"], c["lang"], c["subject"], at, c["priority"], c["tags"], c["group"], c["calendar"])["id"]
            s.convs[to]["follows"] = conv; return {**s.from_customer(to, text, at, channel, ref, files), "why": "closed"}
        safe, found = s._hide(c, text); i = s._id("m")
        m = {"id": i, "conv": conv, "kind": "public", "author": c["customer"], "from_customer": True, "text": safe, "at": at, "channel": channel or c["channel"], "answers": [], "answered_by": None, **({"files": list(files)} if files else {})}
        s._keep(m)
        if key: s.refs[key] = m
        c["last"] = max(c["last"], at); again = c["state"] in ("pending", "on_hold", "solved")
        if again: s._move(c, "open", at, "customer")
        if not c["assignee"] and not c["offered"] and c["state"] != "new": c["waiting_since"] = min(c["waiting_since"], at)
        a = s.agents.get(c["assignee"])
        if again and live(c["channel"]) and a and a["status"] != "online": s._give(c, None); c["waiting_since"] = at; s._mark(c, at, "returned", "customer")
        return {"ok": True, "id": i, "conv": conv, **({"masked": found} if found else {})}
    def look(s, conv, person, at):
        s.seen[conv] = [x for x in s.seen.get(conv, []) if x[0] != person and at - x[1] < IN["collision_seconds"] / 60 + 1] + [(person, at)]; s._active(person, at)
        s.named = [x for x in s.named if not (x["to"] == person and x["conv"] == conv)]
    def others(s, conv, person, at): return [p for p, t in s.seen.get(conv, []) if p != person and (at - t) * 60 < IN["collision_seconds"]]
    def _answering(s, conv, person, at): return any((s.agents.get(p) or {}).get("role") != "observer" for p in s.others(conv, person, at))
    def unanswered(s, conv): return [m for m in s.of(conv) if m["from_customer"] and not m["answered_by"]]
    def write(s, conv, person, kind, text, at, confirm=False, seen_id=None, more=None):
        """An answer or a note. An answer is held until its writer confirms when someone else is on the conversation, when it is somebody else's, or when
        another answer came since the writer looked; it answers only what nobody has answered, and only what the writer had read."""
        c = s.convs.get(conv)
        if not c: return no("conversation")
        if kind not in IN["message_kinds"]: return no("kind")
        files, to, way = (more or {}).get("files") or [], (more or {}).get("reply_to"), (more or {}).get("way") or c["channel"]
        if not text.strip() and not files: return no("empty")
        if LEFT.search(text): return no("placeholder")
        if c["state"] == "closed": return no("closed")
        if len(files) > D.RULE["files_max"]: return no("files")
        if kind == "public" and way != c["channel"] and way not in s.ways(conv): return no("way")
        if files and way in ("text", "phone"): return no("way_files")
        if to and ((q := s.by_msg.get(to)) is None or q["conv"] != conv or q.get("removed")): return no("reply")
        if kind == "public" and (s.agents.get(person) or {}).get("role") == "observer": return no("observer")
        ids = [m["id"] for m in s.of(conv)]; at_seen = ids.index(seen_id) if seen_id in ids else -1
        if kind == "public" and not confirm:
            if s._answering(conv, person, at): return no("someone_else", held=True)
            if c["assignee"] and c["assignee"] != person: return no("assigned_to_other", held=True)
            if seen_id is not None and any(j > at_seen and not m["from_customer"] and m["kind"] == "public" and m["author"] != person for j, m in enumerate(s.of(conv))): return no("answered_meanwhile", held=True)
        s.look(conv, person, at); i = s._id("m"); waits = s.unanswered(conv) if kind == "public" else []
        read = waits if at_seen < 0 else [m for m in waits if ids.index(m["id"]) <= at_seen]
        for m in read: m["answered_by"] = i
        safe, found = s._hide(c, text)
        if kind == "public" and way in ("text", "phone"): safe = D.plain(safe)
        s._keep({"id": i, "conv": conv, "kind": kind, "author": person, "from_customer": False, "text": safe, "at": at, "channel": way if kind == "public" else c["channel"], "answers": [m["id"] for m in read], "answered_by": None, **({"files": files} if files else {}), **({"reply_to": to} if to else {})})
        c["last"] = max(c["last"], at); newer = len(waits) - len(read)
        if kind == "public" and c["state"] == "new": s._move(c, "open", at, person)
        told = [a for a in D.named(safe, [(a["id"], a["name"]) for a in s.agents.values() if not a["gone"]]) if a != person] if kind == "note" else []
        s.named += [{"to": a, "conv": conv, "msg": i, "by": person, "at": at} for a in told]
        return {"ok": True, "id": i, "answered": len(read), **({"named": told} if told else {}), **({"newer": newer} if newer else {}), **({"masked": found} if found else {})}
    def assist(s, conv, text, at, answering):
        c = s.convs.get(conv)
        if not c: return no("conversation")
        if not text.strip() or LEFT.search(text): return no("placeholder")
        if c["state"] in ("solved", "closed"): return no("closed")
        if s.with_person(conv, at): return no("person_has_it")
        i = s._id("m"); mine = s.unanswered(conv) if answering else []
        for m in mine: m["answered_by"] = i
        s._keep({"id": i, "conv": conv, "kind": "public", "author": ASSISTANT, "from_customer": False, "text": text, "at": at, "channel": c["channel"], "answers": [m["id"] for m in mine], "answered_by": None}); c["last"] = max(c["last"], at)
        if answering: s._move(c, "pending", at, ASSISTANT)
        return {"ok": True, "id": i, "answered": len(mine)}
    def with_person(s, conv, at):
        c = s.convs.get(conv); return bool(c and (c["assignee"] or c["offered"] or s._answering(conv, "", at) or s.first_answer(conv) is not None))
    def to_people(s, conv, at, urgent):
        c = s.convs.get(conv)
        if not c: return no("conversation")
        last = next((m for m in reversed(s.of(conv)) if m["from_customer"]), None); by = s.by_msg.get(last["answered_by"]) if last else None
        if by and by["author"] == ASSISTANT: last["answered_by"] = None; by["answers"].remove(last["id"])
        if urgent: c["priority"] = "urgent"
        if c["state"] != "new": s._move(c, "open", at, ASSISTANT)
        s._mark(c, at, "to_people", ASSISTANT); return {"ok": True}
    def remind(s, conv, text, at):
        """One reminder while a conversation waits on a quiet customer: once for each wait, in open hours only. It answers nothing and moves nothing."""
        c = s.convs.get(conv)
        if not c: return no("conversation")
        if not text.strip() or LEFT.search(text): return no("placeholder")
        since = c["log"][-1]["at"]
        if c["state"] != "pending" or s.unanswered(conv) or any(h["what"] == "reminded" and h["at"] >= since for h in c["history"]): return no("not_waiting")
        if bizcal.minutes(s.cal(c["calendar"]), at, at + 1) == 0: return no("closed_hours")
        i = s._id("m"); s._keep({"id": i, "conv": conv, "kind": "public", "author": ASSISTANT, "from_customer": False, "text": text, "at": at, "channel": c["channel"], "answers": [], "answered_by": None})
        c["last"] = max(c["last"], at); s._mark(c, at, "reminded", ASSISTANT); return {"ok": True, "id": i}
    def customer_view(s, conv): return [m for m in s.of(conv) if m["kind"] == "public"]
    def first_answer(s, conv): return next((m["at"] for m in s.of(conv) if m["kind"] == "public" and not m["from_customer"] and m["author"] != ASSISTANT and not m.get("removed")), None)
    def set_state(s, conv, state, by, at):
        c = s.convs.get(conv)
        if not c: return no("conversation")
        if c["state"] == "closed": return no("closed")
        if state == "closed" and c["state"] != "solved": return no("solve_first")
        if state == "new" or state not in CC["conversation_states"]: return no("state")
        s._move(c, state, at, by); s._active(by, at); return {"ok": True}
    def _move(s, c, state, at, by):
        c["own"] = None
        if c["state"] == state: return
        c["state"] = state; c["log"].append({"state": state, "at": at}); s._mark(c, at, state, by)
        if state == "solved": c["solved_at"] = at
        if c["offered"] and state not in OPEN: s._give(c, c["assignee"])
    # states of the business's own: a name for one of LynkChat's states, so every clock stays as it is
    def add_state(s, by, name, base):
        n = D.label(name)
        if not s._lead(by): return no("role")
        if not 1 <= len(n) <= D.RULE["label_chars"]: return no("name")
        if base not in ("open", "pending", "on_hold", "solved"): return no("state")
        if any(x["name"].casefold() == n.casefold() for x in s.states): return no("exists")
        if len(s.states) >= CC["custom_statuses_max"]: return no("limit")
        i = s._id("st"); s.states.append({"id": i, "name": n, "base": base}); return {"ok": True, "id": i}
    def drop_state(s, by, id_):
        """The name goes; the chats stay in the state behind it."""
        if not s._lead(by): return no("role")
        n = len(s.states); s.states = [x for x in s.states if x["id"] != id_]
        if len(s.states) == n: return no("state")
        for c in s.convs.values():
            if c["own"] == id_: c["own"] = None
        return {"ok": True}
    def use_state(s, conv, id_, by, at):
        x = next((x for x in s.states if x["id"] == id_), None)
        if not x: return no("state")
        r = s.set_state(conv, x["base"], by, at)
        if r["ok"]: s.convs[conv]["own"] = id_
        return r
    def set_hours(s, by, cal):
        """The business's opening days. A chat already open keeps the days it was promised with."""
        if not s._lead(by): return no("role")
        bad = bizcal.problems(cal)
        if bad: return no(bad[0])
        i = s._id("hours"); s.calendars.insert(0, {**{k: cal[k] for k in ("offset", "days", "open", "close")}, "holidays": sorted(set(cal.get("holidays") or [])), "changes": list(cal.get("changes") or []), "id": i}); return {"ok": True, "id": i}
    def ways(s, conv):
        """The ways an answer may go out: this chat's own, and those the customer has written on themself. A call is not a way to write."""
        c = s.convs.get(conv)
        if not c: return []
        used = {m["channel"] for o in s.convs.values() if c["customer"] and o["customer"] == c["customer"] for m in s.of(o["id"]) if m["from_customer"]}
        return [ch for ch in CHANNELS if ch == c["channel"] or (ch in used and ch != "phone")]
    def start(s, by, channel, customer, org, lang, text, at):
        """The business writes first: only to someone who wrote to it before, on a way they used themself, and never beside a chat that is still open."""
        a = s.agents.get(by); theirs = [c for c in s.convs.values() if customer and c["customer"] == customer]
        if not a or a["gone"] or a["role"] == "observer": return no("observer")
        used = {m["channel"] for c in theirs for m in s.of(c["id"]) if m["from_customer"]}
        if not used: return no("unknown")
        open_ = next((c["id"] for c in theirs if c["state"] not in ("solved", "closed")), None)
        if open_: return no("has_chat", conv=open_)
        if channel not in used or channel == "phone": return no("way")
        if not text.strip(): return no("empty")
        if LEFT.search(text): return no("placeholder")
        i = s.open(channel, customer, org, lang, "", at)["id"]; c = s.convs[i]; c["history"][0]["by"] = by; s.assign(i, by, at)
        r = s.write(i, by, "public", text, at, True); s._move(c, "pending", at, by); return {**r, "conv": i}
    def _step(s, conv, by, live=True):
        c = s.convs.get(conv); a = s.agents.get(by)
        return no("conversation") if not c else no("observer") if a and (a["role"] == "observer" or a["gone"]) else no("closed") if live and c["state"] in ("solved", "closed") else None
    def give_to(s, conv, person, by, at):
        """A person takes a chat, or gives it to a colleague by name. An offer to someone else ends with it."""
        why = s._step(conv, by); a = s.agents.get(person)
        if why: return why
        if not a or a["role"] == "observer" or a["gone"]: return no("agent")
        c = s.convs[conv]
        if c["assignee"] == person: return {"ok": True}
        s.assign(conv, person, at); s._mark(c, at, "given", by); s._active(by, at); return {"ok": True}
    def set_priority(s, conv, priority, by, at):
        why = s._step(conv, by)
        if why: return why
        if priority not in CC["priorities"]: return no("priority")
        c = s.convs[conv]
        if c["priority"] != priority: c["priority"] = priority; s._mark(c, at, f"priority_{priority}", by)
        return {"ok": True}
    def add_label(s, conv, text, by):
        why = s._step(conv, by, False)
        if why: return why
        c = s.convs[conv]; bad = D.label_why(text, c["tags"]); t = D.label(text)
        if bad: return no(bad)
        if t.casefold() not in [x.casefold() for x in c["tags"]]: c["tags"].append(t)
        return {"ok": True}
    def drop_label(s, conv, text, by):
        why = s._step(conv, by, False)
        if why: return why
        c = s.convs[conv]; c["tags"] = [t for t in c["tags"] if t != text]; return {"ok": True}
    def _said(s, m, person):
        """What the rule asks of a message: the customer's own word after an answer counts as having answered it."""
        ms = s.of(m["conv"]); after = ms[ms.index(m) + 1:]
        return {"mine": m["author"] == person != ASSISTANT and not m["from_customer"], "words": m["kind"] in IN["message_kinds"], "at": m["at"], "removed": bool(m.get("removed")), "answered": m["kind"] == "public" and any(x["from_customer"] for x in after)}
    def correct(s, conv, msg, person, text, at):
        why = s._step(conv, person, False); m = s.by_msg.get(msg)
        if why: return why
        if not m or m["conv"] != conv: return no("conversation")
        bad = D.fix_why(s._said(m, person), text, at) or ("placeholder" if LEFT.search(text) else "")
        if bad: return no(bad)
        safe, found = s._hide(s.convs[conv], text)
        if safe != m["text"]: m["text"] = safe; m["edited"] = at
        return {"ok": True, "id": msg, **({"masked": found} if found else {})}
    def take_back(s, conv, msg, person, at):
        """The words go for both sides; what it answered waits again, unless a later answer of a person stands."""
        why = s._step(conv, person, False); m = s.by_msg.get(msg)
        if why: return why
        if not m or m["conv"] != conv: return no("conversation")
        bad = D.back_why(s._said(m, person), at)
        if bad: return no(bad)
        ms = s.of(conv); m["text"] = ""; m["removed"] = at; m.pop("edited", None); m.pop("files", None)
        nxt = next((x for x in ms[ms.index(m) + 1:] if x["kind"] == "public" and not x["from_customer"] and x["author"] != ASSISTANT and not x.get("removed")), None)
        for i in m["answers"]: s.by_msg[i]["answered_by"] = nxt["id"] if nxt else None
        if nxt: nxt["answers"] = [*m["answers"], *nxt["answers"]]
        waits = bool(m["answers"]) and not nxt; m["answers"] = []; c = s.convs[conv]
        if waits and c["state"] in ("pending", "solved"): s._move(c, "open", at, person)
        return {"ok": True, "id": msg, **({"waits": True} if waits else {})}
    def join(s, conv, other, by, at):
        """Two chats of one customer become one: the messages stand in the order they came, and the other chat closes and points here."""
        why = s._step(conv, by) or s._step(other, by, False)
        if why: return why
        c, o = s.convs[conv], s.convs[other]; bad = D.join_why(c, o)
        if bad: return no(bad)
        for m in s.of(other): m["conv"] = conv
        s.msgs[conv] = sorted([*s.of(conv), *s.of(other)], key=lambda m: m["at"]); s.msgs[other] = []
        c["opened"] = c["log"][0]["at"] = min(c["opened"], o["opened"]); c["last"] = max(c["last"], o["last"]); c["waiting_since"] = min(c["waiting_since"], o["waiting_since"])
        if D.RANK[o["priority"]] > D.RANK[c["priority"]]: c["priority"] = o["priority"]
        for t in o["tags"]:
            if len(c["tags"]) < D.RULE["labels_max"] and t.casefold() not in [x.casefold() for x in c["tags"]]: c["tags"].append(t)
        if c["state"] == "pending" and s.unanswered(conv): s._move(c, "open", at, by)
        s._give(o, None); s._move(o, "closed", at, by); o["solved_at"] = at; o["joined"] = conv; s._mark(c, at, "joined", by); return {"ok": True, "id": conv}
    def hide_part(s, conv, msg, part, reason, by, at):
        """A lead hides a sensitive part of a message for good, on both sides. What it was is kept nowhere, only that it happened and why."""
        c = s.convs.get(conv); m = s.by_msg.get(msg)
        if not c or not m or m["conv"] != conv: return no("conversation")
        if not s._lead(by): return no("role")
        if m.get("removed"): return no("gone")
        text, bad = D.hide(m["text"], part, reason)
        if bad: return no(bad)
        m["text"] = text; m["hidden"] = at; s._mark(c, at, f"hidden_{reason}", by); return {"ok": True, "id": msg}
    # ---- lists of one's own
    def add_list(s, person, name, ask):
        """A search kept under a name, only because its owner asks for it; the same name again replaces it."""
        n = D.label(name); a = s.agents.get(person); mine = [x for x in s.lists if x["owner"] == person]
        if not a or a["gone"]: return no("agent")
        if not 1 <= len(n) <= D.RULE["list_chars"]: return no("name")
        if not any((ask.get(k) or "").strip() for k in ("words", "channel", "state")): return no("empty")
        had = next((x for x in mine if x["name"].casefold() == n.casefold()), None); kept = {k: ask.get(k) or "" for k in ("words", "channel", "state")}
        if had: had.update(name=n, ask=kept); return {"ok": True, "id": had["id"]}
        if len(mine) >= D.RULE["lists_max"]: return no("full")
        i = s._id("ls"); s.lists.append({"id": i, "owner": person, "name": n, "ask": kept}); return {"ok": True, "id": i}
    def drop_list(s, person, id_):
        n = len(s.lists); s.lists = [x for x in s.lists if not (x["id"] == id_ and x["owner"] == person)]; return {"ok": True} if len(s.lists) < n else no("list")
    def lists_for(s, person): return [x for x in s.lists if x["owner"] == person]
    def tag(s, conv, tags):
        c = s.convs.get(conv)
        if not c: return no("conversation")
        c["tags"] += [t for t in dict.fromkeys(tags) if t not in c["tags"]]; return {"ok": True}

    # ---- saved replies
    def add_saved(s, title, text, owner=None, state=None, tags=(), variants=None):
        if not title.strip() or not text.strip(): return no("empty")
        if state == "new": return no("state")
        i = s._id("sr"); s.saved.append({"id": i, "title": title, "text": text, "variants": dict(variants or {}), "owner": owner, "state": state, "tags": list(tags), "uses": 0}); return {"ok": True, "id": i}
    def _reply_of(s, by, id_):
        """The saved reply this person may change: their own, or one of the whole team when they are a lead."""
        r = next((x for x in s.saved if x["id"] == id_), None)
        return no("saved_reply") if not r or r["owner"] not in (None, by) else no("role") if r["owner"] is None and not s._lead(by) else r
    def set_saved(s, by, id_, title, text, variants=None):
        r = s._reply_of(by, id_)
        if "ok" in r: return r
        if not title.strip() or not text.strip(): return no("empty")
        r.update(title=title, text=text, variants=dict(r["variants"] if variants is None else variants)); return {"ok": True, "id": id_}
    def drop_saved(s, by, id_):
        r = s._reply_of(by, id_)
        if "ok" in r: return r
        s.saved.remove(r); return {"ok": True}
    def named_for(s, person): return [x for x in s.named if x["to"] == person]
    def fill(s, id_, vars_, lang=None):
        r = next((x for x in s.saved if x["id"] == id_), None)
        if not r: return no("saved_reply")
        missing = []
        def put(m):
            v = vars_.get(m[1])
            if v is None or not v.strip(): missing.append(m[1]); return m[0]
            return v
        text = LEFT.sub(put, (lang and r["variants"].get(lang)) or r["text"])
        return no("placeholder", missing=missing) if missing else {"ok": True, "text": text}
    def use_saved(s, conv, id_, person, vars_, at, confirm=False, seen_id=None):
        c = s.convs.get(conv)
        if not c: return no("conversation")
        r = next((x for x in s.saved if x["id"] == id_ and x["owner"] in (None, person)), None)
        if not r: return no("saved_reply")
        f = s.fill(id_, vars_, c["lang"])
        if not f["ok"]: return no(f["why"])
        w = s.write(conv, person, "public", f["text"], at, confirm, seen_id)
        if not w["ok"]: return w
        r["uses"] += 1; s.tag(conv, r["tags"])
        if r["state"] and not w.get("newer"): s._move(c, r["state"], at, person)
        return w

    # ---- people
    def add_agent(s, id_, name, role="agent", groups=(), skills=(), langs=(), capacity=None):
        s.agents[id_] = {"id": id_, "name": name, "role": role, "groups": list(groups), "skills": list(skills), "langs": list(langs), "status": "offline", "custom": None, "capacity": {**CC["capacity"], **(capacity or {})}, "last_assigned": {}, "last_active": 0, "gone": False}
        return s.agents[id_]
    def _lead(s, by): return (s.agents.get(by) or {}).get("role") in ("lead", "admin")
    def _active(s, person, at):
        a = s.agents.get(person)
        if a: a["last_active"] = max(a["last_active"], at)
    def add_custom(s, by, name):
        if not s._lead(by): return no("role")
        if not name.strip(): return no("empty")
        if len(s.custom) >= CC["custom_statuses_max"]: return no("limit")
        if name not in s.custom: s.custom.append(name)
        return {"ok": True}
    def _held(s, person): return [c for c in s.convs.values() if c["assignee"] == person or (c["offered"] or {}).get("to") == person]
    def leave(s, agent, by, at):
        a = s.agents.get(agent)
        if not a or a["gone"]: return no("agent")
        if not s._lead(by) or agent == by: return no("role")
        a.update(status="offline", custom=None, gone=True); s.lists = [x for x in s.lists if x["owner"] != agent]; s.named = [x for x in s.named if x["to"] != agent]; s.saved = [x for x in s.saved if x["owner"] != agent]; n = 0
        for c in s._held(agent):
            mine = (c["offered"] or {}).get("to") == agent; s._give(c, None)
            if c["state"] not in ("solved", "closed"):
                n += 1
                if not mine: c["waiting_since"] = s._wait(c["id"], at)
            s._mark(c, at, "returned", by)
        return {"ok": True, "returned": n}
    def set_status(s, agent, status, at, custom=None):
        a = s.agents.get(agent)
        if not a or a["gone"]: return no("agent")
        if custom is not None and (status != "away" or custom not in s.custom): return no("custom")
        a["status"], a["custom"], a["ending"] = status, custom, False
        if status == "online": a["last_active"] = at; return {"ok": True}
        for c in s._held(agent):
            if (c["offered"] or {}).get("to") == agent: s._give(c, None); s._mark(c, at, "returned", agent)
            if c["assignee"] == agent and c["state"] in OPEN and live(c["channel"]): s._give(c, None); c["waiting_since"] = s._wait(c["id"], at); s._mark(c, at, "returned", agent)
        return {"ok": True}
    # ---- working hours, several people at once, proposed labels and the big screen (contact_centre.work)
    def work_hours(s, by, agent, hours):
        """hours: a calendar (days, open, close, offset, holidays, changes), or None for none."""
        a = s.agents.get(agent)
        if not s._lead(by): return no("role")
        if not a or a["gone"]: return no("agent")
        cal = {"id": "work", "holidays": [], "changes": [], **hours} if hours else None
        if cal and bizcal.problems(cal): return no("hours")
        a["hours"], a["on"] = cal, None; return {"ok": True}
    def work_shifts(s, agent, shifts):
        """The shifts of LynkHR, when the business has it: [[from, to], ...]; they stand before the hours. None takes them away."""
        a = s.agents.get(agent)
        if not a or a["gone"]: return no("agent")
        if shifts is not None and (len(shifts) > CC["work"]["shifts_max"] or any(x >= y for x, y in shifts)): return no("hours")
        a["shifts"], a["on"] = None if shifts is None else sorted([x, y] for x, y in shifts), a.get("on"); return {"ok": True}
    @staticmethod
    def works(a, now):
        """At work now by their hours; None when nobody set any."""
        if a.get("shifts") is not None: return any(x <= now < y for x, y in a["shifts"])
        return bizcal.minutes(a["hours"], now, now + 1) > 0 if a.get("hours") else None
    def here(s, agent, yes, now):
        """LynkChat is open on this person's device, or not any more."""
        a = s.agents.get(agent)
        if not a or a["gone"]: return no("agent")
        a["here"] = yes; late = yes and a.get("wait_on") and s.works(a, now)
        if late: a["wait_on"] = False; s.set_status(agent, "online", now)
        return {"ok": True, "online": bool(late)}
    def _hours(s, now):
        for a in s.agents.values():
            w = None if a["gone"] else s.works(a, now)
            if w is None: a["on"] = None; a["ending"] = False; continue
            if a.get("on") is not None and w != a["on"]:
                a["wait_on"] = False
                if w:
                    a["ending"] = False
                    if a.get("here") and a["status"] == "offline": s.set_status(a["id"], "online", now)
                    elif a["status"] == "offline": a["wait_on"] = True
                elif a["status"] != "offline": a["ending"] = True
            a["on"] = w
            if a.get("ending"):
                for c in s._held(a["id"]):                       # an offer nobody took yet goes to a colleague
                    if (c["offered"] or {}).get("to") == a["id"]: s._give(c, None); s._mark(c, now, "returned", a["id"])
                if not any(c["assignee"] == a["id"] and live(c["channel"]) and c["state"] in OPEN for c in s._held(a["id"])): s.set_status(a["id"], "offline", now)
    def status_many(s, by, agents, status, at, custom=None):
        """A lead sets several people at once; each is told who did it. What could not be done is said."""
        if not s._lead(by): return no("role")
        if status not in CC["statuses"]: return no("status")
        done, left = [], []
        for i in dict.fromkeys(agents):
            r = no("agent") if (s.agents.get(i) or {}).get("role") == "observer" else s.set_status(i, status, at, custom)
            if not r["ok"]: left.append([i, r["why"]]); continue
            done.append(i)
            if i != by: s.agents[i]["told"] = {"by": by, "status": status, "custom": custom, "at": at}
        return {"ok": bool(done), "done": done, "left": left, **({} if done else {"why": left[0][1] if left else "empty"})}
    def told_read(s, agent):
        a = s.agents.get(agent)
        if a: a["told"] = None
        return {"ok": bool(a)}
    def set_label_words(s, by, label, words):
        """The business's own words for a label; none takes it off the list."""
        W, t = CC["work"], D.label(label); ws = list(dict.fromkeys(w for w in (" ".join(x.split()) for x in words) if w))
        if not s._lead(by): return no("role")
        if D.label_why(label, []): return no("label")
        if len(ws) > W["words_max"] or any(len(w) > W["word_chars"] for w in ws): return no("words")
        rest = [x for x in s.label_words if x["label"].casefold() != t.casefold()]
        if ws and len(rest) >= W["sets_max"]: return no("limit")
        s.label_words = rest + ([{"label": t, "words": ws}] if ws else []); return {"ok": True}
    def proposed(s, conv):
        """Labels whose words the customer wrote lately, the newest list order first; a person adds them."""
        from core.chat_answers import match, tokens              # the answers use this file too
        c, W = s.convs.get(conv), CC["work"]
        if not c or not s.label_words: return []
        ms = [m["text"] for m in s.of(conv) if m["from_customer"] and not m.get("removed")][-W["look_back"]:]; has = {x.casefold() for x in [*c["tags"], *c.get("no_labels", [])]}
        said = [tokens(x, c["lang"]) for x in ms]
        return [x["label"] for x in s.label_words if x["label"].casefold() not in has and any(match(w, t, c["lang"]) == 10000 for w in x["words"] for t in said)][:W["proposed_max"]]
    def not_label(s, conv, label, by):
        why = s._step(conv, by, False)
        if why: return why
        c = s.convs[conv]; c["no_labels"] = [*c.get("no_labels", []), D.label(label)]; return {"ok": True}
    def big(s, now):
        """The big screen for the whole team: numbers only, nobody by name."""
        b = s.board(now); qs = b["queues"]; st = [a["status"] for a in s.agents.values() if a["role"] != "observer" and not a["gone"]]
        return {"waiting": sum(q["waiting"] for q in qs), "longest": max([q["longest"] for q in qs] + [0]), "at_risk": sum(q["at_risk"] for q in qs), "missed": sum(q["missed"] for q in qs), "open": b["open"], "online": st.count("online"), "away": st.count("away"),
                "queues": [{"id": q["id"], "name": q["name"], "waiting": q["waiting"], "longest": q["longest"], "state": "missed" if q["missed"] else "at_risk" if q["at_risk"] else "ok"} for q in qs]}
    def load(s, agent, ch, now):
        quiet = live(ch) and ch != "phone"
        return sum(1 for c in s._held(agent) if c["channel"] == ch and ((c["offered"] or {}).get("to") == agent or (c["state"] in ("new", "open") and not (quiet and now - c["last"] >= CC["inactive_minutes"]))))
    def spare(s, agent, ch, now): a = s.agents.get(agent); return a["capacity"][ch] - s.load(agent, ch, now) if a else 0

    # ---- queues and routing
    def add_queue(s, by, id_, name, primary, channels=(), langs=(), tags=(), priorities=(), fallback=(), skills=(), optional=(), mode="spare_capacity"):
        if not s._lead(by): return no("role")
        if not primary: return no("group")
        if any(q["id"] == id_ for q in s.queues): return no("exists")
        s.queues.append({"id": id_, "name": name, "channels": list(channels), "langs": list(langs), "tags": list(tags), "priorities": list(priorities), "primary": list(primary), "fallback": list(fallback), "skills": list(skills), "optional": list(optional), "mode": mode, "last": ""})
        return {"ok": True, "id": id_}
    def queue_of(s, c):
        return next((q for q in s.queues if (not q["channels"] or c["channel"] in q["channels"]) and (not q["langs"] or c["lang"] in q["langs"] or base(c["lang"]) in q["langs"])
                     and (not q["tags"] or set(q["tags"]) & set(c["tags"])) and (not q["priorities"] or c["priority"] in q["priorities"])), None)
    def queue_for(s, c): return None if c["handed"] else s.queue_of(c)
    def waiting(s, now):
        def due(c): t = s.reply(c, now); return FAR if not t or t["due"] is None else t["due"]
        return sorted((c for c in s.convs.values() if not c["assignee"] and not c["offered"] and c["state"] in ("new", "open")), key=lambda c: (due(c), -RANK[c["priority"]], c["waiting_since"], c["seq"]))
    def place(s, conv, now):
        """Where a waiting customer stands in line, and about how long: {"place", "minutes"}; None once somebody has the chat. Only chats that wait
        for the same people count, and the place never goes back."""
        l = [x for x in s.waiting(now) if not s._had_word(x["id"])]; c = next((x for x in l if x["id"] == conv), None)
        if not c: return None
        mine = s._groups(c, s.queue_for(c)); same = [x["id"] for x in l if s._groups(x, s.queue_for(x)) == mine]; had = c.get("place") or [None, None]
        done = sorted((f, bizcal.minutes(s.cal(x["calendar"]), x["opened"], f)) for x in s.convs.values() if x["channel"] == c["channel"] and (f := s.first_answer(x["id"])) is not None)
        r = VI.line(same.index(conv), [w for _, w in done], bizcal.minutes(s.cal(c["calendar"]), c["waiting_since"], now), had[1] if had[0] == c["waiting_since"] else None)
        c["place"] = [c["waiting_since"], r["place"]]; return r
    def _had_word(s, conv):
        """The last word is from somebody of the team: nobody waits in line then."""
        m = next((m for m in reversed(s.of(conv)) if m["kind"] == "public" and not m.get("removed")), None); return bool(m) and not m["from_customer"] and m["author"] != ASSISTANT
    @staticmethod
    def _speaks(a, lang): return not a["langs"] or any(l == lang or base(l) == base(lang) for l in a["langs"])
    def _could(s, a, c, q): return a["role"] != "observer" and not a["gone"] and s._speaks(a, c["lang"]) and all(k in a["skills"] for k in (q["skills"] if q else ()))
    def _eligible(s, a, c, q, now):
        if a["status"] != "online" or a.get("ending") or a["id"] in c["declined"] or not s._could(a, c, q): return False
        if q and now - c["waiting_since"] < CC["skills_timeout_minutes"] and not all(k in a["skills"] for k in q["optional"]): return False
        return s.spare(a["id"], c["channel"], now) > 0
    @staticmethod
    def _groups(c, q): return [[c["handed"]]] if c["handed"] else [q["primary"], q["fallback"]] if q else [[c["group"]]] if c["group"] else None
    def _pool(s, c, q, now):
        gs = s._groups(c, q)
        if gs is None: return [a for a in s.agents.values() if s._eligible(a, c, None, now)]
        for g in gs:
            p = [a for a in s.agents.values() if set(a["groups"]) & set(g) and s._eligible(a, c, q, now)]
            if p: return p
        return []
    @staticmethod
    def _in(a, gs): return not gs or any(set(a["groups"]) & set(g) for g in gs)
    def nobody(s, now):
        """Waiting conversations nobody in the team could ever take, and why."""
        out = []
        for c in s.waiting(now):
            q = s.queue_for(c); gs = s._groups(c, q); team = [a for a in s.agents.values() if not a["gone"] and a["role"] != "observer" and s._in(a, gs)]
            if not any(s._could(a, c, q) for a in team): out.append({"conv": c["id"], "why": "group" if not team else "language" if not any(s._speaks(a, c["lang"]) for a in team) else "skill"})
        return out
    def route(s, now):
        for c in s.convs.values():
            if c["offered"] and now - c["offered"]["at"] >= CC["offer_minutes"]: to = c["offered"]["to"]; c["declined"].append(to); s._mark(c, now, "not_accepted", to); s._give(c, None)
        n = 0
        for c in s.waiting(now):
            q, ch = s.queue_for(c), c["channel"]; pool = s._pool(c, q, now)
            if not pool and c["declined"]:                                        # everyone here let it go once: the round starts again
                gs = s._groups(c, q)
                if not any(a["status"] == "online" and a["id"] not in c["declined"] and s._could(a, c, q) and s._in(a, gs) for a in s.agents.values()): c["declined"] = []; pool = s._pool(c, q, now)
            if not pool: continue
            if q and q["mode"] == "round_robin": l = sorted(pool, key=lambda a: a["id"]); pick = next((a for a in l if a["id"] > q["last"]), l[0]); q["last"] = pick["id"]
            else: pick = min(pool, key=lambda a: (-s.spare(a["id"], ch, now), a["last_assigned"].get(ch, -1), a["id"]))
            pick["last_assigned"][ch] = now; n += 1
            if live(ch): s._give(c, None, {"to": pick["id"], "at": now}); s._mark(c, now, "offered", pick["id"])
            else: s._give(c, pick["id"]); s._mark(c, now, "assigned", "routing")
        return n
    def accept(s, conv, agent, now):
        c = s.convs.get(conv)
        if not c: return no("conversation")
        if (c["offered"] or {}).get("to") != agent: return no("not_offered")
        if now - c["offered"]["at"] >= CC["offer_minutes"]: return no("too_late")
        s._give(c, agent); s._mark(c, now, "accepted", agent); s._active(agent, now); return {"ok": True}
    def decline(s, conv, agent, now):
        c = s.convs.get(conv)
        if not c or (c["offered"] or {}).get("to") != agent: return no("not_offered")
        c["declined"].append(agent); s._give(c, None); s._mark(c, now, "declined", agent); s._active(agent, now); return {"ok": True}
    def to_lead(s, conv, by, note, at):
        """A lead who is here, speaks the language and has room takes the chat over; {"ok", "to"}."""
        c = s.convs.get(conv)
        if not c or c["state"] in ("solved", "closed"): return no("conversation")
        if by not in s.agents or s.agents[by]["role"] == "observer": return no("role")
        if not note.strip(): return no("note")
        free = [a for a in s.agents.values() if a["role"] == "lead" and a["id"] not in (by, c["assignee"]) and a["status"] == "online" and not a["gone"] and s._speaks(a, c["lang"]) and s.spare(a["id"], c["channel"], at) > 0]
        if not free: return no("lead")
        lead = min(free, key=lambda a: (-s.spare(a["id"], c["channel"], at), a["id"]))["id"]; w = s.write(conv, by, "note", note, at)
        if not w["ok"]: return w
        s._give(c, lead); s._mark(c, at, "to_lead", by); return {"ok": True, "to": lead}
    def transfer(s, conv, group, by, note, at):
        c = s.convs.get(conv)
        if not c: return no("conversation")
        if by not in s.agents: return no("agent")
        if not note.strip(): return no("note")
        there = [a for a in s.agents.values() if not a["gone"] and group in a["groups"]]
        if not there: return no("group")
        w = s.write(conv, by, "note", note, at)
        if not w["ok"]: return w
        c["group"] = c["handed"] = group; s._give(c, None); c["declined"] = [by] if any(a["id"] != by for a in there) else []; c["waiting_since"] = at; s._mark(c, at, "transferred", by); return {"ok": True}
    def tick(s, now):
        """People who stayed idle go away (never while on a call); then routing runs."""
        away = 0; s._hours(now)
        for a in s.agents.values():
            if a["status"] == "online" and now - a["last_active"] >= CC["idle_minutes"] and not any(c["channel"] == "phone" and c["assignee"] == a["id"] and c["state"] in OPEN for c in s._held(a["id"])): e = a.get("ending", False); s.set_status(a["id"], "away", now); a["ending"] = e; away += 1
        return {"away": away, "routed": s.route(now)}

    # ---- service levels
    def cal(s, id_): return next((c for c in s.calendars if c["id"] == id_), s.calendars[0])
    def counted(s, c, metric, a, b):
        ends = [x["at"] for x in c["log"][1:]] + [FAR]
        return sum(bizcal.minutes(s.cal(c["calendar"]), max(a, x["at"]), min(b, e)) for x, e in zip(c["log"], ends) if x["state"] in CC["metrics"][metric])
    def spans(s, c, metric):
        if c.get("joined"): return []                            # its clocks run on in the chat it went into
        ms = [m for m in s.of(c["id"]) if m["kind"] == "public" and m["author"] != ASSISTANT and not m.get("removed")]; answers = [m for m in ms if not m["from_customer"]]; first = answers[0] if answers else None
        done = c["solved_at"] if c["state"] in ("solved", "closed") else None
        if metric == "first_reply": return [] if not first and done is not None else [(c["opened"], first["at"] if first else None)]
        if metric == "resolution": return [(c["opened"], done)]
        if not first: return []
        if metric == "periodic_update": return [(m["at"], answers[i + 1]["at"] if i + 1 < len(answers) else done) for i, m in enumerate(answers)]
        pos, out = {m["id"]: i for i, m in enumerate(ms)}, []
        def late(a): return next((x["at"] for x in ms if x["from_customer"] and pos[x["id"]] < pos[a["id"]] and (not x["answered_by"] or pos.get(x["answered_by"], -1) > pos[a["id"]])), None)
        start = late(first)
        for m in ms[pos[first["id"]] + 1:]:
            if m["from_customer"] and start is None: start = m["at"]
            elif not m["from_customer"] and start is not None: out.append((start, m["at"])); start = late(m)
        return out + ([(start, None)] if start is not None else [])
    def _judge(s, c, metric, span, now):
        a, b = span; target = s.targets[c["priority"]][metric]; n = s.counted(c, metric, a, now if b is None else b)
        state = ("met" if n <= target else "missed") if b is not None else "missed" if n > target else "paused" if c["state"] not in CC["metrics"][metric] else "at_risk" if n * 10000 >= target * SERVICE["sla"]["at_risk_bp"] else "running"
        return {"metric": metric, "start": a, "end": b, "target": target, "elapsed": n, "state": state, "due": bizcal.add(s.cal(c["calendar"]), now, target - n) if state in ("running", "at_risk") else None}
    def sla_all(s, conv, metric, now): c = s.convs.get(conv); return [s._judge(c, metric, x, now) for x in s.spans(c, metric)] if c else []
    def sla(s, conv, metric, now): c = s.convs.get(conv); l = s.spans(c, metric) if c else []; return s._judge(c, metric, l[-1], now) if l else None
    def reply(s, c, now):
        for m in ("first_reply", "next_reply"):
            t = s.sla(c["id"], m, now)
            if t and t["end"] is None: return t
        return None

    # ---- the live board and the report
    def board(s, now):
        by = {}
        for c in s.convs.values():
            if not c["assignee"] and c["state"] in ("new", "open"): by.setdefault((s.queue_for(c) or {"id": "standard"})["id"], []).append(c)
        queues = []
        for i, name in [(q["id"], q["name"]) for q in s.queues] + ([("standard", "")] if "standard" in by else []):
            cs = by.get(i, []); wait = [c for c in cs if not c["offered"]]; rs = [t["state"] for t in (s.reply(c, now) for c in cs) if t]
            queues.append({"id": i, "name": name, "waiting": len(wait), "offered": len(cs) - len(wait), "longest": now - min([c["waiting_since"] for c in wait] + [now]), "at_risk": rs.count("at_risk"), "missed": rs.count("missed")})
        agents = [{"id": a["id"], "name": a["name"], "status": a["status"], "custom": a["custom"], "load": sum(s.load(a["id"], x, now) for x in CHANNELS), "capacity": sum(a["capacity"].values())} for a in s.agents.values() if a["role"] != "observer" and not a["gone"]]
        return {"queues": queues, "agents": agents, "open": sum(c["state"] in OPEN for c in s.convs.values()), "solved": sum(c["state"] in ("solved", "closed") for c in s.convs.values())}
    def report(s, now):
        out = {m: {"met": 0, "missed": 0, "running": 0} for m in METRICS}
        for m in METRICS:
            for c in s.convs:
                for t in s.sla_all(c, m, now): out[m][t["state"] if t["state"] in ("met", "missed") else "running"] += 1
        return out
