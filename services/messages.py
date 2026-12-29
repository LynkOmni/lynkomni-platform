"""The one engine for every message and notification (MASTER UPDATE, master blueprint sections 56 and 62).

Every kind is in catalog/messages.v1.json; nothing outside it is sent or shown. One event makes one notification record per
person, whatever the number of channels or devices, and that record feeds the bell, push, email, text and the Messages page
with one read state. The engine applies, in this order: the register, the never-in-a-message rules, sent once, the lawful
basis, the person's settings, grouping and in-place updates, the daily cap, quiet hours and do not disturb (critical breaks
through), then delivery with fallback. Critical notifications repeat until acknowledged; unanswered high and critical ones
escalate to the next role. Offline backlogs are folded on reconnect so nobody is flooded.

CONNECT UPDATE 71.7 (register "system", section 4 row 71.9): smart routing (the channel the person actually uses first, then
the cheapest that works; a call only as the last step of a critical alert nobody acknowledged), role routing (whoever holds
the role now, from LynkAttend), the on-call rota, role inboxes (handled once), STOP for a business's optional messages, and
the five delivery states on a record. The business side (broadcast, replies, email-in, wording, test mode, results, fair use,
corrections) is services/message_desk.py, which sends only through this engine.

SANDBOX: SandboxSender stands in for the email, text and push providers (provider ledger "sms_otp"); it never tracks opens."""
import json, os, re, time, uuid
from core.locale import in_quiet_hours
from core import notice as NO

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "messages.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
KINDS = {k["id"]: k for k in REG["kinds"]}
SYS = REG["system"]
COST_RANK = {c: i for i, c in enumerate(SYS["routing"]["cost_order"])}
FMT = "%Y-%m-%dT%H:%M:%SZ"
BURST_S = 3600
REPEAT_S = 300
ESCALATE_DEFAULT_S = 900
PERSONAL_AREAS = ("security", "account", "safety", "billing")
OWN = SYS["routing"]["own_messages"]                               # LynkOmni's own messages: free channels first (owner, 2026-11-26)    # never handed to a deputy
NEXT_ROLE = {"cashier": "manager", "stock_staff": "manager", "agent": "owner", "manager": "owner"}
SECRET_WORDS = {"password", "passcode", "pin", "otp", "secret", "token", "cvv", "cvc"}
SECRET_KEYS = {"code", "sign_in_code", "verification_code", "one_time_code", "recovery_code"}
POSITION_KEYS = re.compile(r"^(lat|lng|lon|latitude|longitude|position|coords?)$", re.I)
APP_LINK = re.compile(r"^https://([a-z0-9-]+\.)*lynkomni\.com(/|$)")


def _ts(t):
    return time.strftime(FMT, time.gmtime(t))


def _luhn(digits):
    s, alt = 0, False
    for c in reversed(digits):
        d = int(c)
        if alt:
            d = d * 2 - 9 if d * 2 > 9 else d * 2
        s, alt = s + d, not alt
    return s % 10 == 0


def check_content(facts):
    """The never-in-a-message rules: no secret, no full card number, no position, no link outside the signed-in app."""
    for key, val in (facts or {}).items():
        words = set(re.split(r"[_\-\s]+", key.lower()))
        if words & SECRET_WORDS or key.lower() in SECRET_KEYS:
            raise ValueError(f"'{key}' may never be sent in a message")
        if POSITION_KEYS.match(key):
            raise ValueError("a position is never sent in a message")
        text = str(val)
        for run in re.findall(r"(?:\d[ -]?){13,19}", text):
            digits = re.sub(r"\D", "", run)
            if 13 <= len(digits) <= 19 and _luhn(digits):
                raise ValueError("a full card number is never sent in a message")
        for link in re.findall(r"https?://\S+", text):
            if not APP_LINK.match(link):
                raise ValueError("links in messages only open the signed-in LynkOmni app")
    return True


class SandboxSender:
    """SANDBOX: delivers by recording; a channel listed in fail is down. It reports delivery, never opens."""
    def __init__(self, fail=()):
        self.fail, self.sent = set(fail), []

    def deliver(self, channel, person, kind, lang):
        if channel in self.fail:
            return False
        self.sent.append((channel, person, kind, lang))
        return True


class Notifier:
    def __init__(self, sender=None):
        self.sender = sender or SandboxSender()
        self.lines, self.seen_keys, self.backlog, self.sent_today, self.summary = {}, set(), {}, {}, {}
        self.outbox, self.away = {}, {}          # what went outside the app (the Messages page) and what a deputy handled
        self.on_state = None                      # the platform writes each message's state to the event store (tracking kind message_delivery)
        self.hold, self.held = (lambda kind, business, country, now: False), []   # set by the platform: an ordinary message of a service switched off for work waits
        self.used_channels = {}                   # person -> {channel: last time they acted from it} (smart routing)
        self.rotas, self.stopped = {}, set()      # team -> rota; (person, business) that replied STOP
        self.inboxes = {}                         # (business, role) -> [nid of the inbox line]

    def _state(self, line, state, channel=None):
        five = SYS["states"]["map"].get(state, state)
        if not (line.get("state") == "confirmed" and five in ("sent", "failed")):
            line["state"] = five                  # a channel that failed after the app showed it does not undo "confirmed"
        if self.on_state:
            self.on_state(line, state, channel)

    # ---- the register and the rules
    @staticmethod
    def kind(kid):
        if kid not in KINDS:
            raise KeyError(f"{kid} is not in the message register (catalog/messages.v1.json)")
        return KINDS[kid]

    def notify(self, kid, person, event_id, now, facts=None, record=None, lang="en", country=None, business=None,
               consent=False, prefs=None, contacts=("bell", "push", "email", "text"), online=True, role=None,
               until=None, private=False):
        """until: when the record itself is over (the hour of a booking); private: the record is private whatever its kind (a clinic)."""
        k = self.kind(kid)
        check_content(facts)
        key = (event_id, kid, person)
        if key in self.seen_keys:
            return {"state": "duplicate"}
        self.seen_keys.add(key)
        if k["basis"] == "opt_in" and consent is not True:
            return {"state": "refused", "reason": "no_opt_in"}
        if k["basis"] == "opt_in" and (person, business) in self.stopped:
            return {"state": "refused", "reason": "stopped"}
        prefs = prefs or {}
        if self.hold(k, business, country, now):              # its service is switched off for work: an ordinary message waits
            self.held.append((until, dict(kid=kid, person=person, event_id=event_id, facts=facts, record=record, lang=lang, country=country, business=business,
                                          consent=consent, prefs=prefs, contacts=contacts, online=online, role=role, until=until, private=private)))
            return {"state": "queued", "reason": "maintenance"}
        if k["can_turn_off"] and (kid in prefs.get("muted", ()) or prefs.get("paused_optional")):
            return {"state": "suppressed", "reason": "muted"}
        if record and record in prefs.get("muted_records", ()) and k["can_turn_off"]:
            return {"state": "suppressed", "reason": "muted_record"}
        if business and business in prefs.get("businesses_off", ()) and k["can_turn_off"]:
            return {"state": "suppressed", "reason": "business_off"}
        dep = prefs.get("deputy")
        if role == "owner" and dep and now < dep["until"] and k["area"] not in PERSONAL_AREAS:
            # the owner is away: business notices go to the deputy, within the deputy's own role; the owner sees a summary on return
            self.away.setdefault(person, []).append({"kind": kid, "event": event_id, "deputy": dep["person"], "at": now})
            return self.notify(kid, dep["person"], event_id, now, facts, record, lang, country, business, consent, None, contacts, online, dep["role"], until, private)
        line = self._line(k, person, event_id, now, record, business, role, facts)
        line["lang"] = lang                                   # repeats and follow-ups stay in the reader's language
        line["contacts"] = tuple(contacts)
        line["lock_screen"] = prefs.get("lock_screen", {}).get(kid, k["lock_screen"])
        line["until"], line["show"] = until, NO.present(kid, "locked", line["lock_screen"], private=private)   # how a phone shows it (NOTICE)
        if not online:
            self.backlog.setdefault(person, []).append(line["nid"])
            self._state(line, "queued")
            return {"state": "queued", "nid": line["nid"]}
        return self._deliver(k, line, person, now, lang, country, prefs, contacts, business)

    def release(self, now):
        """After a switch opened: what waited goes out in order; what is over by now (a booking whose hour has passed) does not."""
        rows, self.held = self.held, []
        for until, x in rows:
            if until is not None and until <= now: continue
            self.seen_keys.discard((x["event_id"], x["kid"], x["person"])); self.notify(now=now, **x)

    def _line(self, k, person, event_id, now, record, business, role, facts):
        for l in self.lines.values() if k["group"] in ("update", "burst") else ():      # in-place updates and bursts reuse a line
            if l["person"] != person or l["kind"] != k["id"] or l["business"] != business or l["cleared"]:
                continue
            if k["group"] == "update" and record and l["record"] == record:
                l.update(at=now, read=False, seen=False, events=l["events"] + [event_id], facts=facts or {})
                return l
            if k["group"] == "burst" and not l["read"] and now - l["at"] <= BURST_S:
                l.update(at=now, count=l["count"] + 1, seen=False, events=l["events"] + [event_id])
                return l
        nid = uuid.uuid4().hex
        l = {"nid": nid, "kind": k["id"], "area": k["area"], "priority": k["priority"], "person": person, "role": role,
             "business": business, "record": record, "events": [event_id], "facts": facts or {}, "at": now, "first_at": now,
             "count": 1, "seen": False, "read": False, "acked": False, "cleared": False, "done_by": None, "escalated": False,
             "channels": [], "updated": now}
        self.lines[nid] = l
        return l

    def _deliver(self, k, line, person, now, lang, country, prefs, contacts, business=None):
        pr = REG["priorities"][k["priority"]]
        if k["group"] in ("daily", "summary"):
            self.summary.setdefault(person, []).append(line["nid"])
            return {"state": "in_summary", "nid": line["nid"]}
        day = (person, _ts(now)[:10])
        if pr["capped"]:
            self.sent_today[day] = self.sent_today.get(day, 0) + 1
            if self.sent_today[day] > REG["daily_cap"]:
                self.summary.setdefault(person, []).append(line["nid"])
                return {"state": "in_summary", "nid": line["nid"]}
        quiet = (country and in_quiet_hours(_ts(now), country, REG["quiet_hours"]["start"], REG["quiet_hours"]["end"])) \
            or now < prefs.get("dnd_until", 0)
        if quiet and not pr["breaks_quiet_hours"]:
            self._state(line, "queued")
            return {"state": "bell_only_until_quiet_ends", "nid": line["nid"], "channels": ["bell"]}
        allowed = prefs.get("channels", {}).get(k["area"])
        wanted = self.order(person, [c for c in k["channels"] if c in contacts and c != "call"
                                     and (not k["can_turn_off"] or allowed is None or c in allowed)], now)
        out = ["bell"] if "bell" in wanted else []
        delivered_one = False
        outside = [c for c in wanted if c != "bell"]
        if business is None:
            # LynkOmni's own message: only the free channels, never a text or a call (catalog/messages.v1.json own_messages)
            outside = [c for c in outside if c in OWN["free"]]
        for c in outside:
            if delivered_one and k["priority"] != "critical":
                break                                         # one outside channel is enough, except for critical
            if self.sender.deliver(c, person, k["id"], lang):
                out.append(c)
                delivered_one = True
                self._state(line, "sent", c)
                self.outbox.setdefault(person, []).append({"nid": line["nid"], "kind": k["id"], "channel": c, "sender": k["sender"], "at": now})
            else:
                self._state(line, "failed", c)
        line["channels"] = sorted(set(line["channels"]) | set(out))
        if "bell" in out:
            self._state(line, "delivered", "bell")
        res = {"state": "shown", "nid": line["nid"], "channels": out}
        if business is None:
            res["reached"] = delivered_one      # False: no free outside channel delivered it; the cloud holds the change it is about
        return res

    # ---- smart routing (71.7)
    def used(self, person, channel, now):
        """The person acted from this channel (opened, replied, tapped): it comes first for them for the next used_days."""
        if channel in REG["channels"] and channel != "bell":
            self.used_channels.setdefault(person, {})[channel] = now

    def order(self, person, channels, now):
        """The channel the person actually uses first, then the cheapest that works; the bell always stays."""
        fresh = {c: t for c, t in self.used_channels.get(person, {}).items() if now - t <= SYS["routing"]["used_days"] * 86400}
        return sorted(channels, key=lambda c: (c != "bell", c not in fresh, -fresh.get(c, 0), COST_RANK.get(c, 99)))

    def cost_preview(self, channels_by_person, country=None):
        """Before a business spends money: how many texts and calls a send would use, priced by the messaging partner.
        SANDBOX: the sandbox sender gives sample prices, labelled as samples."""
        out = {}
        for chans in channels_by_person:
            for c in chans:
                if c in SYS["routing"]["paid"]:
                    out[c] = out.get(c, 0) + 1
        price = getattr(self.sender, "price", lambda c, cc: None)
        return {c: {"count": n, "price": price(c, country)} for c, n in out.items()}

    def first_outside(self, kid, person, contacts, now, prefs=None):
        """The outside channel a message would try first for this person (used for cost previews)."""
        k, prefs = self.kind(kid), prefs or {}
        allowed = prefs.get("channels", {}).get(k["area"])
        w = self.order(person, [c for c in k["channels"] if c in contacts and c not in ("bell", "call")
                                and (not k["can_turn_off"] or allowed is None or c in allowed)], now)
        return w[:1]

    # ---- role routing, rota and role inboxes (71.7)
    @staticmethod
    def holders_now(role, holders, in_now=None):
        """Whoever holds the role now: holders checked in (LynkAttend); nobody in, every holder; no holder, the next role up."""
        seen = set()
        while role and role not in seen:
            seen.add(role)
            people = list(holders.get(role, ()))
            if people:
                on = [p for p in people if in_now is not None and p in in_now]
                return role, (on or people)
            role = NEXT_ROLE.get(role, "owner" if role != "owner" else None)
        return None, []

    def notify_role(self, kid, business, role, holders, event_id, now, in_now=None, **kw):
        got, people = self.holders_now(role, holders, in_now)
        return {"role": got, "people": people,
                "results": {p: self.notify(kid, p, event_id, now, business=business, role=got, **kw) for p in people}}

    def set_rota(self, team, people, step_after_s=None, owner=None):
        if not people or len(people) > SYS["rota"]["max_people"] or len(set(people)) != len(people):
            raise ValueError("a rota lists 1 to %d different people" % SYS["rota"]["max_people"])
        self.rotas[team] = {"people": list(people), "step": step_after_s or SYS["rota"]["step_after_s"], "owner": owner}

    def notify_rota(self, kid, team, event_id, now, **kw):
        r = self.rotas[team]
        res = self.notify(kid, r["people"][0], event_id, now, **kw)
        if res.get("nid"):
            self.lines[res["nid"]]["rota"] = {"team": team, "at": 0, "since": now, "kw": kw}
        return res

    def notify_inbox(self, kid, business, role, holders, event_id, now, in_now=None, **kw):
        """A shared inbox for a role: one inbox line, and those on shift are alerted. Whoever takes it is shown to the others."""
        k = self.kind(kid)
        line = self._line(k, f"inbox:{business}:{role}", event_id, now, kw.get("record"), business, role, kw.get("facts"))
        line.update(inbox=(business, role), claimed_by=None, lang=kw.get("lang", "en"))
        if line["nid"] not in self.inboxes.setdefault((business, role), []):
            self.inboxes[(business, role)].append(line["nid"])
        sent = self.notify_role(kid, business, role, holders, event_id, now, in_now, **kw)
        return {"nid": line["nid"], **sent}

    def inbox(self, business, role, open_only=True):
        ls = [self.lines[n] for n in self.inboxes.get((business, role), ())]
        return sorted([l for l in ls if not (open_only and l["done_by"])], key=lambda l: l["at"], reverse=True)

    def claim(self, nid, by):
        """Take an inbox item: it is handled once; someone else trying gets who already has it."""
        l = self.lines[nid]
        if l.get("claimed_by") and l["claimed_by"] != by:
            return {"state": "taken", "by": l["claimed_by"]}
        l.update(claimed_by=by, updated=time.time())
        return {"state": "yours"}

    # ---- STOP and the delivery states on a record
    def stop(self, person, business):
        """STOP: that business's optional messages end until the person opts in again."""
        self.stopped.add((person, business))

    def opt_in_again(self, person, business):
        self.stopped.discard((person, business))

    def on_record(self, business, record):
        """Every message about a record with its state (the five states only), channels and correction link."""
        out = []
        for l in self.lines.values():
            if l["business"] == business and l["record"] == record and not str(l["person"]).startswith("inbox:"):
                st = l.get("state") or ("confirmed" if "bell" in l["channels"] else "queued")
                out.append({"nid": l["nid"], "kind": l["kind"], "channels": l["channels"], "state": st,
                            "corrects": l.get("corrects"), "corrected_by": l.get("corrected_by"), "at": l["at"]})
        return sorted(out, key=lambda x: x["at"])

    # ---- the bell
    def bell(self, person, business=None, area=None, unread_only=False, now=None):
        cut = (now or time.time()) - REG["history_days"] * 86400
        ls = [l for l in self.lines.values() if l["person"] == person and not l["cleared"] and l["at"] >= cut
              and (business is None or l["business"] == business or l["area"] == "security")
              and (area is None or l["area"] == area) and (not unread_only or not l["read"])]
        ls.sort(key=lambda l: l["at"], reverse=True)
        return {"new": [l for l in ls if not l["seen"]], "earlier": [l for l in ls if l["seen"]]}

    def count(self, person):
        n = sum(1 for l in self.lines.values() if l["person"] == person and not l["seen"] and not l["cleared"]
                and REG["priorities"][l["priority"]]["raises_count"])
        return "99+" if n > 99 else n

    def open_bell(self, person, now=None):
        for l in self.lines.values():
            if l["person"] == person and not l["seen"]:
                l["seen"], l["updated"] = True, now or time.time()

    def read(self, nid, read=True, now=None):
        self.lines[nid]["read"] = read
        self.lines[nid]["seen"] = self.lines[nid]["seen"] or read
        self.lines[nid]["updated"] = now or time.time()

    def mark_all_read(self, person, now=None):
        for l in self.lines.values():
            if l["person"] == person and not (l["read"] and l["seen"]):
                l["read"] = l["seen"] = True
                l["updated"] = now or time.time()

    # ---- read sync and the Messages page (MASTER UPDATE section 2)
    def changes(self, person, since):
        """What changed since a device last synced (read, seen, done, acknowledged), so every device shows the same bell."""
        return [{k: l[k] for k in ("nid", "read", "seen", "acked", "done_by", "count", "at", "cleared")} for l in self.lines.values()
                if l["person"] == person and l["updated"] > since]

    def messages(self, person):
        """Everything LynkOmni sent this person outside the app, newest first, with its channel and sender address.
        If a message is not here, LynkOmni did not send it."""
        return sorted(self.outbox.get(person, []), key=lambda m: m["at"], reverse=True)

    def while_away(self, person):
        """The owner's summary on return: what the deputy handled."""
        return self.away.pop(person, [])

    def act(self, nid, by, channel=None, now=None):
        """Someone acted: the same notification clears for everyone it went to, with 'Done by'."""
        l = self.lines[nid]
        if channel:
            self.used(by, channel, now or time.time())
        for m in self.lines.values():
            if m["kind"] == l["kind"] and set(m["events"]) & set(l["events"]):
                m.update(done_by=by, read=True, seen=True, acked=True, updated=time.time())
        return True

    def acknowledge(self, nid):
        self.lines[nid].update(acked=True, updated=time.time())

    def why(self, nid):
        l = self.lines[nid]
        k = KINDS[l["kind"]]
        allowed = "a security or safety notice that cannot be turned off" if not k["can_turn_off"] else f"your {k['area']} notification setting"
        return {"event": k["trigger"], "because": allowed, "basis": k["basis"]}

    # ---- repeats, escalation, offline
    def tick(self, now, escalate_after=None):
        """Critical repeats until acknowledged; high and critical that nobody acted on go to the next role."""
        out = []
        for l in list(self.lines.values()):
            if l["acked"] or l["cleared"] or l["done_by"] or l.get("inbox"):
                continue                                      # an inbox line is the shared list; its people get their own lines
            own = l["business"] is None                       # LynkOmni's own message: repeats stay on the free channels it used
            if own and l["read"]:
                continue                                      # read: LynkOmni's own alert stops repeating
            ru = OWN["repeat_until_read"]
            if (l["priority"] == "critical" or (own and l["area"] in ru["areas"] and l["priority"] in ru["priorities"])) and now - l["at"] >= REPEAT_S:
                for c in KINDS[l["kind"]]["channels"]:
                    if c != "bell" and (not own or c in OWN["free"]):
                        self.sender.deliver(c, l["person"], l["kind"], l.get("lang", "en"))
                l["at"] = now
                out.append(("repeated", l["nid"]))
            if l["priority"] in SYS["routing"]["call_only_for"] and not own and not l.get("called") and not str(l["person"]).startswith("inbox:") \
                    and "text" in l.get("contacts", ()) and now - l["first_at"] >= SYS["routing"]["call_after_s"]:
                if self.sender.deliver("call", l["person"], l["kind"], l.get("lang", "en")):   # the last step: a call
                    l["called"] = True
                    l["channels"] = sorted(set(l["channels"]) | {"call"})
                    self._state(l, "sent", "call")
                    out.append(("called", l["nid"]))
            ro = l.get("rota")
            if ro and l["priority"] == "critical" and now - ro["since"] >= self.rotas[ro["team"]]["step"]:
                r, nxt = self.rotas[ro["team"]], ro["at"] + 1
                person = r["people"][nxt] if nxt < len(r["people"]) else r.get("owner")
                l["rota"] = None
                if person:
                    res = self.notify(l["kind"], person, l["events"][0], now, **ro["kw"])   # same event: Done by clears every step
                    if res.get("nid"):
                        self.lines[res["nid"]]["rota"] = {"team": ro["team"], "at": nxt, "since": now, "kw": ro["kw"]} if nxt < len(r["people"]) else None
                    out.append(("climbed", l["nid"], person))
            limit = (escalate_after or {}).get(l["role"], ESCALATE_DEFAULT_S)
            if l["priority"] in ("high", "critical") and not l["escalated"] and l["role"] in NEXT_ROLE and now - l["first_at"] >= limit:
                l["escalated"] = True
                out.append(("escalated", l["nid"], NEXT_ROLE[l["role"]]))
        return out

    def reconnect(self, person, now=None):
        """Deliver a backlog after being offline: only the newest line per record, so nobody is flooded, danger first. rings says
        whether it is still worth a sound: what is over, read or done elsewhere only waits in the bell (NOTICE)."""
        now = now or time.time()
        nids = self.backlog.pop(person, [])
        newest = {}
        for nid in nids:
            l = self.lines[nid]
            if not l["cleared"]:
                newest[(l["kind"], l["record"] or nid)] = nid
        out = [self.lines[n] for n in dict.fromkeys(newest.values())]
        for l in out:
            l["rings"] = not (l["read"] or l["done_by"]) and NO.still_useful(l["kind"], l["at"], now, l.get("until"))
        return sorted(out, key=lambda l: NO.ORDER.index(NO.family(l["kind"])))

    def take_back(self, nid, now=None):
        """No longer true (the order was cancelled, the queue closed): the line leaves every device of everyone it went to. A
        real-life alert is never taken back this way; somebody says what was done."""
        l = self.lines[nid]
        if NO.family(l["kind"]) == "danger":
            return {"state": "refused", "reason": "say_what_was_done"}
        n = 0
        for m in self.lines.values():
            if m["kind"] == l["kind"] and set(m["events"]) & set(l["events"]) and not m["cleared"]:
                m.update(cleared=True, updated=now or time.time())
                n += 1
        return {"state": "taken_back", "lines": n}
